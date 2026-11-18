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

  /* ===== 第二步：断言载荷里必须有 userId（P0 修复，2026-10-10）=====
     漏洞链条（已在 _tools/audit_p0_auth.cjs 完整复现）：
       ① 旧代码 `req.userId = decoded.userId` 无条件赋值。若 token 载荷里没有
          userId（例如历史上换过字段名、或签发方漏传），req.userId 就是 undefined。
       ② `tv` 缺失时下面整段 DB 校验被跳过 → 直接 next()，req.userId 保持 undefined。
       ③ 下游一律写 `{ user_id: req.userId }`，而 **Mongoose 的 strictQuery 会把
          `{ user_id: undefined }` 剥成 `{}`** —— 空过滤器匹配**全部文档**。
       ④ 于是 DELETE /user/data 变成 Interview.deleteMany({}) —— **删光所有用户的数据**；
          DELETE /user/account 变成 User.findByIdAndDelete(undefined) —— 删掉任意用户。

     实测（探针输出）：4 个模型（Interview / ScoreReport / InterviewRound / User）
     的 `{user_id: undefined}` 全部被剥成 `{}`。

     当前线上是否可被利用：**否**。两处 jwt.sign（authController.js:27/78）都必带
     userId + tv，且已实测线上拒绝用公开占位符密钥伪造的 token。
     但这是**纯靠"签发端永远不出错"维持的安全**—— 一旦有人新增签发路径、
     或换用第三方签发，立刻变成灾难级漏洞。所以这里补上断言，
     把「不可利用」从"巧合"变成"结构性保证"（纵深防御，成本 3 行）。

     ⚠️ 不能用 `!decoded.userId` 之外的花样：userId 必须是可查询的合法值。
     这里只做存在性 + 类型校验，合法性交给下游的 ObjectId 转换（会抛 CastError → 400）。 */
  if (!decoded || typeof decoded.userId !== 'string' || !decoded.userId) {
    logger.warn(`token 载荷缺少 userId，拒绝鉴权（可疑 token）: openid=${decoded && decoded.openid}`)
    return res.status(401).json(error(CODES.UNAUTHORIZED, '登录凭证无效，请重新登录'))
  }

  req.userId = decoded.userId
  req.openid = decoded.openid

  /* 修复 P1-3：校验 tokenVersion。带 tv 字段的 token 必须与 DB 当前 tv 一致；
     历史 token（无 tv 字段）**不能完全跳过校验** —— 实测复现：登出（tokenVersion++）
     后，无 tv 的旧 token 仍能 HTTP 200 通过，tokenVersion 的吊销语义对它完全失效
     （且此类 token 若签发时未设过期时间则永不过期）。
     兼容路径收紧为：仅当用户当前 tokenVersion 仍为 0（从未吊销过）才放行；
     一旦吊销过（登出/清空数据），历史 token 一律 401。
     迁移窗口过后（所有在途 token 均带 tv），此分支自然消亡。 */
  const legacyToken = typeof decoded.tv !== 'number'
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
  if (legacyToken) {
    if (currentTv !== 0) {
      logger.warn(`无 tv 的历史 token 被拒绝（账号已吊销过 token）: userId=${decoded.userId}, current.tv=${currentTv}`)
      return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已失效，请重新登录'))
    }
  } else if (decoded.tv !== currentTv) {
    logger.warn(`token 已失效（tokenVersion 不匹配）: userId=${decoded.userId}, token.tv=${decoded.tv}, current.tv=${currentTv}`)
    return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已失效，请重新登录'))
  }
  next()
}
