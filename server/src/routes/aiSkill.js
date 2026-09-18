const express = require('express')
const router = express.Router()
const aiSkillController = require('../controllers/aiSkillController')
const { createWxAISignatureGuard } = require('../utils/wxAiSignature')

// 修复 P0-5：微信AI生态原子接口必须经过签名校验中间件。
// 配置 WX_AI_SIGNING_SECRET 后强制开启（生产环境忘配置会在中间件里抛 503 警告）。
// 开发/联调不配置时签名校验自动放行，方便本地 mock AI 平台。
const signingSecret = process.env.WX_AI_SIGNING_SECRET || ''
const signatureGuard = createWxAISignatureGuard({ getSecret: () => signingSecret })

// 微信AI生态原子接口（无需JWT，由微信AI平台调用）
router.post('/start-interview', signatureGuard, aiSkillController.startInterview)
router.post('/quick-practice', signatureGuard, aiSkillController.quickPractice)
router.post('/review-answer', signatureGuard, aiSkillController.reviewAnswer)
router.get('/practice-stats', signatureGuard, aiSkillController.getPracticeStats)

module.exports = router
