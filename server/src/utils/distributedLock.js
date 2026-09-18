/**
 * Redis 分布式锁
 *
 * 用途：替代进程内的 Set/Map 去重，保证多实例（PM2 多 worker / 多容器）下幂等。
 * 设计：基于 Redis 原生命令 SET key value NX PX ttl，单命令原子；
 *       value 为随机 token，释放锁时用 Lua 脚本做 CAS，防止误删别人的锁。
 *
 * 修复历史：
 * - P0-2 报告生成并发：原 `generatingReports = new Set()` 仅在进程内生效，
 *   多实例时 N 个进程会同时触发 AI 调用，重复扣费 + 后写者覆盖报告。
 * - P0-4 面试创建/结束/答题：同样需要跨进程幂等。
 *
 * 降级：Redis 不可用时直接返回 { acquired: true }（拿到锁），由业务层用唯一索引兜底。
 * 这样在 Redis 故障时不会把所有写接口拖死——Mongo 唯一索引（interview_id 上的
 * unique index）依然能挡住重复落库。
 */
const crypto = require('crypto')
const { getRedis } = require('../config/redis')
const logger = require('./logger')

// 释放锁的 Lua 脚本：先 GET 比对 token 再 DEL，避免误删
const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
else
  return 0
end
`

/**
 * 尝试获取一把分布式锁
 * @param {string} key 锁键名，建议格式 "lock:<scope>:<id>"，例如 "lock:report:<interviewId>"
 * @param {number} ttlMs 锁自动过期毫秒数；超过这个时间即使没释放也会自动失效（防死锁）
 * @returns {Promise<{acquired: boolean, token: string, degraded?: boolean}>}
 *          acquired=true 表示拿到锁（业务可继续），acquired=false 表示被别人持有
 */
const acquire = async (key, ttlMs = 60000) => {
  const token = crypto.randomBytes(16).toString('hex')
  try {
    const redis = getRedis()
    if (!redis) {
      // 降级：Redis 不可用时一律放行（acquired=true），由业务唯一索引兜底
      return { acquired: true, token, degraded: true }
    }
    const res = await redis.set(key, token, 'PX', ttlMs, 'NX')
    return { acquired: res === 'OK', token }
  } catch (err) {
    // 降级：Redis 报错也不阻塞业务
    logger.warn(`分布式锁获取失败，降级放行: key=${key}, ${err.message}`)
    return { acquired: true, token, degraded: true, error: err.message }
  }
}

/**
 * 释放锁（仅当 token 匹配时删除，防止把别人的锁误删）
 * @param {string} key
 * @param {string} token acquire 时返回的 token
 * @returns {Promise<boolean>} 是否真的释放成功
 */
const release = async (key, token) => {
  try {
    const redis = getRedis()
    if (!redis || !token) return false
    const res = await redis.eval(RELEASE_SCRIPT, 1, key, token)
    return res === 1
  } catch (err) {
    logger.warn(`分布式锁释放失败: key=${key}, ${err.message}`)
    return false
  }
}

/**
 * 便捷包装：自动获取锁并执行业务，结束自动释放；拿不到锁直接抛 ConflictError。
 * 适用场景：报告生成、面试创建等"同一资源同一时刻只能有一个任务"的接口。
 *
 * @param {string} key 锁键
 * @param {number} ttlMs
 * @param {Function} fn 业务函数 () => Promise<T>
 * @param {Object} opts { conflictMessage } - 拿不到锁时抛错的文案
 * @returns {Promise<T>}
 */
const withLock = async (key, ttlMs, fn, opts = {}) => {
  const { acquired, token, degraded } = await acquire(key, ttlMs)
  if (!acquired) {
    const err = new Error(opts.conflictMessage || '操作正在进行中，请稍后再试')
    err.code = 'CONFLICT'
    err.statusCode = 409
    throw err
  }
  try {
    return await fn()
  } finally {
    if (!degraded) await release(key, token)
  }
}

module.exports = { acquire, release, withLock }
