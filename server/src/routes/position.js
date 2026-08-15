const express = require('express')
const router = express.Router()
const positionController = require('../controllers/positionController')

router.get('/', positionController.list)
router.get('/:id/questions', positionController.getQuestions)

module.exports = router
