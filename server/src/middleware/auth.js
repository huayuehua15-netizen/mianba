const jwt = require('jsonwebtoken')
const config = require('../config')
const { error } = require('../utils/response')
const { CODES } = require('../utils/errors')

module.exports = function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization
  // 兼容小程序端把 token 放在 query 上的场景（如 SSE 无法自定义 header 时）
  const queryToken = req.query?.token

  let token = ''
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7)
  } else if (queryToken) {
    token = String(queryToken)
  }

  if (!token) {
    return res.status(401).json(error(CODES.UNAUTHORIZED, '未授权，请先登录'))
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret)
    req.userId = decoded.userId
    req.openid = decoded.openid
    next()
  } catch (err) {
    return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已过期，请重新登录'))
  }
}
