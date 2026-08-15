const express = require('express')
const router = express.Router()
const reportController = require('../controllers/reportController')
const authMiddleware = require('../middleware/auth')

router.use(authMiddleware)
router.get('/:id/report', reportController.getReport)

module.exports = router
