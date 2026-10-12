/**
 * 实测三条链路的真实耗时分布（真实上游，只读探测，不写生产库）
 * ============================================================================
 * 目的：用户反馈"快速练习出题慢"+"部分岗位进入面试页慢"。
 * 优化前必须先知道时间花在哪 —— 否则就是凭感觉改。
 *
 * 分别测：
 *   A. 题库查询（Position.findOne + PositionQuestion.find）—— 本地 DB，应当很快
 *   B. AI 生成首题（generateFirstQuestion）—— 真实上游，通常是主要耗时
 *   C. AI 生成练习题（generatePracticeQuestion）—— 快速练习路径
 *
 * 用法：node _tools/measure_latency_profile.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: path.join(SERVER, '.env') })

const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

const ms = (t) => `${String(t).padStart(6)}ms`
const time = async (label, fn) => {
  const t0 = Date.now()
  try {
    const r = await fn()
    console.log(`  ${label.padEnd(42)} ${ms(Date.now() - t0)}`)
    return { ok: true, r, t: Date.now() - t0 }
  } catch (e) {
    console.log(`  ${label.padEnd(42)} ${ms(Date.now() - t0)}  ✗ ${e.message.slice(0, 60)}`)
    return { ok: false, t: Date.now() - t0 }
  }
}

;(async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongod.getUri()
  process.env.REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6399'

  const mongoose = require(path.join(SERVER, 'node_modules', 'mongoose'))
  await mongoose.connect(mongod.getUri())

  const aiService = require(path.join(SERVER, 'src', 'services', 'aiService'))
  const Position = require(path.join(SERVER, 'src', 'models', 'Position'))
  const PositionQuestion = require(path.join(SERVER, 'src', 'models', 'PositionQuestion'))

  console.log(`\n模型: ${process.env.AI_MODEL}`)
  console.log(`上游: ${process.env.AI_BASE_URL}\n`)

  // 造一个岗位 + 题库（模拟真实库形态）
  const pos = await Position.create({
    name: '前端开发工程师', category: '技术',
    interviewer_persona: '关注工程化与性能优化', is_hot: true
  })
  const qs = []
  for (let i = 0; i < 60; i++) {
    qs.push({
      position_id: pos._id, position_name: pos.name,
      question: `这是第 ${i} 道题：请描述一个你解决过的技术难题。`,
      question_type: i % 2 ? '专业知识' : '项目经历',
      difficulty: ['easy', 'medium', 'hard'][i % 3],
      reference_points: ['思路', '结果']
    })
  }
  await PositionQuestion.insertMany(qs)

  console.log('════ A. 本地 DB 查询（题库命中路径）════')
  await time('Position.findOne', () => Position.findOne({ name: pos.name }).lean())
  await time('PositionQuestion.find (题库池)', () =>
    PositionQuestion.find({ position_id: pos._id }).select('question question_type difficulty reference_points').lean())

  console.log('\n════ B. AI 生成首题（配置页→面试页，走这条）════')
  for (let i = 1; i <= 3; i++) {
    await time(`generateFirstQuestion 第 ${i} 次`, () =>
      aiService.generateFirstQuestion({
        position_name: pos.name, interview_type: '校招', difficulty: '中等',
        total_rounds: 5, interviewer_persona: pos.interviewer_persona,
        question_sample: qs[0].question
      }))
  }

  console.log('\n════ C. AI 生成练习题（快速练习，仅在题库无命中时走）════')
  for (let i = 1; i <= 3; i++) {
    await time(`generatePracticeQuestion 第 ${i} 次`, () =>
      aiService.generatePracticeQuestion({
        position_name: pos.name, question_type: '专业知识', difficulty: '中等'
      }))
  }

  console.log('\n════ D. 内容安全检测（串在关键路径上）════')
  const cs = require(path.join(SERVER, 'src', 'utils', 'contentSecurity'))
  await time('checkAIOutput（一次，含云端）', () => cs.checkAIOutput('这是一段用于测试的模拟面试题目文本。'))
  await time('checkText（用户输入）', () => cs.checkText('我的回答内容', { scene: 'test' }))

  console.log('\n════ 结论 ════')
  console.log('  若 B/C 占绝对多数 → 优化点在于"让 AI 调用更快或更早开始"')
  console.log('  若 A 也慢 → 优化点在于加索引 / 减少查询')
  console.log('  若 D 慢 → 优化点在于减少串行检测次数\n')

  await mongoose.disconnect()
  await mongod.stop()
})().catch((e) => { console.error('异常:', e.stack || e.message); process.exit(1) })
