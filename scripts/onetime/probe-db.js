/**
 * 探测运行环境：MongoDB / Redis 是否可连，种子数据当前状态。
 * 不修改任何数据，只读。
 */
const path = require('path')
const root = path.join(__dirname, '..', 'server', 'src')
const serverModules = path.join(__dirname, '..', 'server', 'node_modules')
// 装在 server/node_modules 的依赖走绝对路径 require
require(path.join(serverModules, 'dotenv')).config({ path: path.join(__dirname, '..', 'server', '.env') })
const config = require(path.join(root, 'config/index'))

console.log('配置探测:')
console.log('  NODE_ENV:', process.env.NODE_ENV || '(未设置)')
console.log('  mongodbUri:', config.mongodbUri ? config.mongodbUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@') : '未配置')
console.log('  redis:', config.redis?.host ? `${config.redis.host}:${config.redis.port}` : '未配置')

const { connectDB, mongoose, isDBDegraded } = require(path.join(root, 'config/database'))

;(async () => {
  console.log('\n尝试连接 MongoDB...')
  await connectDB()
  if (isDBDegraded()) {
    console.log('✗ MongoDB 不可连（降级模式）——无法在本机跑种子脚本')
    console.log('  请在能连 MongoDB 的环境执行: cd server && npm run seed')
    process.exit(0)
  }
  console.log('✓ MongoDB 已连接')

  const Position = require(path.join(root, 'models/Position'))
  const PositionQuestion = require(path.join(root, 'models/PositionQuestion'))
  const count = await Position.countDocuments()
  const qCount = await PositionQuestion.countDocuments()
  const names = await Position.find({}).select('name').sort({ sort_order: 1 }).lean()
  console.log(`\n当前库状态: ${count} 个岗位, ${qCount} 道题`)
  console.log('现有岗位:', names.map(n => n.name).join('、') || '(空)')

  const seedPositions = require(path.join(root, 'data/seed/positions'))
  const existing = new Set(names.map(n => n.name))
  const toAdd = seedPositions.map(p => p.name).filter(n => !existing.has(n))
  console.log(`\n本次 seed 将新增 ${toAdd.length} 个岗位:`, toAdd.join('、') || '(无新增)')

  await mongoose.connection.close()
  process.exit(0)
})().catch(e => { console.error('探测失败:', e.message); process.exit(1) })
