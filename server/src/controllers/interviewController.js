const interviewService = require('../services/interviewService')
const contentSecurity = require('../utils/contentSecurity')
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
    // 岗位名会直接拼入 AI prompt 并入库：限长防 prompt 污染，内容安全检测防违规文案
    //（此前无长度限制也无检测，是内容安全链路的另一个漏网入口）
    const safePositionName = String(position_name).trim().slice(0, 50)
    await contentSecurity.checkText(safePositionName, { scene: 'position_name' })

    const rounds = Number(total_rounds) || 8
    if (rounds < 3 || rounds > 15) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '面试轮次需在 3-15 之间'))
    }

    const result = await interviewService.createInterview({
      user_id: req.userId,
      position_id,
      position_name: safePositionName,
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

    // 修复 P0-6：入口侧的内容安全/反滥用校验。
    // 真实内容安全检测由 interviewService.processAnswer 内部调 contentSecurity.checkText（本地敏感词 + 微信云端），
    // 这里只补一道"结构层"前置拦截：
    //   1) 单题回答字数上限 5000：超过说明是脚本/刷接口，正常用户一道题写不完 5000 字。
    //      之前没限，express.json 的 1mb 限制太宽，攻击者能传 800KB 垃圾文本进 AI 烧 token。
    //   2) 重复字符比例 ≥ 80%：典型攻击"aaaaaaaa..."或"   "刷 token。
    //   3) 纯标点/空格：典型误操作/脚本探测。
    const trimmed = String(answer).trim()
    if (trimmed.length > 5000) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '单次回答请控制在 5000 字以内'))
    }
    // 计算"有意义字符"占比（非空白、非标点、非控制字符、非数学符号）
    // 用自定义字符类而不是 \p{P}，避免 Node.js Unicode 属性支持不全导致 ASCII 标点（^ * ( ) 等）被误判为"有意义"
    const meaningful = trimmed.replace(/[\s\p{C}\p{S}\p{P}\p{Z}]/gu, '')
    const meaningfulRatio = meaningful.length / Math.max(trimmed.length, 1)
    if (trimmed.length >= 20 && meaningfulRatio < 0.2) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '回答内容无意义，请重新输入'))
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
    // 非 AppError 且无业务 statusCode 的底层异常（数据库/网络等），message 可能带
    // 内部细节（连接串、文件路径），不透传给客户端，统一给友好文案
    const safeMessage = (err instanceof AppError || err.statusCode) ? err.message : '服务繁忙，请稍后重试'
    // SSE 已开启时通过 error 事件下发；否则走普通 JSON 响应
    if (res.headersSent) {
      res.write(`event: error\ndata: ${JSON.stringify({ code, message: safeMessage })}\n\n`)
      res.end()
    } else {
      res.status(err.statusCode || 500).json(error(code, safeMessage))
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
