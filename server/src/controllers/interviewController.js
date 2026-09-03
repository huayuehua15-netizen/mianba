const interviewService = require('../services/interviewService')
const { success, error } = require('../utils/response')
const { CODES, AppError } = require('../utils/errors')
const logger = require('../utils/logger')

/**
 * 创建面试
 */
exports.create = async (req, res, next) => {
  try {
    const {
      position_id, position_name, interview_type, difficulty,
      total_rounds, answer_mode, timer_enabled, custom_questions
    } = req.body
    if (!position_name) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '请选择目标岗位'))
    }
    const rounds = Number(total_rounds) || 8
    if (rounds < 3 || rounds > 15) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '面试轮次需在 3-15 之间'))
    }

    const result = await interviewService.createInterview({
      user_id: req.userId,
      position_id,
      position_name,
      interview_type,
      difficulty,
      total_rounds: rounds,
      answer_mode,
      timer_enabled,
      custom_questions
    })

    res.json(success(result, '面试创建成功'))
  } catch (err) {
    next(err)
  }
}

/**
 * 提交回答（SSE流式响应）
 */
exports.submitAnswer = async (req, res, next) => {
  try {
    const { id } = req.params
    const { round_number, answer, answer_mode, answer_duration, answer_role, follow_up_index } = req.body

    if (!answer || !answer.trim()) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '回答内容不能为空'))
    }
    if (!round_number || Number(round_number) < 1) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '轮次参数无效'))
    }

    // 设置SSE响应头
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    if (typeof res.flushHeaders === 'function') res.flushHeaders()

    const result = await interviewService.processAnswer({
      interview_id: id,
      user_id: req.userId,
      round_number: Number(round_number),
      answer,
      answer_mode,
      answer_duration,
      answer_role,
      // 注意：不能用 `Number(x) || -1`，追问下标 0 是合法值，会被误转成 -1
      follow_up_index: follow_up_index === undefined || follow_up_index === null ? -1 : Number(follow_up_index),
      onChunk: (chunk) => {
        res.write(`data: ${JSON.stringify(chunk)}\n\n`)
      }
    })

    res.write(`event: complete\ndata: ${JSON.stringify(result)}\n\n`)
    res.end()
  } catch (err) {
    logger.error(`提交回答失败: ${err.message}`)
    const code = err instanceof AppError ? err.code : CODES.SERVER_ERROR
    // SSE 已开启时通过 error 事件下发；否则走普通 JSON 响应
    if (res.headersSent) {
      res.write(`event: error\ndata: ${JSON.stringify({ code, message: err.message })}\n\n`)
      res.end()
    } else {
      res.status(err.statusCode || 500).json(error(code, err.message))
    }
  }
}

/**
 * 结束面试
 */
exports.complete = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await interviewService.completeInterview(id, req.userId)
    res.json(success(result, '面试结束，报告生成中'))
  } catch (err) {
    next(err)
  }
}

/**
 * 面试列表
 */
exports.list = async (req, res, next) => {
  try {
    const { page = 1, page_size = 20 } = req.query
    const result = await interviewService.getInterviewList(req.userId, Number(page), Number(page_size))
    res.json(success(result))
  } catch (err) {
    next(err)
  }
}

/**
 * 面试详情
 */
exports.detail = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await interviewService.getInterviewDetail(id, req.userId)
    res.json(success(result))
  } catch (err) {
    next(err)
  }
}

/**
 * 删除面试记录（用户数据可删除，满足隐私合规要求）
 */
exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await interviewService.deleteInterview(id, req.userId)
    res.json(success(result, '删除成功'))
  } catch (err) {
    next(err)
  }
}
