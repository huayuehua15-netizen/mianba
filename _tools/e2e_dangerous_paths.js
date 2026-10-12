/**
 * 危险路径 E2E：破坏性接口 + 未覆盖路由（真实 HTTP + 内存 MongoDB + Mock AI）
 * ============================================================================
 * 为什么单独写：`_tools/e2e_real_http.js` 覆盖了 9 条路由，但**漏掉了最危险的两条**——
 *   DELETE /user/data    清空我的全部面试数据
 *   DELETE /user/account 注销账号（不可恢复）
 *
 * 而本项目历史上出过 P0：`middleware/auth.js` 曾无条件 `req.userId = decoded.userId`，
 * 载荷缺 userId 时它是 undefined，而 Mongoose 的 strictQuery 会把
 * `{ user_id: undefined }` 剥成 `{}` —— 空过滤器匹配**全部文档**，
 * 于是 DELETE /user/data 会删光**所有用户**的数据（见 docs/上线前检查清单.md P0-1）。
 * 该缺陷已修并加了断言，但**一直没有用真实 HTTP 做过「两个用户交叉验证」**。
 * 本脚本补上：
 *   ① 用户 A 建数据 → 用户 B 清空自己的数据 → **A 的数据必须完好**
 *   ② A 自己清空 → 只清掉自己的
 *   ③ 注销账号后，旧 token 必须立即失效（tokenVersion 吊销）
 *   ④ 缺 userId / 非法 tv 的 token 必须 401，且**不得删任何东西**
 *
 * 同时补齐未覆盖路由：/auth/logout、/practice/*、/tts/*、/asr、/ai-skill/*
 *
 * 用法：node _tools/e2e_dangerous_paths.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')

const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))
const jwt = require(path.join(SERVER, 'node_modules', 'jsonwebtoken'))

const SECRET = 'e2e_test_secret_that_is_long_enough_1234'

let failCount = 0
const results = []
const ok = (cond, msg) => {
  results.push({ cond: !!cond, msg })
  if (!cond) failCount++
  console.log(`  ${cond ? '✔' : '✗'} ${msg}`)
}

const main = async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8891'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))

  Object.assign(process.env, {
    NODE_ENV: 'development',
    PORT: '3191',
    MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',
    JWT_SECRET: SECRET,
    AI_API_KEY: 'e2e-dummy',
    AI_BASE_URL: 'http://127.0.0.1:8891/v1',
    AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true',
    WX_APPID: '',
    WX_SECRET: '',
    WX_MSG_SEC_CHECK_ENABLED: 'false'
  })

  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  const mongoose = require(path.join(SERVER, 'node_modules', 'mongoose'))
  const User = require(path.join(SERVER, 'src', 'models', 'User'))
  const Interview = require(path.join(SERVER, 'src', 'models', 'Interview'))
  const PositionModel = require(path.join(SERVER, 'src', 'models', 'Position'))
  const PQModel = require(path.join(SERVER, 'src', 'models', 'PositionQuestion'))
  const seedPositions = require(path.join(SERVER, 'src', 'data', 'seed', 'positions'))
  const { buildQuestionsForPosition } = require(path.join(SERVER, 'src', 'data', 'seed', 'positionQuestions'))
  const inserted = await PositionModel.insertMany(seedPositions)
  for (const p of inserted) {
    await PQModel.insertMany(buildQuestionsForPosition(p.name).map((q) => ({ ...q, position_id: p._id })))
  }

  const BASE = 'http://127.0.0.1:3191/api/v1'
  const mk = (tok) => async (p, { method = 'GET', body, raw, headers = {} } = {}) => {
    const res = await fetch(BASE + p, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
        ...headers
      },
      ...(raw !== undefined ? { body: raw } : (body ? { body: JSON.stringify(body) } : {}))
    })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch (_) {}
    return { status: res.status, json, text }
  }

  // ===== 准备两个用户 =====
  console.log('\n=== 0. 准备两个独立用户（A / B）===')
  const reqAnon = mk('')
  const loginA = (await reqAnon('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })).json
  const tokenA = loginA.data.token
  const userAId = loginA.data.user.id

  // B 直接建库并自签 token（DEV_MOCK_LOGIN 只会产生同一个 dev_openid）
  const userB = await User.create({ openid: 'e2e_user_B', nickname: 'B 用户' })
  /* ⚠️ B 的 token 必须**每次从库里现读 tokenVersion 再签**：
       清空数据/注销都会 $inc tokenVersion，用固定 tv=0 签出来的 token 一旦遇到
       tokenVersion 变化就立刻失效 —— 那会让后续断言"假失败"（我第一次跑就是这样）。 */
  const mintB = async () => {
    const u = await User.findById(userB._id).select('tokenVersion').lean()
    return jwt.sign(
      { userId: String(userB._id), openid: 'e2e_user_B', tv: (u && u.tokenVersion) || 0 },
      SECRET, { expiresIn: '7d' }
    )
  }
  const tokenB = await mintB()
  ok(!!tokenA && !!tokenB, `两个用户就绪（A=${userAId}, B=${userB._id}）`)

  const A = mk(tokenA)
  let B = mk(tokenB)

  // ===== 1. 交叉验证：B 清空自己的数据，不能碰到 A =====
  console.log('\n=== 1. 核心安全：B 清空数据不得影响 A（历史 P0 的复发防线）===')
  {
    const created = await A('/interviews', {
      method: 'POST',
      body: { position_name: 'Java开发', interview_type: '校招', difficulty: 'medium', total_rounds: 3, answer_mode: 'text' }
    })
    const aInterviewId = created.json?.data?.interview_id
    ok(!!aInterviewId, `A 创建了面试（${aInterviewId}）`)

    const beforeA = await Interview.countDocuments({ user_id: userAId })
    const beforeB = await Interview.countDocuments({ user_id: userB._id })
    ok(beforeA >= 1, `A 名下面试数 = ${beforeA}`)
    ok(beforeB === 0, `B 名下面试数 = ${beforeB}`)

    // B 清空数据
    const delB = await B('/user/data', { method: 'DELETE' })
    ok(delB.json?.code === 0, `B 清空自己的数据成功（code=${delB.json?.code}）`)

    /* B 的 token 因 tokenVersion++ 已失效 → 重新签一把继续后续用例 */
    B = mk(await mintB())

    const afterA = await Interview.countDocuments({ user_id: userAId })
    console.log(`      清空前后 A 名下面试数：${beforeA} → ${afterA}`)
    ok(afterA === beforeA, `★ A 的数据未被波及（${beforeA} → ${afterA}）`)

    // A 仍能正常读取自己的面试
    const stillThere = await A(`/interviews/${aInterviewId}`)
    ok(stillThere.json?.code === 0, '★ A 仍能读取自己的面试详情（未被误删）')
  }

  // ===== 2. 清空自己的数据只影响自己 =====
  console.log('\n=== 2. A 清空自己的数据：只清自己的 ===')
  {
    const me = await A('/interviews')
    ok(me.json?.data?.total >= 1, `清空前 A 有 ${me.json?.data?.total} 场`)

    const del = await A('/user/data', { method: 'DELETE' })
    ok(del.json?.code === 0, `A 清空成功（code=${del.json?.code}）`)

    /* ⚠️ 关键事实（实测确认）：clearMyData 会 `$inc: { tokenVersion: 1 }`，
       让 A 的**全部历史 token 立即失效**（见 userController.js:557-560，隐私设计）。
       所以这一步之后**不能再用旧 token 断言**——那必然 401，会误判成"数据没删"。
       正确做法：重新登录拿新 token 再验。
       这个坑本身也值得记录：我第一次跑就踩了，15 条断言因为复用死 token 而"假失败"。 */
    const reLogin = (await reqAnon('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })).json
    ok(reLogin?.code === 0, '清空后可用同一微信身份重新登录（拿到新 token）')
    const A2 = mk(reLogin.data.token)

    const after = await A2('/interviews')
    ok(after.json?.data?.total === 0, `★ 清空后 A 剩 ${after.json?.data?.total} 场（数据确实清掉了）`)
    ok((await User.findById(userAId)) != null, '★ 清空数据 ≠ 注销账号（用户本体仍在）')
    ok((await A('/user/stats')).status === 401, '★ 清空数据后旧 token 立即失效（隐私设计生效）')
  }

  // ===== 3. 注销账号 + token 立即失效 =====
  console.log('\n=== 3. 注销账号：token 必须立即失效 ===')
  {
    // A 的 token 已在清空数据时失效，这里重新登录一次再注销
    const reLogin = (await reqAnon('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })).json
    const A3 = mk(reLogin.data.token)
    ok((await A3('/user/stats')).status === 200, '注销前新 token 可用')

    const del = await A3('/user/account', { method: 'DELETE' })
    ok(del.json?.code === 0, `A 注销成功（code=${del.json?.code}）`)
    const after = await A3('/user/stats')
    ok(after.status === 401, `★ 注销后旧 token 立即 401（实际 ${after.status}）`)
    ok((await User.findById(userAId)) == null, '用户本体已删除')
  }

  // ===== 4. 无 userId / 非法 tv 的 token 必须 401 且不删任何东西 =====
  console.log('\n=== 4. 恶意构造 token：必须 401 且不得删任何数据 ===')
  {
    // 先给 B 造点数据
    const bCreate = await B('/interviews', {
      method: 'POST',
      body: { position_name: 'Java开发', interview_type: '校招', difficulty: 'medium', total_rounds: 3, answer_mode: 'text' }
    })
    ok(bCreate.json?.code === 0, 'B 创建了面试（作为"不应被误删"的靶子）')
    const bBefore = await Interview.countDocuments({ user_id: userB._id })

    const forged = [
      ['无 userId 载荷', jwt.sign({ openid: 'x' }, SECRET)],
      ['userId 非字符串', jwt.sign({ userId: 12345 }, SECRET)],
      ['tv 与库中不符', jwt.sign({ userId: String(userB._id), tv: 999 }, SECRET)],
      ['已不存在的用户', jwt.sign({ userId: '000000000000000000000009', tv: 0 }, SECRET)]
    ]
    for (const [name, tok] of forged) {
      const F = mk(tok)
      const d = await F('/user/data', { method: 'DELETE' })
      ok(d.status === 401, `DELETE /user/data（${name}）→ 401（实际 ${d.status}）`)
      const s = await F('/user/stats')
      ok(s.status === 401, `GET /user/stats（${name}）→ 401（实际 ${s.status}）`)
      const del = await F('/user/account', { method: 'DELETE' })
      ok(del.status === 401, `DELETE /user/account（${name}）→ 401（实际 ${del.status}）`)
    }

    const bAfter = await Interview.countDocuments({ user_id: userB._id })
    ok(bAfter === bBefore, `★ 全部恶意请求后 B 的数据完好（${bBefore} → ${bAfter}）`)
    ok((await User.findById(userB._id)) != null, '★ B 的账号仍然存在')
  }

  // ===== 5. /auth/logout 真吊销 =====
  console.log('\n=== 5. POST /auth/logout 应吊销该用户全部 token ===')
  {
    const loginA2 = (await reqAnon('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })).json
    const t2 = loginA2.data.token
    const G = mk(t2)
    ok((await G('/user/stats')).status === 200, '登出前 token 可用')
    const out = await G('/auth/logout', { method: 'POST' })
    ok(out.json?.code === 0, `登出成功（code=${out.json?.code}）`)
    const after = await G('/user/stats')
    ok(after.status === 401, `★ 登出后旧 token 立即 401（实际 ${after.status}）`)
    // 重新登录拿到新 token 应可用（tv 已递增，新 token 带新 tv）
    const loginA3 = (await reqAnon('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })).json
    const H = mk(loginA3.data.token)
    ok((await H('/user/stats')).status === 200, '重新登录后新 token 可用（tv 递增不影响重登）')
  }

  // ===== 6. 补齐未覆盖路由 =====
  console.log('\n=== 6. 未覆盖路由：practice / tts / asr / ai-skill ===')
  {
    // practice：随机取题 + 快速点评
    const q = await B('/practice/question?position_name=Java开发&difficulty=medium')
    ok(q.json?.code === 0 && typeof q.json?.data?.question === 'string' && q.json.data.question.length > 0,
      `GET /practice/question 返回题目（source=${q.json?.data?.source}）`)
    const qa = await B('/practice/quick-answer', {
      method: 'POST',
      body: { question: '请介绍一个你解决过的技术难点', answer: '我做过订单系统重构，把核心表迁到分库分表，QPS 从 800 提到 3000。' }
    })
    ok(qa.json?.code === 0 || qa.json?.code === 1001, `POST /practice/quick-answer 有响应（code=${qa.json?.code}）`)

    // practice 参数校验（我本轮改过这个控制器）
    const bad = await B('/practice/quick-answer', { method: 'POST', body: { question: ['a'], answer: 'x'.repeat(10) } })
    ok(bad.json?.code !== 0 || bad.status === 400, `数组型 question 被拒（code=${bad.json?.code}, HTTP ${bad.status}）`)
    const empty = await B('/practice/quick-answer', { method: 'POST', body: { question: '', answer: '' } })
    ok(empty.status === 400, `空 question/answer → 400（实际 ${empty.status}）`)

    // tts：音色列表 / 合成 / job 查询
    const voices = await B('/tts/voices')
    ok(voices.json?.code === 0 && Array.isArray(voices.json.data), `GET /tts/voices 返回音色列表（${voices.json?.data?.length} 个）`)
    const tts = await B('/tts', { method: 'POST', body: { text: '这是一段用于测试的播报文本。' } })
    /* 本地没有 TENCENT_TTS / TTS_API_KEY，正确行为是返回业务码 TTS_NOT_CONFIGURED，
       而不是 500（前端据此静默回落到微信同声传译）。断言"有明确业务码 + 不 5xx"。 */
    ok(tts.status < 500 && (tts.json?.code === 0 || /TTS_NOT_CONFIGURED|UPSTREAM/.test(String(tts.json?.code))),
      `POST /tts 有明确业务码且非 5xx（HTTP ${tts.status}, code=${tts.json?.code}）`)
    const ttsEmpty = await B('/tts', { method: 'POST', body: { text: '' } })
    ok(ttsEmpty.status === 400 && ttsEmpty.json?.code === 'TTS_EMPTY_TEXT',
      `空文本 → 400 TTS_EMPTY_TEXT（实际 ${ttsEmpty.status} ${ttsEmpty.json?.code}）`)
    // 不存在的 job 应 404 而不是 500，且不能泄露他人任务
    const job = await B('/tts/job/not-exist-job-id')
    ok(job.status === 404, `GET /tts/job/<不存在> → 404（实际 ${job.status}）`)

    // asr：未配置时应给明确业务码（不能 500）
    const asr = await B('/asr', { method: 'POST', body: { audio: 'data:audio/mpeg;base64,AAAA' } })
    ok([200, 400, 502, 503].includes(asr.status), `POST /asr 有明确响应（HTTP ${asr.status}, code=${asr.json?.code}）`)
    ok(asr.status !== 500, '★ ASR 未配置时不是 500')
    const asrEmpty = await B('/asr', { method: 'POST', body: { audio: '' } })
    ok(asrEmpty.json?.code !== 0 || asrEmpty.status === 400, `空音频被拒（HTTP ${asrEmpty.status}, code=${asrEmpty.json?.code}）`)

    // ai-skill：生产未配签名密钥时开发环境放行；这里只验证「不返回 5xx 崩」且结构可识别
    const ps = await B('/ai-skill/practice-stats')
    ok(ps.status < 500, `GET /ai-skill/practice-stats 不崩（HTTP ${ps.status}）`)
  }

  // ===== 7. 分页边界 =====
  console.log('\n=== 7. 分页参数边界（不得 500）===')
  {
    for (const qs of ['?page=0&page_size=0', '?page=-1&page_size=-5', '?page=abc&page_size=xyz', '?page=1&page_size=99999']) {
      const r = await B('/interviews' + qs)
      ok(r.status === 200 && r.json?.code === 0, `GET /interviews${qs} → 200（实际 ${r.status}）`)
    }
  }

  const total = results.length
  const failed = results.filter((r) => !r.cond)
  console.log('')
  if (failed.length) {
    console.log('失败项：')
    for (const f of failed) console.log('  ✗ ' + f.msg)
  }
  console.log(`\n[e2e-dangerous] ${failCount === 0 ? 'PASS' : 'FAIL'} | 断言 ${total - failCount}/${total} 通过\n`)

  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(failCount === 0 ? 0 : 1)
}

main().catch((e) => { console.error('[e2e-dangerous] 异常 ->', e && e.stack ? e.stack : e); process.exit(1) })
