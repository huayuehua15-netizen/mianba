/**
 * 用户自带大模型（BYOK）预置厂商表
 * ============================================================================
 * 产品规则（2026-12 开源版）：
 *   · 服务端内置模型（作者自己的 DeepSeek key）只给新用户 **5 场免费面试**；
 *   · 之后用户在「设置 → 模型接入」填入自己的 API Key，走 BYOK 通道；
 *   · 五大热门国产模型只需要填 key（base_url / model 由预置表锚定，模型名可改）；
 *   · 另留「自定义（OpenAI 兼容）」通道：base_url + key + model 全手填。
 *
 * 【安全边界 · 必读】
 *   用户密钥只在每次请求的 x-llm-config 头里透传（HTTPS），服务端**不落库、不写日志**；
 *   校验逻辑见 validateLlmConfig —— 尤其是 base_url 的 SSRF 防护：
 *   用户可控的 base_url 会被服务端直接发起出站请求，必须拦掉私网/保留地址，
 *   否则「填个 http://169.254.169.254/...」就能探测云元数据或内网服务。
 */

const PRESETS = {
  deepseek: {
    label: 'DeepSeek',
    base_url: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    key_hint: 'sk- 开头，在 platform.deepseek.com 创建'
  },
  bailian: {
    label: '通义千问（百炼）',
    base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    key_hint: 'sk- 开头，在阿里云百炼控制台创建'
  },
  moonshot: {
    label: 'Kimi（月之暗面）',
    base_url: 'https://api.moonshot.cn/v1',
    model: 'kimi-latest',
    key_hint: 'sk- 开头，在 Moonshot 开放平台创建'
  },
  zhipu: {
    label: '智谱 GLM',
    base_url: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.6',
    key_hint: '在智谱开放平台创建，API Key 格式为「id.secret」'
  },
  volcano: {
    label: '豆包（火山方舟）',
    base_url: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-seed-1.6',
    key_hint: '方舟 API Key，接入点/模型名可在控制台查看'
  },
  custom: {
    label: '自定义（OpenAI 兼容）',
    base_url: '',
    model: '',
    key_hint: '任何 OpenAI 兼容服务（base_url + key + 模型名）'
  }
}

const PRESET_IDS = Object.keys(PRESETS)

/* 语音（TTS / ASR）通道常量。
   百炼的对话走 OpenAI 兼容端点（compatible-mode/v1），而 TTS/ASR 走**原生**端点
   （api/v1）—— 两者同一把 DashScope Key。所以 provider=bailian 时，
   用户只需填一次 Key，对话与语音就都自带了，不必再抄一遍。 */
const VOICE = {
  dashscope_base: 'https://dashscope.aliyuncs.com/api/v1',
  tts_model: 'cosyvoice-v3-flash',
  asr_model: 'qwen3-asr-flash'
}

/** 校验一段 API Key（对话与语音共用同一套格式约束） */
const checkApiKey = (raw, label) => {
  const key = String(raw || '').trim()
  if (!key || key.length < 8) return { ok: false, message: `${label} 格式不正确（至少 8 位）` }
  if (key.length > 256 || /\s/.test(key)) return { ok: false, message: `${label} 格式不正确（不含空格，256 位以内）` }
  return { ok: true, key }
}

/** 校验一个服务端将要主动发起请求的出站地址（HTTPS + 非私网 + 不带凭据片段） */
const checkOutboundUrl = (raw, { required, fallback = '' }) => {
  const src = String(raw || '').trim() || fallback
  if (required && !src) return { ok: false, message: '请填写 API Base URL' }
  const url = parseBaseUrl(src)
  if (!url) return { ok: false, message: 'Base URL 格式不正确（须为 http/https 地址）' }
  /* 出站协议收紧：生产环境只允许 HTTPS（密钥明文走 HTTP 等于公开）。
     开发环境额外放行**回环地址**，否则本地拿个假服务（mockAI / 假 DashScope）
     就没法验证 BYOK 链路 —— 而 BYOK 是最需要离线验证的功能。 */
  const isDev = String(process.env.NODE_ENV || 'development') !== 'production'
  const isLoopback = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(url.hostname)
  if (url.protocol !== 'https:' && !(isDev && isLoopback)) {
    return { ok: false, message: 'Base URL 必须是 HTTPS 地址' }
  }
  /* 私网拦截同样只对回环开这个 dev 例外；其余内网段（10/172.16-31/192.168/
     169.254 元数据/CGNAT）在任何环境都一律拒绝 —— 云元数据探测不会因为
     「这是开发模式」就变安全。 */
  if (isPrivateHost(url.hostname) && !(isDev && isLoopback)) {
    return { ok: false, message: 'Base URL 不允许指向内网或本机地址' }
  }
  if (url.username || url.password) return { ok: false, message: 'Base URL 不允许携带账号密码片段' }
  return { ok: true, base_url: `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}` }
}

/** URL 构造成功且协议是 http/https 才算合法候选 */
const parseBaseUrl = (raw) => {
  let url
  try { url = new URL(String(raw).trim()) } catch (e) { return null }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  return url
}

/**
 * 私网 / 保留地址检测（SSRF 防护，禁止 BYOK 指向服务端可达的内网）
 * 覆盖：localhost 变体、IPv4 私网段、链路本地、云元数据、IPv6 本地/链路本地/ULA、
 *      0.0.0.0、以及 8.8.8.8#host=1.2.3.4 这类 URL 语法伎俩（new URL 已剥离 # 后缀）。
 * 已知局限：不解析 DNS（防不了 DNS rebinding）。部署在公网容器里时内网面很小，
 *      这是「务实防线」而非完整方案，注释必须让后来者知道这一点。
 */
const isPrivateHost = (hostname) => {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '')
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true
  const { isIPv4, isIPv6 } = require('net')
  if (isIPv4(h)) {
    const parts = h.split('.').map(Number)
    const [a, b] = parts
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 169 && b === 254) return true           // 链路本地 + AWS/GCP 元数据端点
    if (a === 172 && b >= 16 && b <= 31) return true  // RFC1918
    if (a === 192 && b === 168) return true           // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true // CGNAT（云容器常见）
    if (a === 198 && (b === 18 || b === 19)) return true
    return false
  }
  if (isIPv6(h)) {
    const v = h.replace(/^\[|\]$/g, '')
    if (v === '::' || v === '::1') return true
    if (/^f[cd]/.test(v)) return true                 // fc00::/7 ULA + fe80:: 链路本地
    if (/^0{1,4}:/.test(v)) return true               // IPv4 映射/未指定地址（::ffff:10.0.0.1 等）
    return false
  }
  return false
}

/**
 * 校验并规范化一份 BYOK 配置（来自请求头或 /llm/test 的 body）
 * @returns {{ ok: boolean, message?: string, config?: {provider, base_url, api_key, model, voice?} }}
 *
 * voice 字段（2026-12-27 新增，语音也支持自带 Key）：
 *   · provider=bailian 且未显式给 voice → **自动复用同一把 DashScope Key**，
 *     对话 + TTS + ASR 全部走用户自己的额度（一次填写）；
 *   · 其它厂商想自带语音 → 显式传 voice.api_key（必须是百炼 DashScope Key，
 *     因为本项目的 TTS/ASR 实现是 DashScope 协议）；
 *   · 完全不带 voice → 语音继续走服务端内置 Key（作者额度）。
 */
const validateLlmConfig = (input) => {
  if (!input || typeof input !== 'object') return { ok: false, message: '模型配置格式不正确' }
  const provider = String(input.provider || '').trim()
  if (!PRESET_IDS.includes(provider)) {
    return { ok: false, message: `暂不支持该模型厂商，可选：${PRESET_IDS.join(' / ')}` }
  }
  const preset = PRESETS[provider]

  const key = checkApiKey(input.api_key, 'API Key')
  if (!key.ok) return { ok: false, message: key.message }
  const apiKey = key.key

  const model = String(input.model || preset.model || '').trim().slice(0, 100)
  if (!model) return { ok: false, message: '请填写模型名称' }

  /* base_url：预置厂商锁定官方地址（不信任用户改写，防把请求引到仿冒端点偷 key）；
     自定义通道必须手填，且按 SSRF 规则校验 */
  const u = checkOutboundUrl(provider === 'custom' ? input.base_url : preset.base_url, {
    required: provider === 'custom',
    fallback: preset.base_url
  })
  if (!u.ok) return { ok: false, message: u.message }

  // ---- 语音通道 ----
  let voice = null
  const rawVoice = input.voice && typeof input.voice === 'object' ? input.voice : null
  if (rawVoice && String(rawVoice.api_key || '').trim()) {
    const vk = checkApiKey(rawVoice.api_key, '语音 API Key')
    if (!vk.ok) return { ok: false, message: vk.message }
    const vu = checkOutboundUrl(rawVoice.base_url, { required: false, fallback: VOICE.dashscope_base })
    if (!vu.ok) return { ok: false, message: `语音服务：${vu.message}` }
    voice = {
      api_key: vk.key,
      base_url: vu.base_url,
      tts_model: String(rawVoice.tts_model || VOICE.tts_model).trim().slice(0, 100) || VOICE.tts_model,
      asr_model: String(rawVoice.asr_model || VOICE.asr_model).trim().slice(0, 100) || VOICE.asr_model
    }
  } else if (provider === 'bailian' && input.voice !== false) {
    // 百炼一把 Key 通吃：compatible-mode 做对话、原生 api/v1 做语音
    voice = { api_key: apiKey, base_url: VOICE.dashscope_base, tts_model: VOICE.tts_model, asr_model: VOICE.asr_model }
  }

  return {
    ok: true,
    config: {
      provider,
      base_url: u.base_url,
      api_key: apiKey,
      model,
      voice
    }
  }
}

module.exports = { PRESETS, PRESET_IDS, VOICE, validateLlmConfig, isPrivateHost, checkApiKey, checkOutboundUrl }
