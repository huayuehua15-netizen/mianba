const mongoose = require('mongoose')

/* ===== AI 生成内容举报记录 =====
 *
 * 为什么必须做这个功能（不是「以后再说」的加分项）：
 * Google Play「AI 生成内容」政策原文要求 —— 应用若使用 AI 生成内容，
 * **必须提供应用内举报或标记机制，让用户无需退出应用即可向开发者举报冒犯性内容**，
 * 且开发者应利用这些举报持续改进内容过滤。本产品全程由大模型实时生成
 * 面试题、追问、点评与评分，属于该政策的适用对象；没有这个入口，
 * 提审会被以「缺少 AI 内容举报机制」驳回。
 *
 * 设计要点：
 *   · excerpt 存「被举报内容的原文快照」而不是只存一个 id ——
 *     对应轮次可能被用户删除（DELETE /interviews/:id 会连带删 InterviewRound），
 *     只存引用的话，举报记录会指向一片空白，既无法复核也无法反哺过滤规则。
 *   · excerpt / detail 都是用户可见内容或用户填写内容，按项目既有规范
 *     （AGENTS.md「用户对话数据加密存储」）走字段级 AES-256-GCM 加密。
 *   · 复合唯一索引防重复举报：同一用户对同一条内容反复点举报只落一条，
 *     既避免刷爆数据库，也避免把「重复举报」误当成「问题严重」的权重。
 */

// 被举报的对象类型：题面 / AI 点评 / 结束语 / 整份报告
const TARGET_TYPES = ['question', 'feedback', 'ending', 'report']

// 举报理由：前三个对齐 Play 政策关心的「冒犯性 / 有害 / 不实」，
// privacy 覆盖「AI 编造了涉及我个人的信息」，other 留给兜底
const REASONS = ['offensive', 'harmful', 'inaccurate', 'privacy', 'other']

const contentFlagSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  interview_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', index: true },
  // 题目序号（第几轮）；整份报告举报时可为空
  round_number: { type: Number, default: 0 },
  // 追问序号：主问题 -1，追问 0/1；同样用于精确定位
  sub_round: { type: Number, default: -1 },
  target_type: { type: String, enum: TARGET_TYPES, required: true },
  reason: { type: String, enum: REASONS, required: true },
  // 用户补充说明（选填）
  detail: { type: String, default: '' },
  // 被举报内容快照（加密），便于复核与反哺过滤
  excerpt: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'reviewed', 'dismissed'], default: 'pending' },
  created_at: { type: Date, default: Date.now }
})

// 同一用户 + 同一面试 + 同一轮次 + 同一追问位 + 同一对象类型 → 只留一条
contentFlagSchema.index(
  { user_id: 1, interview_id: 1, round_number: 1, sub_round: 1, target_type: 1 },
  { unique: true }
)
// 运营侧按时间倒序查看待处理举报
contentFlagSchema.index({ status: 1, created_at: -1 })

// 用户内容，字段级加密（AES-256-GCM，见 utils/fieldCrypto.js）
require('../utils/fieldCrypto').applyFieldEncryption(contentFlagSchema, ['detail', 'excerpt'])

module.exports = mongoose.model('ContentFlag', contentFlagSchema)
module.exports.TARGET_TYPES = TARGET_TYPES
module.exports.REASONS = REASONS
