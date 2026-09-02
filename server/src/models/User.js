const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
  openid: { type: String, required: true, unique: true, index: true },
  unionid: { type: String },
  nickname: { type: String, default: '面霸用户' },
  avatar_url: { type: String, default: '' },
  bio: { type: String, default: '', maxlength: 200 },
  target_positions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Position' }],
  education_stage: { type: String, enum: ['专科', '本科', '研究生', '在职'], default: '本科' },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
  last_login_at: { type: Date, default: Date.now },
  is_deleted: { type: Boolean, default: false }
})

userSchema.pre('save', function(next) {
  this.updated_at = Date.now()
  next()
})

module.exports = mongoose.model('User', userSchema)
