/**
 * 验证提速效果（真实 HTTP + 内存库，只读口径对比）
 * ============================================================================
 * 优化点：
 *   ① 快速练习：无岗位名时也能从题库取题（原来必走 AI 1~18s）
 *   ② 首题 AI 超时 60s → 8s（超时走兜底开场题）
 *
 * 本脚本验证 ① 的真实效果：连续多次调用 /practice/question，
 * 断言全部命中题库、且耗时在毫秒级（而不是秒级）。
 *
 * 用法：node _tools/e2e_question_speed.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

let fail = 0
const ok = (c, m, d = '') => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}${!c && d ? '  → ' + d : ''}`) }

;(async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8890'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))
  Object.assign(process.env, {
    NODE_ENV: 'development', PORT: '3190', MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',
    JWT_SECRET: 'e2e_test_secret_that_is_long_enough_1234',
    AI_API_KEY: 'e2e-dummy', AI_BASE_URL: 'http://127.0.0.1:8890/v1', AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true', WX_MSG_SEC_CHECK_ENABLED: 'false'
  })
  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  const Position = require(path.join(SERVER, 'src', 'models', 'Position'))
  const PositionQuestion = require(path.join(SERVER, 'src', 'models', 'PositionQuestion'))

  const BASE = 'http://127.0.0.1:3190/api/v1'
  const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'dev_mock' })
  }).then((r) => r.json())
  const token = login.data.token

  // 造题库：1 个岗位 40 道题
  const pos = await Position.create({ name: '前端开发工程师', category: '技术', is_hot: true })
  const qs = []
  for (let i = 0; i < 40; i++) {
    qs.push({
      position_id: pos._id, question: `第 ${i} 题：请描述你解决过的一个技术难题。`,
      question_type: i % 2 ? '专业知识' : '项目经历',
      difficulty: ['easy', 'medium', 'hard'][i % 3],
      reference_answer: '', tags: ['考察点']
    })
  }
  await PositionQuestion.insertMany(qs)
  console.log(`\n════ 题库准备：${await PositionQuestion.countDocuments({})} 道题\n`)

  const ask = async (query) => {
    const t0 = Date.now()
    const r = await fetch(`${BASE}/practice/question${query}`, {
      headers: { Authorization: `Bearer ${token}` }
    }).then((x) => x.json())
    return { ms: Date.now() - t0, data: r.data || {} }
  }

  console.log('════ ① 无岗位名（首页/我的页入口的真实情况）════')
  {
    const runs = []
    for (let i = 0; i < 6; i++) runs.push(await ask(''))
    const allBank = runs.every((r) => r.data.source === 'question_bank')
    const maxMs = Math.max(...runs.map((r) => r.ms))
    const avgMs = Math.round(runs.reduce((a, r) => a + r.ms, 0) / runs.length)
    runs.forEach((r, i) => console.log(`    第 ${i + 1} 次: ${String(r.ms).padStart(5)}ms  source=${r.data.source}`))
    ok(allBank, `★ 全部命中题库（不再走 AI）`, `有 ${runs.filter((r) => r.data.source !== 'question_bank').length} 次走了 AI`)
    ok(maxMs < 1000, `★ 最慢 ${maxMs}ms < 1000ms（原来 900~17900ms）`, `最慢 ${maxMs}ms`)
    console.log(`    平均 ${avgMs}ms`)
  }

  console.log('\n════ ② 指定岗位（原有路径未回归）════')
  {
    const r = await ask('?position_name=' + encodeURIComponent('前端开发工程师'))
    console.log(`    ${r.ms}ms  source=${r.data.source}`)
    ok(r.data.source === 'question_bank', '★ 仍命中题库')
    ok(!!r.data.question, '★ 返回了题目')
  }

  console.log('\n════ ③ 指定题型/难度（精确筛选未回归）════')
  {
    const r = await ask('?question_type=' + encodeURIComponent('专业知识'))
    console.log(`    ${r.ms}ms  source=${r.data.source}  type=${r.data.question_type}`)
    ok(!!r.data.question, '★ 返回了题目')
    ok(r.data.question_type === '专业知识', '★ 题型筛选生效')
  }

  console.log('\n════ ④ 题库为空时仍能兜底（不回归）════')
  {
    await PositionQuestion.deleteMany({})
    const r = await ask('')
    console.log(`    ${r.ms}ms  source=${r.data.source}`)
    ok(!!r.data.question, '★ 题库空时仍返回题目（走 AI 兜底）')
  }

  console.log(`\n[e2e-question-speed] ${fail === 0 ? 'PASS' : 'FAIL'} | 失败 ${fail} 项\n`)
  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(fail === 0 ? 0 : 1)
})().catch((e) => { console.error('异常:', e.stack || e.message); process.exit(1) })
