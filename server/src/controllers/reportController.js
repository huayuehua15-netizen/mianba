const scoreService = require('../services/scoreService')
const { success } = require('../utils/response')

exports.getReport = async (req, res, next) => {
  try {
    const { id } = req.params
    const report = await scoreService.getReport(id, req.userId)
    res.json(success(report))
  } catch (err) {
    next(err)
  }
}
