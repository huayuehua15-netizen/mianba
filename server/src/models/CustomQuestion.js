const mongoose = require('mongoose')

const customQuestionSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  position_name: { type: String, required: true },
  questions: [{ type: String }],
  description: { type: String, default: '' },
  created_at: { type: Date, default: Date.now },
  last_used_at: { type: Date }
})

customQuestionSchema.index({ user_id: 1, created_at: -1 })

module.exports = mongoose.model('CustomQuestion', customQuestionSchema)
