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
  /* 反向代理信任设置（express 的 trust proxy）。
   *
   * 为什么需要：app.js 的全局限流按 req.ip 计数。若有 nginx/relay 前置而没开
   * trust proxy，所有用户会共用代理那一个 IP 的配额（express-rate-limit 还会打
   * ERR_ERL_UNEXPECTED_X_FORWARDED_FOR 警告）。
   * 反之，在**没有**代理的部署上打开它，客户端能伪造 X-Forwarded-For 绕开限流。
   *
   * ===== v30 调整（2026-10-10）=====
   * 背景：本项目的生产部署形态就是「Nginx(443) → 容器(3100)」
   * （见 scripts/setup_nginx_tls.py）。而环境变量是 `docker run -e` 在建容器时
   * 烧进去的，**事后无法追加** —— 要补一个 TRUST_PROXY 就得重建容器、重放 20+
   * 个变量，漏一个（例如 DATA_ENCRYPTION_KEY）会导致对话数据无法解密。
   * 用一个环境变量去换一次高风险重建，不划算。
   *
   * ⚠️ 三种取值的语义（**不要让"空值"有两种含义**）：
   *   TRUST_PROXY=1 / true / loopback ...  → 按 express 原生语义信任
   *   TRUST_PROXY=false / 0 / off          → **显式关闭**（无代理的裸部署用这个）
   *   TRUST_PROXY=（空）或**整行不存在**     → 生产默认信任一层反代；开发保持关闭
   *
   * 为什么"空值"归到"未配置"而不是"关闭"：`.env.example` 里是 `TRUST_PROXY=`
   * 且注释写着"无代理时保持留空" —— 若把空串解释成"显式关闭"，那条注释就与
   * 实现冲突了。现在统一为：**空 / 缺失 = 用环境默认值**；
   * 要明确关闭请写 `TRUST_PROXY=false`（语义无歧义，且 .env.example 已同步更新）。
   *
   * 安全性：生产下默认真实来源必然是反代（Nginx 或微信云托管网关），信任一层是
   * 该形态下的正确值。若确实是无代理裸部署，显式设 false 即可。
   */
  trustProxy: (() => {
    const raw = process.env.TRUST_PROXY
    const val = raw === undefined || raw === null ? '' : String(raw).trim()
    // 显式配置了非空值：完全按 express 原生语义透传（含 'false'/'0' 这类关闭写法）
    if (val !== '') return val
    // 空 / 缺失：生产默认信任一层反代，开发保持关闭
    return String(process.env.NODE_ENV || 'development') === 'production' ? '1' : ''
  })(),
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
