/**
 * 语音通道解析（TTS / ASR 的「本次请求该用谁的 Key」）
 * ============================================================================
 * 与 aiService 的 resolveChannel 同一套思路：读 AsyncLocalStorage 里的请求级
 * BYOK 配置，有 voice 就用用户的，没有就退回服务端内置 Key。
 *
 * 为什么语音要单独一个模块而不是塞进 llmPresets：
 *   llmPresets 只管「用户填的东西合不合法」（纯函数、无副作用）；
 *   这里管「当前这次调用实际用哪套凭据」，要读请求上下文与全局 config。
 *
 * ⚠️ 调用时机：必须在 byok 中间件的 ALS 作用域内调用（HTTP 请求链路内）。
 *   脱离请求上下文的后台任务（目前没有）会拿到内置通道 —— 这是安全的默认值，
 *   因为「没有用户 Key 可用」时本来也只能用服务端的。
 */
const config = require('../config')
const { getLlmConfig } = require('./llmContext')

/**
 * @returns {{ apiKey:string, baseUrl:string, ttsModel:string, asrModel:string, byok:boolean }}
 *          byok=true 表示走的是用户自己的 Key，语音费用与作者无关。
 */
const resolveVoiceChannel = () => {
  const cfg = getLlmConfig()
  const v = cfg && cfg.voice
  if (v && v.api_key) {
    return {
      apiKey: v.api_key,
      baseUrl: v.base_url,
      ttsModel: v.tts_model,
      asrModel: v.asr_model,
      byok: true
    }
  }
  return {
    apiKey: config.tts.apiKey,
    baseUrl: config.tts.baseUrl,
    ttsModel: config.tts.model,
    asrModel: 'qwen3-asr-flash',
    byok: false
  }
}

module.exports = { resolveVoiceChannel }
