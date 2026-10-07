const mongoose = require('mongoose')

const followUpSchema = new mongoose.Schema({
  // 修复 P1-1：追问的稳定子编号（"2.1" 表示第2轮第1个追问，"2.2" 表示第2轮第2个）。
  // 引入目的是：session 重建/进程重启后，前端/后端/报告都能可靠定位到这条追问，
  // 不再依赖数组下标（数组下标会被并发 push 破坏）。
  // 历史追问（无 sub_round）按 null 处理，运行期按 (round_number, follow_up_count) 补回。
  sub_round: { type: String, default: null, index: true },
  question: { type: String, required: true },
  user_answer: { type: String, default: '' },
  answer_audio_url: { type: String },
  created_at: { type: Date, default: Date.now }
})

const roundScoreSchema = new mongoose.Schema({
  expression_logic: { type: Number, min: 1, max: 10, default: 5 },
  professional_depth: { type: Number, min: 1, max: 10, default: 5 },
  adaptability: { type: Number, min: 1, max: 10, default: 5 },
  fluency: { type: Number, min: 1, max: 10, default: 5 },
  structure_completeness: { type: Number, min: 1, max: 10, default: 5 },
  total: { type: Number, min: 1, max: 10, default: 5 }
})

const interviewRoundSchema = new mongoose.Schema({
  interview_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true, index: true },
  round_number: { type: Number, required: true },
  question: { type: String, required: true },
  question_type: { type: String, enum: ['自我介绍', '项目经历', '专业知识', '情景题', 'HR问题', '追问', '反问', '结束语', '通用', '结束', '自定义'], default: '专业知识' },
  user_answer: { type: String, default: '' },
  user_answer_audio_url: { type: String },
  answer_duration_seconds: { type: Number, default: 0 },
  follow_up_count: { type: Number, default: 0 },
  follow_ups: [followUpSchema],
  ai_feedback: { type: String },
  round_score: roundScoreSchema,
  round_comment: { type: String },
  /* 本轮分数是否为「AI 调用失败时的兜底分」。
     兜底分是固定 6/10 的占位值，不代表对回答的真实评价：
       - 计入加权平均 → 报告分数被静默拉向 6 分（失真）
       - 标注为已评分 → 报告点评与实际不符
     因此报告生成时会尝试对这些轮次补评（见 scoreService 的 rescore），
     补评成功则清掉本标记，补评仍失败就把该轮排除在统计之外。 */
  score_fallback: { type: Boolean, default: false },
  created_at: { type: Date, default: Date.now }
})

interviewRoundSchema.index({ interview_id: 1, round_number: 1 }, { unique: true })

// 对话数据字段级加密（AES-256-GCM，见 utils/fieldCrypto.js）：
// 题目、用户回答、AI 反馈、轮次点评、追问的问题与回答均加密落库；
// 历史明文读取时自动透传兼容，写入时自动转密。
require('../utils/fieldCrypto').applyFieldEncryption(interviewRoundSchema, [
  'question',
  'user_answer',
  'ai_feedback',
  'round_comment',
  'follow_ups[].question',
  'follow_ups[].user_answer'
])

module.exports = mongoose.model('InterviewRound', interviewRoundSchema)
