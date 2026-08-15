const express = require('express')
const router = express.Router()
const interviewController = require('../controllers/interviewController')
const authMiddleware = require('../middleware/auth')

router.use(authMiddleware)

router.post('/', interviewController.create)
router.post('/:id/answer', interviewController.submitAnswer)
router.post('/:id/complete', interviewController.complete)
router.get('/', interviewController.list)
router.get('/:id', interviewController.detail)
router.delete('/:id', interviewController.remove)

module.exports = router
