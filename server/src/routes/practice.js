const express = require('express')
const router = express.Router()
const practiceController = require('../controllers/practiceController')
const authMiddleware = require('../middleware/auth')

router.use(authMiddleware)
router.post('/quick-answer', practiceController.quickAnswer)
router.get('/question', practiceController.getQuestion)

module.exports = router
