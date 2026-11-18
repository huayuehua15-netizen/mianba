const Redis = require('ioredis')
const config = require('./index')
const logger = require('../utils/logger')

let redis = null

/**
 * 连接 Redis
 * 失败时返回客户端（后台自动重连），由调用方（sessionManager/contentSecurity/distributedLock）
 * 通过 getRedis() 的 ready 判定降级为内存实现。
 * 依据开发文档 §3.4：依赖服务不可用时降级而非崩溃。
 */
const connectRedis = async () => {
  if (redis) return redis

  redis = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    /* 修复（实测复现）：旧实现 retryStrategy: () => null —— 运行中一旦掉线，
       客户端永久停在 end 状态，Redis 服务恢复后也**不会重连**（实测：docker stop/start
       后 status 仍是 end、PING 仍失败），会话/分布式锁/内容安全 token 缓存
       全部静默降级到重启进程为止（Mongo 侧有 scheduleReconnect 自愈，Redis 侧没有）。
       改为有界退避：前 30 次按 500ms 递增（封顶 5s，约 1 分钟内快速试探），
       之后固定 10s（覆盖容器重启/网络抖动/Redis 升级这类几分钟内的中断，
       也避免无限高频重试刷日志）。 */
    retryStrategy: (times) => (times > 30 ? 10000 : Math.min(500 * times, 5000)),
    lazyConnect: true
  })

  redis.on('error', (err) => {
    logger.error(`Redis 不可用（后台将持续自动重连）: ${err.message}`)
  })
  redis.on('ready', () => {
    logger.info('Redis 连接就绪（首次连接或掉线后已自动恢复）')
  })

  try {
    await redis.connect()
    logger.info('Redis 连接成功')
  } catch {
    /* 初始连接失败：不再把客户端置 null（旧实现置 null 后即使后台重连成功
       也永远取不回来）。客户端在后台按上面的退避策略持续重连；
       getRedis() 只在 status==='ready' 时返回客户端，重连成功前调用方
       仍按「无 Redis」瞬时降级（与旧行为一致），恢复后自动切回。 */
    logger.error('Redis 初始连接失败，已进入后台自动重连（期间按无 Redis 降级）')
  }
  return redis
}

/* 调用方语义保持不变：拿不到可用连接 → null（调用方瞬时降级，fail-fast）。
   修复前：初始失败后 redis 变量为 null（永不恢复）、运行中掉线后返回死客户端
   （每个命令都要等连接错误才能进降级 catch）；
   现在统一按 ready 判定 —— 掉线/重连期间为 null（快速失败），
   恢复后自动返回可用客户端（自愈）。 */
const getRedis = () => (redis && redis.status === 'ready' ? redis : null)

module.exports = { connectRedis, getRedis }
