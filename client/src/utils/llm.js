// BYOK（自带模型）本地配置
// ============================================================================
// 产品规则（2026-12 开源版）：新用户用内置模型免费体验 5 场面试；之后在
// 「设置 → 模型接入」填入自己的 API Key。密钥**只存本机 storage**，
// 每次请求经 HTTPS 以 x-llm-config 头透传，服务端即用即弃、不落库不写日志
// —— 这是本项目对用户的隐私承诺，改动任何一处都要守住这条边界。
//
// 预置厂商与服务端 utils/llmPresets.js 保持同一份口径（base_url 由服务端锚定，
// 客户端传的 base_url 仅对「自定义」通道生效）。改这里时务必同步服务端。

export const LLM_PRESETS = [
  { id: 'deepseek', label: 'DeepSeek', model: 'deepseek-flash', hint: 'sk- 开头，platform.deepseek.com 创建' },
  { id: 'bailian', label: '通义千问', model: 'qwen-plus', hint: '阿里云百炼控制台创建，sk- 开头' },
  { id: 'moonshot', label: 'Kimi', model: 'kimi-latest', hint: 'Moonshot 开放平台创建' },
  { id: 'zhipu', label: '智谱 GLM', model: 'glm-4.6', hint: '智谱开放平台，格式「id.secret」' },
  { id: 'volcano', label: '豆包', model: 'doubao-seed-1.6', hint: '火山方舟控制台创建' },
  { id: 'custom', label: '自定义', model: '', hint: '任何 OpenAI 兼容服务，需填 Base URL' }
]

const STORAGE_KEY = 'mianba_llm_config'

const getPreset = (id) => LLM_PRESETS.find((p) => p.id === id) || null

// 读当前配置；损坏/不完整时返回 null（视为未接入，走内置模型）
export const getLlmConfig = () => {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (!raw) return null
    const cfg = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!cfg || !cfg.provider || !cfg.api_key || !cfg.model) return null
    if (cfg.provider === 'custom' && !cfg.base_url) return null
    return cfg
  } catch (e) {
    return null
  }
}

// 保存配置（页面在保存前应先调 /llm/test 确认可用）
export const saveLlmConfig = (cfg) => {
  uni.setStorageSync(STORAGE_KEY, JSON.stringify(cfg))
}

export const clearLlmConfig = () => {
  try { uni.removeStorageSync(STORAGE_KEY) } catch (e) { /* 忽略 */ }
}

// UTF-8 → base64（小程序无 btoa；uni.arrayBufferToBase64 全端可用）。
// 配置值（key/url/模型名）理论上是 ASCII，但按 UTF-8 编码兜底，不留隐患。
const toBase64 = (str) => {
  // encodeURIComponent→unescape 把 UTF-16 字符串转成「字节即字符」的 Latin1 形式
  const bytes = new Uint8Array(unescape(encodeURIComponent(str)).split('').map((c) => c.charCodeAt(0)))
  return uni.arrayBufferToBase64(bytes.buffer)
}

// 生成请求头值；未接入返回 ''（调用方按需拼进 header）
export const buildLlmHeader = () => {
  const cfg = getLlmConfig()
  if (!cfg) return ''
  try {
    return toBase64(JSON.stringify({
      provider: cfg.provider,
      api_key: cfg.api_key,
      model: cfg.model,
      base_url: cfg.base_url || ''
    }))
  } catch (e) {
    return ''
  }
}
