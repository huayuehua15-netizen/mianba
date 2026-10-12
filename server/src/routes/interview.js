const express = require('express')
const router = express.Router()
const interviewController = require('../controllers/interviewController')
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')

router.use(authMiddleware)

/* 修复 P1-8：SSE submit-answer 单独加 per-userId 滑动窗口限流。
 * 理由：AI 调用一次 30-60s，连点/被刷接口会让 N 路 SSE 并发抢同一 round 的锁，
 * 锁外抛 409 给用户不友好（前端还得判断 retry-after），按 user 维度封顶更稳。
 *
 * ⚠️ 2026-10-11 修正：**complete 不能再与 answer 共用这个限流器**。
 * 原写法是 `router.post('/:id/complete', sseAnswerLimiter, ...)` —— 两者共享同一份
 * 8 次/分钟配额。而一场 8 轮的面试，加上追问，提交回答本身就很容易用满 8 次；
 * 用户答完最后一题点「结束面试」时正好撞上 429，提示是「请求过于频繁，请 60 秒后再试」。
 *
 * 实测复现（_tools/probe_complete_rate_limit.js，真实 HTTP）：
 *   连续提交 8 次回答后 → 第 9 次 answer 429（符合预期）
 *   → 紧接着 POST /complete 同样 429 `{"scope":"interview.answer"}`
 * 用户侧表现是「面试做完了却结束不了、也拿不到报告」，且提示文案完全没说明原因。
 *
 * 为什么 complete 该有独立配额：它**不调用 AI 生成追问**（报告是异步生成的），
 * 成本远低于 answer；且它是「应急出口」—— 用户想中途退出时被限流拦下最伤体验。
 * 给它 10 次/分钟独立窗口：足够正常使用，仍能挡住脚本刷。 */
const sseAnswerLimiter = createUserRateLimiter(8, 60 * 1000, 'interview.answer')
const completeLimiter = createUserRateLimiter(10, 60 * 1000, 'interview.complete')
// 创建面试会同步生成首题 + TTS 预合成（消耗 AI 与 TTS 额度），同样需要防刷。
// 5 次/分钟：正常使用远达不到，被脚本循环创建时封顶
const createLimiter = createUserRateLimiter(5, 60 * 1000, 'interview.create')
router.post('/:id/answer', sseAnswerLimiter, interviewController.submitAnswer)
router.post('/:id/complete', completeLimiter, interviewController.complete)
router.post('/', createLimiter, interviewController.create)
/* 额度查询（v31）：必须在 `/:id` 之前注册 ——
   Express 按注册顺序匹配，若放在 `/:id` 之后，GET /quota 会被 `/:id` 吞掉
   （把 "quota" 当成面试 id 去查库 → 404 或类型错误）。 */
router.get('/quota', interviewController.quota)
router.get('/', interviewController.list)
router.get('/:id', interviewController.detail)
router.delete('/:id', interviewController.remove)

module.exports = router
