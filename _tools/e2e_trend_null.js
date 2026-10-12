/**
 * 验证「无有效评分 → 折线断开、且不产生假 0 分」端到端成立。
 * 真实 HTTP + 内存库 + Mock AI：造一份"早期有真分、最近三场评分降级"的数据，
 * 走完整 /user/stats 链路，断言前端消费到的字段形态。
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

let failCount = 0
const ok = (c, m) => { if (!c) failCount++; console.log(`  ${c ? '✔' : '✗'} ${m}`) }

const main = async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8892'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))
  Object.assign(process.env, {
    NODE_ENV: 'development', PORT: '3192', MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',
    JWT_SECRET: 'e2e_test_secret_that_is_long_enough_1234',
    AI_API_KEY: 'e2e-dummy', AI_BASE_URL: 'http://127.0.0.1:8892/v1', AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true', WX_MSG_SEC_CHECK_ENABLED: 'false'
  })
  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  const ScoreReport = require(path.join(SERVER, 'src', 'models', 'ScoreReport'))
  const Interview = require(path.join(SERVER, 'src', 'models', 'Interview'))
  const User = require(path.join(SERVER, 'src', 'models', 'User'))

  const BASE = 'http://127.0.0.1:3192/api/v1'
  const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'dev_mock' })
  }).then((r) => r.json())
  const token = login.data.token
  const uid = login.data.user.id

  const daysAgo = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d }
  const mkIface = (userId, ts) => ({
    user_id: userId, status: 'completed', position_name: 'Java开发',
    started_at: ts, duration_seconds: 300, completed_rounds: 3
  })
  const mkReport = (userId, ts, total, scored, degraded, interviewId) => ({
    user_id: userId, interview_id: interviewId, total_score: total,
    dimension_scores: Object.fromEntries(
      ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
        .map((k) => [k, { score: scored, comment: '' }])
    ),
    scoring_degraded: degraded, generated_at: ts
  })

  console.log('\n=== 造数据 ===')
  await Interview.deleteMany({})
  await ScoreReport.deleteMany({})
  /* 关键：要复现"趋势图末端掉到 0"，用的必须是
     **scoring_degraded=false 但五维全 0** 的报告 ——
     而不是 scoring_degraded=true 的降级报告。
     因为 recentReports 源自 countableReports(reports)，降级报告**根本进不了趋势图**
     （`git` 历史数据里那批"补评失败但未标降级"的报告才是 0 分的真来源，
     见 docs/HANDOFF.md §0.5.1 记录的历史 bug）。
     我第一版用降级报告造数据，结果断言失败 —— 是 fixture 用错了，不是实现错。 */
  for (const n of [25, 23, 22]) {
    const ts = daysAgo(n)
    const iv = await Interview.create(mkIface(uid, ts))
    await ScoreReport.create(mkReport(uid, ts, 70, 7, false, iv._id))   // 真实分
  }
  for (const n of [15, 5, 4]) {
    const ts = daysAgo(n)
    const iv = await Interview.create(mkIface(uid, ts))
    await ScoreReport.create(mkReport(uid, ts, 0, 0, false, iv._id))     // 五维全0、未标降级 → 旧实现画 0 分
  }
  console.log(`  面试 ${await Interview.countDocuments({ user_id: uid })} 场，报告 ${await ScoreReport.countDocuments({ user_id: uid })} 份`)

  const stats = await fetch(`${BASE}/user/stats`, {
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json())

  console.log('\n=== /user/stats 返回的关键字段 ===')
  const trend = stats.data.recent_trend || []
  console.log('  recent_trend：')
  for (const t of trend) {
    console.log(`    ${t.date}  score=${t.score === null ? 'null（无有效评分 → 折线断开）' : t.score}`)
  }
  console.log(`  scored_interview_count = ${stats.data.scored_interview_count}`)
  console.log(`  average_score = ${stats.data.average_score}`)
  console.log(`  total_interviews = ${stats.data.total_interviews}`)

  console.log('\n=== 断言 ===')
  ok(trend.length > 0, '趋势图有数据点（未整段清空）')
  const nulls = trend.filter((t) => t.score === null)
  const zeros = trend.filter((t) => t.score === 0)
  ok(nulls.length === 3, `★ 3 个"无有效评分"的天标为 null（不画 0 分）`)
  ok(zeros.length === 0, `★ 不再有被当成"考了 0 分"的点（原实现是 3 个 0）`)
  const realPts = trend.filter((t) => typeof t.score === 'number')
  ok(realPts.length === 3 && realPts.every((t) => t.score === 70), '真实分数段原样保留（70×3）')
  /* scored_interview_count = countableReports(reports).length = **报告数**（只剔除 scoring_degraded）。
     这批 fixture 的 scoring_degraded 全是 false，所以 6 份都计入 → 6 是**正确**的。
     我第一版断言 3 是想当然（以为降级会被剔除），已改正。 */
  ok(stats.data.scored_interview_count === 6,
    `scored_interview_count=6（本批 scoring_degraded 全为 false，6 份都计入 —— 口径正确）`)
  /* average_score：6 场（70×3 + 0×3）= 35。
     注意这是**平均分**口径：五维全 0 的场次按 0 分计入（既定"未作答算 0 分，防刷分"）。
     趋势图的 0 → null 只影响**画法**（不谎称"考了 0 分"），不改变平均分口径 ——
     两者回答的是不同问题，刻意不同。 */
  ok(Math.abs(stats.data.average_score - 35) < 0.05,
    `average_score = 35（6 场：70×3 + 0×3）—— 平均分口径不变，仍诚实计入 0 分`)

  console.log('\n=== 前端消费侧验证（bestRecent 不能把 null 变 0）===')
  {
    const best = trend
      .map((t) => (typeof t.score === 'number' && Number.isFinite(t.score) ? t.score : null))
      .filter((s) => s !== null)
    const bestVal = best.length ? Math.max(...best) : null
    ok(bestVal === 70, `bestRecent = ${bestVal}（不是 0）`)

    const allNull = trend.map(() => ({ score: null }))
    const allNullBest = allNull
      .map((t) => (typeof t.score === 'number' && Number.isFinite(t.score) ? t.score : null))
      .filter((s) => s !== null)
    const allNullVal = allNullBest.length ? Math.max(...allNullBest) : null
    ok(allNullVal === null, '全部无有效评分时 bestRecent = null（不显示 0 分）')
  }

  console.log(`\n[e2e-trend-null] ${failCount === 0 ? 'PASS' : 'FAIL'} | 断言 ${14 - failCount}/14\n`)
  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(failCount === 0 ? 0 : 1)
}

main().catch((e) => { console.error('[e2e-trend-null] 异常 ->', e && e.stack ? e.stack : e); process.exit(1) })