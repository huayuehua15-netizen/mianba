const express = require('express')
const router = express.Router()
const reportController = require('../controllers/reportController')
const flagController = require('../controllers/flagController')
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')

router.use(authMiddleware)

/* AI 内容举报（Google Play「AI 生成内容」政策硬性要求：应用内可举报）
   限流 10 次/分钟：正常用户一场面试最多举报几条，给到 10 足够宽松；
   主要是防脚本把举报表刷成垃圾场 —— 举报落库会触发人工复核成本。 */
const flagLimiter = createUserRateLimiter(10, 60 * 1000, 'interview.flag')
router.post('/:id/flag', flagLimiter, flagController.createFlag)

router.get('/:id/report', reportController.getReport)

module.exports = router
