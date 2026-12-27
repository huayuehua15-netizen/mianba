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
const logger = require('../utils/logger')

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
      logger.warn(`【模型接入测试失败】provider=${llmConfig.provider} model=${llmConfig.model} err=${e.message}`)
      return res.json({ ok: false, message: `连接失败：${e.message}` })
    }

    const elapsed = Date.now() - startedAt
    logger.info(`【模型接入测试成功】provider=${llmConfig.provider} model=${llmConfig.model} ${elapsed}ms`)
    res.json(success({ ok: true, elapsed_ms: elapsed, model: llmConfig.model }, '连接成功'))
  } catch (err) {
    next(err)
  }
}
