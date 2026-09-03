const Position = require('../models/Position')
const PositionQuestion = require('../models/PositionQuestion')
const { success } = require('../utils/response')

// 转义正则元字符：keyword 直拼 $regex 可被构造 ReDoS/Lookup 阻塞 Mongo CPU
const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

exports.list = async (req, res, next) => {
  try {
    const { category, keyword } = req.query
    const query = { is_active: true }
    if (category) query.category = category
    if (keyword) query.name = { $regex: escapeRegExp(String(keyword).slice(0, 50)), $options: 'i' }

    const positions = await Position.find(query).sort({ sort_order: 1, name: 1 })
    res.json(success(positions))
  } catch (err) {
    next(err)
  }
}

exports.getQuestions = async (req, res, next) => {
  try {
    const { id } = req.params
    const questions = await PositionQuestion.find({ position_id: id }).sort({ frequency: -1 })
    res.json(success(questions))
  } catch (err) {
    next(err)
  }
}
