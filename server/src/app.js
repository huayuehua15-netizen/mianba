require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const config = require('./config')
const { connectDB, isDBDegraded } = require('./config/database')
const { connectRedis } = require('./config/redis')
const routes = require('./routes')
const errorHandler = require('./middleware/errorHandler')
const logger = require('./utils/logger')

const app = express()

// 中间件
app.use(helmet())
// 修复 P1-10：CORS 白名单
// 全开 `app.use(cors())` 会让浏览器端任意站点都能跨域调本 API（虽然有 JWT 护栏，
// 但会让攻击者轻松构造钓鱼页面利用用户已登录的 cookie / token）。
// 这里改为按环境变量 CORS_ORIGINS 配置白名单（逗号分隔），未配置时按 NODE_ENV 决定：
//   - development：放行 127.0.0.1 / localhost 全部端口（H5 本地联调方便）
//   - production：拒绝所有跨域（小程序/API 网关同源调用不走 CORS 头）
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
const corsOptions = corsOrigins.length > 0
  ? {
      origin: (origin, cb) => {
        // 同源请求（origin 为 undefined，如小程序 / curl）放行
        if (!origin) return cb(null, true)
        if (corsOrigins.includes(origin)) return cb(null, true)
        return cb(new Error(`CORS: origin ${origin} 不在白名单中`))
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Wx-Openid', 'X-Wx-Ai-Signature', 'X-Wx-Ai-Timestamp', 'X-Wx-Ai-Nonce']
    }
  : process.env.NODE_ENV === 'production'
    ? { origin: false, credentials: false } // 生产无白名单配置 → 拒绝所有跨域
    : { origin: true, credentials: true }   // 开发默认放行所有

app.use(cors(corsOptions))
// 修复 P0-5：保留 rawBody 用于微信 AI 平台回调签名校验（必须在 express.json 之前）。
// verify 钩子里把原始字符串挂到 req.rawBody，下游签名中间件读它来算 HMAC。
app.use(express.json({
  limit: '3mb',  // ASR 语音上传：60s mp3 base64 可达 ~1.3MB
  verify: (req, res, buf) => { req.rawBody = buf.toString('utf8') }
}))
app.use(express.urlencoded({ extended: true, verify: (req, res, buf) => { req.rawBody = buf.toString('utf8') } }))

// 限流（AI 对话为长连接 SSE，单独放宽）
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 429, message: '请求过于频繁，请稍后再试' }
})
app.use('/api/', limiter)

// 健康检查
app.get('/health', (req, res) => {
  res.json({
    code: 0,
    message: 'ok',
    data: {
      status: 'running',
      db: isDBDegraded() ? 'degraded' : 'connected',
      timestamp: new Date().toISOString()
    }
  })
})

// 数据库降级护栏：MongoDB 不可用时业务接口瞬时返回 503，
// 避免 mongoose 默认 buffer 30s 后才报错的「假挂起」（用户看到的是长时间无响应）
app.use('/api/v1', (req, res, next) => {
  if (isDBDegraded()) {
    return res.status(503).json({ code: 503, message: '服务正在连接数据库，请稍后重试', data: null })
  }
  next()
})

// relay 层共享密钥校验：deploy/relay/index.js 会向主服务注入 x-relay-secret 头。
// 主服务此前不校验该头，relay 的身份凭证形同虚设（任何人可绕过 relay 直连主服务）。
// 未配置 RELAY_SECRET 时不启用（本地开发 / 无 relay 部署不受影响）。
const RELAY_SECRET = process.env.RELAY_SECRET
if (RELAY_SECRET) {
  const crypto = require('crypto')
  const relaySecretBuf = Buffer.from(RELAY_SECRET)
  app.use('/api/v1/ai-skill', (req, res, next) => {
    const provided = Buffer.from(String(req.headers['x-relay-secret'] || ''))
    const ok = provided.length === relaySecretBuf.length && crypto.timingSafeEqual(provided, relaySecretBuf)
    if (!ok) return res.status(403).json({ code: 403, message: 'Forbidden', data: null })
    next()
  })
}

// 路由
app.use('/api/v1', routes)

// 404
app.use((req, res) => {
  res.status(404).json({ code: 404, message: `接口不存在: ${req.method} ${req.originalUrl}`, data: null })
})

// 错误处理
app.use(errorHandler)

// 启动前的配置自检
const checkConfig = () => {
  const warnings = []
  if (!config.ai.apiKey) warnings.push('AI_API_KEY 未配置，AI 对话功能将不可用')
  if (!config.wx.appid || !config.wx.secret) warnings.push('WX_APPID / WX_SECRET 未配置，微信登录与内容安全检测将降级')
  if (config.jwt.secret === 'dev_secret') warnings.push('JWT_SECRET 仍为默认值，生产环境必须修改')
  if (!config.wx.aiSigningSecret && config.nodeEnv === 'production') warnings.push('WX_AI_SIGNING_SECRET 未配置，微信 AI Skill 路由在生产环境会被拒')
  if (!process.env.CORS_ORIGINS && config.nodeEnv === 'production') warnings.push('CORS_ORIGINS 未配置，生产环境将拒绝所有跨域（小程序/API 网关同源调用不受影响）')
  warnings.forEach(w => logger.warn(`[配置检查] ${w}`))

  // 生产环境硬护栏：以下三项属于安全事故级别，直接拒绝启动而不是打警告
  if (config.nodeEnv === 'production') {
    if (config.devMockLogin) {
      throw new Error('生产环境禁止 DEV_MOCK_LOGIN=true（会完全绕过微信登录，任意 code 可换取 token），请改为 false 后重启')
    }
    if (!config.jwt.secret || config.jwt.secret === 'dev_secret' || config.jwt.secret === 'dev_mianba_secret_change_me') {
      throw new Error('生产环境 JWT_SECRET 不能为默认/示例值（可被猜测后伪造任意用户 token），请用 openssl rand -hex 32 生成强随机值')
    }
    if (!require('./utils/fieldCrypto').hasEncryptionKey()) {
      throw new Error('DATA_ENCRYPTION_KEY 未配置：对话数据字段加密无法进行，拒绝以明文模式启动生产服务。生成方式：node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"')
    }
  }
}

// 启动服务
let server = null
const start = async () => {
  try {
    checkConfig()

    // MongoDB 连接失败进入降级模式（不退出），Redis 失败仅日志（ioredis 容错）
    await connectDB()
    if (isDBDegraded()) {
      logger.warn('MongoDB 不可用（降级模式），数据库相关接口将返回友好错误；Redis 会话能力不受影响')
    } else {
      logger.info('MongoDB 连接成功')
    }

    await connectRedis()
    logger.info('Redis 连接成功（或降级为内存会话）')

    server = app.listen(config.port, () => {
      logger.info(`我的面试小屋服务启动成功，端口: ${config.port}`)
      logger.info(`环境: ${config.nodeEnv}`)
    })
  } catch (err) {
    logger.error(`服务启动失败: ${err.message}`)
    process.exit(1)
  }
}

// 优雅退出
const shutdown = (signal) => {
  logger.info(`收到 ${signal}，正在关闭服务...`)
  if (server) {
    server.close(() => {
      logger.info('HTTP 服务已关闭')
      process.exit(0)
    })
    // 兜底：10 秒内未关闭则强制退出
    setTimeout(() => process.exit(1), 10000)
  } else {
    process.exit(0)
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('unhandledRejection', (reason) => {
  logger.error(`未处理的 Promise 拒绝: ${reason instanceof Error ? reason.message : reason}`)
})

start()

module.exports = app
