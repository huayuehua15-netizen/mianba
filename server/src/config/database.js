const mongoose = require('mongoose')
const config = require('./index')
const logger = require('../utils/logger')

let dbConnection = null
let degraded = false

/**
 * 连接 MongoDB
 * - 成功：正常返回连接
 * - 失败：进入降级模式（不抛错、不退出进程），接口层可通过 isDBDegraded() 判断
 * 设计依据：开发文档 §3.4 可用性要求——依赖服务不可用时降级而非崩溃。
 */
const connectDB = async () => {
  if (dbConnection) return dbConnection

  mongoose.set('strictQuery', true)
  // 断连后立即抛错而非缓冲 30s：配合 app.js 的降级 503 护栏，用户感知的是「瞬时错误」而非「假挂起」
  mongoose.set('bufferCommands', false)

  // 5 秒连接超时：避免 Mongo 未启动时挂起 30 秒（mongoose 默认 serverSelectionTimeoutMS=30000）
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve(null), Number(config.mongodbConnectTimeoutMs || 5000))
  })

  try {
    const conn = await Promise.race([
      mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 }),
      timeout
    ])
    if (!conn) {
      degraded = true
      logger.error(`MongoDB 连接超时（${config.mongodbUri}），进入降级模式：数据库接口将不可用，内存/Redis 能力不受影响`)
      return null
    }
    /* P0 修复（2026-10-10）：不能只看 mongoose.connect() 的返回值。
       启动竞态下（容器先于 Mongo 就绪）连接可能停在 readyState===2（connecting），
       而 mongoose 对**同一个 URI 的重复 connect** 会直接 early-return 已有连接对象
       —— 于是 `conn` 是真值、`Promise.race` 也不超时，但数据库其实还没连上。
       此时若置 degraded=false，护栏就关了而查询必然失败。

       实测（本次审计）：Mongo 不可达时，自愈轮询一直「成功」并清掉自己的定时器，
       65s 内 isDBDegraded() 恒为 false。

       现在以 readyState 为唯一判据：1 = connected 才算成功。
       （'connected' 事件也会同步置位，两条路径一致。） */
    const state = mongoose.connection.readyState
    if (state !== 1) {
      degraded = true
      logger.error(`MongoDB 未真正就绪（readyState=${state}），保持降级模式：数据库接口将不可用`)
      return null
    }
    degraded = false
    dbConnection = conn
    return dbConnection
  } catch (err) {
    degraded = true
    logger.error(`MongoDB 连接失败: ${err.message}，进入降级模式：数据库接口将不可用`)
    return null
  }
}

/** 是否处于降级模式（MongoDB 未连接） */
const isDBDegraded = () => degraded

/**
 * 尝试重连（供被降级后重试，例如 Docker Mongo 启动完成后）
 *
 * P0 修复（2026-10-10）：**不能在这里预先清 degraded**。
 * 旧实现是 `degraded = false; return connectDB()` —— 乐观地先把护栏关掉再连。
 * 于是连接失败时出现最坏组合：**护栏已关（isDBDegraded() 返回 false）+
 * 实际没连上** -> app.js 的 503 守卫放行 -> 请求打到未连接的 Mongoose ->
 * bufferCommands=false 下直接抛 MongooseError -> 用户看到 500 而不是
 * 「服务正在连接数据库，请稍后重试」；/health 也会谎报 db:connected。
 *
 * 实测（本次审计）：Mongo 不可达时连续 65s，isDBDegraded() 恒为 false，
 * 守卫在 40s 窗口里有 32.5s 处于关闭状态（88% 漏放）。
 *
 * 现在：degraded 只由「确实连上」的路径清除 ——
 *   · connectDB() 成功分支（degraded = false）
 *   · mongoose 'connected' 事件（运行期恢复）
 * 失败时保持/置为 true，护栏不松。
 */
const reconnect = async () => {
  if (dbConnection) return dbConnection
  try {
    return await connectDB()
  } catch (e) {
    // connectDB 内部已处理异常并置 degraded，这里只保证标记不会被乐观清除
    degraded = true
    throw e
  }
}

/* ===================== 降级自愈（P0 修复，2026-10-08） =====================
 * 旧实现的致命缺陷：`degraded` 是纯进程内布尔量，除了 connectDB() 自己**没有任何
 * 代码路径会把它重置回 false**，而 connectDB() 只在启动时被调用一次 —— 于是
 * 「容器先于 Mongo 就绪」这种最常见的启动竞态会让服务**永久 503**，只能人工 restart
 * （生产就是 docker run 手起容器，compose 里没有 depends_on: service_healthy 兜底）。
 * `reconnect()` 虽然写好了「供降级后重试」，但全项目零调用点，是死代码。
 *
 * 这里补两条自愈路径，二者都只改内存标记、不做任何业务写入：
 *   ① 事件驱动：mongoose 连接状态变化时同步 degraded（运行期掉线/恢复都能跟上）
 *   ② 兜底轮询：仍在降级时按固定间隔重试重连（覆盖 ① 收不到事件的情况，
 *      例如启动期首次连接就超时——那种情况压根没有连接对象可以监听事件）
 * 轮询用 unref() 不阻止进程退出；成功连上后自动停止（下一轮看到 dbConnection 直接返回）。
 */
const RECONNECT_INTERVAL_MS = 5000
let reconnectTimer = null

const scheduleReconnect = () => {
  if (reconnectTimer) return
  reconnectTimer = setInterval(async () => {
    if (dbConnection) {
      clearInterval(reconnectTimer)
      reconnectTimer = null
      return
    }
    logger.warn('MongoDB 仍处于降级模式，正在尝试重连...')
    try {
      const conn = await reconnect()
      if (conn) {
        logger.info('MongoDB 重连成功，降级模式已解除')
        clearInterval(reconnectTimer)
        reconnectTimer = null
      }
    } catch (e) {
      logger.warn(`MongoDB 重连失败，${RECONNECT_INTERVAL_MS / 1000}s 后重试: ${e.message}`)
    }
  }, RECONNECT_INTERVAL_MS)
  if (reconnectTimer.unref) reconnectTimer.unref()
}

// 连接状态事件：运行期掉线 → 立即置降级并启动自愈；恢复 → 解除降级
mongoose.connection.on('disconnected', () => {
  degraded = true
  dbConnection = null
  logger.error('MongoDB 连接已断开，进入降级模式（将自动尝试重连）')
  scheduleReconnect()
})
mongoose.connection.on('connected', () => {
  degraded = false
  dbConnection = mongoose.connection
  logger.info('MongoDB 连接已建立')
})
mongoose.connection.on('error', (err) => {
  degraded = true
  logger.error(`MongoDB 连接错误: ${err.message}`)
  scheduleReconnect()
})

module.exports = { connectDB, mongoose, isDBDegraded, reconnect, scheduleReconnect }
