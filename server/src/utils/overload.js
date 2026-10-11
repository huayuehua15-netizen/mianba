/**
 * 上游过载（限流 / 5xx）识别与友好降级文案
 *
 * 背景（上线前加固）：
 * TTS（百炼 CosyVoice）与 ASR（qwen3-asr-flash）**共用同一把百炼 API Key**，
 * 同时在线的用户一多，上游就会返回 429（Requests rate limit exceeded / Throttling）
 * 或 500/502/503/504。重试（utils/retry.js）只能兜住「瞬时抖动」这一层，
 * 重试耗尽后错误会原样上抛，最终把 axios 的原始技术文案弹给用户，例如
 *   "timeout of 30000ms exceeded" / "Request failed with status code 429"
 * —— 用户会以为是小程序 bug，而不是「人太多，稍后再试或先用文字作答」。
 *
 * 本模块只负责两件事，**不参与重试判定**（withRetry 的重试逻辑保持原样，
 * 降级判定只发生在「重试耗尽之后」）：
 *   1) isOverloadError(err)   识别「上游过载」这一类错误
 *   2) toOverloadError(err)   命中时把错误改写成 code='UPSTREAM_OVERLOAD'
 *      + 友好中文 message，供路由层映射成 HTTP 503
 *
 * 为什么状态码要读多个来源：本项目里错误对象有三种形态，
 * 漏掉任何一种都会让降级在真机上失效：
 *   - axios 原生错误：err.response.status（ASR/TTS 的 axios.post）
 *   - 被中间层重新包装/合并过的错误（如 request 封装、AppError 风格）：
 *     err.status / err.statusCode
 *   - 上游把错误码放在响应体里：err.response.data.status / .code
 */

/** 统一错误码：路由层据此返回 503 与友好文案 */
const OVERLOAD_CODE = 'UPSTREAM_OVERLOAD'

/** 对用户的友好提示（不出现任何技术术语，并给出可行动的替代方案） */
const OVERLOAD_MESSAGE = '当前使用人数较多，语音服务暂时繁忙，请稍后再试或先用文字作答'

// 上游过载的状态码：429 限流 + 5xx 网关/服务端故障
const OVERLOAD_STATUS = [429, 500, 502, 503, 504]

// 无 HTTP 响应时的网络/超时错误码（axios 在超时、连接被重置时只给 code）
const OVERLOAD_CODES = ['ECONNRESET', 'ETIMEDOUT', 'ECONNABORTED']

/**
 * 限流关键词（大小写不敏感）。
 * 覆盖：百炼 "Requests rate limit exceeded" / "Throttling.RateQuota"、
 * 通用网关 "Too Many Requests"、配额与并发超限（quota / concurrency），
 * 以及中文上游常见的「限流 / 并发 / 频率超限」表述。
 * 刻意不写 "timeout"：单次超时更可能是用户网络问题，由 withRetry 处理，
 * 只有重试耗尽后**上游仍不可用**才走降级，避免把偶发抖动也判成过载。
 */
const OVERLOAD_PATTERN = /throttl|rate limit|quota|concurrency|too many requests|限流|并发|频率超限/i

// 状态码取值：数字、字符串数字（'503'）都认；0/NaN 视为未知
const toStatus = (v) => {
  if (v === null || v === undefined) return 0
  const n = typeof v === 'number' ? v : parseInt(v, 10)
  return Number.isFinite(n) ? n : 0
}

/** 收集错误对象上所有可能携带状态码的位置，逐个判定 */
const isOverloadStatus = (err) => {
  const candidates = [
    err.status,                                                        // 直接挂在错误上
    err.response && err.response.status,                               // axios 原生
    err.statusCode,                                                    // 部分中间层包装
    err.response && err.response.data && err.response.data.status,     // 上游把状态码放在 body
    err.response && err.response.data && err.response.data.code
  ]
  return candidates.some((c) => OVERLOAD_STATUS.includes(toStatus(c)))
}

/** 上游过载时，日志里该留存的原始技术信息（给排查用，不给用户看） */
const upstreamDetail = (err) => {
  if (!err) return ''
  const r = err.response || {}
  const data = r.data || {}
  const parts = [
    r.status ? `HTTP ${r.status}` : (err.status ? `HTTP ${err.status}` : ''),
    data.code ? `code=${data.code}` : '',
    err.code ? `err.code=${err.code}` : '',
    (data.message || err.message) ? String(data.message || err.message).slice(0, 200) : ''
  ].filter(Boolean)
  return parts.join(' | ')
}

/**
 * 是否属于「上游过载」
 * 命中任一条件即为 true：
 *   - 状态码为 429 / 500 / 502 / 503 / 504（err.status / err.response.status / err.statusCode）
 *   - 网络类错误码 ECONNRESET / ETIMEDOUT / ECONNABORTED
 *   - message（含响应体 message）命中限流/配额/并发关键词
 * @param {Error|object} err
 * @returns {boolean}
 */
const isOverloadError = (err) => {
  if (!err || typeof err !== 'object') return false
  if (isOverloadStatus(err)) return true
  if (OVERLOAD_CODES.includes(err.code)) return true
  // message 取错误自身与上游响应体，两处都可能命中
  const msg = [
    err.message,
    err.response && err.response.data && err.response.data.message,
    err.response && err.response.data && err.response.data.code
  ].filter((s) => typeof s === 'string' && s).join(' ')
  return OVERLOAD_PATTERN.test(msg)
}

/** 过载时返回统一错误码，否则返回 null（供路由层快速判定） */
const toOverloadCode = (err) => (isOverloadError(err) ? OVERLOAD_CODE : null)

/**
 * 把（判定为过载的）错误**原地改写**成友好降级错误：code + 友好中文 message。
 * 原始技术信息保留在 upstreamMessage / upstreamDetail 上，只进日志、不进响应。
 * 非过载错误原样返回，不做任何改动。
 * @param {Error|object} err
 * @returns {Error} 同一个错误对象（保证调用方 catch 里的变量同步生效）
 */
const markOverload = (err) => {
  const e = err instanceof Error
    ? err
    : new Error(err === null || err === undefined ? OVERLOAD_MESSAGE : String(err))
  if (!e.upstreamMessage) e.upstreamMessage = String(e.message || '')
  if (!e.upstreamDetail) e.upstreamDetail = upstreamDetail(err)
  e.isOverload = true
  e.code = OVERLOAD_CODE
  e.message = OVERLOAD_MESSAGE
  return e
}

/**
 * 过载 → 改写为友好降级错误；非过载 → 原样返回。
 * 用法：catch (e) { throw toOverloadError(e) }（不改动 withRetry 内部逻辑）
 */
const toOverloadError = (err) => (isOverloadError(err) ? markOverload(err) : err)

module.exports = {
  isOverloadError,
  toOverloadCode,
  toOverloadError,
  markOverload,
  upstreamDetail,
  OVERLOAD_CODE,
  OVERLOAD_MESSAGE
}
