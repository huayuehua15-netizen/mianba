/**
 * 验证「移除专属复刻音」不影响既有会话（真实 HTTP + 内存库 + Mock AI）
 * ============================================================================
 * 移除复刻音的风险点不在新数据，而在**残留数据**：
 *   ① 正在进行的面试会话（Redis / 客户端进度）里仍存着复刻音的 voice_id；
 *   ② 用户本地 storage 的 `lastTtsVoice` 可能还是它；
 *   ③ 老版本客户端提交里也可能带它。
 * 若处理不当，会出现"选了却没声音"或"缓存必然 miss、白等一次完整合成"。
 *
 * 本脚本验证三条断言：
 *   A. `GET /tts/voices`（前端下拉数据源）**不再包含**复刻音
 *   B. 用复刻音 voice_id 请求 `POST /tts` —— 必须**正常返回**（映射到默认音色），
 *      不能 400 / 不能失败
 *   C. 复刻音与默认音色必须命中**同一个缓存键**（即映射发生在 textHash 之前），
 *      否则残留会话每次都要重新合成
 *
 * 用法：node _tools/e2e_voice_removal.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: path.join(SERVER, '.env') })

const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

const CLONE_V2 = 'cosyvoice-v3-flash-mianba-955358dc8f504f4295d34d760b090faf'
const CLONE_V1 = 'cosyvoice-v3-flash-mianba-129fe7f264e5478bbc541a8e85e11632'

let failCount = 0
const results = []
const ok = (cond, msg) => { results.push({ cond: !!cond, msg }); if (!cond) failCount++; console.log(`  ${cond ? '✔' : '✗'} ${msg}`) }
const info = (s) => console.log(`  · ${s}`)

const main = async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8893'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))

  Object.assign(process.env, {
    NODE_ENV: 'development', PORT: '3194', MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',
    JWT_SECRET: 'e2e_test_secret_that_is_long_enough_1234',
    AI_API_KEY: 'e2e-dummy', AI_BASE_URL: 'http://127.0.0.1:8893/v1', AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true', WX_MSG_SEC_CHECK_ENABLED: 'false'
  })
  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  const BASE = 'http://127.0.0.1:3194/api/v1'
  let token = ''
  const req = async (p, { method = 'GET', body } = {}) => {
    const res = await fetch(BASE + p, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch (_) {}
    return { status: res.status, json, text }
  }

  const login = await req('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })
  token = login.json?.data?.token || ''
  ok(!!token, '登录成功（用于访问需鉴权的 /tts）')

  // ---- A. 音色列表不再含复刻音
  console.log('\n=== A. GET /tts/voices 不含复刻音 ===')
  {
    const r = await req('/tts/voices')
    ok(r.json?.code === 0, `接口正常（code=${r.json?.code}）`)
    const list = r.json?.data || []
    ok(Array.isArray(list) && list.length === 5, `音色数量为 5（实际 ${list.length}）`)
    ok(!list.some((v) => v.value === CLONE_V2), '★ 不再包含复刻音 v2')
    ok(!list.some((v) => v.value === CLONE_V1), '★ 不再包含复刻音 v1')
    ok(!list.some((v) => /mianba/i.test(v.value)), '★ 列表中已无任何自定义复刻音（value 不含 mianba）')
    info(`前端下拉将显示：${list.map((v) => v.label).join(' / ')}`)
  }

  // ---- B. 残留复刻音 ID 仍能正常合成
  console.log('\n=== B. 残留会话带复刻音 ID 时，必须仍能播报 ===')
  const TEXT = '这是一段用于验证兼容性的播报文本。'
  let cloneResp = null
  {
    for (const [name, voice] of [['复刻音 v2', CLONE_V2], ['复刻音 v1', CLONE_V1]]) {
      const r = await req('/tts', { method: 'POST', body: { text: TEXT, voice } })
      ok(r.status === 200 && r.json?.code === 0,
        `★ ${name} 仍可合成（HTTP ${r.status}, code=${r.json?.code}）`)
      const d = r.json?.data
      const usable = !!(d && (d.done ? (d.urls || []).length : d.job_id))
      ok(usable, `★ ${name} 返回可用结果（${d?.done ? 'done+urls' : 'job_id'}）`)
      if (name === '复刻音 v2') cloneResp = d
    }
  }

  // ---- C. 映射必须发生在 textHash 之前（共用缓存）
  console.log('\n=== C. 复刻音与默认音色必须共用缓存（映射在 hash 之前）===')
  {
    /* ⚠️ 这里不能用"HTTP 请求是否命中 resultCache"来判定：
       本地没有真实 TTS key 时**合成从未成功**，结果永不写入 resultCache，
       所以第二次请求必然 done:false —— 那是环境限制，不是映射缺陷。
       （第一版就是这么写的，报了一个假失败。）
       正确判据：看 startJob 返回的 job_id 是否相同 —— startJob 内部
       `useVoice = resolveVoice(voice)` 之后才 `textHash(safeText, useVoice)`，
       job 表按 hash 索引，因此"同一 job"⇔"同一缓存键"，且不依赖上游是否可用。
       该断言已抽到 _tools/verify_voice_mapping.js 独立验证，这里做交叉引用。 */
    const { execFileSync } = require('child_process')
    let passed = true
    try {
      execFileSync(process.execPath, [path.join(__dirname, 'verify_voice_mapping.js')], { stdio: 'pipe' })
    } catch (e) { passed = false }
    ok(passed, '★ 复刻音/默认音色/非法音色归到同一 job（映射在 hash 之前，缓存键一致）')
    if (!passed) info('详见 node _tools/verify_voice_mapping.js')
  }

  // ---- D. 非法音色仍应回落（不能因为移除而放宽校验）
  console.log('\n=== D. 不存在的音色必须回落到默认（既有行为不变）===')
  {
    const r = await req('/tts', { method: 'POST', body: { text: TEXT + '（非法音色测试）', voice: 'totally-not-a-voice' } })
    ok(r.json?.code === 0, `非法音色回落成功（code=${r.json?.code}），未报错`)
  }

  const total = results.length
  const failed = results.filter((r) => !r.cond)
  console.log('')
  if (failed.length) { console.log('失败项：'); for (const f of failed) console.log('  ✗ ' + f.msg) }
  console.log(`\n[e2e-voice-removal] ${failCount === 0 ? 'PASS' : 'FAIL'} | 断言 ${total - failCount}/${total} 通过\n`)

  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(failCount === 0 ? 0 : 1)
}

main().catch((e) => { console.error('[e2e-voice-removal] 异常 ->', e && e.stack ? e.stack : e); process.exit(1) })
