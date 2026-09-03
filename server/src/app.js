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
app.use(cors())
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))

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
  warnings.forEach(w => logger.warn(`[配置检查] ${w}`))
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
      logger.info(`面霸AI服务启动成功，端口: ${config.port}`)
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
