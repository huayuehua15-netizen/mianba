const express = require('express')
const router = express.Router()

const authRoutes = require('./auth')
const userRoutes = require('./user')
const interviewRoutes = require('./interview')
const reportRoutes = require('./report')
const positionRoutes = require('./position')
const aiSkillRoutes = require('./aiSkill')
const practiceRoutes = require('./practice')
const ttsRoutes = require('./tts')
const asrRoutes = require('./asr')
const llmRoutes = require('./llm')

router.use('/auth', authRoutes)
router.use('/user', userRoutes)
router.use('/interviews', interviewRoutes)
router.use('/interviews', reportRoutes) // /interviews/:id/report
router.use('/positions', positionRoutes)
router.use('/ai-skill', aiSkillRoutes)
router.use('/practice', practiceRoutes)
router.use('/tts', ttsRoutes)
router.use('/asr', asrRoutes)
router.use('/llm', llmRoutes)

module.exports = router
