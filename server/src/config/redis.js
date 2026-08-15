const Redis = require('ioredis')
const config = require('./index')
const logger = require('../utils/logger')

let redis = null

/**
 * 连接 Redis
 * 失败时返回 null（不抛错），由调用方（sessionManager/contentSecurity）降级为内存实现。
 * 依据开发文档 §3.4：依赖服务不可用时降级而非崩溃。
 */
const connectRedis = async () => {
  if (redis) return redis

  redis = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    // 禁用无限重连，失败后进入降级（内存会话），避免日志刷屏
    retryStrategy: () => null,
    lazyConnect: true
  })

  redis.on('error', (err) => {
    logger.error(`Redis 不可用，会话降级为内存模式: ${err.message}`)
  })

  try {
    await redis.connect()
    logger.info('Redis 连接成功')
  } catch {
    logger.error('Redis 连接失败，已降级为内存会话模式')
    redis = null
  }
  return redis
}

const getRedis = () => redis

module.exports = { connectRedis, getRedis }