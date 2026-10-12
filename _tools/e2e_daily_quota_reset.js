/**
 * 验证「面试次数第二天刷新」（时间穿越测试，不真等一天）
 * ============================================================================
 * 用户反馈：第二天了，配置页的"今日还剩 N 场"没刷新。
 * 修复：前端补 onShow 重拉（原先只在 onMounted 拉一次，而页面实例常驻）。
 *
 * 为什么能在这里测：后端 `getDailyQuota(userId, now)` 与 `getTodayCount(userId, now)`
 * 都**接受 now 参数**（默认 new Date()）。所以可以注入不同日期来模拟"跨天"，
 * 不必真等一天 —— 这正是当初把 now 设计成可注入的价值。
 *
 * 覆盖三类边界（时区最容易出错的地方）：
 *   A. 同一北京日内（相隔几小时）→ 额度不重置
 *   B. 跨过北京 0 点             → 额度重置
 *   C. UTC 与北京日不同步的时段  → 必须按北京时间切，不能按 UTC
 *      （北京时间 0:00-8:00 对应 UTC 前一天 16:00-24:00，
 *        若按 UTC 切天，用户在北京时间早上 7 点会看到"昨天"的额度）
 *
 * 用法：node _tools/e2e_daily_quota_reset.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

let fail = 0
const ok = (c, m, d = '') => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}${!c && d ? '  → ' + d : ''}`) }

/* 构造"北京时间的某个时刻"对应的 UTC Date。
   cst(y,m,d,h,min) → 该北京时间时刻的绝对时间 */
const cst = (y, m, d, h = 0, min = 0) => new Date(Date.UTC(y, m - 1, d, h - 8, min))

;(async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MONGODB_URI = mongod.getUri()
  process.env.REDIS_URL = 'redis://127.0.0.1:6399'
  process.env.JWT_SECRET = 'e2e_test_secret_that_is_long_enough_1234'

  const mongoose = require(path.join(SERVER, 'node_modules', 'mongoose'))
  await mongoose.connect(mongod.getUri())

  const Interview = require(path.join(SERVER, 'src', 'models', 'Interview'))
  const { getDailyQuota, getTodayCount, cstDayRange, DAILY_INTERVIEW_LIMIT } =
    require(path.join(SERVER, 'src', 'utils', 'dailyQuota'))

  const uid = new mongoose.Types.ObjectId()
  console.log(`\n每日上限 = ${DAILY_INTERVIEW_LIMIT}\n`)

  /* ===== 场景 A：同一北京日内，额度不重置 ===== */
  console.log('════ A. 同一北京日内（相隔 6 小时）════')
  {
    // 北京时间 10-11 14:00 创建 3 场
    const base = cst(2026, 10, 11, 14, 0)
    for (let i = 0; i < 3; i++) {
      await Interview.create({ user_id: uid, status: 'completed', position_name: '测试岗位', started_at: new Date(base.getTime() + i * 60000) })
    }
    const q1 = await getDailyQuota(uid, base)
    // 同一天晚上 20:00 再看
    const q2 = await getDailyQuota(uid, cst(2026, 10, 11, 20, 0))
    console.log(`  14:00 → used=${q1.used} remaining=${q1.remaining}`)
    console.log(`  20:00 → used=${q2.used} remaining=${q2.remaining}`)
    ok(q1.used === 3, `14:00 已用 3 场（实际 ${q1.used}）`)
    ok(q2.used === 3, `★ 20:00 仍是 3 场 —— 同一天内不重置（实际 ${q2.used}）`)
    ok(q1.remaining === DAILY_INTERVIEW_LIMIT - 3, `剩余 ${DAILY_INTERVIEW_LIMIT - 3} 场`)
  }

  /* ===== 场景 B：跨过北京 0 点，额度重置 ===== */
  console.log('\n════ B. 跨过北京 0 点（第二天）════')
  {
    const qToday = await getDailyQuota(uid, cst(2026, 10, 11, 23, 59))
    const qNextDay = await getDailyQuota(uid, cst(2026, 10, 12, 0, 1))
    const qNextDayNoon = await getDailyQuota(uid, cst(2026, 10, 12, 12, 0))
    console.log(`  10-11 23:59 → used=${qToday.used} remaining=${qToday.remaining}`)
    console.log(`  10-12 00:01 → used=${qNextDay.used} remaining=${qNextDay.remaining}`)
    console.log(`  10-12 12:00 → used=${qNextDayNoon.used} remaining=${qNextDayNoon.remaining}`)
    ok(qToday.used === 3, `★ 0 点前仍是 3 场（实际 ${qToday.used}）`)
    ok(qNextDay.used === 0, `★ 0 点后归零 —— 这就是"第二天刷新"（实际 ${qNextDay.used}）`)
    ok(qNextDay.remaining === DAILY_INTERVIEW_LIMIT, `★ 0 点后剩余恢复满额（实际 ${qNextDay.remaining}）`)
    ok(qNextDayNoon.used === 0, '第二天中午仍是 0（不会又变回昨天）')
  }

  /* ===== 场景 C：必须按北京时间切天，不能按 UTC ===== */
  console.log('\n════ C. 时区正确性（北京 0-8 点不能算成前一天）════')
  {
    /* 关键陷阱：北京时间 10-12 早上 7:00 = UTC 10-11 23:00。
       若按 UTC 切天，7:00 会被算进 UTC 的 10-11，而 10-11 已有 3 场 →
       用户在北京时间早上 7 点会看到"昨天用掉的额度"（remaining 变少）。
       正确行为：北京 10-12 是全新的一天，used 必须为 0。 */
    const earlyMorning = await getDailyQuota(uid, cst(2026, 10, 12, 7, 0))
    console.log(`  北京 10-12 07:00（= UTC 10-11 23:00）→ used=${earlyMorning.used} remaining=${earlyMorning.remaining}`)
    ok(earlyMorning.used === 0,
      `★ 北京早上 7 点算新的一天（实际 used=${earlyMorning.used}）`,
      `若按 UTC 切天会得到 3 —— 用户早上会被昨天的额度挡住`)

    // 反向：北京 10-11 深夜 23:30（= UTC 10-11 15:30）仍属 10-11
    const lateNight = await getDailyQuota(uid, cst(2026, 10, 11, 23, 30))
    ok(lateNight.used === 3, `★ 北京 10-11 23:30 仍算 10-11（实际 ${lateNight.used}）`)
  }

  /* ===== 场景 D：日界区间本身是否正确 ===== */
  console.log('\n════ D. cstDayRange 区间边界 ════')
  {
    const r = cstDayRange(cst(2026, 10, 12, 15, 0))
    const startCst = new Date(r.start.getTime() + 8 * 3600 * 1000)
    const endCst = new Date(r.end.getTime() + 8 * 3600 * 1000)
    console.log(`  北京 10-12 15:00 所属日 = [${startCst.toISOString().slice(0, 16)}Z, ${endCst.toISOString().slice(0, 16)}Z)`)
    ok(startCst.toISOString().startsWith('2026-10-12T00:00'),
      `★ 起点是北京 10-12 00:00（实际 ${startCst.toISOString().slice(0, 16)}）`)
    ok(endCst.toISOString().startsWith('2026-10-13T00:00'),
      `★ 终点是北京 10-13 00:00（实际 ${endCst.toISOString().slice(0, 16)}）`)
    ok(r.end.getTime() - r.start.getTime() === 24 * 3600 * 1000, '区间恰好 24 小时')
  }

  /* ===== 场景 E：第二天用满额度会被拦（限额本身仍有效）===== */
  console.log('\n════ E. 第二天额度真的可用（不是只显示刷新）════')
  {
    const day2 = cst(2026, 10, 12, 10, 0)
    const before = await getDailyQuota(uid, day2)
    // 第二天创建 1 场
    await Interview.create({ user_id: uid, status: 'completed', position_name: '测试岗位', started_at: day2 })
    const after = await getDailyQuota(uid, day2)
    console.log(`  第二天创建前 remaining=${before.remaining} → 创建后 remaining=${after.remaining}`)
    ok(after.remaining === before.remaining - 1, '★ 第二天的额度可正常消耗（不是只改显示）')
    // 而前一天的数字不受影响
    const day1Again = await getDailyQuota(uid, cst(2026, 10, 11, 22, 0))
    ok(day1Again.used === 3, `★ 回看 10-11 仍是 3 场（历史不受第二天影响，实际 ${day1Again.used}）`)
  }

  console.log(`\n[e2e-daily-quota] ${fail === 0 ? 'PASS' : 'FAIL'} | 失败 ${fail} 项\n`)
  await mongoose.disconnect()
  await mongod.stop()
  process.exit(fail === 0 ? 0 : 1)
})().catch((e) => { console.error('异常:', e.stack || e.message); process.exit(1) })
