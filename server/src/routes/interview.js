const express = require('express')
const router = express.Router()
const interviewController = require('../controllers/interviewController')
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')

router.use(authMiddleware)

// 修复 P1-8：SSE submit-answer 单独加 per-userId 滑动窗口限流。
// 理由：AI 调用一次 30-60s，连点/被刷接口会让 N 路 SSE 并发抢同一 round 的锁，
// 锁外抛 409 给用户不友好（前端还得判断 retry-after），按 user 维度封顶更稳。
// 8 次/分钟 ≈ 一次面试 8 题，符合真实使用场景；被刷时整体用户级 429。
const sseAnswerLimiter = createUserRateLimiter(8, 60 * 1000, 'interview.answer')
// 创建面试会同步生成首题 + TTS 预合成（消耗 AI 与 TTS 额度），同样需要防刷。
// 5 次/分钟：正常使用远达不到，被脚本循环创建时封顶
const createLimiter = createUserRateLimiter(5, 60 * 1000, 'interview.create')
router.post('/:id/answer', sseAnswerLimiter, interviewController.submitAnswer)
router.post('/:id/complete', sseAnswerLimiter, interviewController.complete)
router.post('/', createLimiter, interviewController.create)
/* 额度查询（v31）：必须在 `/:id` 之前注册 ——
   Express 按注册顺序匹配，若放在 `/:id` 之后，GET /quota 会被 `/:id` 吞掉
   （把 "quota" 当成面试 id 去查库 → 404 或类型错误）。 */
router.get('/quota', interviewController.quota)
router.get('/', interviewController.list)
router.get('/:id', interviewController.detail)
router.delete('/:id', interviewController.remove)

module.exports = router
