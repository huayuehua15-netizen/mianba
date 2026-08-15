const mongoose = require('mongoose')

const positionSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  category: { type: String, enum: ['技术', '产品', '运营', '市场', '专升本专业', '考研专业', '其他'], default: '技术' },
  description: { type: String },
  interviewer_persona: { type: String },
  key_skills: [{ type: String }],
  question_count: { type: Number, default: 0 },
  is_active: { type: Boolean, default: true },
  sort_order: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
})

positionSchema.index({ category: 1, is_active: 1 })
positionSchema.index({ name: 'text' })

module.exports = mongoose.model('Position', positionSchema)
