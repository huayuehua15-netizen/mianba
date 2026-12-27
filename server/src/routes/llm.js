const express = require('express')
const router = express.Router()
const llmController = require('../controllers/llmController')
const authMiddleware = require('../middleware/auth')

// 测试连接消耗用户自己的 key，但也必须登录 —— 防止被当公共探测/白嫖中转
router.use(authMiddleware)

// 连接测试（body 携带配置，不走 x-llm-config 头 —— 保存前就要能测）
router.post('/test', llmController.test)

module.exports = router
