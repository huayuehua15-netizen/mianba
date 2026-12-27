/**
 * 免费体验额度（新用户 5 场面试，走服务端内置模型）
 * ============================================================================
 * 产品规则（2026-12 开源版）：
 *   · 新用户默认获得 FREE_INTERVIEW_QUOTA 场免费面试（用作者内置模型额度）；
 *   · 每创建一场「未带 BYOK 配置」的面试原子扣减 1 次；
 *   · 自带模型（x-llm-config 头）的请求**完全不消耗**免费额度 —— 花的是用户自己的钱；
 *   · 用完后创建面试被拒，引导到「设置 → 模型接入」填自己的 key。
 *
 * 【口径】按「场」扣减而不是按 AI 调用次数：一场面试内部有 6~8 次模型调用
 *   （首题 / 每轮评分 / 报告 / 补评），按次扣 5 次连一场完整面试都不够。
 *
 * 【为什么存 User 字段而不是像 dailyQuota 一样按 Interview 计数】
 *   每日限额按当天创建的场次数（Interview.started_at）统计即可，因为它是
 *   "自然重置"的软限额；免费体验额度是**终身递减**的，必须有一处持久账本。
 *   除非删号重开，否则不重置 —— 删数据（DELETE /user/data）不清零此字段，
 *   防止"清空数据重领额度"绕过。
 */
const User = require('../models/User')
const logger = require('./logger')

/** 免费场次数（可通过环境变量调整，开源部署者可自行定价自己的内置额度） */
const FREE_INTERVIEW_QUOTA = Number(process.env.FREE_INTERVIEW_QUOTA || 5)

/**
 * 存量用户字段初始化：free_interview_quota 字段缺失的历史用户，
 * 第一次触碰时补成满额（与 schema default 同源）。幂等，多次调用无副作用。
 */
const ensureInitialized = async (userId) => {
  await User.updateOne(
    { _id: userId, free_interview_quota: { $exists: false } },
    { $set: { free_interview_quota: FREE_INTERVIEW_QUOTA } }
  )
}

/**
 * 原子扣减 1 场免费额度（仅创建面试时调用）
 * @returns {number} 剩余场次；-1 表示额度已用尽（未扣减）
 */
const consumeFreeInterview = async (userId) => {
  await ensureInitialized(userId)
  /* 条件更新保证原子性：并发创建（有分布式锁但锁粒度是单场面试）
     也绝不会把余额扣成负数 —— $gt: 0 是扣减门槛本身。 */
  const doc = await User.findOneAndUpdate(
    { _id: userId, free_interview_quota: { $gt: 0 } },
    { $inc: { free_interview_quota: -1 } },
    { new: true, select: 'free_interview_quota' }
  )
  if (!doc) {
    logger.info(`免费额度用尽，拒绝创建内置模型面试: userId=${userId}`)
    return -1
  }
  return doc.free_interview_quota
}

/**
 * 退还 1 场免费额度（创建失败时调用）
 * 为什么必须有：扣减发生在建会话之前（防并发超扣），但 createInterview 仍可能
 * 因为模型枚举校验、题库缺失、AI 异常之后的落库失败等原因抛错。
 * 不退还的话，用户什么都没得到却白丢一次体验额度 —— E2E 实测过：
 * interview_type 传了非法枚举返回 400，额度却已经从 5 变成 4。
 * 上限保护：最多退到初始额度，避免反复失败刷出超额。
 */
const refundFreeInterview = async (userId) => {
  try {
    await User.updateOne(
      { _id: userId, free_interview_quota: { $lt: FREE_INTERVIEW_QUOTA } },
      { $inc: { free_interview_quota: 1 } }
    )
  } catch (e) {
    // 退还失败只记日志：此时用户少了一次额度，但不能因为退款失败把原始错误盖掉
    logger.error(`免费额度退还失败（用户可能白丢一次）: userId=${userId}, ${e.message}`)
  }
}

/**
 * 查询剩余免费场次（展示用，不扣减）
 * 查询失败抛给调用方：展示链路不 fail-open，也不 fail-closed，由调用方降级。
 */
const getFreeRemaining = async (userId) => {
  await ensureInitialized(userId)
  const doc = await User.findById(userId).select('free_interview_quota').lean()
  return doc?.free_interview_quota ?? FREE_INTERVIEW_QUOTA
}

module.exports = { FREE_INTERVIEW_QUOTA, consumeFreeInterview, refundFreeInterview, getFreeRemaining }
