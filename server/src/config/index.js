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
  wx: {
    appid: process.env.WX_APPID || '',
    secret: process.env.WX_SECRET || '',
    // 内容安全检测开关（文档 §7.7），未配置 appid/secret 时自动降级
    msgSecCheckEnabled: String(process.env.WX_MSG_SEC_CHECK_ENABLED || 'true') === 'true'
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
  tts: {
    secretId: process.env.TENCENT_TTS_SECRET_ID || '',
    secretKey: process.env.TENCENT_TTS_SECRET_KEY || ''
  }
}
