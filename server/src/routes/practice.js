const express = require('express')
const router = express.Router()
const practiceController = require('../controllers/practiceController')
const authMiddleware = require('../middleware/auth')
const { createUserRateLimiter } = require('../utils/sseRateLimiter')

router.use(authMiddleware)
// 快速练习每次都调 AI（quickReview），与面试回答同等需要防刷
const quickLimiter = createUserRateLimiter(10, 60 * 1000, 'practice.quick')
router.post('/quick-answer', quickLimiter, practiceController.quickAnswer)
router.get('/question', practiceController.getQuestion)

module.exports = router
