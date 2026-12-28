const pino = require('pino')

// 修复 P1-7：日志脱敏。生产环境日志可能进入日志平台/被开发检索，
// 任何包含 JWT/cookie/密码字段的对象都会被自动替换为 [Redacted]，
// 避免「log(req.headers) 等简单一行让 token 整个泄露」。
// 路径匹配：authorization / cookie / token（含 JWT bearer）/ password / secret / x-wx-ai-signature
const redactPaths = [
  'authorization',
  'cookie',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-wx-ai-signature"]',
  // BYOK：用户自己的模型密钥走 x-llm-config 请求头（base64 JSON）。正常代码不打印请求头，
  // 这里再加一层兜底：万一将来有人 log(req) / log(req.headers)，密钥也会被脱敏。
  'req.headers["x-llm-config"]',
  'headers["x-llm-config"]',
  '*.api_key',
  '*.apiKey',
  '*.token',
  '*.password',
  '*.secret',
  'token',
  'password',
  'authorization',
  'headers.authorization',
  'headers.cookie',
  'headers["x-wx-ai-signature"]'
]

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: redactPaths,
    censor: '[Redacted]',
    remove: false
  },
  transport: process.env.NODE_ENV === 'development' ? {
    target: 'pino-pretty',
    options: { colorize: true, translateTime: 'SYS:standard' }
  } : undefined
})

module.exports = logger
