const mongoose = require('mongoose')

const dimensionScoreSchema = new mongoose.Schema({
  score: { type: Number, min: 1, max: 10 },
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
  comparison: {
    position_average: { type: Number },
    percentile: { type: Number }
  },
  next_recommendation: { type: String },
  generated_at: { type: Date, default: Date.now }
})

module.exports = mongoose.model('ScoreReport', scoreReportSchema)
