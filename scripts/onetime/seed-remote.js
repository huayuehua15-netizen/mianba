/**
 * 远程导入岗位种子数据到线上 MongoDB
 *
 * 用途：在能访问线上 MongoDB 的机器（跳板机/服务器本机）上执行，
 *      把本地新增的 22 个岗位与题库同步过去。沙箱环境无法直连线上库，
 *      这是你登服务器后要跑的脚本。
 *
 * 用法（在服务器上，项目根目录）：
 *   MONGODB_URI="mongodb://线上库地址/mianba_ai" node scripts/seed-remote.js
 *
 * 或直接用 .env 里已配好的地址：
 *   node scripts/seed-remote.js
 *
 * 安全：只在 NODE_ENV !== production 时允许（与 runSeed.js 一致），
 *      导入前会打印目标库地址与当前岗位数，确认后才执行。
 */
const path = require('path')
const fs = require('fs')
const readline = require('readline')
const root = path.join(__dirname, '..', 'server', 'src')
const serverModules = path.join(__dirname, '..', 'server', 'node_modules')

require(path.join(serverModules, 'dotenv')).config({ path: path.join(__dirname, '..', 'server', '.env') })

if (process.env.NODE_ENV === 'production') {
  console.log('✗ 拒绝在生产环境直接执行（会清空线上岗位与题库）')
  console.log('  如确需执行，请显式设置 NODE_ENV=development 并理解风险')
  process.exit(1)
}

const config = require(path.join(root, 'config/index'))
const { connectDB, mongoose } = require(path.join(root, 'config/database'))

const ask = (question) => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  rl.question(question, (answer) => { rl.close(); resolve(answer.trim().toLowerCase()) })
})

;(async () => {
  const uri = process.env.MONGODB_URI || config.mongodbUri
  const masked = uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@')
  console.log('目标库:', masked)

  await connectDB()
  if (!mongoose.connection || mongoose.connection.readyState !== 1) {
    console.log('✗ 连不上，请检查 MONGODB_URI 或网络')
    process.exit(1)
  }

  const Position = require(path.join(root, 'models/Position'))
  const PositionQuestion = require(path.join(root, 'models/PositionQuestion'))
  const positions = require(path.join(root, 'data/seed/positions'))
  const { buildQuestionsForPosition } = require(path.join(root, 'data/seed/positionQuestions'))

  const before = await Position.countDocuments()
  const existing = (await Position.find({}).select('name').lean()).map(p => p.name)
  const toAdd = positions.map(p => p.name).filter(n => !existing.includes(n))
  console.log(`\n当前库: ${before} 个岗位`)
  console.log(`本次将新增 ${toAdd.length} 个:`, toAdd.join('、') || '(无)')
  console.log(`将清空重建岗位与题库（${positions.length} 个岗位、${positions.reduce((s, p) => s + buildQuestionsForPosition(p.name).length, 0)} 道题）`)

  const ok = process.env.FORCE === '1' || (await ask('\n确认导入？(y/n) ')) === 'y'
  if (!ok) { console.log('已取消'); await mongoose.connection.close(); process.exit(0) }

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

  console.log(`\n✓ 导入完成: ${inserted.length} 个岗位, ${total} 道题`)
  await mongoose.connection.close()
  process.exit(0)
})().catch(e => {
  console.error('失败:', e.message)
  process.exit(1)
})
