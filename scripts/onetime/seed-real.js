/**
 * 直连 .env 配置的真实 MongoDB（默认 localhost:27017/mianba_ai）跑 seed。
 * 进程内执行，不 spawn 子进程（绕开沙箱 EPERM）。
 * 只在 NODE_ENV !== production 时允许。
 */
const path = require('path')
const fs = require('fs')
const root = path.join(__dirname, '..', 'server', 'src')
const serverModules = path.join(__dirname, '..', 'server', 'node_modules')
require(path.join(serverModules, 'dotenv')).config({ path: path.join(__dirname, '..', 'server', '.env') })

if (process.env.NODE_ENV === 'production') {
  console.log('✗ 拒绝在生产环境执行（会清空线上岗位与题库）')
  process.exit(1)
}

const config = require(path.join(root, 'config/index'))
const { connectDB, mongoose } = require(path.join(root, 'config/database'))

;(async () => {
  console.log('目标库:', config.mongodbUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@'))
  await connectDB()
  if (!mongoose.connection || mongoose.connection.readyState !== 1) {
    console.log('✗ 真实库连不上（readyState=' + (mongoose.connection?.readyState ?? 'null') + '）')
    console.log('  请先启动你的 MongoDB，再重跑本脚本')
    process.exit(1)
  }
  console.log('✓ 已连接真实库')

  const Position = require(path.join(root, 'models/Position'))
  const PositionQuestion = require(path.join(root, 'models/PositionQuestion'))
  const positions = require(path.join(root, 'data/seed/positions'))
  const { buildQuestionsForPosition } = require(path.join(root, 'data/seed/positionQuestions'))

  const before = await Position.countDocuments()
  console.log(`导入前: ${before} 个岗位`)

  await Position.deleteMany({})
  await PositionQuestion.deleteMany({})
  const inserted = await Position.insertMany(positions)

  let total = 0
  for (const pos of inserted) {
    const qs = buildQuestionsForPosition(pos.name).map(q => ({ ...q, position_id: pos._id }))
    await PositionQuestion.insertMany(qs)
    await Position.findByIdAndUpdate(pos._id, { question_count: qs.length })
    total += qs.length
  }

  console.log(`\n✓ 导入完成: ${inserted.length} 个岗位, ${total} 道题（导入前 ${before} 个）`)
  await mongoose.connection.close()
  process.exit(0)
})().catch(e => {
  console.error('失败:', e.message)
  process.exit(1)
})
