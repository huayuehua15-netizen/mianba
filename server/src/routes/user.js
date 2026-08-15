const express = require('express')
const router = express.Router()
const userController = require('../controllers/userController')
const authMiddleware = require('../middleware/auth')

router.use(authMiddleware)
router.get('/stats', userController.getStats)
router.put('/profile', userController.updateProfile)
router.delete('/data', userController.clearMyData)

module.exports = router
