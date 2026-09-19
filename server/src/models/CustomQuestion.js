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

// 用户自定义题目为个人内容，字段级加密（AES-256-GCM，见 utils/fieldCrypto.js）
require('../utils/fieldCrypto').applyFieldEncryption(customQuestionSchema, [
  'questions[]',
  'description'
])

module.exports = mongoose.model('CustomQuestion', customQuestionSchema)
