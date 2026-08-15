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

  // 5 秒超时：避免 Mongo 未启动时挂起 30 秒（mongoose 默认 serverSelectionTimeoutMS=30000）
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve(null), Number(config.mongodbConnectTimeoutMs || 5000))
  })

  try {
    const conn = await Promise.race([
      mongoose.connect(config.mongodbUri),
      timeout
    ])
    if (!conn) {
      degraded = true
      logger.error(`MongoDB 连接超时（${config.mongodbUri}），进入降级模式：数据库接口将不可用，内存/Redis 能力不受影响`)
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
 */
const reconnect = async () => {
  if (dbConnection) return dbConnection
  degraded = false
  return connectDB()
}

module.exports = { connectDB, mongoose, isDBDegraded, reconnect }