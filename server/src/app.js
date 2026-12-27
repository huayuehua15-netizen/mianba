require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const config = require('./config')
const { connectDB, isDBDegraded, scheduleReconnect } = require('./config/database')
const { connectRedis } = require('./config/redis')
const routes = require('./routes')
const errorHandler = require('./middleware/errorHandler')
const logger = require('./utils/logger')

const app = express()

/* 反向代理信任：只有显式配置 TRUST_PROXY 才开启（见 config/index.js 注释）。
   未配置时保持 express 默认（不信任 X-Forwarded-For），避免客户端伪造 IP 绕限流；
   有 nginx/relay 前置时若不开启，全局限流的 req.ip 会退化成一个代理 IP，
   等于全站共用一份配额。 */
if (config.trustProxy) {
  const raw = String(config.trustProxy).trim()
  const asNumber = Number(raw)
  const value = ['true', '1'].includes(raw.toLowerCase())
    ? 1
    : (!Number.isNaN(asNumber) && raw !== '' ? asNumber : raw)
  app.set('trust proxy', value)
  logger.info(`已启用 trust proxy：${value}（限流按 X-Forwarded-For 真实 IP 计数）`)
}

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
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Wx-Openid', 'X-Wx-Ai-Signature', 'X-Wx-Ai-Timestamp', 'X-Wx-Ai-Nonce', 'X-Llm-Config']
    }
  : process.env.NODE_ENV === 'production'
    ? { origin: false, credentials: false } // 生产无白名单配置 → 拒绝所有跨域
    : { origin: true, credentials: true }   // 开发默认放行所有

app.use(cors(corsOptions))

/* 查询串只用简单解析器（P2 纵深防御修复，2026-10-08）：
   Express 默认的 extended（qs）会把 `?difficulty[$ne]=null` 解析成**嵌套对象**，
   而 Mongoose 允许对象形式的操作符进入查询条件 → 这类入参可变成
   `{ $ne: null }` / `{ $regex: '.*' }` 等查询操作符，属于 NoSQL 注入的系统性缺口。
   本次审计**没有找到**能借此越权读取他人数据的实际路径（用户数据查询都硬编码了
   user_id / interview_id 并带归属校验；被影响的只有公开题库查询），
   但这说明项目缺少统一的入参类型校验层，属于纵深防御缺口。
   'simple' 解析器（Node 内置 querystring）不支持嵌套语法，`a[b]=c` 会原样作为
   字符串键名 —— 本项目所有接口只用扁平 query（page / page_size / difficulty 等），
   不依赖嵌套解析，因此这是零成本的加固。 */
app.set('query parser', 'simple')

// 修复 P0-5：保留 rawBody 用于微信 AI 平台回调签名校验（必须在 express.json 之前）。
// verify 钩子里把原始字符串挂到 req.rawBody，下游签名中间件读它来算 HMAC。
app.use(express.json({
  limit: '3mb',  // ASR 语音上传：60s mp3 base64 可达 ~1.3MB
  verify: (req, res, buf) => { req.rawBody = buf.toString('utf8') }
}))
app.use(express.urlencoded({ extended: true, verify: (req, res, buf) => { req.rawBody = buf.toString('utf8') } }))

// 限流（AI 对话为长连接 SSE，单独放宽）
// 2026-10-08 补：TTS 播报是**逐段轮询**的（客户端每 500ms 一次 GET /tts/job/:id），
// 一轮长回答能刷出几十次请求。100/分钟对「一边播报一边语音作答」的正常使用偏紧，
// 且一旦触发就是全站 429。放宽到 300 并跳过轮询型 GET，把额度留给真正要保护的接口
// （per-route 的 per-user 限流才是防刷主力，这里只是兜底）。
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'GET' && /^\/v1\/tts\/job\//.test(req.path),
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

// BYOK 请求级模型上下文：解析 x-llm-config 头（用户自己的模型 key，仅本机保存、
// 每请求透传、服务端不落库）。带头的请求其全部 AI 调用走用户模型且不消耗
// 免费额度；无头走内置模型（受创建面试时的免费场次闸门限制）。
const { byokMiddleware } = require('./middleware/byok')
app.use('/api/v1', byokMiddleware)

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

/* ===== 占位符/弱密钥识别（P0-3 修复，2026-10-10）=====
   旧护栏只比较两个具体字面量（'dev_secret' / 'dev_mianba_secret_change_me'），
   而 `.env.example` 里给的模板值 `your_jwt_secret_key_change_in_production`
   **能通过全部三道护栏** —— 照模板部署的人会得到一个「密钥是公开的」生产服务：
   任何人都能用它签发任意用户的 token，进而命中下面的空过滤器路径。

   实测（本次审计）：把 JWT_SECRET 设为模板占位符，`guard2 THROWS? false`，
   服务照常启动；用该占位符签发的 token 能通过校验。

   这里改为「模式识别」而非「枚举具体值」：凡是 your_* / change_me / changeme /
   示例词 / 明显过短（<32 字符）的密钥一律拒绝。宁可让部署者多改一次配置，
   也不能让一个公开密钥悄悄上线。 */
const isWeakSecret = (v) => {
  const s = String(v || '').trim()
  if (!s) return true
  if (s.length < 32) return true                    // 强随机 32 字节 hex = 64 字符，32 是宽松下限
  return /^(your|xxx|placeholder|example|test|demo|sample|changeme|change_?me|todo)/i.test(s)
    || /change_?in_?production/i.test(s)
    || /your[_-]/i.test(s)
}

// 启动前的配置自检
const checkConfig = () => {
  const warnings = []
  if (!config.ai.apiKey) warnings.push('AI_API_KEY 未配置，AI 对话功能将不可用')
  if (!config.wx.appid || !config.wx.secret) warnings.push('WX_APPID / WX_SECRET 未配置，微信登录与内容安全检测将降级')
  if (isWeakSecret(config.jwt.secret)) warnings.push('JWT_SECRET 仍是占位符/弱值，生产环境必须改为强随机值')
  if (!config.wx.aiSigningSecret && config.nodeEnv === 'production') warnings.push('WX_AI_SIGNING_SECRET 未配置，微信 AI Skill 路由在生产环境会被拒')
  if (!process.env.CORS_ORIGINS && config.nodeEnv === 'production') warnings.push('CORS_ORIGINS 未配置，生产环境将拒绝所有跨域（小程序/API 网关同源调用不受影响）')
  warnings.forEach(w => logger.warn(`[配置检查] ${w}`))

  /* AI 通道启动诊断（v35）：只打印非敏感信息，绝不打印密钥。
     目的：2026-11-09 的故障是「主备双通道全断但界面看不出来」，
     必须在启动日志里就能确认当前生效的是哪条通道、key 从哪个变量来。 */
  logger.info(
    `[AI通道] base=${config.ai.baseUrl} model=${config.ai.model} ` +
    `keySource=${config.ai._keySource || 'AI_API_KEY'} ` +
    `keyPresent=${!!config.ai.apiKey}（单通道，无备选）`
  )

  // 生产环境硬护栏：以下属于安全事故级别，直接拒绝启动而不是打警告
  if (config.nodeEnv === 'production') {
    if (config.devMockLogin) {
      throw new Error('生产环境禁止 DEV_MOCK_LOGIN=true（会完全绕过微信登录，任意 code 可换取 token），请改为 false 后重启')
    }
    /* P0-3：改为模式识别。此前只拦两个具体字面量，而 .env.example 的
       'your_jwt_secret_key_change_in_production' 能直接通过 —— 那等于把
       「伪造任意用户 token」的能力公开在仓库里。 */
    if (isWeakSecret(config.jwt.secret)) {
      throw new Error(
        '生产环境 JWT_SECRET 不能是占位符/示例值/弱值（可被猜测后伪造任意用户 token，' +
        '并与 user_id 空过滤器缺陷串联导致跨用户数据删除）。' +
        '请用 openssl rand -hex 32 生成强随机值（≥32 字符）'
      )
    }
    const encKey = process.env.DATA_ENCRYPTION_KEY
    if (!require('./utils/fieldCrypto').hasEncryptionKey()) {
      throw new Error('DATA_ENCRYPTION_KEY 未配置：对话数据字段加密无法进行，拒绝以明文模式启动生产服务。生成方式：node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"')
    }
    // 加密密钥同样做弱值检查：占位符会让密文可被公开密钥解开
    if (isWeakSecret(encKey)) {
      throw new Error(
        '生产环境 DATA_ENCRYPTION_KEY 不能是占位符/弱值（占位符是公开的，' +
        '等于对话数据并未真正加密）。请用 node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))" 生成'
      )
    }
    // 微信 AI Skill 的 HMAC 密钥：占位符 = 公开密钥 = 可伪造微信平台回调
    if (config.wx.aiSigningSecret && isWeakSecret(config.wx.aiSigningSecret)) {
      throw new Error(
        '生产环境 WX_AI_SIGNING_SECRET 不能是占位符/弱值（占位符公开后任何人可伪造微信 AI 平台回调，' +
        '越权读取他人面试数据）。请用 openssl rand -hex 32 生成'
      )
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
      /* 关键（P0 修复）：启动期连不上不能就此永久 503。
         生产是 docker run 手起 mianba-app，容器常先于 mongo 就绪；旧实现里
         degraded 一旦置位就没有任何代码会重置它 → 服务永久 503 直到人工 restart。
         这里启动自愈轮询：每 5s 重试一次，连上后自动解除降级。 */
      scheduleReconnect()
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
    server.close(async () => {
      logger.info('HTTP 服务已关闭')
      /* 关闭数据库/缓存连接（P2 修复，2026-10-08）：
         server.close() 只是停止接受新连接，**不涉及** mongoose / ioredis。
         进程直接 exit 时，Mongoose 尚未 ack 的写（updateOne / findOneAndUpdate）
         与 ioredis 命令队列里未 flush 的数据可能丢失 ——
         `docker stop` / 滚动更新 / PM2 restart 时正在进行的 processAnswer 写库会受影响。
         这里显式关闭两条连接（失败只记日志，绝不阻塞退出）。 */
      try {
        const { mongoose } = require('./config/database')
        const { getRedis } = require('./config/redis')
        if (mongoose && mongoose.connection && mongoose.connection.readyState !== 0) {
          await mongoose.connection.close(false)
          logger.info('MongoDB 连接已关闭')
        }
        const redis = getRedis()
        if (redis) {
          await redis.quit()
          logger.info('Redis 连接已关闭')
        }
      } catch (e) {
        logger.warn(`关闭数据连接时出错（不影响退出）: ${e.message}`)
      }
      process.exit(0)
    })
    /* 兜底：10 秒内未关闭则强制退出。
       ⚠️ 两个细节（P2 修复）：① 退出码用 0 —— SIGTERM 是**正常**的编排停机信号，
       用 1 会让 Docker/K8s 把它误判为异常退出并可能触发额外的重启策略；
       ② unref() —— 让这个兜底定时器本身不阻止进程自然退出（否则正常情况下
       也要等满 10 秒才走）。 */
    const forceExitTimer = setTimeout(() => process.exit(0), 10000)
    if (forceExitTimer.unref) forceExitTimer.unref()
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
