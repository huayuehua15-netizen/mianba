const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')
const asrService = require('../services/asrService')
const logger = require('../utils/logger')
const { success, error } = require('../utils/response')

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
