const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
  openid: { type: String, required: true, unique: true, index: true },
  unionid: { type: String },
  /* 默认昵称（2026-10-12 定为「同学」）：
     演进过程：面霸用户 → 面试练习者 → 同学。
     为什么最终选「同学」：
       · 首页未登录态的兜底文案本来就是「同学」（index/index.vue:13），
         两处统一后不会再出现"未登录叫同学、登录后叫面试练习者"的割裂；
       · 「面试练习者」像系统标签，有距离感；「同学」是称呼，更贴产品语气；
       · 本产品面向求职/升学面试练习，"同学"天然贴合用户身份；
       · 2 字，在首页/我的页的昵称位展示更清爽。
     ⚠️ 改动此默认值必须同步：
       ① server/src/controllers/aiSkillController.js 建档处
       ② 跑 server/scripts/renameDefaultNickname.js 更新存量用户
          （该脚本只改"恰好等于旧默认值"的，不碰用户自定义昵称） */
  nickname: { type: String, default: '同学' },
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
  tokenVersion: { type: Number, default: 0 },
  /* 免费体验额度（2026-12 开源版）：新用户用内置模型免费创建面试的剩余场数，
     创建一场扣 1 次；自带模型（BYOK）的面试不消耗。存量为 undefined 的历史用户
     由 utils/freeQuota.ensureInitialized 首次触碰时补满额。
     ⚠️ DELETE /user/data（清空数据）不得重置本字段 —— 否则"清数据重领额度"
     可无限绕过。额度恒定递减，除非注销重建账号。 */
  free_interview_quota: { type: Number, default: () => Number(process.env.FREE_INTERVIEW_QUOTA || 5), min: 0 }
})

userSchema.pre('save', function(next) {
  this.updated_at = Date.now()
  next()
})

// 个人简介为用户自由输入的个人信息，字段级加密（AES-256-GCM，见 utils/fieldCrypto.js）。
// 昵称/头像为展示字段、openid 为查询键，保持明文。
require('../utils/fieldCrypto').applyFieldEncryption(userSchema, ['bio'])

module.exports = mongoose.model('User', userSchema)
