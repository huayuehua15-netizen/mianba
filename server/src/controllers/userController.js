const User = require('../models/User')
const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const ScoreReport = require('../models/ScoreReport')
const CustomQuestion = require('../models/CustomQuestion')
const { success } = require('../utils/response')
const aiService = require('../services/aiService')
const logger = require('../utils/logger')

// 统一按东八区（小程序用户所在时区）计算日期，避免 server 部署在 UTC 时统计日历/连续天数错位一天
const TZ_OFFSET_MS = 8 * 60 * 60 * 1000

/** 将日期转为东八区 YYYY-MM-DD */
const toDateKey = (d) => {
  const date = d instanceof Date ? d : new Date(d)
  const shifted = new Date(date.getTime() + TZ_OFFSET_MS)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 计算连续练习天数
 * 规则：东八区「今天」有练习则从今天起算，否则从昨天起算；向前连续存在则累加
 */
const calcStreak = (dateSet) => {
  if (!dateSet || dateSet.size === 0) return 0
  // 以东八区“今天”为基准（getUTCDate 前先把本地时间进位 +8h，等价于取 UTC+8 零点）
  const cursor = new Date(Date.now() + TZ_OFFSET_MS)
  cursor.setUTCHours(0, 0, 0, 0)
  const toKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
  if (!dateSet.has(toKey(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
    if (!dateSet.has(toKey(cursor))) return 0
  }
  let streak = 0
  while (dateSet.has(toKey(cursor))) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}

exports.getStats = async (req, res, next) => {
  try {
    const userId = req.userId

    const [interviews, reports] = await Promise.all([
      Interview.find({ user_id: userId, status: 'completed' }),
      ScoreReport.find({ user_id: userId })
    ])

    const totalInterviews = interviews.length
    const totalPracticeMinutes = interviews.reduce((sum, i) => sum + (i.duration_seconds || 0), 0) / 60
    const totalQuestions = interviews.reduce((sum, i) => sum + (i.completed_rounds || 0), 0)
    const averageScore = reports.length > 0
      ? Math.round(reports.reduce((sum, r) => sum + r.total_score, 0) / reports.length * 10) / 10
      : 0

    // 各维度平均分
    const dimensionScores = {}
    const dimensions = ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
    dimensions.forEach(dim => {
      const scores = reports.map(r => r.dimension_scores?.[dim]?.score).filter(s => s != null)
      dimensionScores[dim] = scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 10) / 10
        : 0
    })

    // 近30天分数趋势（按日期升序，同日取平均）
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const recentReports = reports.filter(r => r.generated_at >= thirtyDaysAgo)
    const trendMap = new Map()
    recentReports.forEach(r => {
      const date = toDateKey(r.generated_at)
      const item = trendMap.get(date) || { sum: 0, count: 0 }
      item.sum += r.total_score || 0
      item.count += 1
      trendMap.set(date, item)
    })
    const trend = Array.from(trendMap.entries())
      .map(([date, v]) => ({ date, score: Math.round((v.sum / v.count) * 10) / 10 }))
      .sort((a, b) => a.date.localeCompare(b.date))

    // 连续练习天数：以本地日期为单位，从今天（或昨天）向前连续计数
    const practiceDays = new Set(interviews.map(i => toDateKey(i.started_at)))
    const streakDays = calcStreak(practiceDays)

    // 练习热力图数据（近90天，date -> 次数）
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
    const heatmapMap = new Map()
    interviews
      .filter(i => i.started_at >= ninetyDaysAgo)
      .forEach(i => {
        const key = toDateKey(i.started_at)
        heatmapMap.set(key, (heatmapMap.get(key) || 0) + 1)
      })
    const heatmap = Array.from(heatmapMap.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date))

    res.json(success({
      total_interviews: totalInterviews,
      total_practice_minutes: Math.round(totalPracticeMinutes),
      total_questions_answered: totalQuestions,
      average_score: averageScore,
      dimension_scores: dimensionScores,
      streak_days: streakDays,
      recent_trend: trend,
      heatmap
    }))
  } catch (err) {
    next(err)
  }
}

exports.updateProfile = async (req, res, next) => {
  try {
    const { nickname, avatar_url, bio, target_positions, education_stage } = req.body
    const update = {}
    if (nickname !== undefined) update.nickname = String(nickname).slice(0, 30)
    if (avatar_url !== undefined) {
      const avatar = String(avatar_url)
      // 体积校验：超过 750KB（base64 字符数）直接拒绝。
      // 再大就逼近 express.json 的 1mb body 上限，会在到达这里之前 413，给不了友好提示。
      if (avatar.length > 750000) {
        return res.status(400).json({
          code: 400, message: '头像图片过大，请更换更小的图片', data: null
        })
      }
      update.avatar_url = avatar.slice(0, 500000) // 双重保险限制 base64 体积
    }
    if (bio !== undefined) update.bio = String(bio).slice(0, 200)
    if (target_positions !== undefined) update.target_positions = target_positions
    if (education_stage !== undefined) update.education_stage = education_stage

    const user = await User.findByIdAndUpdate(req.userId, update, { new: true })
    res.json(success({
      id: user._id,
      nickname: user.nickname,
      avatar_url: user.avatar_url,
      bio: user.bio || '',
      target_positions: user.target_positions,
      education_stage: user.education_stage
    }))
  } catch (err) {
    next(err)
  }
}

/**
 * 清空我的全部面试数据（隐私合规：用户可删除自己的数据）
 */
exports.clearMyData = async (req, res, next) => {
  try {
    const userId = req.userId
    const interviews = await Interview.find({ user_id: userId }).select('_id')
    const ids = interviews.map(i => i._id)

    await Promise.all([
      InterviewRound.deleteMany({ interview_id: { $in: ids } }),
      ScoreReport.deleteMany({ user_id: userId }),
      Interview.deleteMany({ user_id: userId }),
      // 自定义题目也属用户数据，一并清空（隐私合规：可删除全部数据）
      CustomQuestion.deleteMany({ user_id: userId })
    ])

    // 清理 Redis 中残留的进行中会话
    await Promise.all(ids.map(id => aiService.sessionManager.deleteSession(id).catch(() => {})))

    logger.info(`用户清空数据: user=${userId}, interviews=${ids.length}`)
    res.json(success({ deleted_interviews: ids.length }, '数据已清空'))
  } catch (err) {
    next(err)
  }
}
