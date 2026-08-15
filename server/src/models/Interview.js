const mongoose = require('mongoose')

const interviewSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  position_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Position' },
  position_name: { type: String, required: true },
  interview_type: { type: String, enum: ['专升本', '考研复试', '校招', '社招', '自定义'], default: '校招' },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  total_rounds: { type: Number, default: 8 },
  completed_rounds: { type: Number, default: 0 },
  status: { type: String, enum: ['in_progress', 'completed', 'interrupted'], default: 'in_progress' },
  answer_mode: { type: String, enum: ['voice', 'text'], default: 'voice' },
  timer_enabled: { type: Boolean, default: false },
  started_at: { type: Date, default: Date.now },
  completed_at: { type: Date },
  duration_seconds: { type: Number, default: 0 },
  interviewer_persona: { type: String },
  conversation_summary: { type: String },
  // 报告生成后回写，便于列表/统计直接读取
  total_score: { type: Number, min: 0, max: 100 },
  grade: { type: String, enum: ['S', 'A', 'B', 'C', 'D'] }
})

interviewSchema.index({ user_id: 1, created_at: -1 })
interviewSchema.index({ status: 1 })

module.exports = mongoose.model('Interview', interviewSchema)
