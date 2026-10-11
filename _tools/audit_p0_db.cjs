/**
 * P0-2 修复验证：Mongo 不可达时，降级护栏必须**始终开启**
 *
 * 审计原始测量：65s 内 isDBDegraded() 恒为 false（守卫关闭率 88%）。
 * 修复后必须恒为 true —— 否则用户会看到 500 而不是「服务正在连接数据库」。
 *
 * 用法：cd server && node ../_tools/audit_p0_db.cjs
 *   （把 MONGODB_URI 指向一个不存在的端口，模拟 Mongo 未就绪）
 */
process.env.NODE_ENV = 'development'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:59999/mianba_probe_nonexistent'
process.env.mongodbConnectTimeoutMs = '800'

const path = require('node:path')
const SERVER = path.join(__dirname, '..', 'server')
const fromServer = (m) => require(path.join(SERVER, m))

const db = fromServer('src/config/database')

const OBSERVE_MS = 12000      // 观察窗（比审计的 65s 短，但足以覆盖多轮自愈）
const TICK_MS = 500

const main = async () => {
  console.log('\n======== P0-2 验证：Mongo 不可达时的护栏状态 ========\n')
  console.log(`  目标 URI: ${process.env.MONGODB_URI}（不存在的端口）`)
  console.log(`  观察窗  : ${OBSERVE_MS / 1000}s，每 ${TICK_MS}ms 采样\n`)

  await db.connectDB()   // 必然失败
  console.log(`  connectDB() 返回后 isDBDegraded() = ${db.isDBDegraded()}  （期望 true）`)
  console.log('')

  db.scheduleReconnect() // 启动自愈轮询，这正是旧实现里会「谎报成功」的路径

  let offCount = 0
  let onCount = 0
  const samples = []
  const start = Date.now()

  while (Date.now() - start < OBSERVE_MS) {
    const degraded = db.isDBDegraded()
    if (degraded) onCount++
    else offCount++
    samples.push(degraded ? 'ON ' : 'OFF')   // ON = 护栏开启（正确）
    await new Promise((r) => setTimeout(r, TICK_MS))
  }

  console.log(`  采样序列（ON=护栏开启/正确，OFF=护栏漏放/危险）：`)
  console.log(`    ${samples.join(' ')}`)
  console.log('')
  console.log(`  护栏开启 ${onCount} 次 / 漏放 ${offCount} 次`)

  const offRatio = offCount / (onCount + offCount)
  console.log(`  漏放率  ${(offRatio * 100).toFixed(1)}%   （审计原始值 88%）`)
  console.log('')

  const ok = offCount === 0
  if (ok) {
    console.log('  [PASS] Mongo 不可达期间护栏从未漏放。')
    console.log('         用户会收到 503「服务正在连接数据库，请稍后重试」而不是 500。')
  } else {
    console.log('  [FAIL] 护栏仍会漏放 —— 降级标记被错误清除。')
  }
  console.log('')
  process.exit(ok ? 0 : 1)
}

main().catch((e) => { console.error('探针异常:', e.message); process.exit(1) })
