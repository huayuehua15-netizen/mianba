const jwt = require('jsonwebtoken')
const config = require('../config')
const User = require('../models/User')
const { error } = require('../utils/response')
const { CODES } = require('../utils/errors')
const logger = require('../utils/logger')

module.exports = async function authMiddleware(req, res, next) {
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

    // 修复 P1-3：校验 tokenVersion。带 tv 字段的 token 必须与 DB 当前 tv 一致；
    // 历史 token（无 tv 字段）走兼容路径——只要用户当前 tokenVersion=0 也通过。
    // 这样升级期间（老 token 还没过期）不会强制全员登出。
    if (typeof decoded.tv === 'number') {
      const user = await User.findById(decoded.userId).select('tokenVersion').lean()
      if (!user) {
        return res.status(401).json(error(CODES.UNAUTHORIZED, '账号不存在或已注销'))
      }
      const currentTv = user.tokenVersion || 0
      if (decoded.tv !== currentTv) {
        logger.warn(`token 已失效（tokenVersion 不匹配）: userId=${decoded.userId}, token.tv=${decoded.tv}, current.tv=${currentTv}`)
        return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已失效，请重新登录'))
      }
    }
    next()
  } catch (err) {
    return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已过期，请重新登录'))
  }
}
