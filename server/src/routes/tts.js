const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')
const ttsService = require('../services/ttsService')
const contentSecurity = require('../utils/contentSecurity')
const logger = require('../utils/logger')
const { success, error } = require('../utils/response')
const { OVERLOAD_CODE, OVERLOAD_MESSAGE, isOverloadError } = require('../utils/overload')

// 播报按字符计费：per-user 20 次/分钟足够防刷
const ttsLimiter = createUserRateLimiter(20, 60 * 1000, 'tts')

// GET /api/v1/tts/voices —— 音色列表（面试配置页选择用）
router.get('/voices', authMiddleware, (req, res) => {
  res.json(success(ttsService.VOICES))
})

// POST /api/v1/tts  { text, voice? }
// 分段并行合成（≤60 字/段，每段为完整 mp3 文件）：
// - 全部段已就绪（预合成完成/重复播报）→ { done: true, urls: [...] }，客户端直接播
// - 进行中 → { done: false, job_id }，客户端轮询 GET /tts/job/:id
// voice 可选（白名单校验，缺省用服务端默认）；未配置密钥时 code=TTS_NOT_CONFIGURED
router.post('/', authMiddleware, ttsLimiter, async (req, res, next) => {
  try {
    const { text, voice } = req.body || {}
    // 类型校验：非字符串（数组/对象/数字）在 checkText 里会被 String() 化后送检，
    // 语义上既不是有效文本、也容易绕过「文本」这一前提。直接 400 更清晰。
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json(error('TTS_EMPTY_TEXT', '合成文本不能为空'))
    }
    // 内容安全：text 由客户端传入，不过检的话该接口会被当成
    // 「任意文本 → 公开可访问语音」的合成通道，绕过全部内容安全链路
    await contentSecurity.checkText(text, { scene: 'tts' })
    const result = ttsService.startJob(text, voice, req.userId)
    res.json(success(result))
  } catch (e) {
    /* 上游过载（百炼 429/5xx，重试已耗尽）→ 503 + 友好中文文案。
       必须在 next(e) 之前拦下：否则会走 errorHandler，生产环境只剩
       「服务器内部错误」，用户看到的仍是笼统的失败提示。

       两个条件缺一不可：
       ① e.code === OVERLOAD_CODE —— ttsService.synthesizeSegment 已做的降级标记，
          是主路径（重试耗尽 → markOverload）。
       ② isOverloadError(e) 兜底 —— 万一错误绕过标记层直接冒到路由（例如将来有人
          在 startJob 同步段里加一次上游调用、或降级判定被重构掉），这里仍能兜住。
          判定严格限定为 429/5xx 与网络类 code，不会误伤既有的 TTS_NOT_CONFIGURED /
          TTS_EMPTY_TEXT（400 分支）等错误码。 */
    if (e.code === OVERLOAD_CODE || isOverloadError(e)) {
      logger.warn(`TTS 上游过载，返回 503 友好提示：${e.upstreamDetail || e.message}`)
      return res.status(503).json(error(OVERLOAD_CODE, OVERLOAD_MESSAGE))
    }
    if (e.code === 'TTS_NOT_CONFIGURED' || e.code === 'TTS_EMPTY_TEXT') {
      return res.status(400).json(error(e.code, e.message))
    }
    next(e)
  }
})

// GET /api/v1/tts/job/:id —— 轮询 job 状态（校验归属，防凭 UUID 越权取他人音频）
router.get('/job/:id', authMiddleware, (req, res) => {
  const job = ttsService.getJob(req.params.id, req.userId)
  if (!job) return res.status(404).json(error('TTS_JOB_NOT_FOUND', '任务不存在或已过期'))
  /* 响应字段与顺序保持不变（done / error / urls）：
     客户端 utils/audio.js 依赖 `job.error` 是**字符串**（`new Error(job.error)`）。
     过载时 error 已是友好中文文案，error_code 只是新增的附加信息，
     供调用方在不解析文案的前提下区分「限流」与「其它失败」（旧客户端忽略即可）。 */
  res.json(success({
    done: job.done,
    error: job.error,
    urls: job.error ? [] : job.urls,
    error_code: job.errorCode || null
  }))
})

module.exports = router
