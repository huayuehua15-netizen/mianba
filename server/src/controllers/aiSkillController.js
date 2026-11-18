/**
 * 微信 AI 生态原子接口（开发文档 §9）
 *
 * 4 个 Skill：
 *   POST /api/v1/ai-skill/start-interview   发起面试
 *   POST /api/v1/ai-skill/quick-practice    快速练习
 *   POST /api/v1/ai-skill/review-answer     点评回答
 *   GET  /api/v1/ai-skill/practice-stats    查询练习数据
 *
 * 统一返回格式：
 *   { action: 'navigate' | 'reply', page_path?, params?, reply }
 *
 * 身份解析：微信 AI 平台会透传 openid（body.openid / body.params.openid / header x-wx-openid）。
 * 解析不到时按「游客态」处理，仅返回跳转指令，让用户在小程序内完成登录后继续。
 */
const User = require('../models/User')
const Interview = require('../models/Interview')
const ScoreReport = require('../models/ScoreReport')
const Position = require('../models/Position')
const PositionQuestion = require('../models/PositionQuestion')
const interviewService = require('../services/interviewService')
const aiService = require('../services/aiService')
const contentSecurity = require('../utils/contentSecurity')
const dailyQuota = require('../utils/dailyQuota')
const logger = require('../utils/logger')
// 计分口径全站唯一来源（与统计页/勋章同源，避免「统计页 5.4 分、播报念 65 分」）
const {
  hasDimensionData, averageScore: averageScoreOf, dimensionScores: dimensionScoresOf
} = require('../utils/reportScoring')

const DIMENSION_LABELS = {
  expression_logic: '表达逻辑',
  professional_depth: '专业深度',
  adaptability: '应变能力',
  fluency: '流畅度',
  structure_completeness: '结构完整性'
}

/** 统一取参：兼容 body.params / body / query 三种传参形式 */
const pickParams = (req) => ({
  ...(req.query || {}),
  ...(req.body || {}),
  ...(req.body?.params || {})
})

/**
 * 解析调用方身份
 *
 * 安全说明：openid 必须来自微信 AI 平台透传（header x-wx-openid / body.openid）。
 * 生产部署时本组接口必须只暴露在微信 AI 平台校验过的网关上（云托管/API 网关），
 * 禁止把该路由裸露在公网直连，否则他人可伪造 openid 越权读取/代付 token。
 * 这里再加一道格式校验：微信 openid 为 28 位左右的字母数字组合，非该格式一律按游客处理。
 * @returns {Promise<{ user: Object|null, openid: string }>}
 */
const WX_OPENID_RE = /^[a-zA-Z0-9_-]{16,64}$/

const resolveUser = async (req) => {
  const params = pickParams(req)
  const openid =
    req.headers['x-wx-openid'] ||
    params.openid ||
    params.user_openid ||
    ''

  if (!openid || !WX_OPENID_RE.test(openid)) return { user: null, openid: '' }

  // 已存在则复用，不存在则创建（微信AI入口首次触达即建档）
  let user = await User.findOne({ openid })
  if (!user) {
    // 昵称与 User 模型默认值保持一致（「同学」，见 User.js 的说明）。
    // 显式传值而非依赖 schema default —— 便于此处一眼看到实际写入的内容。
    user = await User.create({ openid, nickname: '同学' })
    logger.info(`AI Skill 新建用户: openid=${openid}`)
  }
  return { user, openid }
}

const difficultyLabel = (d) => ({ easy: '简单', medium: '中等', hard: '困难' }[d] || '中等')

/* S2 修复：外部入参一律「是字符串才收」——本组接口直接对接微信 AI 平台，
 * 此前对象/数组入参会被 .trim() 抛错（落到兜底文案）或被 String() 变成
 * '[object Object]' 拼进 prompt / 入库。统一在这里收敛。 */
const safeStr = (v, max = 50) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/**
 * Skill 1: 发起面试
 */
exports.startInterview = async (req, res) => {
  try {
    const params = pickParams(req)
    // 岗位名会拼进 AI prompt 并入库，必须与 interviewController.create 同等净化：
    // 截断限长防 prompt 污染、内容安全检测防违规文案。
    // 此前本入口直接调 createInterview，绕过了控制器层的这两道校验（另一条漏网入口）。
    // S2 修复：岗位名只收字符串（safeStr）。
    const position = safeStr(params.position || params.position_name, 50)
    // interview_type 有 schema enum 约束，非法值会让 Interview.create 抛 ValidationError。
    // difficulty 与 rounds 都已校验，这里原先漏了，等于把外部传入的任意字符串直接写库
    const INTERVIEW_TYPES = ['专升本', '考研复试', '校招', '社招', '自定义']
    const interview_type = INTERVIEW_TYPES.includes(params.interview_type) ? params.interview_type : '校招'
    const difficulty = ['easy', 'medium', 'hard'].includes(params.difficulty) ? params.difficulty : 'medium'
    const rounds = Math.min(15, Math.max(3, Number(params.rounds || params.total_rounds) || 8))

    if (!position) {
      return res.json({
        action: 'navigate',
        page_path: '/pages/interview-config/index',
        params: {},
        reply: '请告诉我你想面试的岗位，例如「帮我模拟一场 Java 开发的面试」。也可以点击卡片自己选择岗位。'
      })
    }

    await contentSecurity.checkText(position, { scene: 'position_name' })

    const { user } = await resolveUser(req)

    // 未拿到身份：只下发跳转指令，参数带上，进入小程序后自动创建
    if (!user) {
      return res.json({
        action: 'navigate',
        page_path: `/pages/interview-config/index?position_name=${encodeURIComponent(position)}&interview_type=${encodeURIComponent(interview_type)}&difficulty=${difficulty}&total_rounds=${rounds}`,
        params: { position_name: position, interview_type, difficulty, total_rounds: rounds },
        reply: `好的，已为你准备${position}的${difficultyLabel(difficulty)}难度模拟面试（${rounds}轮）。点击卡片进入小程序开始练习。`
      })
    }

    // 尝试匹配岗位库，拿到面试官人设
    /* S5 修复：AI Skill 入口此前完全绕过每日限额 —— 小程序端入口都在
       interviewController.create 里受 assertDailyQuota 约束，唯独这条
       「微信 AI 唤起开面」的路径直接调 createInterview，可被用来刷场次
       （每场都消耗首题 AI 调用 + TTS 预合成额度）。与小程序端同一把尺子；
       限额语义按本端点的 reply 格式返回（不是 HTTP 429）。 */
    try {
      await dailyQuota.assertDailyQuota(user._id)
    } catch (e) {
      if (e.code === 'DAILY_LIMIT_REACHED' || e.code === 'QUOTA_CHECK_UNAVAILABLE') {
        return res.json({
          action: 'reply',
          reply: e.code === 'DAILY_LIMIT_REACHED'
            ? `今天的 ${e.quota?.limit || 10} 场免费模拟面试已用完，明天 0 点自动恢复。可以先在小程序里用「快速练习」练单题，不占用面试场次。`
            : '服务繁忙，暂时无法开始新的面试，请稍后再试。'
        })
      }
      throw e
    }

    const matched = await Position.findOne({ name: position, is_active: true })

    const result = await interviewService.createInterview({
      user_id: user._id,
      position_id: matched?._id,
      position_name: position,
      interview_type,
      difficulty,
      total_rounds: rounds,
      answer_mode: 'text',
      timer_enabled: false
    })

    res.json({
      action: 'navigate',
      page_path: `/pages/interview/index?id=${result.interview_id}`,
      params: {
        interview_id: String(result.interview_id),
        first_question: result.first_question
      },
      reply: `好的，已为你创建${position}的模拟面试，共${rounds}轮，${difficultyLabel(difficulty)}难度。第一个问题是：${result.first_question}`
    })
  } catch (err) {
    logger.error(`AI Skill startInterview失败: ${err.message}`)
    res.json({ action: 'reply', reply: '创建面试失败，请稍后重试。' })
  }
}

/**
 * Skill 2: 快速练习（真实出题）
 */
exports.quickPractice = async (req, res) => {
  try {
    const params = pickParams(req)
    // 与 startInterview 一致：岗位名限长，避免超长文本进 prompt（S2 修复：只收字符串）
    const position = safeStr(params.position || params.position_name, 50)
    const topic = safeStr(params.topic || params.question_type, 30)
    const difficulty = ['easy', 'medium', 'hard'].includes(params.difficulty) ? params.difficulty : 'medium'

    let question = null
    let question_type = topic || '通用'

    // 优先命中题库（零 token 成本、稳定可控）
    if (position) {
      const matched = await Position.findOne({ name: position, is_active: true })
      if (matched) {
        const baseQuery = { position_id: matched._id }
        if (topic) baseQuery.question_type = topic
        // 难度必须参与查询：否则用户要「困难」也会抽到简单题，
        // 难度参数在题库路径上形同虚设（AI 生成路径才用它）
        let pool = await PositionQuestion.find({ ...baseQuery, difficulty }).select('question question_type')
        if (pool.length === 0) {
          // 逐级放宽：去掉难度 → 去掉题型，保证有题可出
          pool = await PositionQuestion.find(baseQuery).select('question question_type')
        }
        if (pool.length === 0) {
          pool = await PositionQuestion.find({ position_id: matched._id }).select('question question_type')
        }
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)]
          question = picked.question
          question_type = picked.question_type || question_type
        }
      }
    }

    // 题库无命中则由 AI 生成
    if (!question) {
      const generated = await aiService.generatePracticeQuestion({
        position_name: position,
        question_type: question_type,
        difficulty
      })
      question = generated.question
      question_type = generated.question_type || question_type
      /* ⚠️ 2026-10-12 补漏（审核前自检发现）：AI 现出的题会**直接拼进 reply 返回给用户**，
         必须与其它 AI 输出路径同等过滤。
         此前本文件只对**用户输入**做了 checkText（position/answer），AI 输出一路裸奔；
         而 position 来自用户输入并拼进 prompt，模型可能被诱导产出违规表述。
         照抄 practiceController 的兜底写法。 */
      const qSafe = await contentSecurity.checkAIOutput(question || '')
      if (!qSafe) {
        logger.warn('AI Skill 出题命中内容风险，已替换为兜底题目')
        question = `请介绍一个你在${position || '相关领域'}中最有成就感的项目，说明你的具体职责和最终成果。`
        question_type = question_type || '通用'
      }
    }

    res.json({
      action: 'navigate',
      page_path: `/pages/quick-practice/index?question=${encodeURIComponent(question)}&question_type=${encodeURIComponent(question_type)}&position_name=${encodeURIComponent(position)}`,
      params: {
        question,
        question_type,
        position_name: position
      },
      reply: `来练一道${position ? position + '的' : ''}${question_type}题：${question}\n\n你可以直接在这里说出答案，我来点评；也可以点击卡片进入小程序练习。`
    })
  } catch (err) {
    logger.error(`AI Skill quickPractice失败: ${err.message}`)
    res.json({ action: 'reply', reply: '生成题目失败，请稍后重试。' })
  }
}

/**
 * Skill 3: 点评回答
 */
exports.reviewAnswer = async (req, res) => {
  try {
    const params = pickParams(req)
    // S2 修复：question/answer/position 只收字符串；answer 截 5000 与作答接口同上限
    const question = safeStr(params.question, 500)
    const answer = safeStr(params.answer, 5000)
    const position = safeStr(params.position || params.position_name, 50)

    if (!question || !answer) {
      return res.json({
        action: 'reply',
        reply: '请把面试问题和你的回答一起发给我，我来帮你点评打分。'
      })
    }

    // 内容安全检测（不抛错，命中则直接拒绝点评）
    const secResult = await contentSecurity.checkText(answer, { scene: 'ai_skill_review', throwOnRisk: false })
    if (!secResult.pass) {
      return res.json({ action: 'reply', reply: '你的回答中包含不适宜的内容，请修改后再试。' })
    }

    const result = await aiService.quickReview(question, answer, position)

    /* ⚠️ 2026-10-12 补漏（同 quickPractice）：AI 点评的每一段都会拼进 reply
       直接返回给用户（comment / strengths / suggestions），必须过内容安全。
       逐段检查而非拼完再查：拼成长文本后若整段被替换，用户拿不到任何有效反馈；
       逐段查则只丢命中风险的那一段。 */
    const commentSafe = (await contentSecurity.checkAIOutput(result.comment || ''))
      ? (result.comment || '')
      : '本次回答已收到，建议补充具体案例与量化结果，使论述更具说服力。'
    const strengths = []
    for (const s of (result.strengths || []).filter(Boolean)) {
      if (await contentSecurity.checkAIOutput(s)) strengths.push(s)
    }
    const suggestions = []
    for (const s of (result.suggestions || []).filter(Boolean)) {
      if (await contentSecurity.checkAIOutput(s)) suggestions.push(s)
    }
    const replyLines = [
      /* 修复（实测复现）：AI 兜底（服务不可用）时 result.score 为 null，
         直接模板拼接会把字面量「null」印给用户 ——「本次评分：null分」。
         无有效分数就如实说明未评分，与小程序端 quick-practice 的
         「本次未能评分」口径一致（aiService.quickReview 的 fallback 约定）。 */
      Number.isFinite(result.score) ? `本次评分：${result.score}分` : '本次未能完成评分（AI 服务暂时不可用），可稍后再试。',
      commentSafe
    ]
    if (strengths.length) replyLines.push(`做得好的地方：${strengths.join('；')}`)
    if (suggestions.length) replyLines.push(`改进建议：${suggestions.join('；')}`)
    replyLines.push('想要完整的多轮模拟面试和五维评分报告，可以点击卡片进入小程序。')

    res.json({
      action: 'reply',
      page_path: '/pages/quick-practice/index',
      params: { question, answer, position_name: position },
      reply: replyLines.filter(Boolean).join('\n')
    })
  } catch (err) {
    logger.error(`AI Skill reviewAnswer失败: ${err.message}`)
    res.json({ action: 'reply', reply: '点评失败，请稍后重试。' })
  }
}

/**
 * Skill 4: 查询练习数据（真实统计）
 */
exports.getPracticeStats = async (req, res) => {
  try {
    const { user } = await resolveUser(req)

    if (!user) {
      return res.json({
        action: 'navigate',
        page_path: '/pages/stats/index',
        params: {},
        reply: '需要先在小程序内登录才能查看你的练习数据，点击卡片进入即可。'
      })
    }

    const [interviews, reports] = await Promise.all([
      Interview.find({ user_id: user._id, status: 'completed' }).select('duration_seconds completed_rounds started_at'),
      ScoreReport.find({ user_id: user._id }).select('total_score dimension_scores generated_at scoring_degraded').sort({ generated_at: -1 })
    ])

    /* 计分口径统一走 utils/reportScoring.js（与统计页/勋章同源）。
       若各写一份，会出现「统计页显示 5.4 分、AI 播报念 65 分」的自相矛盾。 */
    const avgResult = averageScoreOf(reports)
    const avgScore = avgResult.value
    const dimResult = dimensionScoresOf(reports)

    if (interviews.length === 0 && reports.length === 0) {
      return res.json({
        action: 'navigate',
        page_path: '/pages/interview-config/index',
        params: {},
        reply: '你还没有完成过模拟面试。告诉我目标岗位，我马上帮你开一场，或者点击卡片自己配置。'
      })
    }

    const totalMinutes = Math.round(interviews.reduce((s, i) => s + (i.duration_seconds || 0), 0) / 60)
    const totalQuestions = interviews.reduce((s, i) => s + (i.completed_rounds || 0), 0)

    // 找出最弱维度：只统计真正评估过的报告（没测过的维度不参与比较）
    const dims = Object.keys(DIMENSION_LABELS)
    let weakest = null
    dims.forEach(dim => {
      const n = dimResult.sampleSize
      if (n === 0) return
      const avg = dimResult.scores[dim]
      if (!Number.isFinite(avg)) return
      if (!weakest || avg < weakest.avg) weakest = { dim, avg: Math.round(avg * 10) / 10 }
    })

    // 最近一场：跳过没有真实评估的（未作答的场次说「最近一场 0 分」没有信息量）
    const lastScored = reports.find(hasDimensionData)

    const parts = [
      `你已完成${interviews.length}场模拟面试，累计练习${totalMinutes}分钟、回答${totalQuestions}道题。`,
      avgResult.count > 0 ? `平均分${avgScore}分${lastScored ? `（最近一场${lastScored.total_score}分）` : ''}。` : ''
    ]
    if (weakest) {
      const tip = {
        expression_logic: '建议用 STAR 结构组织回答，先结论后展开',
        professional_depth: '建议围绕目标岗位的核心考点做专项准备',
        adaptability: '建议多练情景题和压力追问',
        fluency: '建议控制语速、减少口头语，多做限时复述',
        structure_completeness: '建议先给出总述，再分点展开，最后收尾总结'
      }[weakest.dim]
      parts.push(`当前较弱的维度是「${DIMENSION_LABELS[weakest.dim]}」（${weakest.avg}/10），${tip}。`)
    }
    parts.push('点击卡片查看完整的五维数据看板。')

    res.json({
      action: 'navigate',
      page_path: '/pages/stats/index',
      params: {
        total_interviews: interviews.length,
        average_score: avgScore,
        total_practice_minutes: totalMinutes
      },
      reply: parts.filter(Boolean).join('')
    })
  } catch (err) {
    logger.error(`AI Skill getPracticeStats失败: ${err.message}`)
    res.json({ action: 'reply', reply: '查询失败，请稍后重试。' })
  }
}
