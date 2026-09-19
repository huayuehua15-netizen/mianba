const express = require('express')
const router = express.Router()
const authController = require('../controllers/authController')
const authMiddleware = require('../middleware/auth')
const { createIpRateLimiter } = require('../utils/sseRateLimiter')

// 登录在鉴权之前执行，没有 userId，只能按 IP 限流：
// 每次调用都消耗一次微信 jscode2session 配额，必须防刷
const loginLimiter = createIpRateLimiter(20, 60 * 1000)

router.post('/login', loginLimiter, authController.login)
// 服务端登出：tokenVersion++ 单点作废全部 token
router.post('/logout', authMiddleware, authController.logout)

module.exports = router
