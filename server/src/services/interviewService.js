const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const ScoreReport = require('../models/ScoreReport')
const Position = require('../models/Position')
const PositionQuestion = require('../models/PositionQuestion')
const aiService = require('./aiService')
const scoreService = require('./scoreService')
const ttsService = require('./ttsService')
const config = require('../config')
// 语音通道按请求解析：自带 Key 的用户（BYOK）即便服务端没配百炼 Key，
// 也必须照常预合成，否则每道题用户都要干等一段合成时间（预合成等于白做）。
const { resolveVoiceChannel } = require('../utils/voiceChannel')
const logger = require('../utils/logger')
const contentSecurity = require('../utils/contentSecurity')
const { withLock } = require('../utils/distributedLock')
const { NotFoundError, ForbiddenError, BadRequestError } = require('../utils/errors')

/* ===== 题型归一（导出供回归探针直调）=====
 * InterviewRound.question_type 是 schema 硬枚举，而 AI 返回的 question_type 不受我们控制：
 * 首轮落库走 InterviewRound.create()（带 schema 校验）—— AI 一旦返回枚举外的值
 * （如「开场白」），整个 POST /interviews 会 ValidationError 失败（实测复现）。
 * 后续轮次走 updateOne 虽不校验，但脏题型会流入报告/统计口径，同样要归一。
 * 统一按模型枚举归到 fallback（首题→「自我介绍」，后续→「专业知识」）。 */
const ROUND_TYPE_ENUM = InterviewRound.schema.path('question_type').enumValues
const normalizeQuestionType = (type, fallback = '专业知识') =>
  (type && ROUND_TYPE_ENUM.includes(type) ? type : fallback)
exports.normalizeQuestionType = normalizeQuestionType

/**
 * 从岗位题库抽一道题作为 AI 出题参考。
 *
 * 为什么需要它：正式面试原本完全由 AI 即兴出题，题库（每岗位 20+ 道
 * 由人工审校的高频题）只在「快速练习」里用。后果是出题质量全看模型
 * 当次发挥——重复出题、偏离岗位、难度漂移都发生过。这里把题库当作
 * AI 的「出题参考样本」注入上下文：AI 仍负责组织开场白和措辞，但
 * 问题的考察点由题库锚定，质量稳定可预期。
 *
 * @param {string} position_id    岗位 id（可能为空：自定义岗位）
 * @param {string} position_name  岗位名（日志兜底用）
 * @param {Array}  usedQuestions  本场已用过的题目（去重，避免重复问同一道）
 * @param {string} excludeType    要排除的题型（如本轮已是专业知识，下一题换类型）
 * @param {string} difficulty     用户所选难度（easy/medium/hard），按难度筛题
 * @returns {Object|null} { question, question_type, difficulty } 或 null（题库为空/无可用题）
 */
const pickQuestionFromBank = async (position_id, position_name, usedQuestions = [], excludeType = '', difficulty = '') => {
  if (!position_id) return null
  try {
    const pool = await PositionQuestion.find({ position_id })
      .select('question question_type difficulty')
      .lean()
    if (!pool || pool.length === 0) return null

    // 1) 去重：本场已问过的题不再问（题库题面与 AI 转述后可能不完全相同，
    //    这里按题面前 24 字做粗匹配，足以挡住「同一道题反复问」）
    const usedPrefix = new Set((usedQuestions || []).map(q => String(q || '').slice(0, 24)))
    let fresh = pool.filter(q => !usedPrefix.has(String(q.question || '').slice(0, 24)))

    // 2) 难度匹配：用户选了难度，抽到的参考题就必须是这个难度，
    //    否则「简单」也能抽到 hard 题，AI 照着出就成了难题——难度选择形同虚设。
    //    逐级放宽：先要求难度完全一致，无题可出时才退回全量池。
    if (difficulty) {
      const matched = fresh.filter(q => q.difficulty === difficulty)
      if (matched.length > 0) fresh = matched
      else {
        // 该岗位在这个难度上确实没题（如「计算机科学与技术」hard 题为 0）：
        // 不硬凑，记一条日志让这种题库缺口可见，再退回不筛难度的池子
        const fallbackPool = pool.filter(q => q.difficulty === difficulty)
        if (fallbackPool.length === 0) {
          logger.info(`题库缺少 ${difficulty} 难度题目，本次跳过难度筛选: position=${position_name}`)
        }
        // 若连"已用过的题"里也没有该难度，fresh 保持去重后的结果
      }
    }

    // 3) 题型多样性：优先排除与当前轮同类型的题（避免连续多道专业知识）
    if (excludeType) {
      const diverse = fresh.filter(q => q.question_type !== excludeType)
      if (diverse.length > 0) fresh = diverse
    }

    // 4) 若去重后没有可用题（题库小、题目都用过），回退到全量池（可重复，好过无题可问）
    const source = fresh.length > 0 ? fresh : pool
    const picked = source[Math.floor(Math.random() * source.length)]
    return picked || null
  } catch (e) {
    logger.warn(`岗位题库取题失败（不影响面试流程）: position=${position_name}, ${e.message}`)
    return null
  }
}

/**
 * 创建面试会话
 */
exports.createInterview = async (params) => {
  const {
    user_id, position_id, position_name, interview_type, difficulty,
    total_rounds, answer_mode, timer_enabled, custom_questions, tts_voice
  } = params

  // 获取岗位信息（面试官人设）
  let interviewer_persona = ''
  if (position_id) {
    const position = await Position.findById(position_id)
    if (position) interviewer_persona = position.interviewer_persona || ''
  }

  // 自定义题目内容安全检测（文档 §7.7）
  let cleanCustomQuestions = []
  if (Array.isArray(custom_questions) && custom_questions.length > 0) {
    cleanCustomQuestions = custom_questions
      .map(q => (typeof q === 'string' ? q : q?.question || ''))
      .map(q => q.trim().slice(0, 500)) // 单题限长 500 字：超长文本会被分片检测放大成对微信接口的顺序轰炸
      .filter(Boolean)
      .slice(0, 20)
    for (const q of cleanCustomQuestions) {
      await contentSecurity.checkText(q, { scene: 'custom_question' })
    }
  }

  // 创建面试记录
  // tts_voice / custom_questions 随面试落库（B5 修复）：此前只存在 Redis 会话里，
  // Redis 丢失后从 DB 重建的会话会丢音色（预合成缓存必 miss）、丢剩余自定义题。
  const interview = await Interview.create({
    user_id,
    position_id,
    position_name,
    interview_type,
    difficulty,
    total_rounds,
    answer_mode,
    timer_enabled,
    interviewer_persona,
    tts_voice: tts_voice || '',
    custom_questions: cleanCustomQuestions,
    status: 'in_progress'
  })

  // 生成第一题
  // 首题通常固定为「自我介绍」，但人设/难度/开场白仍由 AI 组织。
  // 若题库里有更贴合岗位的开场题（如升学类的「为什么报考本专业」），
  // 作为参考样本传给 AI，AI 可选择采用或改写——出题方向由题库锚定。
  const firstSample = await pickQuestionFromBank(position_id, position_name, [], '', difficulty)
  let firstQuestion
  try {
    firstQuestion = await aiService.generateFirstQuestion({
      position_name,
      interview_type,
      difficulty,
      total_rounds,
      interviewer_persona,
      question_sample: firstSample ? firstSample.question : ''
    })
  } catch (err) {
    /* 首题生成失败（BYOK 用户自己的模型调用失败会明确抛错，见 aiService.callChat）：
       此时 Interview 记录已经落库 —— 不清理就会留下一条没有题目的空面试
       （历史列表里出现、还占掉当天的场次统计）。删掉它再把原始错误抛给调用方；
       免费额度由 controller 统一退还（BYOK 本来就没扣）。 */
    try {
      await Interview.deleteOne({ _id: interview._id })
      await aiService.sessionManager.deleteSession(interview._id)
    } catch (cleanErr) {
      logger.warn(`首题失败后清理空面试记录失败（不影响错误上报）: interview=${interview._id}, ${cleanErr.message}`)
    }
    throw err
  }

  // 首题 TTS 预合成：create 返回后客户端还要走跳转+渲染（~2s），尽量让语音先就绪
  /* AI 输出内容安全（v31 补漏，2026-10-11）：
     首题文案由大模型生成、会**入库并直接展示给用户**，此前没有经过任何安全过滤 ——
     而 processAnswer 的 AI 输出（下方 :323）是一直有 checkAIOutput 的，
     说明这里是漏网的一路，不是"有意不做"。
     为什么必须补：本产品定位是"学习辅助工具"，用户自定义岗位名会拼进 prompt，
     模型有可能顺着用户措辞产出"保过""押题""包上岸"这类**违规承诺表述**——
     那正是审核驳回的高频理由（《常见拒绝情形》教育类夸大承诺）。
     策略：不阻断创建（首题已在 prompt 层锚定题库样本，出问题概率低），
     命中就换成中性的兜底开场题，保证用户不会看到违规文案。 */
  if (firstQuestion.content) {
    const firstSafe = await contentSecurity.checkAIOutput(firstQuestion.content)
    if (!firstSafe) {
      logger.warn(`首题 AI 输出命中内容风险，已替换为兜底开场题: position=${position_name}`)
      firstQuestion.content = '请用两三分钟做一下自我介绍，重点讲讲和这个岗位相关的经历。'
      firstQuestion.question_type = '自我介绍'
    }
  }

  if (resolveVoiceChannel().apiKey && firstQuestion.content) {
    ttsService.prefetch(firstQuestion.content, tts_voice)
  }

  // 保存第一轮
  // 首题题型钳制（B3 修复）：AI 可能返回枚举外题型，create() 带 schema 校验会
  // 让整个创建请求失败 —— 统一归一后再落库。
  firstQuestion.question_type = normalizeQuestionType(firstQuestion.question_type, '自我介绍')
  await InterviewRound.create({
    interview_id: interview._id,
    round_number: 1,
    question: firstQuestion.content,
    question_type: firstQuestion.question_type
  })

  // 保存会话到Redis（含自定义题目队列，供后续轮次优先使用）
  await aiService.sessionManager.saveSession(interview._id, {
    interview_id: interview._id,
    user_id,
    tts_voice,
    position_id: position_id || null,  // 题库选题用：后续轮次据它抽题
    current_round: 1,
    rounds: [{ question: firstQuestion.content, question_type: firstQuestion.question_type }],
    // 已问过的题（题面前缀去重用），首题计入
    used_questions: [firstQuestion.content],
    asked_types: [firstQuestion.question_type],
    custom_questions: cleanCustomQuestions,
    history_summary: ''
  })

  return {
    interview_id: interview._id,
    status: interview.status,
    first_question: firstQuestion.content
  }
}

/**
 * 作答前置校验（必须在控制器写 SSE 响应头【之前】调用）
 *
 * 为什么单独抽出来：SSE 一旦 flushHeaders()，HTTP 状态行就定死为 200，之后再抛
 * 404/403/400 也改不回来了 —— 越权访问会被记成「HTTP 200 成功」，网关/WAF/监控
 * 全部无法区分。把「面试存在 / 归属 / 状态」这三项校验前移，错误就能以正确的
 * 状态码返回（JSON），只有真正开始推流之后才用 SSE 的 error 事件。
 *
 * @returns {Promise<Object>} 校验通过的 interview 文档（调用方可复用，避免重复查询）
 */
exports.assertCanAnswer = async (interview_id, user_id, answer = '') => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问此面试')
  if (interview.status === 'completed') throw new BadRequestError('该面试已结束，无法继续作答')
  /* 用户输入的内容安全检测前移到这里（controller 在 SSE flushHeaders 之前调用）：
     它最坏要 3s 云端超时、慢路径逐条可达数十秒，放在 processAnswer 的
     分布式锁内会白白占锁、放大「锁 TTL 不够」的窗口。前移后：
       · 违规内容在 200 状态行写死之前就能以正确的 4xx 返回；
       · 不占锁，锁内只剩「读 session → 调 AI → 写库」真正需要串行的部分。
     _processAnswer 内不再重复检测（contentSecurity 不缓存检测结果，
     重复调用等于每次作答多发一次云端往返）。若将来新增绕过本方法的调用方，
     必须自行补上检测。 */
  if (answer) await contentSecurity.checkText(answer, { scene: 'user_answer' })
  return interview
}

/**
 * 处理用户回答
 *
 * 并发防重（P1 修复，2026-10-08）：同一轮的两个并发提交（连点发送 / 断线重发）
 * 会双双通过「轮次一致性」校验，因为 session.current_round 只在 next_question 分支
 * 推进、而 saveSession 在整个 AI 调用（最坏 120s）之后才发生。后果：
 *   ① 重复调用大模型 → 重复计费
 *   ② 追问走的是非幂等 `$push` + `$inc` → follow_ups 出现两条相同 sub_round
 *   ③ 两路都 push 同一轮进 session.rounds → 下标映射错位，之后取到错误的轮次
 * 这里用分布式锁把「读 session → 调 AI → 写库 → 存 session」整段串行化，
 * 与报告生成同一套机制（Redis 不可用时 withLock 自动降级放行，行为退化为原状）。
 * 锁按「面试 + 轮次」粒度：不同轮次/不同面试互不阻塞。
 *
 * @param {Object} params
 * @param {string} params.answer_role  'main'（主问题回答，默认）| 'follow_up'（追问回答）
 * @param {number} params.follow_up_index  answer_role='follow_up' 时的追问下标
 */
exports.processAnswer = async (params) => {
  const { interview_id, round_number } = params
  /* TTL 必须与「最坏执行时间」对齐，否则锁会在业务还没跑完时提前过期，
     第二个并发请求就能拿到锁同时写库（$push follow_ups + $inc 非幂等）。
     最坏链路实测推导：
       · callChat 主模型 60s + 备选模型 60s = 120s（AI_TIMEOUT_MS=60000）
       · 返回内容 JSON 解析失败时 parseAIJson 会 **再调一次 callChat** = 又 120s
       · 用户回答 + AI 输出两处内容安全（各含云端 3s 超时 + 逐条慢路径）
     合计可达 270s+。报告锁（scoreService）早已按此推到 300000，
     作答锁此前漏改仍停在 180000 —— 这里与报告锁取同一档并留裕量。 */
  return withLock(
    `lock:answer:${String(interview_id)}:${round_number}`,
    300000,
    () => _processAnswer(params),
    { conflictMessage: '上一条回答还在处理中，请稍候再试' }
  )
}

const _processAnswer = async (params) => {
  const {
    interview_id, user_id, round_number, answer, answer_mode, answer_duration,
    answer_role = 'main', follow_up_index = -1, onChunk, isAborted
  } = params
  // 客户端是否已断开（见 interviewController 的 res.on('close')）：
  // 断开后仍需把答案与评分落库（用户可能只是网络抖动，重连后要能看到进度），
  // 但**不再做 TTS 预合成等纯为「立刻送达」服务的昂贵副作用**。
  const aborted = () => (typeof isAborted === 'function' ? isAborted() : false)

  // 获取面试信息
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问此面试')
  if (interview.status === 'completed') throw new BadRequestError('该面试已结束，无法继续作答')

  /* 用户回答的内容安全检测【已前移到 assertCanAnswer】（文档 §7.7）。
     controller 在 SSE flushHeaders 之前必调 assertCanAnswer，那里已完成检测：
       · 违规内容能以正确的 4xx 返回（而不是 200 状态下的 SSE error 事件）；
       · 云端检测最坏 3s 超时、慢路径可达数十秒，不再占用本分布式锁，
         消除它放大「锁 TTL 不足」窗口的问题。
     ⚠️ 不要在这里重复调用：contentSecurity 只缓存微信 access_token，
        不缓存检测结果，重复检测等于每次作答多发一次云端往返（净亏损）。
        本函数 _processAnswer 只由 exports.processAnswer 调用，而后者只由
        interviewController.submitAnswer 调用，该路径必经 assertCanAnswer。 */

  // 获取会话
  let session = await aiService.sessionManager.getSession(interview_id)
  if (!session) {
    // 从数据库恢复会话
    const rounds = await InterviewRound.find({ interview_id }).sort({ round_number: 1 })
    // 恢复路径同样重建已问题目/题型，保证题库去重与题型轮换在会话丢失后仍生效
    const rebuiltUsedQuestions = rounds
      .map(r => [r.question, ...(r.follow_ups || []).map(f => f.question)].filter(Boolean))
      .flat()
    session = {
      interview_id,
      user_id,
      position_id: interview.position_id || null,
      current_round: rounds.length,
      rounds: rounds.map(r => ({
        question: r.question,
        question_type: r.question_type,
        user_answer: r.user_answer,
        follow_up_count: r.follow_up_count || 0,
        follow_ups: r.follow_ups || []
      })),
      used_questions: rebuiltUsedQuestions,
      asked_types: [...new Set(rounds.map(r => r.question_type).filter(Boolean))],
      /* 修复（实测复现）：重建会话此前把 tts_voice / custom_questions 硬编码为空 ——
         用户选的音色丢失（预合成缓存必 miss）、剩余自定义题被静默丢弃。
         两者现已随 Interview 落库：音色直接恢复；
         自定义题按「已问过的题面」扣除后继续使用
         （shift 消费过的题会作为某轮 question 出现在 rebuiltUsedQuestions 里）。 */
      tts_voice: interview.tts_voice || '',
      custom_questions: (Array.isArray(interview.custom_questions) ? interview.custom_questions : [])
        .filter(q => !rebuiltUsedQuestions.includes(q)),
      history_summary: ''
    }
  }

  const currentRoundData = session.rounds[round_number - 1]
  if (!currentRoundData) throw new BadRequestError('轮次不存在')
  // 轮次一致性校验：只接受「当前轮次」的作答，杜绝跳轮/乱序提交覆盖数据。
  // 追问属于同一轮（round_number 不变），此判断天然兼容。
  if (Number(round_number) !== Number(session.current_round)) {
    throw new BadRequestError('轮次不匹配，请刷新后重试')
  }

  // 追问回答：确定本轮要接到的追问问题（AI 上下文用追问本身，而非主问题）
  let answerQuestion = currentRoundData.question
  let answerQuestionType = currentRoundData.question_type
  if (answer_role === 'follow_up') {
    let fu = Array.isArray(currentRoundData.follow_ups)
      ? currentRoundData.follow_ups[follow_up_index]
      : null
    // 兜底：会话（Redis）可能是旧快照、或进程重启后从 DB 重建时漏了本轮追问，
    // 直接查 DB 的最新 follow_ups，避免「追问不存在」误杀正常作答
    if (!fu) {
      const dbRound = await InterviewRound.findOne({ interview_id, round_number })
      const dbFu = dbRound?.follow_ups?.[follow_up_index]
      if (dbFu) {
        fu = dbFu
        if (!Array.isArray(currentRoundData.follow_ups)) currentRoundData.follow_ups = []
        currentRoundData.follow_ups[follow_up_index] = dbFu
      }
    }
    if (!fu) throw new BadRequestError('追问不存在，请刷新后重试')
    answerQuestion = fu.question
    answerQuestionType = '追问'
  }

  // 生成下一题时从岗位题库抽一道作参考：AI 仍组织措辞，但考察点由题库锚定，
  // 避免即兴出题的重复/偏题/难度漂移。已问过的题会被去重，且必须匹配用户所选难度。
  const askedTypes = Array.isArray(session.asked_types) ? session.asked_types : []
  const usedQuestions = Array.isArray(session.used_questions) ? session.used_questions : []
  // 排除当前题的类型，让相邻轮次题型有变化（专业知识/项目经历/情景题/HR问题 轮换）
  const nextSample = await pickQuestionFromBank(
    session.position_id || interview.position_id,
    interview.position_name,
    usedQuestions,
    answerQuestionType,
    interview.difficulty
  )

  // 调用AI处理回答（传入历史题型与题库样本，约束出题方向）
  const aiResult = await aiService.processAnswer({
    interview_id,
    current_round: round_number,
    total_rounds: interview.total_rounds,
    position_name: interview.position_name,
    interview_type: interview.interview_type,
    difficulty: interview.difficulty,
    interviewer_persona: interview.interviewer_persona,
    question: answerQuestion,
    question_type: answerQuestionType,
    user_answer: answer,
    answer_duration,
    follow_up_count: currentRoundData.follow_up_count || 0,
    history_summary: session.history_summary,
    asked_types: askedTypes,
    question_sample: nextSample ? nextSample.question : ''
  })

  // AI 输出内容安全检测：命中风险则替换为安全文案（不中断面试）
  const aiOutputSafe = await contentSecurity.checkAIOutput(aiResult.content)
  if (!aiOutputSafe) {
    logger.warn(`AI输出命中内容安全，已替换: interview=${interview_id}, round=${round_number}`)
    aiResult.content = '我们换一个问题：请谈谈你在过去经历中最有成就感的一件事，以及它带来的具体结果。'
    aiResult.feedback_type = round_number >= interview.total_rounds ? 'ending' : 'next_question'
    aiResult.should_follow_up = false
  }

  // 若配置了自定义题目，且本轮进入下一题，则优先使用自定义题目
  if (aiResult.feedback_type === 'next_question' && Array.isArray(session.custom_questions) && session.custom_questions.length > 0) {
    aiResult.content = session.custom_questions.shift()
    aiResult.question_type = '自定义'
  }

  // 更新答案：追问回答只写回 follow_ups[].user_answer，主回答才更新主字段与评分
  if (answer_role === 'follow_up') {
    const target = Array.isArray(currentRoundData.follow_ups) ? currentRoundData.follow_ups[follow_up_index] : null
    if (!target) throw new BadRequestError('追问不存在，请刷新后重试')
    target.user_answer = answer
    await InterviewRound.findOneAndUpdate(
      { interview_id, round_number },
      { $set: { [`follow_ups.${follow_up_index}.user_answer`]: answer } }
    )
  } else {
    // 更新当前轮次（主回答）
    // score_fallback：AI 失败时 aiResult 带 fallback 标记，其 round_score 是固定 6/10 占位分。
    // 必须把这一事实落库，否则报告会把这些占位分当成真实评价计入总分
    await InterviewRound.findOneAndUpdate(
      { interview_id, round_number },
      {
        user_answer: answer,
        answer_duration_seconds: answer_duration,
        ai_feedback: aiResult.content,
        round_score: aiResult.round_score,
        round_comment: aiResult.round_comment,
        score_fallback: !!aiResult.fallback
      }
    )
    currentRoundData.user_answer = answer
  }

  /* ===== R 修复（结束面试竞态）：推进流程前复查最新状态 =====
     AI 调用耗时数秒~60s，期间用户可能已在另一请求里「结束面试」——
     completeInterview 会用【不含本轮作答】的对话生成报告并标记 completed。
     若这里照旧推进，会出现：悬空的下一轮（详情页多一个未作答轮次）、
     已 completed 的面试再次触发报告生成、为已离开的用户白烧 TTS 预合成。
     上面的写块已把本轮作答落库（数据保留），此处复查：已结束就到此为止，
     不再推进轮次 / 不再推送 / 不再 TTS / 不再触发报告。 */
  const freshInterview = await Interview.findById(interview_id).select('status').lean()
  if (freshInterview && freshInterview.status === 'completed') {
    logger.warn(`面试已结束，进行中的回答仅落库、不再推进流程: interview=${interview_id}, round=${round_number}`)
    return aiResult
  }

  // 流式推送结果（触发前端状态机）。
  // 注意带上 question_type：前端按此展示题目类型标签并写报告，缺少会全部落入「专业知识」
  if (onChunk) {
    onChunk({ type: aiResult.feedback_type, content: aiResult.content, round_number, question_type: aiResult.question_type || null })
  }

  // TTS 预合成：新问题/追问文本一经确定立刻启动语音合成（fire-and-forget）。
  // 此刻文字还在 SSE 流式传往手机，等客户端渲染完文字，音频往往已就绪
  // → 播报与文字几乎同步（分句并行合成 ≈4.5s，被 AI 生成耗时完全覆盖）。
  // 失败静默：预合成仅是加速，任何异常不得影响面试主流程。
  // ⚠️ 客户端已断开时跳过：预合成的唯一目的是「让用户马上听到」，
  //    人已经不在了，再合成 ≤8 段纯属白烧配额（线上 TTS 429 的主要来源之一）。
  if (aborted()) {
    logger.info(`客户端已断开，跳过 TTS 预合成: interview=${interview_id}, round=${round_number}`)
  } else if (resolveVoiceChannel().apiKey && aiResult.content && (aiResult.feedback_type === 'follow_up' || aiResult.feedback_type === 'next_question')) {
    ttsService.prefetch(aiResult.content, session.tts_voice)
  }

  // 根据反馈类型处理（追问/主回答统一走这里）
  if (aiResult.feedback_type === 'follow_up') {
    // 追问：添加到当前轮次的追问列表（AI 内部已做每轮最多 2 次追问的钳制）
    currentRoundData.follow_up_count = (currentRoundData.follow_up_count || 0) + 1
    currentRoundData.follow_ups = currentRoundData.follow_ups || []
    // 修复 P1-1：每条追问带稳定 sub_round（如 "2.1" "2.2"），用于 session 重建后正确定位追问归属
    const subRound = `${round_number}.${currentRoundData.follow_up_count}`
    currentRoundData.follow_ups.push({ sub_round: subRound, question: aiResult.content, user_answer: '' })

    await InterviewRound.findOneAndUpdate(
      { interview_id, round_number },
      {
        $push: { follow_ups: { sub_round: subRound, question: aiResult.content, user_answer: '' } },
        $inc: { follow_up_count: 1 }
      }
    )
  } else if (aiResult.feedback_type === 'next_question') {
    // 轮次上限保护（文档 §7.2 状态机）：达到设定总轮次后，无论 AI 输出什么，都强制进入结束流程。
    // 防止大模型异常输出（反复返回 next_question）导致轮次无限扩展。
    if (round_number >= interview.total_rounds) {
      logger.warn(`轮次已达上限，强制结束: interview=${interview_id}, round=${round_number}/${interview.total_rounds}`)
      aiResult.feedback_type = 'ending'
      aiResult.content = aiResult.content || '好的，今天的面试到此结束。感谢你的回答，请稍候查看你的面试报告。'
      /* 报告生成失败时【不能】把状态留在 in_progress：
         scoreService.getReport 只在 status === 'completed' 时才补生成，
         而此时前端已经跳到报告页（没有「结束面试」按钮），36s 轮询会
         全部落空 → 用户拿到一个永远等不到报告的错误页。
         改为：失败也标记 completed（对话确实已完整结束），把补生成交给
         用户真正查报告那一刻，由 getReport 的「已结束但报告缺失」分支触发。 */
      scoreService.generateReport(interview_id, user_id)
        .then(() => Interview.findByIdAndUpdate(interview_id, {
          status: 'completed',
          completed_rounds: round_number,
          completed_at: new Date(),
          duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
        }))
        .catch(err => {
          logger.error(`强制结束时报告生成失败，标记 completed 由查询时补生成: interview=${interview_id}, ${err.message}`)
          return Interview.findByIdAndUpdate(interview_id, {
            status: 'completed',
            completed_rounds: round_number,
            completed_at: new Date(),
            duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
          })
        })
    } else {
      // 下一题：创建新一轮
      const nextRound = round_number + 1
      session.current_round = nextRound
      session.rounds.push({
        question: aiResult.content,
        question_type: aiResult.question_type,
        follow_up_count: 0,
        follow_ups: []
      })

      // 并发防重：双提交（连点/断线重发）可能同时对同一轮次 create 撞唯一索引 E11000。
      // 用 upsert + $setOnInsert 保证轮次只创建一次，先到的写入生效，后续请求静默复用。
      // 题型同样过枚举钳制（B3 修复）：updateOne 虽不校验，脏题型会流入报告/统计口径。
      await InterviewRound.updateOne(
        { interview_id, round_number: nextRound },
        {
          $setOnInsert: {
            question: aiResult.content,
            question_type: normalizeQuestionType(aiResult.question_type)
          }
        },
        { upsert: true }
      )

      await Interview.findByIdAndUpdate(interview_id, { completed_rounds: round_number })
    }
  } else if (aiResult.feedback_type === 'ending') {
    /* 结束面试：异步生成报告，报告成功后再标记 completed。
       ⚠️ 失败时同样必须标记 completed（原因见上方「强制结束」分支）：
       getReport 只对 status=completed 的面试补生成，而前端此时已跳到报告页，
       没有「重新结束」入口；留在 in_progress 会让 36s 轮询全部落空。
       标记 completed 后，补生成会在用户查报告那一刻由 getReport 触发。 */
    scoreService.generateReport(interview_id, user_id)
      .then(() => Interview.findByIdAndUpdate(interview_id, {
        status: 'completed',
        completed_rounds: round_number,
        completed_at: new Date(),
        duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
      }))
      .catch(err => {
        logger.error(`结束流程报告生成失败，标记 completed 由查询时补生成: interview=${interview_id}, ${err.message}`)
        return Interview.findByIdAndUpdate(interview_id, {
          status: 'completed',
          completed_rounds: round_number,
          completed_at: new Date(),
          duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
        })
      })
  }

  /* 更新历史摘要（保留最近 3 轮问答，用于压缩 token）。
     ⚠️ 必须把 follow_ups 的答案也拼进来：追问回答走的是另一条写库路径
     （只写 follow_ups[].user_answer，不写 r.user_answer），若这里只读
     r.user_answer，摘要里每个追问轮都会显示「A:(未回答)」——
     模型据此误判用户没作答，重复追问同一件事、上下文质量明显下降。 */
  const recentRounds = session.rounds.slice(-3)
  const renderRound = (r) => {
    const main = `Q:${r.question}\nA:${r.user_answer || '(未回答)'}`
    const fus = (Array.isArray(r.follow_ups) ? r.follow_ups : [])
      .filter(f => f && f.question)
      .map(f => `追问Q:${f.question}\n追问A:${f.user_answer || '(未回答)'}`)
    return fus.length ? `${main}\n${fus.join('\n')}` : main
  }
  session.history_summary = recentRounds.map(renderRound).join('\n---\n')

  // 登记本场已问过的题与题型：供下一轮选题去重与题型轮换。
  // 追问也计入（避免下一题与追问考察点撞车）
  if (aiResult.feedback_type !== 'ending' && aiResult.content) {
    session.used_questions = Array.isArray(session.used_questions) ? session.used_questions : []
    session.asked_types = Array.isArray(session.asked_types) ? session.asked_types : []
    if (!session.used_questions.includes(aiResult.content)) session.used_questions.push(aiResult.content)
    const qType = aiResult.question_type
    if (qType && !session.asked_types.includes(qType)) session.asked_types.push(qType)
  }

  // 保存会话
  await aiService.sessionManager.saveSession(interview_id, session)

  return aiResult
}

/**
 * 结束面试（用户主动结束）
 */
exports.completeInterview = async (interview_id, user_id) => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问')

  // 核心顺序：先成功生成报告，再标记 completed。
  // 报告生成失败时保持 in_progress，用户可重新点击结束重试，
  // 避免「状态已结束但报告永远缺失」的悬挂态（旧实现在改状态后才生成报告）。
  if (interview.status === 'in_progress') {
    const report = await scoreService.generateReport(interview_id, user_id)
    /* 2026-11-25：duration_seconds 不能假设 started_at 一定有值。
     * schema 里它是 `default: Date.now`，但历史数据（以及早期手工导入的记录）
     * 可能是 null —— `interview.started_at.getTime()` 直接抛
     * TypeError: Cannot read properties of null，errorHandler 兜成 500
     * 「服务器内部错误」。用户的表现是「报告已经生成了，却提示服务器内部错误」。
     * 报告生成是这一步最贵、最不可重试的动作，绝不能因为它后面这行统计字段而失败。 */
    const startedAtMs = interview.started_at ? new Date(interview.started_at).getTime() : NaN
    const hasStartedAt = Number.isFinite(startedAtMs)
    if (!hasStartedAt) {
      logger.warn(`面试缺 started_at，时长记为 0: interview=${interview_id}`)
    }
    const durationSeconds = hasStartedAt
      ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
      : 0
    await Interview.findByIdAndUpdate(interview_id, {
      status: 'completed',
      completed_at: new Date(),
      duration_seconds: durationSeconds
    })
    await aiService.sessionManager.deleteSession(interview_id)
    return { interview_id, report_id: report._id, status: 'completed' }
  }

  // 已结束但报告缺失（历史遗留/上次生成失败）：补一次生成
  const report = await scoreService.generateReport(interview_id, user_id)
  await aiService.sessionManager.deleteSession(interview_id)
  return { interview_id, report_id: report._id, status: 'completed' }
}

/**
 * 获取面试列表
 */
exports.getInterviewList = async (user_id, page, page_size) => {
  // 钳制分页参数：防止异常入参（page=0 负偏移、page_size 过大拖垮查询）
  const safePage = Math.max(1, Number(page) || 1)
  const safeSize = Math.min(50, Math.max(1, Number(page_size) || 20))
  const skip = (safePage - 1) * safeSize
  const [list, total] = await Promise.all([
    Interview.find({ user_id })
      .sort({ started_at: -1 })
      .skip(skip)
      .limit(safeSize)
      .select('_id position_name interview_type difficulty total_rounds completed_rounds status started_at duration_seconds total_score grade'),
    Interview.countDocuments({ user_id })
  ])
  return { list, total, page: safePage, page_size: safeSize }
}

/**
 * 获取面试详情（含所有轮次）
 */
exports.getInterviewDetail = async (interview_id, user_id) => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问')

  const rounds = await InterviewRound.find({ interview_id }).sort({ round_number: 1 })
  const report = await ScoreReport.findOne({ interview_id })
  return { ...interview.toObject(), rounds, report: report || null }
}

/**
 * 删除面试记录（含轮次与报告，满足数据可删除要求）
 */
exports.deleteInterview = async (interview_id, user_id) => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问')

  await Promise.all([
    InterviewRound.deleteMany({ interview_id }),
    ScoreReport.deleteOne({ interview_id }),
    Interview.deleteOne({ _id: interview_id })
  ])
  // Redis 会话清理失败不应让删除接口报错（DB 已删，仅残留缓存）
  await aiService.sessionManager.deleteSession(interview_id).catch(() => {})
  return { interview_id, deleted: true }
}
