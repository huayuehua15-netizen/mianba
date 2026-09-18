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
  is_deleted: { type: Boolean, default: false },
  // 修复 P1-3：JWT tokenVersion 字段，签发/作废时递增。
  // 用于"单点作废所有 token"——改密码/清空数据/退出登录时 tokenVersion++，
  // 历史 token 因 tv 不匹配被中间件拒掉（无需黑名单），无需轮换 JWT_SECRET。
  // 历史用户无此字段时按 0 处理（mongoose 默认值）。
  tokenVersion: { type: Number, default: 0 }
})

userSchema.pre('save', function(next) {
  this.updated_at = Date.now()
  next()
})

module.exports = mongoose.model('User', userSchema)
