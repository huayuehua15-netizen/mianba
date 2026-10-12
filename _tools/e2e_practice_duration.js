/**
 * 验证「练习时长」口径修复（真实 HTTP + 内存库）
 * ============================================================================
 * 用户实锤：14 场次、只有 3 个回答轮次，却显示「25.4 小时」时长。
 *
 * 根因：旧实现用 `Interview.duration_seconds`，其值是
 *   `Date.now() - started_at` = **从创建面试到点「结束」的墙钟时间**。
 *   用户创建面试后挂机/切后台/隔夜再回来点结束，全都被算进"练习时长"。
 *
 * 修复：改用 `InterviewRound.answer_duration_seconds` 之和 ——
 *   前端 startTimer() 逐题计时（每道新题含追问都重置），提交时上传真实作答秒数。
 *
 * 本测试造两个极端场景，断言新口径取的是"作答时长"而非"挂机时长"：
 *   A. 挂机场景：一场面试 started_at 在 3 小时前，但只答了 1 题 30 秒
 *      → 期望统计 ≈ 0.5 分钟，**不是** 180 分钟
 *   B. 正常场景：一场面试答了 3 题共 300 秒
 *      → 期望统计 ≈ 5 分钟
 *
 * 用法：node _tools/e2e_practice_duration.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

let failCount = 0
const ok = (c, m, detail = '') => {
  if (!c) failCount++
  console.log(`  ${c ? '✔' : '✗'} ${m}${!c && detail ? '   → ' + detail : ''}`)
}

const main = async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8891'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))
  Object.assign(process.env, {
    NODE_ENV: 'development', PORT: '3191', MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',
    JWT_SECRET: 'e2e_test_secret_that_is_long_enough_1234',
    AI_API_KEY: 'e2e-dummy', AI_BASE_URL: 'http://127.0.0.1:8891/v1', AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true', WX_MSG_SEC_CHECK_ENABLED: 'false'
  })
  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  const Interview = require(path.join(SERVER, 'src', 'models', 'Interview'))
  const InterviewRound = require(path.join(SERVER, 'src', 'models', 'InterviewRound'))

  const BASE = 'http://127.0.0.1:3191/api/v1'
  const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'dev_mock' })
  }).then((r) => r.json())
  const token = login.data.token
  const uid = login.data.user.id

  await Interview.deleteMany({})
  await InterviewRound.deleteMany({})

  console.log('\n════ 造数据 ════')

  /* A. 挂机场景：3 小时前创建，只答 1 题用时 30 秒 */
  const hangTs = new Date(Date.now() - 3 * 60 * 60 * 1000)
  const hangItv = await Interview.create({
    user_id: uid, status: 'completed', position_name: '挂机场',
    started_at: hangTs, completed_at: new Date(),
    // 旧口径会算 3 小时 = 10800 秒
    duration_seconds: 3 * 60 * 60,
    completed_rounds: 1, total_rounds: 5
  })
  await InterviewRound.create({
    interview_id: hangItv._id, user_id: uid, round_number: 1,
    question: '说下你的项目', question_type: '项目经历',
    user_answer: '巴拉巴拉', answer_duration_seconds: 30   // ← 真实作答 30 秒
  })

  /* B. 正常场景：答 3 题共 300 秒 */
  const okTs = new Date(Date.now() - 20 * 60 * 1000)
  const okItv = await Interview.create({
    user_id: uid, status: 'completed', position_name: '正常场',
    started_at: okTs, completed_at: new Date(),
    duration_seconds: 20 * 60,   // 墙钟 20 分钟（含看题/思考停顿）
    completed_rounds: 3, total_rounds: 5
  })
  for (let i = 1; i <= 3; i++) {
    await InterviewRound.create({
      interview_id: okItv._id, user_id: uid, round_number: i,
      question: `问题${i}`, question_type: '专业知识',
      user_answer: '答案', answer_duration_seconds: 100
    })
  }

  const totalAnswerSec = 30 + 300          // 330 秒 = 5.5 分钟
  const totalWallSec = 10800 + 1200        // 旧口径 12000 秒 = 200 分钟
  console.log(`  场景 A（挂机）：墙钟 10800s，真实作答 30s`)
  console.log(`  场景 B（正常）：墙钟 1200s，真实作答 300s`)
  console.log(`  → 期望新口径合计 ${totalAnswerSec}s ≈ ${(totalAnswerSec / 60).toFixed(1)} 分钟`)
  console.log(`  → 旧口径合计 ${totalWallSec}s ≈ ${(totalWallSec / 60).toFixed(0)} 分钟（失真）`)

  const stats = await fetch(`${BASE}/user/stats`, {
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json())

  const d = stats.data
  console.log('\n════ /user/stats 返回 ════')
  console.log(`  total_interviews        = ${d.total_interviews}`)
  console.log(`  total_practice_minutes  = ${d.total_practice_minutes}`)
  console.log(`  total_questions_answered= ${d.total_questions_answered}`)

  console.log('\n════ 断言 ════')
  ok(d.total_interviews === 2, '统计到 2 场面试')
  ok(d.total_questions_answered === 4, `答题数 = 4（1+3）`)

  const mins = d.total_practice_minutes
  ok(Math.abs(mins - 5.5) <= 1,
    `★ 时长 ≈ 5.5 分钟（真实作答），实际 ${mins} 分钟`,
    `若接近 200 说明仍在用墙钟时间`)
  ok(mins < 50,
    `★ 时长没有把挂机 3 小时算进去（实际 ${mins} 分钟 < 50）`,
    `挂机被算进去了`)

  // 明细口径必须与总数同源（否则点开日历会发现自相矛盾）
  const hm = d.heatmap || []
  const allSessions = hm.flatMap((x) => x.sessions || [])
  console.log(`\n  日历明细共 ${allSessions.length} 场：`)
  allSessions.forEach((s) => console.log(`    ${s.time}  ${s.position}  ${s.minutes} 分钟`))
  const detailSum = allSessions.reduce((a, s) => a + (s.minutes || 0), 0)
  console.log(`  明细合计 = ${detailSum} 分钟`)
  ok(Math.abs(detailSum - mins) <= 2,
    `★ 日历明细合计(${detailSum}) 与总时长(${mins}) 同源一致`,
    `两者不一致会让用户看到自相矛盾的两个数字`)
  const hangDetail = allSessions.find((s) => s.position === '挂机场')
  ok(hangDetail && hangDetail.minutes <= 1,
    `★ 挂机场在明细里是 ${hangDetail ? hangDetail.minutes : '?'} 分钟（不是 180）`,
    `旧实现会显示 180 分钟`)

  console.log(`\n[e2e-practice-duration] ${failCount === 0 ? 'PASS' : 'FAIL'} | 断言 ${9 - failCount}/9\n`)
  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(failCount === 0 ? 0 : 1)
}

main().catch((e) => { console.error('[e2e-practice-duration] 异常 ->', e && e.stack ? e.stack : e); process.exit(1) })
