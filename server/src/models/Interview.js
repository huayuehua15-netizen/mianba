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
  /* 语音播报音色：创建时由客户端选择，随面试落库。
     此前只存在 Redis 会话里 —— Redis 一旦丢失，从 DB 重建的会话拿不到它，
     服务端预合成回落默认音色，与客户端所选音色的合成哈希必然 miss（实测复现）。 */
  tts_voice: { type: String, default: '' },
  /* 本场的自定义题目队列（创建时写入、逐轮 shift 消费）：
     Redis 丢失后重建会话时按「已问过的」扣除，剩余的继续使用 ——
     否则自定义题功能在会话丢失后被静默丢弃（实测复现：还剩 2 道题、重建后变 []）。 */
  custom_questions: { type: [String], default: [] },
  conversation_summary: { type: String },
  // 报告生成后回写，便于列表/统计直接读取
  total_score: { type: Number, min: 0, max: 100 },
  grade: { type: String, enum: ['S', 'A', 'B', 'C', 'D'] }
})

interviewSchema.index({ user_id: 1, started_at: -1 })
interviewSchema.index({ status: 1 })

// 自定义题目为用户个人内容，字段级加密（AES-256-GCM，见 utils/fieldCrypto.js）。
// 与 CustomQuestion/InterviewRound 同一加密体系；读取走 post('find'/'findOne') 兜底解密。
require('../utils/fieldCrypto').applyFieldEncryption(interviewSchema, ['custom_questions[]'])

module.exports = mongoose.model('Interview', interviewSchema)
