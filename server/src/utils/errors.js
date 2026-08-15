/**
 * 统一业务错误码（对应开发文档 §6.1）
 * 0    成功
 * 400  参数错误
 * 401  未登录/token失效
 * 403  无权限
 * 404  资源不存在
 * 500  服务器内部错误
 * 1001 AI服务异常
 */
const CODES = {
  SUCCESS: 0,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SERVER_ERROR: 500,
  AI_ERROR: 1001,
  CONTENT_RISK: 1002
}

/**
 * 业务异常基类
 * code 用于响应体 code 字段，statusCode 用于 HTTP 状态码
 */
class AppError extends Error {
  constructor(message, code = CODES.SERVER_ERROR, statusCode) {
    super(message)
    this.name = 'AppError'
    this.code = code
    // 自定义业务码（>=1000）统一返回 HTTP 200，由 code 字段区分
    this.statusCode = statusCode || (code >= 1000 ? 200 : code)
  }
}

/** AI 服务异常（code=1001） */
class AIServiceError extends AppError {
  constructor(message = 'AI服务暂时不可用，请稍后重试', cause) {
    super(message, CODES.AI_ERROR, 200)
    this.name = 'AIServiceError'
    this.cause = cause
  }
}

/** 内容安全风险（code=1002） */
class ContentRiskError extends AppError {
  constructor(message = '内容包含违规信息，请修改后重试') {
    super(message, CODES.CONTENT_RISK, 200)
    this.name = 'ContentRiskError'
  }
}

class BadRequestError extends AppError {
  constructor(message = '参数错误') {
    super(message, CODES.BAD_REQUEST)
    this.name = 'BadRequestError'
  }
}

class UnauthorizedError extends AppError {
  constructor(message = '未登录或登录已过期') {
    super(message, CODES.UNAUTHORIZED)
    this.name = 'UnauthorizedError'
  }
}

class ForbiddenError extends AppError {
  constructor(message = '无权访问该资源') {
    super(message, CODES.FORBIDDEN)
    this.name = 'ForbiddenError'
  }
}

class NotFoundError extends AppError {
  constructor(message = '资源不存在') {
    super(message, CODES.NOT_FOUND)
    this.name = 'NotFoundError'
  }
}

module.exports = {
  CODES,
  AppError,
  AIServiceError,
  ContentRiskError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError
}
