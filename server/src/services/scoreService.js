const ScoreReport = require('../models/ScoreReport')
const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const aiService = require('./aiService')
const logger = require('../utils/logger')
const { ForbiddenError, NotFoundError } = require('../utils/errors')

// 五维权重（文档 §7.5.2）：表达逻辑25% 专业深度30% 应变能力20% 流畅度15% 结构完整性10%
const DIMENSIONS = ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
const WEIGHTS = {
  expression_logic: 2.5,
  professional_depth: 3.0,
  adaptability: 2.0,
  fluency: 1.5,
  structure_completeness: 1.0
}

/**
 * 由总分推导等级（文档 §7.5.2）
 */
const resolveGrade = (total) => {
  if (total >= 90) return 'S'
  if (total >= 80) return 'A'
  if (total >= 70) return 'B'
  if (total >= 60) return 'C'
  return 'D'
}

/**
 * 计算各维度平均分（1-10）
 * @param {Array} scoredRounds 已评分且非自我介绍的轮次
 * @returns {Object} { expression_logic: 7.5, ... }
 */
const calcDimensionAverages = (scoredRounds) => {
  const result = {}
  DIMENSIONS.forEach(dim => {
    if (scoredRounds.length === 0) {
      result[dim] = 0
      return
    }
    const sum = scoredRounds.reduce((acc, r) => {
      const v = Number(r.round_score?.[dim])
      return acc + (Number.isFinite(v) ? v : 5)
    }, 0)
    // 保留一位小数
    result[dim] = Math.round((sum / scoredRounds.length) * 10) / 10
  })
  return result
}

/**
 * 生成评分报告
 */
// 进程内「报告生成中」集合：并发请求避免重复触发 AI 生成（多实例部署下唯一索引仍为最后防线）
const generatingReports = new Set()

exports.generateReport = async (interview_id, user_id) => {
  // 检查是否已存在报告
  const existing = await ScoreReport.findOne({ interview_id })
  if (existing) return existing

  // 并发防重：同一 interview 同一时刻只允许一个生成任务
  if (generatingReports.has(String(interview_id))) {
    // 稍候片刻再查一次（生成通常 30-60s，这里等 1.5s 后重试）
    await new Promise(resolve => setTimeout(resolve, 1500))
    const retried = await ScoreReport.findOne({ interview_id })
    if (retried) return retried
    // 仍在生成中则直接抛错，提示用户稍后查看，避免无限等
    throw new Error('报告正在生成中，请稍后查看')
  }
  generatingReports.add(String(interview_id))
  try {
    return await _generateReport(interview_id, user_id)
  } finally {
    generatingReports.delete(String(interview_id))
  }
}

/**
 * 真正执行报告生成（generateReport 已做并发防重）
 */
const _generateReport = async (interview_id, user_id) => {

  const interview = await Interview.findById(interview_id)
  if (!interview) throw new Error('面试不存在')

  const rounds = await InterviewRound.find({ interview_id }).sort({ round_number: 1 })

  // 收集各轮评分（自我介绍轮不计分）
  const scoredRounds = rounds.filter(r => r.round_score && r.question_type !== '自我介绍')
  const round_scores = scoredRounds.map(r => ({
    round_number: r.round_number,
    question: r.question,
    question_type: r.question_type,
    score: r.round_score
  }))

  // 构建完整对话
  const full_conversation = rounds.map(r => {
    let text = `【第${r.round_number}轮 - ${r.question_type}】\n问：${r.question}\n答：${r.user_answer || '(未回答)'}`
    if (r.follow_ups && r.follow_ups.length > 0) {
      r.follow_ups.forEach((fu, idx) => {
        text += `\n追问${idx + 1}：${fu.question}\n答：${fu.user_answer || '(未回答)'}`
      })
    }
    return text
  }).join('\n\n')

  // 调用AI生成报告
  const aiReport = await aiService.generateScoreReport({
    position_name: interview.position_name,
    interview_type: interview.interview_type,
    total_rounds: interview.total_rounds,
    difficulty: interview.difficulty,
    round_scores,
    full_conversation
  })

  // ===== 五维分数：以本地加权算法为准（文档 §7.5.2），AI 仅提供点评文案 =====
  const dimensionAverages = calcDimensionAverages(scoredRounds)

  // 总分 = Σ(维度均分 × 权重) × 10，四舍五入取整，限定 0-100
  let total_score = 0
  if (scoredRounds.length > 0) {
    const weightedSum = DIMENSIONS.reduce((sum, dim) => sum + dimensionAverages[dim] * WEIGHTS[dim], 0)
    total_score = Math.min(100, Math.max(0, Math.round(weightedSum)))
  } else if (Number.isFinite(Number(aiReport.total_score))) {
    // 无有效轮次评分时回退到 AI 给出的总分
    total_score = Math.min(100, Math.max(0, Math.round(Number(aiReport.total_score))))
  }

  const grade = resolveGrade(total_score)

  // 组装 dimension_scores：{ score, comment }（文档 §5.2.5）
  const dimension_scores = {}
  DIMENSIONS.forEach(dim => {
    const aiDim = aiReport.dimension_comments?.[dim]
    const comment = typeof aiDim === 'string' ? aiDim : (aiDim?.comment || '')
    dimension_scores[dim] = {
      score: dimensionAverages[dim],
      comment
    }
  })

  // 计算同类岗位对比（初期用模拟基准数据）
  const positionAverages = {
    'Java开发': 72, '前端开发': 70, '产品经理': 74, '新媒体运营': 71,
    '会计学': 73, '计算机科学与技术': 72
  }
  const positionAverage = positionAverages[interview.position_name] || 72
  const percentile = Math.min(95, Math.max(5, Math.round((total_score - 50) * 1.5)))

  // 保存报告（并发防重：若唯一索引冲突，说明另一请求已生成，直接返回已有报告）
  let report
  try {
    report = await ScoreReport.create({
      interview_id,
      user_id,
      total_score,
      grade,
      dimension_scores,
      strengths: aiReport.strengths || [],
      weaknesses: aiReport.weaknesses || [],
      suggestions: aiReport.suggestions || [],
      round_comments: aiReport.round_comments || [],
      comparison: { position_average: positionAverage, percentile },
      next_recommendation: aiReport.next_recommendation
    })
  } catch (err) {
    if (err && err.code === 11000) {
      logger.warn(`报告并发生成冲突（E11000），返回已有报告: interview=${interview_id}`)
      report = await ScoreReport.findOne({ interview_id })
      if (!report) throw err
    } else {
      throw err
    }
  }

  // 回写面试总分，供列表/统计使用
  try {
    await Interview.findByIdAndUpdate(interview_id, { total_score, grade })
  } catch (e) {
    logger.warn(`回写面试总分失败: ${e.message}`)
  }

  logger.info(`评分报告生成成功: interview=${interview_id}, score=${total_score}, grade=${grade}`)
  return report
}

/**
 * 获取报告
 */
exports.getReport = async (interview_id, user_id) => {
  // 归属校验：报告/面试必须属于该用户，防止越权读取他人报告（分享链接/ID 透传）
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) {
    throw new ForbiddenError('无权访问此报告')
  }

  let report = await ScoreReport.findOne({ interview_id })
  if (!report && interview.status === 'completed') {
    // 面试已结束但报告缺失（上次生成失败 / 历史遗留）：触发生成
    report = await exports.generateReport(interview_id, user_id)
  }
  // 面试进行中：不生成，避免用不完整对话产出「半成品报告」且之后永不重算。
  // 报告页本身有「报告还没准备好 → 重新加载」的恢复出口。
  return report
}

/**
 * 计算总分（本地算法，用于校验与统计复用）
 */
exports.calculateTotalScore = (rounds) => {
  const scoredRounds = (rounds || []).filter(r => r.round_score && r.question_type !== '自我介绍')
  if (scoredRounds.length === 0) return 0

  const averages = calcDimensionAverages(scoredRounds)
  const weightedSum = DIMENSIONS.reduce((sum, dim) => sum + averages[dim] * WEIGHTS[dim], 0)
  return Math.min(100, Math.max(0, Math.round(weightedSum)))
}

exports.resolveGrade = resolveGrade
exports.DIMENSIONS = DIMENSIONS
exports.WEIGHTS = WEIGHTS
