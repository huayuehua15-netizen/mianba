const ScoreReport = require('../models/ScoreReport')
const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const aiService = require('./aiService')
const contentSecurity = require('../utils/contentSecurity')
const logger = require('../utils/logger')
const { ForbiddenError, NotFoundError, AppError, CODES } = require('../utils/errors')
const { withLock } = require('../utils/distributedLock')

// 五维权重（文档 §7.5.2）：表达逻辑25% 专业深度30% 应变能力20% 流畅度15% 结构完整性10%
const DIMENSIONS = ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
const WEIGHTS = {
  expression_logic: 2.5,
  professional_depth: 3.0,
  adaptability: 2.0,
  fluency: 1.5,
  structure_completeness: 1.0
}

// =========================================================================
// 修复 P1-2 历史事故记录（PROGRESS.md 2026-08-21 末轮）
// 现象：调用"结束面试"接口返回 HTTP 400。
// 真因（已在此代码块中修复）：
//   1) total_score 计算链上若出现 NaN/undefined，mongoose CastError 抛出"Cast to Number failed for value NaN"。
//   2) dimension_scores.*.score 若不是有限数，CastError 同理。
//   3) grade 不是 ['S','A','B','C','D'] 之一，ValidationError 抛出。
// 防御层：
//   A) scoredRounds 过滤掉「AI 兜底分」轮次（score_fallback），避免占位分污染统计；
//      报告生成时会先尝试对这些轮次补评（rescoreRounds），补评成功即恢复计分。
//   B) 生成报告时 safeTotalScore / safeDimensionScores / safeGrade 三重 Number.isFinite 兜底；
//   C) CastError/ValidationError 捕获后再查一次 DB，避免"前端报 400 但其实报告已生成"。
// 后人改动 score 计算时务必保持 B/C 不变——这是踩过的坑。
// =========================================================================

/**
 * 由总分推导等级（文档 §7.5.2）
 */
const resolveGrade = (total) => {
  if (total >= 90) return 'S'
  if (total >= 80) return 'A'
  if (total >= 70) return 'B'
  if (total >= 60) return 'C'
  return 'D'
}

/**
 * 计算各维度平均分（1-10）
 * @param {Array} scoredRounds 已评分且非自我介绍的轮次
 * @returns {Object} { expression_logic: 7.5, ... }
 */
const calcDimensionAverages = (scoredRounds) => {
  const result = {}
  DIMENSIONS.forEach(dim => {
    if (scoredRounds.length === 0) {
      result[dim] = 0
      return
    }
    const sum = scoredRounds.reduce((acc, r) => {
      const v = Number(r.round_score?.[dim])
      return acc + (Number.isFinite(v) ? v : 5)
    }, 0)
    // 保留一位小数
    result[dim] = Math.round((sum / scoredRounds.length) * 10) / 10
  })
  return result
}

/**
 * 该轮是否有追问作答（2026-11-25 线上真实案例）。
 *
 * 追问是同一道题的深化：用户在主答后又被追问 1-2 次，往往在这上面写的字数比主答
 * 还多（线上实测主答 565 字 + 追问 4725/5389 字）。但评分只记在主回答的 round_score
 * 上，追问内容**完全不参与评分** —— 用户答了一万多字，报告只按主答那 5 分算成 36 分，
 * 他的原话是「我练这么多场，怎么一场都没达标」。追问必须一并计入补评。
 *
 * 提到模块级是因为 calculateTotalScore 也要用同一套口径：两处算法不一致时，
 * 「用本地算法复核报告」会得出一个永远对不上的数（这是踩过的坑，别再下沉回函数内）。
 */
const hasFollowUpAnswer = (r) =>
  Array.isArray(r.follow_ups) &&
  r.follow_ups.some((f) => String((f && f.user_answer) || '').trim())

/**
 * 生成评分报告
 *
 * 修复 P0-2 落地：用 Redis 分布式锁替换原进程内 Set（generatingReports）。
 * 进程内集合只在单进程生效，PM2 多 worker / 多容器部署时 N 个进程会同时对
 * 同一场面试触发 AI 生成（重复扣费 + 后写者覆盖报告）。
 * Redis 不可用时 withLock 自动降级放行，Mongo 唯一索引（interview_id unique）仍为最后防线。
 */
exports.generateReport = async (interview_id, user_id) => {
  // 检查是否已存在报告
  const existing = await ScoreReport.findOne({ interview_id })
  if (existing) return existing

  try {
    return await withLock(
      `lock:report:${String(interview_id)}`,
      /* TTL 必须覆盖最坏执行时间（P1 修复，2026-10-08）：
         _generateReport 最坏路径 = rescoreRounds + generateScoreReport 两次 callChat，
         每次 callChat 超时 60s，且失败还会切备选模型再等 60s → 单次最坏 120s，
         两次合计最坏约 240s。原 TTL 120s 会在报告还没生成完时就被 Redis 自动释放，
         第二个请求随即拿到锁并发跑一遍 → 重复 AI 调用与计费
         （唯一索引只挡住了重复落库，挡不住重复烧钱）。
         distributedLock 没有续期（watchdog）机制，因此这里直接把 TTL 提到 300s：
         超过任何合理单次生成耗时，又仍能在进程崩溃时自动解锁（防死锁）。 */
      300000,
      () => _generateReport(interview_id, user_id),
      { conflictMessage: '报告正在生成中，请稍后查看' }
    )
  } catch (e) {
    if (e && e.code === 'CONFLICT') {
      // 保留旧「等待重试」语义：另一请求正在生成，稍候再查一次；
      // 仍没有则抛错交给调用方（报告页有「重新加载」出口，不会无限等）
      await new Promise(resolve => setTimeout(resolve, 1500))
      const retried = await ScoreReport.findOne({ interview_id })
      if (retried) return retried
      /* 关键：必须带上明确的 statusCode，否则 errorHandler 会走 `err.statusCode || 500`
         把「报告正在生成中」报成 500「服务器内部错误」——用户看到的是服务崩了，
         实际只是需要再等一会儿。这里用 AppError 走业务异常分支：
         503 语义准确（暂时不可用、可重试），且文案在 errorHandler 里原样保留。 */
      throw new AppError('报告正在生成中，请稍后查看', CODES.SERVER_ERROR, 503)
    }
    throw e
  }
}

/**
 * 真正执行报告生成（generateReport 已做并发防重）
 */
const _generateReport = async (interview_id, user_id) => {

  const interview = await Interview.findById(interview_id)
  if (!interview) throw new Error('面试不存在')

  const rounds = await InterviewRound.find({ interview_id }).sort({ round_number: 1 })

  // ===== 兜底分处理（三层）=====
  // AI 调用失败的轮次会写入固定 6/10 的占位分（见 aiService.buildFallbackAnswerResult），
  // 那是「没评上分」而不是「评了 6 分」。若直接计入加权平均，报告分数会被静默拉向 6 分。
  //
  //  1) 先尝试补评：报告生成时 AI 往往已恢复，把这些轮次补回真实分数（最优路径）
  //  2) 补评成功的轮次清掉 score_fallback，恢复正常计分
  //  3) 补评仍失败的轮次排除在统计之外，并记入 unscored_rounds 让口径对用户可见
  /* 补评名单（2026-11-25 扩充）：原来只收 score_fallback=true 的轮次，
     但线上还有另一类——用户答了实质内容、round_score 却整个是空（评分调用
     中途失败没写兜底标记）。这类轮次既不进补评、又被 unscored_rounds 计入
     「未评估」，结果永久拉低分数且无人修复。现在一并纳入补评。 */
  /* 该轮是否有追问作答（2026-11-25 线上真实案例）—— 已提到模块级，见文件头。
     这里保留引用点，便于读代码时知道「为什么自我介绍轮带追问也能计分」。 */
  const fallbackRounds = rounds.filter((r) => {
    const mainAnswered = String(r.user_answer || '').trim()
    const fuAnswered = hasFollowUpAnswer(r)
    // 主答与追问都没内容 → 真的没答，不补评（补了也是凭空造分）
    if (!mainAnswered && !fuAnswered) return false
    /* 纯自我介绍轮（无追问）维持「不计分」，这是 2026-10-08 定的口径：
       首问只让人自我介绍，不能当作岗位能力证据。但一旦有追问，说明面试官已经
       就内容深挖过了，那就是真实的能力表现，必须评。 */
    if (r.question_type === '自我介绍' && !fuAnswered) return false
    return r.score_fallback || !r.round_score || fuAnswered
  })
  if (fallbackRounds.length > 0) {
    const recovered = await aiService.rescoreRounds({
      position_name: interview.position_name,
      difficulty: interview.difficulty,
      rounds: fallbackRounds.map(r => ({
        round_number: r.round_number,
        question: r.question,
        answer: r.user_answer,
        follow_ups: Array.isArray(r.follow_ups)
          ? r.follow_ups.map(f => ({ question: f.question, user_answer: f.user_answer }))
          : []
      }))
    })
    if (recovered) {
      for (const r of fallbackRounds) {
        const score = recovered[r.round_number]
        if (!score) continue
        r.round_score = score
        r.score_fallback = false
        try {
          // 回写 DB：让历史详情、下次重新生成报告都拿到补评后的分数
          await InterviewRound.updateOne(
            { _id: r._id },
            { round_score: score, score_fallback: false }
          )
        } catch (e) {
          logger.warn(`补评分数回写失败（不影响本次报告）: round=${r.round_number}, ${e.message}`)
        }
      }
      logger.info(`兜底轮次补评成功: interview=${interview_id}, 补评 ${Object.keys(recovered).length} 轮`)
    } else {
      logger.warn(`兜底轮次补评未成功，这些轮次不计入统计: interview=${interview_id}, 共 ${fallbackRounds.length} 轮`)
    }
  }

  // 收集各轮评分：兜底且未补评成功的轮次不计分；
  // 自我介绍轮只有在「有追问」时才算（追问意味着面试官已就内容深挖，是真实能力证据）
  let scoredRounds = rounds.filter(r =>
    r.round_score && !r.score_fallback && (r.question_type !== '自我介绍' || hasFollowUpAnswer(r))
  )
  /* 兜底（2026-11-25 线上真实案例）：整场只有首轮拿到真实评分，而那轮
     question_type 被标成「自我介绍」—— 用户明明答了一大段技术内容、界面也
     显示 8.8 分，报告却是 0 分 + 「本次未能完成评分」，用户直接判定系统坏了。
     「自我介绍不计分」本身是对的，但「因为按类型过滤后一条不剩，就宣告整场
     没有评分」是错的：那会把这唯一一份真实评分一起丢掉。
     此时把这唯一一份真实评分计回来，让总分建立在真实作答上；有正常计分轮时
     行为完全不变。 */
  if (scoredRounds.length === 0) {
    const introOnlyScored = rounds.filter(
      r => r.round_score && r.question_type === '自我介绍' && !r.score_fallback
    )
    if (introOnlyScored.length > 0) {
      scoredRounds = introOnlyScored
      logger.info(
        `整场只有自我介绍轮有真实评分，已兜底计入: interview=${interview_id}, 轮次=${introOnlyScored.map(r => r.round_number).join(',')}`
      )
    }
  }
  // 被排除的轮次数（有作答、却没有任何真实评分）
  const unscoredRounds = rounds.filter(r =>
    (r.question_type !== '自我介绍' || hasFollowUpAnswer(r)) &&
    (!r.round_score || r.score_fallback) &&
    (String(r.user_answer || '').trim() || hasFollowUpAnswer(r))
  ).length
  /* 「只答了自我介绍」的独立计数（真机数据暴露的 bug 修复，2026-10-08）
   *
   * 线上实测：3/12 份报告是「用户只完成了自我介绍」——他确实作答了、AI 也确实打了分
   * （expr=2 prof=1 adap=3…），但按设计**自我介绍不计入五维**（AGENTS.md §评分算法），
   * 于是 scoredRounds 为空 → 总分 0、五维全 0、grade=D。
   * 而 scoring_degraded 的判定依赖 unscoredRounds，后者**同样排除了自我介绍** →
   * 结果为 0，于是 degraded=false。最终前端不显示「—」，而是显示「0 分 / D 级」，
   * 把「这次没有可计分的轮次」说成了「你答得很差」——这是语义错误，也是用户
   * 真机反馈「23 分很低」的主要来源（4/12 份报告是 0 分，把平均分从真实值拉下来）。
   *
   * 修法：把这种「有作答但全部不可计分」的情形也纳入降级语义
   * （即「无有效评分」，前端显示「—」而不是 0 分），但**保留自我介绍的真实评分**，
   * 让报告仍能展示用户确实答过、AI 确实评过。 */
  const selfIntroRounds = rounds.filter(r => r.question_type === '自我介绍')
  const scoredSelfIntro = selfIntroRounds.filter(r => r.round_score && !r.score_fallback)
  /* 「有作答、但没有任何可计分轮次」的统一判定：
     线上实测的主要形态是「只答了自我介绍且有评分」（3/12 份），
     但同一语义还应覆盖「只答了自我介绍、AI 没评上分」——
     只要用户确实作答过、而 scoredRounds 为空，0 分就都是「无有效成绩」而非「低能力」。
     用 answeredAny 作为共同前提，避免把「完全没作答」也标成降级。 */
  const answeredAny = rounds.some(r => String(r.user_answer || '').trim())
  const answeredButUnscorable = scoredRounds.length === 0 && answeredAny
  /* 落库的 unscored_rounds：原本只数「非自我介绍、有作答但没评分」的轮次，
     于是「只答了自我介绍」时它是 0 —— 而报告页的降级横幅会念出这个数字
     （「你作答的 0 轮未被评估」），既自相矛盾又让用户困惑。
     这里在「无任何可计分轮次」时，把已作答的轮次总数如实计入，
     让横幅数字与实际作答轮数一致。 */
  const answeredRoundCount = rounds.filter(r => String(r.user_answer || '').trim()).length
  const unscoredRoundsTotal = answeredButUnscorable ? answeredRoundCount : unscoredRounds
  const round_scores = scoredRounds.map(r => ({
    round_number: r.round_number,
    question: r.question,
    question_type: r.question_type,
    score: r.round_score
  }))

  // 构建完整对话
  const full_conversation = rounds.map(r => {
    let text = `【第${r.round_number}轮 - ${r.question_type}】\n问：${r.question}\n答：${r.user_answer || '(未回答)'}`
    if (r.follow_ups && r.follow_ups.length > 0) {
      r.follow_ups.forEach((fu, idx) => {
        // 修复 P1-1：追问带上 sub_round 编号（如 "追问 2.1"）便于报告读者跟踪上下文
        const fuLabel = fu.sub_round ? `追问 ${fu.sub_round}` : `追问${idx + 1}`
        text += `\n${fuLabel}：${fu.question}\n答：${fu.user_answer || '(未回答)'}`
      })
    }
    return text
  }).join('\n\n')

  // 调用AI生成报告
  const aiReport = await aiService.generateScoreReport({
    position_name: interview.position_name,
    interview_type: interview.interview_type,
    total_rounds: interview.total_rounds,
    difficulty: interview.difficulty,
    round_scores,
    full_conversation
  })

  // ===== 五维分数：以本地加权算法为准（文档 §7.5.2），AI 仅提供点评文案 =====
  const dimensionAverages = calcDimensionAverages(scoredRounds)

  /* ===== AI 输出内容安全（v31 补漏，2026-10-11）=====
   * 报告是**全项目 AI 输出量最大、且直接整篇展示**的一处：
   *   strengths / weaknesses / suggestions / next_recommendation / 每维 comment
   * 此前全部**未经任何安全过滤**就落库并渲染 —— 而同类路径
   * （interviewService.js:323 的追问内容、practiceController.js:27 的点评）
   * 一直有 checkAIOutput。这是漏网的一路。
   *
   * 为什么必须补（不是过度防御）：
   *   · prompt 里带着用户自定义的岗位名，模型可能顺着用户措辞产出
   *     「保过」「押题」「包上岸」这类**违规承诺**——本项目定位是
   *     "学习辅助工具"，明令禁止这类表述，也正是审核驳回的高频理由；
   *   · 报告整篇送给用户，一旦出现违规文本，是全站最显眼的位置。
   *
   * 策略与其它路径保持一致：**不阻断报告生成**（否则一次误判就让用户拿不到
   * 辛苦做完面试的成绩），只把命中风险的字段替换成中性文案。
   *
   * ⚠️ 性能（2026-10-11 第二轮修正，勿改回逐条）：
   *   这里有 ~20 条文案（五维点评 5 + 优势/不足/建议各若干 + 推荐 1）。
   *   最初写成"逐条 await checkAIOutput" —— 那会让**正常路径**也串行发起最多 20 次
   *   微信云端往返，而报告生成整体就在 60s 超时边缘（前端 timeout=60000），
   *   等于把"上线后偶发超时"焊死进代码。现改用 checkAIOutputBatch：
   *   先把所有文案合并成**一次**送检（绝大多数情况直接通过，只花 1 次往返），
   *   只有真的命中风险时才逐条定位。 */
  const NEUTRAL_TEXT = {
    strengths: '本次作答整体完成度良好，建议继续保持练习节奏。',
    weaknesses: '部分回答还可以补充更具体的案例与量化结果。',
    suggestions: '建议按 STAR 结构组织回答，并补充可验证的成果数据。',
    next: '建议针对目标岗位的高频考点再练习几轮。',
    dim: ''
  }

  // 收集所有待检文案及其"回填"位置，一次批量检测
  const toArray = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  const rawStrengths = toArray(aiReport.strengths)
  const rawWeaknesses = toArray(aiReport.weaknesses)
  const rawSuggestions = toArray(aiReport.suggestions)
  const rawNext = typeof aiReport.next_recommendation === 'string' ? aiReport.next_recommendation : ''
  const rawDimComments = DIMENSIONS.map((dim) => {
    const raw = aiReport.dimension_comments?.[dim]
    return typeof raw === 'string' ? raw : (raw?.comment || '')
  })

  const allTexts = [
    ...rawStrengths, ...rawWeaknesses, ...rawSuggestions,
    ...(rawNext ? [rawNext] : []),
    ...rawDimComments
  ]
  const safeFlags = await contentSecurity.checkAIOutputBatch(allTexts)
  /* 单一游标按 allTexts 的拼接顺序切片。必须与上面的数组顺序严格一致 ——
     顺序错位会让"第 3 条优势"拿到"第 3 条建议"的安全标记（静默错配，很难发现）。
     用 take(n) 依次消费，任何一段都不能跳过或重复消费。 */
  let cursor = 0
  const take = (n) => {
    const slice = safeFlags.slice(cursor, cursor + n)
    cursor += n
    return slice
  }

  const flagsStrengths = take(rawStrengths.length)
  const flagsWeaknesses = take(rawWeaknesses.length)
  const flagsSuggestions = take(rawSuggestions.length)
  const flagNext = take(rawNext ? 1 : 0)
  const flagsDim = take(rawDimComments.length)

  const safeStrengths = rawStrengths.map((t, i) => (flagsStrengths[i] ? t : NEUTRAL_TEXT.strengths))
  const safeWeaknesses = rawWeaknesses.map((t, i) => (flagsWeaknesses[i] ? t : NEUTRAL_TEXT.weaknesses))
  const safeSuggestions = rawSuggestions.map((t, i) => (flagsSuggestions[i] ? t : NEUTRAL_TEXT.suggestions))
  const safeNextRecommendation = rawNext
    ? (flagNext[0] ? rawNext : NEUTRAL_TEXT.next)
    : rawNext
  const safeDimComments = {}
  DIMENSIONS.forEach((dim, i) => {
    safeDimComments[dim] = flagsDim[i] ? rawDimComments[i] : NEUTRAL_TEXT.dim
  })

  // 总分 = Σ(维度均分 × 权重)，四舍五入取整，限定 0-100。
  // ⚠️ 总分与五维必须同源：都由 calcDimensionAverages 推导。
  // 曾经这里有「无评分轮次时回退 AI 给的 total_score」的分支——它会让页面出现
  // 「五维全 0、总分却有分」（用户秒结束面试时实锤）的自相矛盾报告：总分和五维
  // 走了两套数据源。AI 只提供点评文案，分数一律由本地加权算法得出。
  // 没有任何已评分轮次时，五维全 0、总分自然也是 0（D 级），这才是诚实的报告。
  let total_score = 0
  if (scoredRounds.length > 0) {
    const weightedSum = DIMENSIONS.reduce((sum, dim) => sum + dimensionAverages[dim] * WEIGHTS[dim], 0)
    total_score = Math.min(100, Math.max(0, Math.round(weightedSum)))
  }

  /* 降级判定（2026-10-08 扩充）：
     ① 原有：一轮都没评上分、但确实答过题 → 评分服务不可用，0 分是「无数据」；
     ② 新增：只答了自我介绍（按设计不计分）→ 同样没有「可计分的轮次」，
        0 分不代表能力，前端必须显示「—」而不是「0 分 / D 级」。
     两种情形下 0 分都不是「低能力」，而是「本次没有可计分的成绩」。 */
  const scoringDegraded = scoredRounds.length === 0 && (unscoredRounds > 0 || answeredButUnscorable)

  const grade = resolveGrade(total_score)

  // 组装 dimension_scores：{ score, comment }（文档 §5.2.5）
  // comment 用上面已过内容安全的 safeDimComments（不是原始 aiReport）
  const dimension_scores = {}
  DIMENSIONS.forEach(dim => {
    dimension_scores[dim] = {
      score: dimensionAverages[dim],
      comment: safeDimComments[dim] || ''
    }
  })

  // 保存报告（并发防重：若唯一索引冲突，说明另一请求已生成，直接返回已有报告）
  // 修复 P1-2：落库前强校验 total_score 为 0-100 的有限数，dimension_scores 各维度也在 0-10 范围内，
  // 否则会被 mongoose CastError/ValidationError 拒掉并抛 400（历史"结束面试 400"事故的真因之一）。
  // 关键：total_score 必须为有限数——若 scoredRounds 为空（全是兜底分或被排除的脏数据），
  // dimensionAverages 会全为 0，weightedSum=0，总分=0 是合法值（说明"无评分可用"，
  // 此时 scoring_degraded=true，前端展示为「—」而不是 0 分）。
  // 但如果计算链上出现 NaN/undefined（譬如有人未来误改了维度名），必须显式兜底为 0，
  // 而不能让 mongoose 报"score: Cast to Number failed for value NaN"。
  const safeTotalScore = Number.isFinite(total_score)
    ? Math.min(100, Math.max(0, Math.round(total_score)))
    : 0
  const safeDimensionScores = {}
  DIMENSIONS.forEach(dim => {
    const s = dimension_scores[dim]
    const dimScore = Number.isFinite(s?.score) ? Math.min(10, Math.max(0, Math.round(s.score))) : 0
    safeDimensionScores[dim] = { score: dimScore, comment: typeof s?.comment === 'string' ? s.comment : '' }
  })
  const safeGrade = ['S', 'A', 'B', 'C', 'D'].includes(grade) ? grade : 'D'

  /* 2026-11-25「结束面试 400」二次复发修复。
   *
   * 真机现象：答完最后一题点「结束面试」，POST /interviews/:id/complete 直接 400，
   * 报告永远拿不到，前端只弹一句「参数验证失败」（errorHandler 把 ValidationError
   * 映射成 400 + err.errors，而弹层只取了 status）。
   *
   * 根因：round_comments 是这份报告里**唯一没有做兜底**的落库字段。
   * schema 里 round_number 是 required，而 AI 的 JSON 输出不可控 ——
   * 漏 round_number、写成 "第1轮"、返回对象而不是数组，都会让
   * ScoreReport.create 抛 ValidationError。一条脏点评毁掉整份报告：
   * 分数明明都算完了，用户却被告知"参数验证失败"。
   *
   * 口径：缺轮次号/非对象的点评**直接丢弃**（宁可报告里少一条点评，
   * 也不能整份报告生成失败）；question/comment 类型不对的降级为空串。 */
  const safeRoundComments = (Array.isArray(aiReport.round_comments) ? aiReport.round_comments : [])
    .map((rc) => {
      if (!rc || typeof rc !== 'object') return null
      const n = Number(rc.round_number)
      if (!Number.isFinite(n)) {
        logger.warn(
          `点评缺有效轮次号，已丢弃: interview=${interview_id}, raw=${JSON.stringify(rc).slice(0, 120)}`
        )
        return null
      }
      return {
        round_number: n,
        question: typeof rc.question === 'string' ? rc.question : '',
        comment: typeof rc.comment === 'string' ? rc.comment : ''
      }
    })
    .filter(Boolean)

  /* 三组字符串数组再收一道：上游 toArray 只保证"元素是 string"，
   * 但空串/纯空白仍会被内容安全批量检测吞进 NEUTRAL_TEXT 之外的分支，
   * 这里统一 trim + 去空，避免落库出现空点评条目。 */
  const safeStringList = (v) =>
    (Array.isArray(v) ? v : [])
      .filter((x) => typeof x === 'string' && x.trim())
      .map((x) => x.trim())

  let report
  try {
    report = await ScoreReport.create({
      interview_id,
      user_id,
      total_score: safeTotalScore,
      grade: safeGrade,
      dimension_scores: safeDimensionScores,
      strengths: safeStringList(safeStrengths),
      weaknesses: safeStringList(safeWeaknesses),
      suggestions: safeStringList(safeSuggestions),
      round_comments: safeRoundComments,
      next_recommendation: safeNextRecommendation,
      scoring_degraded: scoringDegraded,
      unscored_rounds: unscoredRoundsTotal
    })
  } catch (err) {
    if (err && err.code === 11000) {
      logger.warn(`报告并发生成冲突（E11000），返回已有报告: interview=${interview_id}`)
      report = await ScoreReport.findOne({ interview_id })
      if (!report) throw err
    } else if (err && (err.name === 'CastError' || err.name === 'ValidationError')) {
      // 修复 P1-2：兜底"落库校验失败"——理论上不会走到这里（已前置 safeTotalScore 校验），
      // 但兜底再读一次 DB 上的报告，若不存在则放弃并清面试状态，避免"结束面试 400"事故复发
      logger.error(`报告落库校验失败，已降级为返回旧报告: interview=${interview_id}, ${err.message}`)
      report = await ScoreReport.findOne({ interview_id })
      if (report) return report
      // 实在没有：抛 BadRequestError 而非原始 mongoose 错误，让前端拿到友好提示
      const e = new Error('报告数据异常，请重新结束面试')
      e.statusCode = 400
      throw e
    } else {
      throw err
    }
  }

  // 回写面试总分，供列表/统计使用
  try {
    await Interview.findByIdAndUpdate(interview_id, { total_score, grade })
  } catch (e) {
    logger.warn(`回写面试总分失败: ${e.message}`)
  }

  logger.info(`评分报告生成成功: interview=${interview_id}, score=${total_score}, grade=${grade}`)
  return report
}

/**
 * 获取报告
 */
exports.getReport = async (interview_id, user_id) => {
  // 归属校验：报告/面试必须属于该用户，防止越权读取他人报告（分享链接/ID 透传）
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) {
    throw new ForbiddenError('无权访问此报告')
  }

  let report = await ScoreReport.findOne({ interview_id })
  if (!report && interview.status === 'completed') {
    // 面试已结束但报告缺失（上次生成失败 / 历史遗留）：触发生成
    report = await exports.generateReport(interview_id, user_id)
  }
  // 面试进行中：不生成，避免用不完整对话产出「半成品报告」且之后永不重算。
  // 报告页本身有「报告还没准备好 → 重新加载」的恢复出口。
  return report
}

/**
 * 计算总分（本地算法，用于校验与统计复用）
 *
 * ⚠️ 筛选口径必须与 generateReport 里的 scoredRounds 完全一致：
 *   有评分 + 非兜底 + （非自我介绍 或 有追问作答）
 * 任何一处漏掉，「用本地算法复核报告」都会算出与报告不同的数，
 * 而这种不一致极难发现 —— 没人会为一份看起来正常的报告去对账。
 */
exports.calculateTotalScore = (rounds) => {
  const scoredRounds = (rounds || []).filter(r =>
    r.round_score &&
    !r.score_fallback &&
    (r.question_type !== '自我介绍' || hasFollowUpAnswer(r))
  )
  if (scoredRounds.length === 0) return 0

  const averages = calcDimensionAverages(scoredRounds)
  const weightedSum = DIMENSIONS.reduce((sum, dim) => sum + averages[dim] * WEIGHTS[dim], 0)
  return Math.min(100, Math.max(0, Math.round(weightedSum)))
}

exports.resolveGrade = resolveGrade
exports.DIMENSIONS = DIMENSIONS
exports.WEIGHTS = WEIGHTS
