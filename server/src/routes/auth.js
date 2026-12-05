const express = require('express')
const router = express.Router()
const authController = require('../controllers/authController')
const authMiddleware = require('../middleware/auth')
const { createIpRateLimiter } = require('../utils/sseRateLimiter')

// 登录在鉴权之前执行，没有 userId，只能按 IP 限流：
// 每次调用都消耗一次微信 jscode2session 配额，必须防刷
const loginLimiter = createIpRateLimiter(20, 60 * 1000)
// App 设备登录同样在鉴权前，且不消耗微信配额（无外部调用），
// 但它会**建号**——不设限就能把 User 表灌满，所以一样按 IP 限流。
// 阈值比微信登录宽松：没有外部配额成本，只需挡住批量刷号。
const deviceLoginLimiter = createIpRateLimiter(30, 60 * 1000)

router.post('/login', loginLimiter, authController.login)
// App 端匿名设备登录（小程序不使用，两条路径互不影响）
router.post('/device-login', deviceLoginLimiter, authController.deviceLogin)
// 服务端登出：tokenVersion++ 单点作废全部 token
router.post('/logout', authMiddleware, authController.logout)

module.exports = router
