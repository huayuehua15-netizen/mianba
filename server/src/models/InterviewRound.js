const mongoose = require('mongoose')

const followUpSchema = new mongoose.Schema({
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
  created_at: { type: Date, default: Date.now }
})

interviewRoundSchema.index({ interview_id: 1, round_number: 1 }, { unique: true })

module.exports = mongoose.model('InterviewRound', interviewRoundSchema)
