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
  /* ===== 大模型配置（v35 收口：单一模型，取消主备）=====
   * 为什么取消主备：旧配置是「主=微信网关 chatapi.weixin.qq.com / 备=DeepSeek 官方」。
   * 微信网关的 token plan 到期后主模型恒失败，而备选通道当时欠费，
   * 于是**两条链路全断** → callChat 抛错 → quickReview 落到兜底 `score: 60`，
   * 用户看到「确实」两个字被评 60 分，误以为是模型评分能力差。
   *
   * 现在只保留 DeepSeek 官方单通道：
   *   · baseUrl 固定 https://api.deepseek.com（官方 OpenAI 兼容入口，不要带 /v1）
   *   · model 固定 deepseek-flash（= DeepSeek-V4.1-Flash-1017；旧名 deepseek-v4-flash
   *     对应模型已下线，统一写新名）
   *
   * ⚠️ 迁移期兼容（2026-11-09，重要，别删）：
   *   线上容器 mianba-app **没有挂载宿主目录**，env 是创建容器时一次性注入的，
   *   `docker restart` 改不了它；而 `docker rm` 重建会让镜像里的旧代码覆盖线上
   *   全部改动（2026-10-23 事故，见 docs/部署文档.md）。所以不能靠改容器 env 完成迁移。
   *   线上容器 env 的实际状态：
   *     AI_API_KEY       = 已过期的微信网关 key
   *     AI_BASE_URL      = https://chatapi.weixin.qq.com/openai/v1
   *     AI_MODEL         = Deepseek-v4-flash（旧名）
   *     AI_BACKUP_API_KEY = 真正可用的 DeepSeek 官方 key（sk- 开头，已实测 HTTP 200）
   *   因此这里：
   *     ① baseUrl / model 一律以官方值为准，忽略残留的网关地址与旧模型名；
   *     ② key 优先取「看起来是 DeepSeek 官方 key（sk- 开头）」的那个，
   *        兼容 AI_API_KEY（部署规范化后）与历史 AI_BACKUP_API_KEY（迁移期）；
   *     ③ 两个都不像官方 key 时仍退回原值，让 callChat 明确报错而非静默假分。
   *   待将来用 --env-file 规范化重建容器后，可简化为直接读 AI_API_KEY。 */
  ai: (() => {
    const OFFICIAL_BASE = 'https://api.deepseek.com'
    const OFFICIAL_MODEL = 'deepseek-flash'
    const primary = (process.env.AI_API_KEY || '').trim()
    const legacy = (process.env.AI_BACKUP_API_KEY || '').trim()
    const isDsKey = (k) => /^sk-/.test(k)
    let apiKey
    let keySource
    if (isDsKey(primary)) { apiKey = primary; keySource = 'AI_API_KEY' }
    else if (isDsKey(legacy)) { apiKey = legacy; keySource = 'AI_BACKUP_API_KEY(迁移期)' }
    else { apiKey = primary || legacy; keySource = apiKey ? 'AI_API_KEY(未识别为官方key)' : 'NONE' }
    return {
      apiKey,
      baseUrl: OFFICIAL_BASE,
      model: OFFICIAL_MODEL,
      // 仅用于启动诊断日志，绝不打印密钥本身
      _keySource: keySource
    }
  })(),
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
