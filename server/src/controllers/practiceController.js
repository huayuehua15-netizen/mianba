const aiService = require('../services/aiService')
const Position = require('../models/Position')
const PositionQuestion = require('../models/PositionQuestion')
const { success, error } = require('../utils/response')
const { CODES } = require('../utils/errors')
const contentSecurity = require('../utils/contentSecurity')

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

    const result = await aiService.quickReview(question, answer, position_name)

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

    if (position_name) {
      const position = await Position.findOne({ name: position_name })
      if (position) {
        const query = { position_id: position._id }
        if (question_type) query.question_type = question_type
        if (difficulty) query.difficulty = difficulty

        let pool = await PositionQuestion.find(query).select('question question_type difficulty reference_answer tags')
        // 逐级放宽筛选条件，避免题库过窄取不到题
        if (pool.length === 0 && (question_type || difficulty)) {
          pool = await PositionQuestion.find({ position_id: position._id })
            .select('question question_type difficulty reference_answer tags')
        }

        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)]
          return res.json(success({
            question: picked.question,
            question_type: picked.question_type || '通用',
            difficulty: picked.difficulty,
            reference_answer: picked.reference_answer || '',
            reference_points: picked.tags || [],
            source: 'question_bank'
          }))
        }
      }
    }

    const generated = await aiService.generatePracticeQuestion({
      position_name,
      question_type: question_type || '通用',
      difficulty
    })
    res.json(success({ ...generated, source: 'ai' }))
  } catch (err) {
    next(err)
  }
}
