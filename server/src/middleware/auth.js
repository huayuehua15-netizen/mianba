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

  /* ===== 第一步：验签。只把 jwt.verify 包在 try 里 =====
     修复 P0（2026-10-08）：旧实现把 `User.findById`（网络 I/O）和 `jwt.verify`
     放进同一个 try，catch 无条件回 401「登录已过期」。后果是**数据库故障被误判成
     token 失效**：Mongo 抖动 / 连接池打满 / bufferCommands=false 下未连接时，
     每个带 token 的请求都抛 MongooseError → 全部 401 → 客户端 request.js 收到 401
     会 clearAuth() + 静默重登 → 一次后端抖动被放大成「全站用户强制登出」，
     还叠加一波 jscode2session 请求。
     现在只有验签失败才是 401；DB 故障走 next(err) → 500/503，
     客户端能正确区分「服务端问题」与「你该重新登录」。 */
  let decoded
  try {
    decoded = jwt.verify(token, config.jwt.secret)
  } catch (err) {
    return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已过期，请重新登录'))
  }

  req.userId = decoded.userId
  req.openid = decoded.openid

  // 修复 P1-3：校验 tokenVersion。带 tv 字段的 token 必须与 DB 当前 tv 一致；
  // 历史 token（无 tv 字段）走兼容路径——只要用户当前 tokenVersion=0 也通过。
  // 这样升级期间（老 token 还没过期）不会强制全员登出。
  if (typeof decoded.tv === 'number') {
    let user
    try {
      user = await User.findById(decoded.userId).select('tokenVersion').lean()
    } catch (err) {
      // DB 故障：明确交给 errorHandler（500/503），绝不伪装成 401
      logger.error(`鉴权查询用户失败（数据库异常，非 token 问题）: userId=${decoded.userId}, ${err.message}`)
      return next(err)
    }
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
}
