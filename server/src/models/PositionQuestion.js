const mongoose = require('mongoose')

const positionQuestionSchema = new mongoose.Schema({
  position_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Position', required: true, index: true },
  question: { type: String, required: true },
  question_type: { type: String, enum: ['自我介绍', '项目经历', '专业知识', '情景题', 'HR问题', '反问'], default: '专业知识' },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  reference_answer: { type: String },
  frequency: { type: Number, default: 3 },
  tags: [{ type: String }],
  created_at: { type: Date, default: Date.now }
})

positionQuestionSchema.index({ position_id: 1, question_type: 1 })

module.exports = mongoose.model('PositionQuestion', positionQuestionSchema)
