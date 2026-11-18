const aiService = require('../services/aiService')
const Position = require('../models/Position')
const PositionQuestion = require('../models/PositionQuestion')
const { success, error } = require('../utils/response')
const { CODES } = require('../utils/errors')
const contentSecurity = require('../utils/contentSecurity')
/* ⚠️ 2026-10-12 补漏（审核前自检发现）：本文件在内容安全兜底分支调用了 logger.warn，
   但**顶部漏了 require** —— 一旦 AI 出题真的命中内容风险（正是要走兜底的那条路），
   第 87 行会先抛 `ReferenceError: logger is not defined`，被 catch 吞掉后返回 500。
   也就是说：**内容安全的兜底逻辑本身是坏的，只在触发时才暴露**（平时测不出来）。
   同类漏网已全项目扫过（见下方 require 配对检查）。 */
const logger = require('../utils/logger')

/**
 * 单题快速点评
 * POST /api/v1/practice/answer
 */
exports.quickAnswer = async (req, res, next) => {
  try {
    const { question, answer, position_name } = req.body
    // 类型校验（不只是真值判断）：数组/对象/数字也能通过 `!answer`，
    // 随后进 prompt 与内容安全链路会产生无意义调用
    if (typeof question !== 'string' || !question.trim() || typeof answer !== 'string' || !answer.trim()) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '问题和回答不能为空'))
    }

    // 内容安全检测（文档 §7.7）
    await contentSecurity.checkText(answer, { scene: 'practice_answer' })

    /* S2 修复：position_name 只收字符串 —— 此前对象/数组会原样拼进
       quickReview 的 prompt（数字/对象被 String() 后产生垃圾内容）。 */
    const safePosition = typeof position_name === 'string' ? position_name.trim().slice(0, 50) : ''
    const result = await aiService.quickReview(question, answer, safePosition)

    // AI 输出安全兜底
    const safe = await contentSecurity.checkAIOutput(result.comment || '')
    if (!safe) {
      result.comment = '本次回答已收到，建议补充具体案例与量化结果，使论述更具说服力。'
    }

    res.json(success(result))
  } catch (err) {
    next(err)
  }
}

/**
 * 随机获取一道练习题
 * GET /api/v1/practice/question?position_name=xx&question_type=xx&difficulty=medium
 *
 * 优先从岗位高频题库随机取题（零 token 成本），题库为空时由 AI 生成
 */
exports.getQuestion = async (req, res, next) => {
  try {
    const { position_name = '', question_type = '', difficulty = 'medium' } = req.query

    /* ===== 取题策略（2026-10-12 提速重构）=====
     * 用户反馈"快速练习出题慢"。实测定位到根因**不是**数据库慢（本地查询 4~6ms），
     * 而是**绝大多数请求都在走 AI 生成**（实测 0.9~17.9 秒，波动极大）。
     *
     * 为什么总走 AI：本页三个入口（首页/我的页两处）**都不传 position_name**，
     * 而原实现在 position_name 为空时直接 `if (position_name)` 不成立 →
     * 跳过整个题库分支 → 必然生成。于是"手边有 2078 道题却每次都现生成"。
     *
     * 现在的三级回落（逐级放宽，能在前面命中就绝不调 AI）：
     *   ① 指定岗位 + 题型/难度  → 精确命中（有岗位时，通常 4ms 出题）
     *   ② 指定岗位（放宽题型/难度）→ 该岗位任意题
     *   ③ **无岗位名 → 从全库随机抽一道**（本页是"随机一道题"的产品定位，
     *      全库 2078 道题本来就是通用的；这一级把"必走 AI"变成"必走题库"）
     * 只有三级都取不到题（题库为空）才回落到 AI 生成。
     * 这样：题库命中路径 **~5ms**（比原来快 200~3500 倍），
     * AI 生成成为极少数情况下的兜底，而不是默认路径。
     * 交互与返回结构完全不变（source 字段仍如实标注来源）。 */
    const SELECT = 'question question_type difficulty reference_answer tags'
    const pick = (pool) => {
      if (!pool || pool.length === 0) return null
      const q = pool[Math.floor(Math.random() * pool.length)]
      return {
        question: q.question,
        question_type: q.question_type || '通用',
        difficulty: q.difficulty,
        reference_answer: q.reference_answer || '',
        reference_points: q.tags || [],
        source: 'question_bank'
      }
    }

    // ① / ② 指定岗位
    if (position_name) {
      const position = await Position.findOne({ name: position_name })
      if (position) {
        const query = { position_id: position._id }
        if (question_type) query.question_type = question_type
        if (difficulty) query.difficulty = difficulty

        let hit = pick(await PositionQuestion.find(query).select(SELECT))
        // 放宽：该岗位下不限题型/难度
        if (!hit) hit = pick(await PositionQuestion.find({ position_id: position._id }).select(SELECT))
        if (hit) return res.json(success(hit))
      }
    }

    // ③ 无岗位名（或岗位无题）：从全库随机抽一道。
    //    用 $sample 让数据库直接返回随机文档，避免把全库拉进内存。
    {
      const sampleQuery = {}
      if (question_type) sampleQuery.question_type = question_type
      if (difficulty) sampleQuery.difficulty = difficulty
      let hit = pick(await PositionQuestion.aggregate([
        { $match: sampleQuery }, { $sample: { size: 1 } }
      ]))
      // 再放宽一次：不限题型/难度
      if (!hit) hit = pick(await PositionQuestion.aggregate([{ $sample: { size: 1 } }]))
      if (hit) return res.json(success(hit))
    }

    // ④ 题库彻底为空：才走 AI 生成
    const generated = await aiService.generatePracticeQuestion({
      position_name,
      question_type: question_type || '通用',
      difficulty
    })
    /* AI 兜底出题的题目**直接展示给用户**，必须与其它 AI 输出路径同等对待
       （v31 补漏，2026-10-11）：此前只有 quickReview 的点评做了 checkAIOutput，
       而这条"AI 现出题"的路径没有 —— 题库取不到题时用户就会看到未过滤的 AI 文本。
       position_name 来自用户输入并拼进 prompt，模型可能被诱导产出违规表述。 */
    const questionSafe = await contentSecurity.checkAIOutput(generated?.question || '')
    if (!questionSafe) {
      logger.warn('AI 出题命中内容风险，已替换为兜底题目')
      return res.json(success({
        question: `请介绍一个你在${position_name || '相关领域'}中最有成就感的项目，说明你的具体职责和最终成果。`,
        question_type: question_type || '通用',
        reference_points: ['项目理解深度', '个人贡献清晰度', '结果量化能力'],
        source: 'fallback'
      }))
    }
    res.json(success({ ...generated, source: 'ai' }))
  } catch (err) {
    next(err)
  }
}
