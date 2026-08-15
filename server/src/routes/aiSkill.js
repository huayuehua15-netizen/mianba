const express = require('express')
const router = express.Router()
const aiSkillController = require('../controllers/aiSkillController')

// 微信AI生态原子接口（无需JWT，由微信AI平台调用）
router.post('/start-interview', aiSkillController.startInterview)
router.post('/quick-practice', aiSkillController.quickPractice)
router.post('/review-answer', aiSkillController.reviewAnswer)
router.get('/practice-stats', aiSkillController.getPracticeStats)

module.exports = router
