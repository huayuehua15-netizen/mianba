/**
 * AI 调用专用的 per-userId 限流中间件
 *
 * 修复 P1-8：全局限流 100/分钟是粗粒度的，容易被同一用户高并发刷爆。
 * 这里按用户维度的滑动窗口限制：
 *   - 60 秒内同一 userId 最多 8 次 submitAnswer 调用
 *   - AI 调用一次耗 30-60s，AI 调用预算保护的关键点
 *
 * 2026-10-08 修：旧版 buckets 是**模块级单例**且 key 只有 userId，5 个路由
 * （ASR 15/min、SSE answer 8/min、建面试 5/min、快速练习 10/min、TTS 20/min）
 * 共用同一个数组 —— 各自拿「共享长度」去比自己的阈值，等于每条限流都在偷别的
 * 路由的配额：一次语音作答 +1、一次提交回答 +1、一次 TTS +1，互相挤占。
 * 现在按「限流器实例」分配独立 bucket，配额互不干扰。
 *
 * 实现放在内存（无依赖、零配置），多实例部署时退化为"单实例限流"
 * ——分布式场景下请换成 Redis INCR + EXPIRE。
 */
const logger = require('./logger')

// bucket 名 -> (key -> [timestamp, ...])；每个限流器一个独立命名空间
const bucketStore = new Map()
let limiterSeq = 0

// 定期清理过期 bucket（防内存泄漏）
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  // 各限流器窗口不同，按最长窗口（5 分钟）兜底清理即可
  const MAX_WINDOW = 5 * 60 * 1000
  const clean = (buckets) => {
    for (const [key, arr] of buckets) {
      const filtered = arr.filter(t => now - t < MAX_WINDOW)
      if (filtered.length === 0) buckets.delete(key)
      else buckets.set(key, filtered)
    }
  }
  for (const buckets of bucketStore.values()) clean(buckets)
  clean(ipBuckets)
}, CLEANUP_INTERVAL_MS)
cleanupTimer.unref() // 不阻止进程退出

/**
 * 创建 per-userId 滑动窗口限流中间件
 * @param {number} maxPerWindow 窗口内最大允许次数
 * @param {number} windowMs 窗口大小 ms
 * @param {string} scope 限流器标识（日志/独立配额用），缺省自动编号
 */
const createUserRateLimiter = (maxPerWindow = 8, windowMs = 60 * 1000, scope = '') => {
  const buckets = new Map()
  const name = scope || `limiter#${++limiterSeq}`
  bucketStore.set(name, buckets)

  return (req, res, next) => {
    const userId = req.userId
    if (!userId) return next() // 未鉴权请求交给 auth middleware 处理

    const now = Date.now()
    const arr = buckets.get(userId) || []
    const recent = arr.filter(t => now - t < windowMs)

    if (recent.length >= maxPerWindow) {
      const oldest = recent[0]
      const retryAfterSec = Math.ceil((windowMs - (now - oldest)) / 1000)
      logger.warn(`[限流] ${name} userId=${userId} ${Math.round(windowMs / 1000)}s 内 ${recent.length} 次，超过 ${maxPerWindow}`)
      res.setHeader('Retry-After', String(retryAfterSec))
      return res.status(429).json({
        code: 429,
        message: `请求过于频繁，请 ${retryAfterSec} 秒后再试`,
        data: null,
        scope: name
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
    /* IP 一律取 req.ip —— 由 app.js 的 `app.set('trust proxy', ...)`（config.trustProxy）
       统一决定是否信任 X-Forwarded-For。
       安全要点（P0，2026-10-08 修复）：旧实现手工读 `req.headers['x-forwarded-for']` 首段，
       它**完全绕过 express 的 trust proxy 开关**。而本项目线上没有反向代理
       （见 docs/HANDOFF.md §0.40 D：mianba-app 直接 0.0.0.0:3100 对外，TRUST_PROXY 关闭），
       于是这个头就是纯客户端可控的：攻击者每次请求换一个 XFF，每个请求都落到不同 bucket，
       recent.length 恒为 1，/auth/login 的 20 次/分钟形同虚设 —— 可无限刷微信
       jscode2session 配额并批量建号。
       改走 req.ip 后：未开 trust proxy 时 express 只认 socket 真实地址，伪造 XFF 无效；
       真有 nginx/relay 前置时按文档设置 TRUST_PROXY=1 即可正确取到真实客户端 IP。 */
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown'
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
