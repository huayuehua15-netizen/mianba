/**
 * SSE AI 调用专用的 per-userId 限流中间件
 *
 * 修复 P1-8：全局限流 100/分钟是粗粒度的，容易被同一用户高并发刷爆。
 * 这里按用户维度的滑动窗口限制：
 *   - 60 秒内同一 userId 最多 8 次 submitAnswer 调用
 *   - AI 调用一次耗 30-60s，AI 调用预算保护的关键点
 *
 * 限制放 putInMemory 实现（无依赖、零配置），多实例部署时退化为"单实例限流"
 * ——分布式场景下请换成 Redis INCR + EXPIRE。
 */
const logger = require('./logger')

// userId -> [timestamp, timestamp, ...]
const buckets = new Map()

// 定期清理过期 bucket（防内存泄漏）
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  const WINDOW = 60 * 1000
  const clean = (buckets) => {
    for (const [key, arr] of buckets) {
      const filtered = arr.filter(t => now - t < WINDOW)
      if (filtered.length === 0) buckets.delete(key)
      else buckets.set(key, filtered)
    }
  }
  clean(buckets)
  clean(ipBuckets)
}, CLEANUP_INTERVAL_MS)
cleanupTimer.unref() // 不阻止进程退出

/**
 * 创建 per-userId 滑动窗口限流中间件
 * @param {number} maxPerWindow 窗口内最大允许次数
 * @param {number} windowMs 窗口大小 ms
 */
const createUserRateLimiter = (maxPerWindow = 8, windowMs = 60 * 1000) => {
  return (req, res, next) => {
    const userId = req.userId
    if (!userId) return next() // 未鉴权请求交给 auth middleware 处理

    const now = Date.now()
    const arr = buckets.get(userId) || []
    const recent = arr.filter(t => now - t < windowMs)

    if (recent.length >= maxPerWindow) {
      const oldest = recent[0]
      const retryAfterSec = Math.ceil((windowMs - (now - oldest)) / 1000)
      logger.warn(`[SSE 限流] userId=${userId} 60s 内 ${recent.length} 次，超过 ${maxPerWindow}`)
      res.setHeader('Retry-After', String(retryAfterSec))
      return res.status(429).json({
        code: 429,
        message: `请求过于频繁，请 ${retryAfterSec} 秒后再试`,
        data: null
      })
    }

    recent.push(now)
    buckets.set(userId, recent)
    next()
  }
}

// IP -> [timestamp, ...]：登录类接口在鉴权之前执行，没有 userId，
// 只能按 IP 限流（NAT/代理下同 IP 多用户会共享配额，所以阈值放宽）
const ipBuckets = new Map()

/**
 * 创建 per-IP 滑动窗口限流中间件（用于鉴权前的接口，如 /auth/login）
 * @param {number} maxPerWindow 窗口内最大允许次数
 * @param {number} windowMs 窗口大小 ms
 */
const createIpRateLimiter = (maxPerWindow = 20, windowMs = 60 * 1000) => {
  return (req, res, next) => {
    // 取真实 IP：反向代理场景下信任 X-Forwarded-For 首段
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'unknown'
    const now = Date.now()
    const arr = ipBuckets.get(ip) || []
    const recent = arr.filter(t => now - t < windowMs)

    if (recent.length >= maxPerWindow) {
      const oldest = recent[0]
      const retryAfterSec = Math.ceil((windowMs - (now - oldest)) / 1000)
      logger.warn(`[IP 限流] ip=${ip} 60s 内 ${recent.length} 次，超过 ${maxPerWindow}`)
      res.setHeader('Retry-After', String(retryAfterSec))
      return res.status(429).json({
        code: 429,
        message: `请求过于频繁，请 ${retryAfterSec} 秒后再试`,
        data: null
      })
    }

    recent.push(now)
    ipBuckets.set(ip, recent)
    next()
  }
}

module.exports = { createUserRateLimiter, createIpRateLimiter }
