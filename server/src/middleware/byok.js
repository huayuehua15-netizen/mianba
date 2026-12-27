/**
 * BYOK 请求头解析中间件（x-llm-config）
 * ============================================================================
 * 请求头格式：`x-llm-config: base64(JSON{ provider, api_key, model, base_url? })`
 * 由客户端 utils/llm.js 统一编码（配置值均不含非 ASCII 字符，base64 无歧义）。
 *
 * 行为约定：
 *   · 头不存在 → 直接放行（内置模型通道，创建面试时受免费场次闸门限制）；
 *   · 头存在但解析/校验失败 → 明确 400 拒绝。绝不静默忽略：
 *     用户填错了 key 却被换成内置模型跑，他会以为在用自己的额度 ——
 *     与 AGENTS.md「AI 失败必须明确失败」同一条铁律；
 *   · 校验通过 → 放进 AsyncLocalStorage 作用域，本次请求内所有 AI 调用
 *     （首题 / 答题 / 报告 / 补评 / 快速练习）都用用户的模型。
 */
const { runWithLlmConfig } = require('../utils/llmContext')
const { validateLlmConfig } = require('../utils/llmPresets')
const { error } = require('../utils/response')

const HEADER_NAME = 'x-llm-config'

const byokMiddleware = (req, res, next) => {
  const raw = req.get(HEADER_NAME)
  if (!raw || !String(raw).trim()) return next()

  let parsed
  try {
    parsed = JSON.parse(Buffer.from(String(raw).trim(), 'base64').toString('utf8'))
  } catch (e) {
    return res.status(400).json(error('LLM_CONFIG_INVALID', '模型配置解析失败，请到「设置 → 模型接入」重新保存'))
  }

  const { ok, message, config } = validateLlmConfig(parsed)
  if (!ok) {
    return res.status(400).json(error('LLM_CONFIG_INVALID', message || '模型配置不合法，请到「设置 → 模型接入」检查'))
  }

  return runWithLlmConfig(config, () => next())
}

module.exports = { byokMiddleware, HEADER_NAME }
