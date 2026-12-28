const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')
const asrService = require('../services/asrService')
const logger = require('../utils/logger')
const { success, error } = require('../utils/response')
const { OVERLOAD_CODE, OVERLOAD_MESSAGE, isOverloadError } = require('../utils/overload')

// 语音识别按次计费：per-user 15 次/分钟（每次录音 ≤60s，正常语速用不满）
const asrLimiter = createUserRateLimiter(15, 60 * 1000, 'asr')

// POST /api/v1/asr  { audio: <base64 或 dataURL>, mime?: 'audio/mp3' }
// 返回 { text }；未识别到内容时 text 为空串
router.post('/', authMiddleware, asrLimiter, async (req, res, next) => {
  try {
    const { audio, mime } = req.body || {}
    const result = await asrService.recognize(audio, mime)
    res.json(success(result))
  } catch (e) {
    /* BYOK 语音失败：返回明确文案（用户自己的语音 Key 出了问题），
       放在过载判定之前 —— 它的 message 可能含「额度」等词，不能被当成「当前使用人数较多」。 */
    if (e.code === 'BYOK_VOICE_FAILED') {
      return res.status(502).json(error(e.code, e.message))
    }
    /* 上游过载（百炼 429/5xx，重试已耗尽）→ 503 + 友好中文文案。
       必须放在下面的 `e.response` 分支**之前**：过载错误同样带 e.response，
       否则会先命中 502，把 "Requests rate limit exceeded" 这类技术文案透给用户。
       两个条件：① code 标记（asrService 主路径）；② isOverloadError 兜底
       （防止错误绕过标记层直接冒到路由），判定只看 429/5xx 与网络类 code，
       不会误伤下面 ASR_NOT_CONFIGURED / ASR_EMPTY_AUDIO / ASR_AUDIO_TOO_LARGE 的 400 分支。 */
    if (e.code === OVERLOAD_CODE || isOverloadError(e)) {
      logger.warn(`ASR 上游过载，返回 503 友好提示：${e.upstreamDetail || e.message}`)
      return res.status(503).json(error(OVERLOAD_CODE, OVERLOAD_MESSAGE))
    }
    if (e.code === 'ASR_NOT_CONFIGURED' || e.code === 'ASR_EMPTY_AUDIO' || e.code === 'ASR_AUDIO_TOO_LARGE') {
      return res.status(400).json(error(e.code, e.message))
    }
    if (e.response) {
      const upstream = e.response.data?.message || `上游 ${e.response.status}`
      logger.warn(`ASR 上游错误: ${upstream}`)
      return res.status(502).json(error('ASR_UPSTREAM_ERROR', `语音识别失败: ${upstream}`))
    }
    next(e)
  }
})

module.exports = router
