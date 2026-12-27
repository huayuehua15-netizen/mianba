/**
 * 模型接入（BYOK）控制器
 * ============================================================================
 * 只有一个端点：POST /llm/test —— 设置页「测试连接」按钮。
 * 用户在页面上填好的配置通过 **body** 传来（与保存到本地的是同一份），
 * 服务端用同一套 validateLlmConfig 校验后发起一次极小成本的真实调用
 * （max_tokens 16，一次成功即认为通道可用）。
 *
 * 安全注意：
 *   · 必须登录（auth 中间件）—— 否则就是给全网开放的白嫖中转探测口；
 *   · key 只存在于本次请求内存中，不落库、不写日志；
 *   · 失败文案不含 key；上游错误信息透传 err.message（可能含 baseUrl，无敏感信息）。
 */
const { success, error } = require('../utils/response')
const { validateLlmConfig } = require('../utils/llmPresets')
const { runWithLlmConfig } = require('../utils/llmContext')
const aiService = require('../services/aiService')
const ttsService = require('../services/ttsService')
const logger = require('../utils/logger')

/* 把上游错误分类成用户能据此行动的原因。
   全塞进一句「AI服务暂时不可用」会让测试连接失去意义 —— key 错、模型名错、
   欠费限流、地址不通是四类完全不同的处置，用户必须能分辨。
   注意 aiService 会把原始错误挂在 cause 上（见 callChat 的 throw），
   所以状态码与原始 message 都要从 cause 取。 */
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

exports.test = async (req, res, next) => {
  try {
    const { ok, message, config: llmConfig } = validateLlmConfig(req.body || {})
    if (!ok) {
      return res.status(400).json(error('LLM_CONFIG_INVALID', message || '模型配置不合法'))
    }

    const startedAt = Date.now()
    try {
      await runWithLlmConfig(llmConfig, () => aiService.callChat(
        [{ role: 'user', content: '请只回复两个字符：OK' }],
        { temperature: 0, maxTokens: 16, timeoutMs: 15000 }
      ))
    } catch (e) {
      const { code, text } = classifyLlmError(e)
      logger.warn(`【模型接入测试失败】provider=${llmConfig.provider} model=${llmConfig.model} code=${code} err=${e.message}`)
      /* 统一信封：本项目约定所有响应都是 {code,message,data}，
         这里曾直接返回 {ok:false,message}，前端 request.js 按 code 判定会当成成功，
         导致「Key 错」也弹「连接成功」—— 必须走 error()。 */
      return res.json(error(code, text))
    }

    const elapsed = Date.now() - startedAt
    logger.info(`【模型接入测试成功】provider=${llmConfig.provider} model=${llmConfig.model} ${elapsed}ms`)

    /* 语音连通性（可选）：用户在设置页勾了「语音也用自带 Key」时，
       光测对话不够 —— 对话走 OpenAI 兼容端点、语音走 DashScope 原生端点，
       两者权限/模型可用性是独立的。这里只合成两个字，成本可忽略。 */
    let voice = { tested: false }
    if (req.body && req.body.check_voice) {
      if (!llmConfig.voice) {
        voice = { tested: false, skipped: '未配置语音 Key' }
      } else {
        const v0 = Date.now()
        try {
          const vr = await runWithLlmConfig(llmConfig, () => ttsService.testVoice())
          voice = { tested: true, ok: true, elapsed_ms: Date.now() - v0, model: vr.model }
          logger.info(`【语音接入测试成功】model=${vr.model} ${Date.now() - v0}ms`)
        } catch (e) {
          const { code, text } = classifyLlmError(e)
          logger.warn(`【语音接入测试失败】code=${code} err=${e.message}`)
          /* 语音失败不算整体失败：对话已通，用户仍可用文字完成整场面试。
             所以返回 ok=true + voice 子结果，由界面分开提示，避免「明明能用却整体报错」。 */
          voice = { tested: true, ok: false, code, message: text }
        }
      }
    }

    res.json(success({
      ok: true,
      elapsed_ms: elapsed,
      model: llmConfig.model,
      voice
    }, voice.tested && voice.ok === false ? '对话模型可用，语音未通过' : '连接成功'))
  } catch (err) {
    next(err)
  }
}
