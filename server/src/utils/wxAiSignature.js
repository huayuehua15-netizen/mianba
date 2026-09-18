/**
 * 微信 AI 平台回调签名校验中间件
 *
 * 修复 P0-5：aiSkill 路由原本完全开放，任何人都能伪造 openid 调用 /api/v1/ai-skill/*，
 * 越权读取他人面试数据/创建面试/消耗 token。
 *
 * 校验规则（兼容主流 AI 平台签名规范）：
 *   1) 必须有 timestamp + nonce + signature 三个 header（任一缺失 → 401）
 *   2) timestamp 与服务器时间差不超过 ±5 分钟（防 replay）
 *   3) signature = HMAC-SHA256(secret, `${timestamp}\n${nonce}\n${rawBody}`) 的 hex
 *   4) 用 timingSafeEqual 比较（防 timing attack）
 *
 * 降级：未配置 WX_AI_SIGNING_SECRET 时中间件**直接放行**（开发/联调）；
 *       配置后**强制开启**，杜绝「忘记开」风险。生产部署必须设置密钥。
 *
 * 注意：必须在 express.json() 之前安装 + 配置保留 rawBody，
 *      因为验签需要原始 body 字符串（不能是已 JSON.parse 的对象）。
 */
const crypto = require('crypto')
const logger = require('./logger')

const TIMESTAMP_WINDOW_MS = 5 * 60 * 1000

/**
 * @param {Object} options
 * @param {string|Function} options.getSecret - 静态密钥或 () => string 函数
 * @param {number} [options.windowMs=300000] - timestamp 容差窗口
 */
const createWxAISignatureGuard = ({ getSecret, windowMs = TIMESTAMP_WINDOW_MS } = {}) => {
  return (req, res, next) => {
    const secret = typeof getSecret === 'function' ? getSecret() : getSecret
    // 未配置密钥：开发环境直接放行；生产环境打 ERROR 警告（避免忘记开启）
    if (!secret) {
      if (process.env.NODE_ENV === 'production') {
        logger.error('[aiSkill签名] 生产环境未配置 WX_AI_SIGNING_SECRET，请求被拒绝！')
        return res.status(503).json({ action: 'reply', reply: '服务未完成签名配置' })
      }
      return next()
    }

    const timestamp = req.headers['x-wx-ai-timestamp'] || req.headers['x-timestamp']
    const nonce = req.headers['x-wx-ai-nonce'] || req.headers['x-nonce']
    const signature = req.headers['x-wx-ai-signature'] || req.headers['x-signature']
    if (!timestamp || !nonce || !signature) {
      logger.warn(`[aiSkill签名] 缺 header: ts=${!!timestamp}, nonce=${!!nonce}, sig=${!!signature}`)
      return res.status(401).json({ action: 'reply', reply: '签名校验失败' })
    }

    // timestamp 必须是数字串且在窗口内
    const ts = Number(timestamp)
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > windowMs) {
      logger.warn(`[aiSkill签名] timestamp 越界: ${timestamp}`)
      return res.status(401).json({ action: 'reply', reply: '签名过期或非法' })
    }

    // 拼签名前缀：timestamp + nonce + rawBody
    // rawBody 由 verifyRawBody 中间件挂到 req.rawBody（详见 routes/aiSkill.js 的配置）
    const rawBody = req.rawBody || ''
    const payload = `${timestamp}\n${nonce}\n${rawBody}`

    const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex')

    // timingSafeEqual 要求等长，先判长度
    if (expected.length !== String(signature).length) {
      logger.warn(`[aiSkill签名] 长度不一致: expected=${expected.length}, got=${String(signature).length}`)
      return res.status(401).json({ action: 'reply', reply: '签名校验失败' })
    }
    const ok = crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(String(signature), 'utf8'))
    if (!ok) {
      logger.warn(`[aiSkill签名] 签名不匹配: ip=${req.ip}, path=${req.path}`)
      return res.status(401).json({ action: 'reply', reply: '签名校验失败' })
    }
    return next()
  }
}

module.exports = { createWxAISignatureGuard }
