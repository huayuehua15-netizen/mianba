const express = require('express')
const router = express.Router()
const userController = require('../controllers/userController')
const authMiddleware = require('../middleware/auth')

router.use(authMiddleware)
router.get('/stats', userController.getStats)
router.put('/profile', userController.updateProfile)
router.delete('/data', userController.clearMyData)
// 注销账号：清空业务数据后删除账号本体（不可恢复）
router.delete('/account', userController.deleteAccount)

module.exports = router
