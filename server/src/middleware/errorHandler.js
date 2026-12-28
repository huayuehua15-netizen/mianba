const logger = require('../utils/logger')
const { error } = require('../utils/response')
const { AppError, CODES } = require('../utils/errors')

// req.url 可能带 ?token=<JWT>（SSE 等场景的历史兼容传参），原样写日志会把完整凭证落盘，
// pino 的字段级 redact 覆盖不到 url 内的查询参数，这里显式脱敏
const sanitizeUrl = (url) => String(url || '').replace(/([?&])token=[^&]*/gi, '$1token=<redacted>')

module.exports = function errorHandler(err, req, res, next) {
  // 业务异常：按预定义错误码返回（含 1001 AI服务异常）
  if (err instanceof AppError) {
    logger.warn(`业务异常[${err.code}] ${req.method} ${sanitizeUrl(req.url)}: ${err.message}`)
    return res.status(err.statusCode).json(error(err.code, err.message))
  }

  logger.error({
    err: { message: err.message, stack: err.stack },
    url: sanitizeUrl(req.url),
    method: req.method
  }, '未捕获的错误')

  if (err.name === 'ValidationError') {
    return res.status(400).json(error(CODES.BAD_REQUEST, '参数验证失败', err.errors))
  }

  if (err.name === 'CastError') {
    return res.status(400).json(error(CODES.BAD_REQUEST, '无效的ID格式'))
  }

  // 请求体超限（express.json limit）：413，给用户可操作的提示而非笼统的服务器错误
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json(error(CODES.BAD_REQUEST, '上传内容过大，请压缩后重试'))
  }

  // Mongo 唯一索引冲突
  if (err.code === 11000) {
    return res.status(400).json(error(CODES.BAD_REQUEST, '数据已存在'))
  }

  const statusCode = err.statusCode || 500
  const message = process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message
  res.status(statusCode).json(error(statusCode >= 1000 ? statusCode : statusCode, message))
}
