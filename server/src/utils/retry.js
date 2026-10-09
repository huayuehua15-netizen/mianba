/**
 * 上游瞬时故障重试（百炼 / 第三方 REST 通用）
 *
 * 为什么要有这个文件：2026-10-08 排查真机「语音识别不可用」时确认，
 * TTS 与 ASR 共用同一把百炼 key，每轮 AI 回答后 TTS 会 ≤8 段并行预合成
 * （见 interviewService 的 fire-and-forget prefetch），短窗突发很容易触发
 * 百炼的频次限流。TTS 有退避重试所以会自愈，而 asrService 当时是单次 axios，
 * 一次瞬时 429 就直接 502 给前端 —— 表现就是「第一次能用，第二次突然不可用」。
 * 这里把「哪些错该重试 + 退避节奏」收敛成一份实现，TTS/ASR 共用，
 * 避免两处各写一套后行为漂移（TTS 原来那份 2026-09-19 踩过「瞬时错不重试」的坑）。
 */
const logger = require('./logger')

/**
 * 是否属于「重试一下大概率就好」的错误
 * - 5xx / 429：上游网关或限流
 * - 无 response 的网络类错误：超时、连接重置、DNS 抖动
 * - 其余（4xx 参数错误等）重试无意义
 */
const isTransientError = (e) => {
  if (!e) return false
  if (e.response) {
    const status = e.response.status
    return status === 429 || status >= 500
  }
  const code = e.code || ''
  if (['ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET', 'ENETUNREACH', 'EAI_AGAIN', 'ECONNREFUSED'].includes(code)) return true
  return /timeout|network|socket hang up|rate limit/i.test(e.message || '')
}

/** 是否被上游限流（百炼 429：message 里可能是 Requests rate limit exceeded / Throttling） */
const isRateLimited = (e) => {
  if (!e) return false
  if (e.response && e.response.status === 429) return true
  const msg = String((e.response && e.response.data && e.response.data.message) || e.message || '')
  return /rate limit|throttl|限流|Too Many Requests/i.test(msg)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * 带退避的调用包装（默认最多 3 次尝试 = 首次 + 2 次重试）
 * @param {Function} fn 每次尝试执行的异步函数（attempt 从 0 开始）
 * @param {object} opts
 *   label        日志前缀，如 'ASR 识别'
 *   maxAttempts  总尝试次数，默认 3
 *   rateLimitDelayMs / transientDelayMs  基准退避（按 (attempt+1) 递增）
 *   shouldRetry  自定义可重试判定，默认 isTransientError
 * @returns fn 的返回值；全部失败时抛出最后一次错误
 */
const withRetry = async (fn, opts = {}) => {
  const {
    label = '上游调用',
    maxAttempts = 3,
    rateLimitDelayMs = 1200,
    transientDelayMs = 600,
    shouldRetry = isTransientError
  } = opts
  let lastErr = null
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn(attempt)
    } catch (e) {
      lastErr = e
      const retryable = shouldRetry(e)
      if (!retryable || attempt >= maxAttempts - 1) throw e
      const limited = isRateLimited(e)
      const delay = (limited ? rateLimitDelayMs : transientDelayMs) * (attempt + 1)
      logger.warn(
        `${label} 第 ${attempt + 1} 次失败（${limited ? '限流' : '瞬时'}），${delay}ms 后重试：` +
        `${String((e && e.message) || e).slice(0, 120)}`
      )
      await sleep(delay)
    }
  }
  throw lastErr
}

module.exports = { withRetry, isTransientError, isRateLimited }
