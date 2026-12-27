// BYOK（自带模型）本地配置
// ============================================================================
// 产品规则（2026-12 开源版）：新用户用内置模型免费体验 5 场面试；之后在
// 「设置 → 模型接入」填入自己的 API Key。密钥**只存本机 storage**，
// 每次请求经 HTTPS 以 x-llm-config 头透传，服务端即用即弃、不落库不写日志
// —— 这是本项目对用户的隐私承诺，改动任何一处都要守住这条边界。
//
/* 预置厂商与服务端 utils/llmPresets.js 保持同一份口径（base_url 由服务端锚定，
   客户端传的 base_url 仅对「自定义」通道生效）。改这里时务必同步服务端。

   voice_same_key：该厂商的 Key 能否同时用于语音（TTS/ASR）。
   只有阿里云百炼可以 —— 它的对话走 OpenAI 兼容端点、语音走 DashScope 原生端点，
   同一把 Key 两个都能调，所以选百炼时用户填一次就够（对话 + 播报 + 识别全覆盖）。
   其它厂商（DeepSeek/Kimi/智谱/豆包）没有本项目的语音实现，想自带语音
   需要另外填一把百炼 Key。 */
export const LLM_PRESETS = [
  { id: 'deepseek', label: 'DeepSeek', model: 'deepseek-flash', hint: 'sk- 开头，platform.deepseek.com 创建', voice_same_key: false },
  { id: 'bailian', label: '通义千问', model: 'qwen-plus', hint: '阿里云百炼控制台创建，sk- 开头', voice_same_key: true },
  { id: 'moonshot', label: 'Kimi', model: 'kimi-latest', hint: 'Moonshot 开放平台创建', voice_same_key: false },
  { id: 'zhipu', label: '智谱 GLM', model: 'glm-4.6', hint: '智谱开放平台，格式「id.secret」', voice_same_key: false },
  { id: 'volcano', label: '豆包', model: 'doubao-seed-1.6', hint: '火山方舟控制台创建', voice_same_key: false },
  { id: 'custom', label: '自定义', model: '', hint: '任何 OpenAI 兼容服务，需填 Base URL', voice_same_key: false }
]

// 语音服务默认地址与模型（与服务端 VOICE 常量同源）
export const VOICE_DEFAULTS = {
  base_url: 'https://dashscope.aliyuncs.com/api/v1',
  tts_model: 'cosyvoice-v3-flash',
  asr_model: 'qwen3-asr-flash'
}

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
      base_url: cfg.base_url || '',
      /* 语音自带 Key（可选）。服务端规则：provider=bailian 时不传也会自动复用
         对话那把 Key；其它厂商传了才启用自带语音。
         voice_off=true 用于「百炼用户主动不想用自带语音」的场景，
         服务端据此不再自动继承，语音回落到内置通道。 */
      voice: cfg.voice_off ? false : (cfg.voice && cfg.voice.api_key
        ? { api_key: cfg.voice.api_key, base_url: cfg.voice.base_url || VOICE_DEFAULTS.base_url }
        : null)
    }))
  } catch (e) {
    return ''
  }
}
