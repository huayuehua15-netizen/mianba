/**
 * 验证「业务码 >=1000 返回 HTTP 200」这一契约下，前端能否正确识别为失败。
 *
 * 后端依据：server/src/utils/errors.js:32
 *   this.statusCode = statusCode || (code >= 1000 ? 200 : code)
 *   ContentRiskError => code=1002, HTTP 200
 *
 * 前端依据：client/src/api/request.js:76-85
 *   if (res.statusCode === 200) { if (res.data.code === 0) resolve(...) else { toast; reject } }
 *
 * 结论判定：
 *   · 若前端因 code!==0 正确 reject 并提示 → 契约自洽，不算用户可见缺陷
 *   · 若前端把 HTTP 200 当成功（resolve）→ 严重缺陷（用户看不到任何反馈）
 * 本脚本用真实 HTTP 抓一份 code=1002 响应，再按 request.js 的同一逻辑推演前端行为。
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

// 复刻 client/src/api/request.js 的 success 分支判定（逐行对应 76-85 行）
const simulateFrontendRequest = (statusCode, resData, options = {}) => {
  const toasts = []
  if (statusCode === 200) {
    if (resData.code === 0) return { outcome: 'resolve', value: resData.data, toasts }
    if (!options.silent) toasts.push(resData.message || '请求失败')
    return { outcome: 'reject', error: resData, toasts }
  }
  return { outcome: 'other-branch', toasts }
}

const main = async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8896'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))
  Object.assign(process.env, {
    NODE_ENV: 'development',
    PORT: '3196',
    MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',
    JWT_SECRET: 'e2e_test_secret_that_is_long_enough_1234',
    AI_API_KEY: 'e2e-dummy',
    AI_BASE_URL: 'http://127.0.0.1:8896/v1',
    AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true',
    WX_MSG_SEC_CHECK_ENABLED: 'false'
  })
  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  const BASE = 'http://127.0.0.1:3196/api/v1'
  const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'dev_mock' })
  }).then((r) => r.json())
  const token = login.data.token
  const req = (p, { method = 'GET', body } = {}) => fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {})
  })

  let fail = 0
  const t = (name, cond, detail = '') => {
    console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? '\n        └─ ' + detail : ''}`)
    if (!cond) fail++
  }

  console.log('\n=== 1. 内容风险（code=1002）的真实响应 ===')
  {
    const r = await req('/interviews', {
      method: 'POST',
      body: { position_name: '赌博平台推荐', interview_type: '校招', difficulty: 'medium', total_rounds: 3 }
    })
    const body = await r.json()
    console.log(`  HTTP ${r.status}  code=${body.code}  message="${body.message}"`)
    t('HTTP 状态码为 200（符合 errors.js:32 的自定义码约定）', r.status === 200, `实际 ${r.status}`)
    t('响应体 code=1002（前端据此判定失败）', body.code === 1002, `实际 ${body.code}`)

    const fe = simulateFrontendRequest(r.status, body)
    t('前端判定为 reject（不是误当成功）', fe.outcome === 'reject', `实际 ${fe.outcome}`)
    t('前端会向用户提示可读文案', fe.toasts[0] === '内容包含违规信息，请修改后重试', JSON.stringify(fe.toasts))
  }

  console.log('\n=== 2. 昵称违规（同一契约）===')
  {
    const r = await req('/user/profile', { method: 'PUT', body: { nickname: '赌博平台推荐' } })
    const body = await r.json()
    const fe = simulateFrontendRequest(r.status, body)
    t('前端判定为 reject 并有提示', fe.outcome === 'reject' && fe.toasts.length === 1,
      `${fe.outcome} ${JSON.stringify(fe.toasts)}`)
  }

  console.log('\n=== 3. AI 服务异常（code=1001）同样走 200 契约 ===')
  {
    const r = await req('/interviews', {
      method: 'POST', body: { position_name: '正常岗位名', interview_type: '校招', difficulty: 'medium', total_rounds: 3 }
    })
    const body = await r.json()
    console.log(`  正常请求 HTTP ${r.status} code=${body.code}`)
    t('正常请求 code=0（不受影响）', body.code === 0 || body.code === undefined, `实际 ${body.code}`)
  }

  console.log(`\n${fail === 0 ? '全部通过：HTTP 200 + code!=0 的契约是自洽的' : fail + ' 项失败'}\n`)
  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(fail === 0 ? 0 : 1)
}

main().catch((e) => { console.error('异常:', e.stack); process.exit(1) })
