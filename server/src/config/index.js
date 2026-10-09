module.exports = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  // 本地开发调试用模拟登录（默认关闭，避免静默降级；设为 true 才走模拟账号）
  devMockLogin: String(process.env.DEV_MOCK_LOGIN || 'false') === 'true',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/mianba_ai',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev_secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  // 反向代理信任设置（express 的 trust proxy）。默认关闭 = 不信任任何代理头。
  // 为什么需要：app.js 的全局限流按 req.ip 计数，若有 nginx/relay 前置而没开
  // trust proxy，所有用户会共用代理那一个 IP 的配额（express-rate-limit 还会打
  // ERR_ERL_UNEXPECTED_X_FORWARDED_FOR 警告）。反之，在**没有**代理的部署上
  // 打开它会让客户端能伪造 X-Forwarded-For 绕开限流 —— 所以必须显式配置，
  // 不做「自动信任」。取值：留空/0/false=关闭；1/true=信任一层代理；也支持
  // 'loopback' 等 express 原生写法。
  trustProxy: process.env.TRUST_PROXY || '',
  wx: {
    appid: process.env.WX_APPID || '',
    secret: process.env.WX_SECRET || '',
    // 内容安全检测开关（文档 §7.7），未配置 appid/secret 时自动降级
    msgSecCheckEnabled: String(process.env.WX_MSG_SEC_CHECK_ENABLED || 'true') === 'true',
    // 修复 P0-5：微信 AI 平台回调签名密钥。生产环境必须配置（中间件会拒绝裸跑），
    // dev/联调不配置时签名校验自动放行（详见 utils/wxAiSignature.js）。
    aiSigningSecret: process.env.WX_AI_SIGNING_SECRET || ''
  },
  ai: {
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: process.env.AI_BASE_URL || 'https://api.deepseek.com/v1',
    model: process.env.AI_MODEL || 'deepseek-chat',
    backup: {
      apiKey: process.env.AI_BACKUP_API_KEY || '',
      baseUrl: process.env.AI_BACKUP_BASE_URL || '',
      model: process.env.AI_BACKUP_MODEL || ''
    }
  },
  // TTS：阿里云百炼 qwen3-tts（REST，非流式返回音频 URL，24h 有效）。
  // 官方文档：https://help.aliyun.com/zh/model-studio/qwen-tts-api
  // 未配置 apiKey 时 /tts 接口返回 TTS_NOT_CONFIGURED，前端回落微信同声传译插件
  tts: {
    apiKey: process.env.TTS_API_KEY || '',
    baseUrl: process.env.TTS_BASE_URL || 'https://dashscope.aliyuncs.com/api/v1',
    model: process.env.TTS_MODEL || 'qwen3-tts-flash',
    voice: process.env.TTS_VOICE || 'Cherry'
  }
}
