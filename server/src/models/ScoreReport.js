const mongoose = require('mongoose')

const dimensionScoreSchema = new mongoose.Schema({
  score: { type: Number, min: 0, max: 10 },
  comment: { type: String }
})

const roundCommentSchema = new mongoose.Schema({
  round_number: { type: Number, required: true },
  question: { type: String },
  comment: { type: String }
})

const scoreReportSchema = new mongoose.Schema({
  interview_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true, unique: true },
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  total_score: { type: Number, min: 0, max: 100 },
  grade: { type: String, enum: ['S', 'A', 'B', 'C', 'D'] },
  dimension_scores: {
    expression_logic: dimensionScoreSchema,
    professional_depth: dimensionScoreSchema,
    adaptability: dimensionScoreSchema,
    fluency: dimensionScoreSchema,
    structure_completeness: dimensionScoreSchema
  },
  strengths: [{ type: String }],
  weaknesses: [{ type: String }],
  suggestions: [{ type: String }],
  round_comments: [roundCommentSchema],
  next_recommendation: { type: String },
  /* 评分降级标记：没有任何一轮拿到过真实评分（AI 全程不可用）时为 true。
     此时 total_score 的 0 分并非「用户答得差」，而是「我们没能评分」——
     前端据此显示「—」而不是「0 分 D 级」，避免把服务故障说成用户的能力问题。 */
  scoring_degraded: { type: Boolean, default: false },
  /* 被排除在统计之外的轮次数（AI 兜底且补评失败）：
     报告里据此说明「N 轮未能评分」，让分数口径对用户可见 */
  unscored_rounds: { type: Number, default: 0 },
  generated_at: { type: Date, default: Date.now }
})

// 对话/评语数据字段级加密（AES-256-GCM，见 utils/fieldCrypto.js）。
// 注：comparison（同岗位对比）字段已整体移除——原数值为模拟数据而非真实统计，
// 展示「超越 xx% 同岗位候选人」构成虚假宣传（详见 scoreService.js）。
require('../utils/fieldCrypto').applyFieldEncryption(scoreReportSchema, [
  'strengths[]',
  'weaknesses[]',
  'suggestions[]',
  'next_recommendation',
  'round_comments[].question',
  'round_comments[].comment',
  'dimension_scores.expression_logic.comment',
  'dimension_scores.professional_depth.comment',
  'dimension_scores.adaptability.comment',
  'dimension_scores.fluency.comment',
  'dimension_scores.structure_completeness.comment'
])

module.exports = mongoose.model('ScoreReport', scoreReportSchema)
