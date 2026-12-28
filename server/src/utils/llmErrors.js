/**
 * 大模型 / 语音调用失败的统一分类（2026-12-28）
 * ============================================================================
 * 两处使用，保证口径一致：
 *   · controllers/llmController.js 的「测试连接」—— 告诉用户 Key 错 / 模型名错 /
 *     欠费限流 / 地址不通（四类完全不同的处置，不能都塞进一句「AI服务暂时不可用」）；
 *   · services/aiService.js 的 BYOK 运行时调用 —— 用户自己的模型调用失败时
 *     **明确报错**（不静默回退到内置模型或兜底文案），文案就来自这里。
 *
 * 注意 aiService 会把原始错误挂在 cause 上（见 callChat 的 throw），
 * 所以状态码与原始 message 都要从 cause 取。
 */

const classifyLlmError = (e) => {
  const raw = (e && e.cause) || e || {}
  const status = raw.status || (raw.response && raw.response.status) || 0
  const msg = String(raw.message || (e && e.message) || '')
  if (status === 401 || status === 403 || /invalid[ _-]*api[ _-]*key|incorrect api key|authentication|unauthorized/i.test(msg)) {
    return { code: 'LLM_KEY_INVALID', text: 'API Key 无效或已过期。请核对 Key（区分大小写、别带多余空格），并确认该 Key 有调用权限' }
  }
  if (status === 404 || /model[ _-]*(not[ _-]*found|does[ _-]*not[ _-]*exist)|invalid[ _-]*model/i.test(msg)) {
    return { code: 'LLM_MODEL_INVALID', text: '模型名不存在或你的账号无权访问，请检查模型名拼写' }
  }
  if (status === 429 || /insufficient|quota|balance|arrears/i.test(msg)) {
    return { code: 'LLM_QUOTA_EXCEEDED', text: '该 Key 触发限流或额度不足（欠费/并发上限），请充值或稍后重试' }
  }
  /* openai SDK 会把 DNS/连接失败统一包装成 message="Connection error."，
     真正的 errno 藏在 cause 里，所以既看 message 也看错误类型名。 */
  const errName = String(raw.name || (raw.constructor && raw.constructor.name) || '')
  if (/APIConnectionError|ConnectionError|TimeoutError/i.test(errName)
    || /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|connection error|network|fetch failed|timeout/i.test(msg)) {
    return { code: 'LLM_UNREACHABLE', text: '无法连接到该 Base URL，请检查地址拼写与网络（需公网可访问的 HTTPS 地址）' }
  }
  return { code: 'LLM_CONNECT_FAILED', text: `连接失败：${msg.slice(0, 120) || '未知错误'}` }
}

/**
 * BYOK 运行时失败 → 给用户看的一句话（尽量短，适配 toast / modal）。
 * 刻意带上「你接入的模型」与「设置 → 模型接入」：让用户一眼分清
 * 这是自己的模型出了问题，而不是产品坏了，也知道去哪里改。
 */
const byokFailureMessage = (e) => {
  const { code } = classifyLlmError(e)
  switch (code) {
    case 'LLM_KEY_INVALID':
      return '你接入的模型 API Key 无效或已过期，请到「设置 → 模型接入」检查'
    case 'LLM_MODEL_INVALID':
      return '你接入的模型名不存在或无权访问，请到「设置 → 模型接入」检查'
    case 'LLM_QUOTA_EXCEEDED':
      return '你接入的模型额度不足或触发限流，请检查该平台账户余额后重试'
    case 'LLM_UNREACHABLE':
      return '无法连接你接入的模型地址，请检查 Base URL 与网络'
    default:
      return '你接入的模型调用失败，请到「设置 → 模型接入」点「测试连接」排查'
  }
}

/**
 * BYOK 语音（TTS / ASR）失败 → 给用户看的一句话。
 * ⚠️ 刻意不含「限流 / 繁忙 / 并发」等词：那些词会被 utils/overload.js 与客户端
 * serviceNotice.js 的过载正则命中，把「你自己的语音 Key 出了问题」误判成
 * 「当前使用人数较多」而换掉这句真正的原因。
 */
const byokVoiceFailureMessage = (e) => {
  const { code } = classifyLlmError(e)
  switch (code) {
    case 'LLM_KEY_INVALID':
      return '你接入的语音 Key 无效或已过期，请到「设置 → 模型接入」检查'
    case 'LLM_QUOTA_EXCEEDED':
      return '你接入的语音服务额度不足，请检查该平台账户后重试'
    case 'LLM_UNREACHABLE':
      return '无法连接你接入的语音服务地址，请检查 Base URL 与网络'
    default:
      return '你接入的语音服务调用失败，请到「设置 → 模型接入」点「测试连接」排查'
  }
}

module.exports = { classifyLlmError, byokFailureMessage, byokVoiceFailureMessage }
