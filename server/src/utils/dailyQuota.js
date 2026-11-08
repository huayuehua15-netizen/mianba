/**
 * 每日面试场次限额（v31 新增）
 * ============================================================================
 * 产品规则：每人每天最多创建 10 场模拟面试，次日 0 点（北京时间）重置。
 * 全程不收费，限额只为防止单用户刷爆 AI/TTS 额度、影响其他用户可用性。
 *
 * 【为什么按「当天已创建的场次」而不是单独维护一张计数表】
 *   Interview 集合本身就带 started_at，按它统计天然与真实数据一致：
 *   · 不会出现「计数表和实际记录对不上」的双写不一致
 *   · 用户删掉面试记录后，计数会**如实下降** —— 这是正确的：
 *     他确实没有留下 10 场面试，没必要继续挡他
 *   · 少一张表、少一次写入，也少一个可能的 bug
 *
 * 【为什么必须按北京时间切天，不能用 UTC 或服务器本地时区】
 *   用户在中国，认知里的「一天」是 00:00–24:00（东八区）。
 *   若按 UTC 算，重置时刻会落在北京时间早上 8 点 ——
 *   用户早上 7 点想练习时仍是「昨天」的额度，会看到莫名其妙的限额提示。
 *   服务器时区则完全不可控（容器默认 UTC、本地开发可能 +8），
 *   所以这里**显式**按 UTC+8 计算，与服务器时区无关。
 */
const Interview = require('../models/Interview')
const logger = require('./logger')

/** 每日免费场次上限（产品规则：全程不收费，仅防滥用） */
const DAILY_INTERVIEW_LIMIT = Number(process.env.DAILY_INTERVIEW_LIMIT || 10)

/** 东八区偏移（毫秒） */
const CST_OFFSET_MS = 8 * 60 * 60 * 1000

/**
 * 取指定时刻所属「北京时间的自然日」的起止时刻（返回 UTC Date）
 * 例：北京时间 2026-10-11 15:30 → [2026-10-10T16:00:00Z, 2026-10-11T16:00:00Z)
 */
const cstDayRange = (now = new Date()) => {
  // 先把时间轴平移到「北京时间的墙上时钟」，取整日后，再平移回 UTC
  const shifted = new Date(now.getTime() + CST_OFFSET_MS)
  const y = shifted.getUTCFullYear()
  const m = shifted.getUTCMonth()
  const d = shifted.getUTCDate()
  const startUtc = Date.UTC(y, m, d) - CST_OFFSET_MS
  return { start: new Date(startUtc), end: new Date(startUtc + 24 * 60 * 60 * 1000) }
}

/**
 * 查该用户今天已创建多少场
 * @returns {Promise<number>}
 */
const getTodayCount = async (userId, now = new Date()) => {
  const { start, end } = cstDayRange(now)
  return Interview.countDocuments({
    user_id: userId,
    started_at: { $gte: start, $lt: end }
  })
}

/**
 * 取该用户今日剩余场次与重置信息（供前端展示）
 * @returns {Promise<{limit:number, used:number, remaining:number, resetAt:Date}>}
 */
const getDailyQuota = async (userId, now = new Date()) => {
  const { end } = cstDayRange(now)
  let used = 0
  try {
    used = await getTodayCount(userId, now)
  } catch (e) {
    /* 【限流器不允许 fail-open】
       原实现在 countDocuments 失败时返回 remaining=limit（等于放行），
       理由是「宁可少拦一次也别把用户挡在门外」。但风险不对等：
       · 少拦一次的代价是真实的 AI 首题 + 多段 TTS 预合成费用，且 DB 抖动
         期间可被重复触发，等于这道唯一的防滥用闸门完全失效；
       · 多拦一次的代价只是一次「稍后再试」。
       因此统计失败时返回 remaining=0，由 assertDailyQuota 抛 429。
       注意：这里**不抛异常**，仍返回结构完整的 quota，避免 quota 查询接口
       （GET /interviews/quota）因为一次 DB 抖动变成 500。 */
    logger.warn(`每日额度统计失败，本轮保守拒绝: userId=${userId} ${e.message}`)
    return {
      limit: DAILY_INTERVIEW_LIMIT,
      used: 0,
      remaining: 0,
      resetAt: end,
      // 标记降级：调用方/前端可据此把文案从「今日已用完」改成「服务繁忙，请稍后再试」
      degraded: true
    }
  }
  const remaining = Math.max(0, DAILY_INTERVIEW_LIMIT - used)
  return { limit: DAILY_INTERVIEW_LIMIT, used, remaining, resetAt: end }
}

/**
 * 断言今日额度未用尽，用尽则抛出带业务码的错误
 * code='DAILY_LIMIT_REACHED'，由调用方转成 429 响应。
 */
const assertDailyQuota = async (userId, now = new Date()) => {
  const quota = await getDailyQuota(userId, now)
  if (quota.remaining <= 0) {
    /* 额度真的用完 vs 统计接口抖动，是两件完全不同的事，文案必须分开：
       告诉一个「只用了 2 场」的用户「今日 10 场已用完」会让他反复重试并怀疑数据丢了。 */
    const degraded = !!quota.degraded
    const err = new Error(
      degraded
        ? '服务繁忙，暂时无法开始新的面试，请稍后再试'
        : `今天的 ${quota.limit} 场免费模拟面试已用完，明天 0 点自动恢复。`
    )
    // 降级用独立业务码，前端可据此选择「稍后重试」而非「明天再来」
    err.code = degraded ? 'QUOTA_CHECK_UNAVAILABLE' : 'DAILY_LIMIT_REACHED'
    err.statusCode = degraded ? 503 : 429
    err.quota = quota
    throw err
  }
  return quota
}

module.exports = {
  DAILY_INTERVIEW_LIMIT,
  cstDayRange,
  getTodayCount,
  getDailyQuota,
  assertDailyQuota
}
