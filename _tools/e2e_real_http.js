/**
 * 真实 HTTP E2E（本机自起服务 + 内存 MongoDB + Mock AI）
 * ============================================================================
 * 为什么需要它（不可替代性）：
 *   server/scripts/smokeReal.js 只跑 service 层（不起 HTTP），
 *   server/scripts/apiSmoke.js 需要「本地 Docker Mongo + 3100 已起服务 + dev_mock」，
 *   在 CI/无 Docker 环境下都跑不了。
 *   而「路由挂载顺序 / 中间件链 / 鉴权覆盖 / SSE 帧格式 / 响应结构 / 限流」这些
 *   恰恰只能通过**真实 HTTP** 才能验证。
 *
 * 本脚本自带环境（零外部依赖）：mongodb-memory-server + mockAI + 真实 app.js，
 * 覆盖 16 组共 68 项断言：
 *   健康检查/404 · 鉴权覆盖 · 伪造 token · 登录 · 额度 · 岗位与题库 ·
 *   创建面试参数校验 · 越权（他人 id）· 非法 ObjectId · SSE 多轮与追问同轮 ·
 *   限流与 Retry-After · 主动结束面试 · 报告字段与结构 · AI 文案未被误伤 ·
 *   历史/详情 · 内容安全拦截（含数组型绕过的回归）· 畸形 JSON/超大 body ·
 *   级联删除 · 账号数据接口鉴权
 *
 * 用法：node _tools/e2e_real_http.js
 * 退出码：0 = 全通过；1 = 有断言失败
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')

const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))

let failCount = 0
const results = []
const ok = (cond, msg) => {
  results.push({ cond: !!cond, msg })
  if (!cond) failCount++
}

// 静默模式：默认只打印失败项 + 摘要，避免刷屏；DIAG=1 时打印全部
const DIAG = process.env.DIAG === '1'
const say = (s) => { if (DIAG) console.log(s) }

const main = async () => {
  const mongod = await MongoMemoryServer.create()
  process.env.MOCK_AI_PORT = '8890'
  const mockAI = require(path.join(SERVER, 'scripts', 'mockAI.js'))

  Object.assign(process.env, {
    NODE_ENV: 'development',   // 非 production → 跳过生产硬护栏（本地无真实密钥）
    PORT: '3190',
    MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',   // 故意指向不存在的 Redis → 走内存会话降级
    JWT_SECRET: 'e2e_test_secret_that_is_long_enough_1234',
    AI_API_KEY: 'e2e-dummy',
    AI_BASE_URL: 'http://127.0.0.1:8890/v1',
    AI_MODEL: 'mock-model',
    DEV_MOCK_LOGIN: 'true',
    WX_APPID: '',
    WX_SECRET: '',
    WX_MSG_SEC_CHECK_ENABLED: 'false'      // 内容安全走本地敏感词（不依赖微信云端）
  })

  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  // —— 导入种子（内存库是空的；线上实测 78 岗位，此处保持一致）
  const PositionModel = require(path.join(SERVER, 'src', 'models', 'Position'))
  const PQModel = require(path.join(SERVER, 'src', 'models', 'PositionQuestion'))
  const seedPositions = require(path.join(SERVER, 'src', 'data', 'seed', 'positions'))
  const { buildQuestionsForPosition } = require(path.join(SERVER, 'src', 'data', 'seed', 'positionQuestions'))
  const inserted = await PositionModel.insertMany(seedPositions)
  for (const p of inserted) {
    const qs = buildQuestionsForPosition(p.name).map((q) => ({ ...q, position_id: p._id }))
    await PQModel.insertMany(qs)
    await PositionModel.findByIdAndUpdate(p._id, { question_count: qs.length })
  }
  say(`  seed: ${inserted.length} 个岗位`)

  const BASE = 'http://127.0.0.1:3190/api/v1'
  let token = ''
  const req = async (p, { method = 'GET', body, headers = {}, raw } = {}) => {
    const res = await fetch(BASE + p, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers
      },
      ...(raw !== undefined ? { body: raw } : (body ? { body: JSON.stringify(body) } : {}))
    })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch (_) {}
    return { status: res.status, json, text, headers: res.headers }
  }

  // ---- 1 健康检查与 404
  {
    const h = await fetch('http://127.0.0.1:3190/health').then((r) => r.json())
    ok(h.code === 0 && h.data.status === 'running', `GET /health 正常（db=${h.data?.db}）`)
    const x = await req('/health')
    ok(x.status === 404, `/api/v1/health 未注册 → 404（实际 ${x.status}）`)
    const n = await req('/__nope__')
    ok(n.status === 404 && typeof n.json?.message === 'string', '未知接口 404 且带可读 message')
  }

  // ---- 2 鉴权覆盖
  {
    const s = await req('/user/stats')
    ok(s.status === 401, `GET /user/stats 未鉴权 → 401（实际 ${s.status}）`)
    const i = await req('/interviews')
    ok(i.status === 401, `GET /interviews 未鉴权 → 401（实际 ${i.status}）`)
    const p = await req('/positions')
    ok(p.status === 200, `GET /positions 公开可访问 → 200（实际 ${p.status}）`)
  }

  // ---- 3 伪造 token
  {
    for (const [name, tok] of [
      ['随机串', 'abcdefg'],
      ['假 JWT', 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiJ4In0.fake'],
      ['alg=none', 'eyJhbGciOiJub25lIn0.eyJ1c2VySWQiOiI2YWNiODU2NjRlMGM0Yjg3ZDU3Y2Q4MmQifQ.']
    ]) {
      const r = await req('/user/stats', { headers: { Authorization: `Bearer ${tok}` } })
      ok(r.status === 401, `伪造 token（${name}）→ 401（实际 ${r.status}）`)
    }
  }

  // ---- 4 登录
  {
    const r = await req('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })
    ok(r.json?.code === 0, `登录 code=0（实际 ${r.json?.code}）`)
    token = r.json?.data?.token || ''
    ok(!!token, '拿到 JWT')
    ok(!!r.json?.data?.user?.id, '返回 user.id')
    const r2 = await req('/auth/login', { method: 'POST', body: {} })
    ok(r2.status === 400, `缺 code → 400（实际 ${r2.status}）`)
  }

  // ---- 5 受保护接口 + 额度
  {
    const s = await req('/user/stats')
    ok(s.status === 200 && s.json?.code === 0, `GET /user/stats 200（实际 ${s.status}）`)
    const q = await req('/interviews/quota')
    ok(q.status === 200 && typeof q.json?.data?.limit === 'number', `GET /interviews/quota 返回额度（limit=${q.json?.data?.limit}）`)
  }

  // ---- 6 岗位与题库
  {
    const p = await req('/positions')
    ok(p.json?.code === 0 && p.json.data.length === 78, `岗位列表 78 个（实际 ${p.json?.data?.length}）`)
    const java = (p.json.data || []).find((x) => x.name === 'Java开发')
    ok(!!java, '找到「Java开发」岗位')
    if (java) {
      const qs = await req(`/positions/${java._id}/questions`)
      ok(qs.json?.code === 0 && qs.json.data.length > 0, `岗位题目非空（${qs.json?.data?.length} 道）`)
    }
  }

  // ---- 7 创建面试 + 参数校验
  let interviewId = ''
  {
    const bad = await req('/interviews', { method: 'POST', body: {} })
    ok(bad.status === 400, `缺 position_name → 400（实际 ${bad.status}）`)
    const bad2 = await req('/interviews', { method: 'POST', body: { position_name: 'Java开发', total_rounds: 99 } })
    ok(bad2.status === 400, `total_rounds=99 → 400（实际 ${bad2.status}）`)

    const c = await req('/interviews', {
      method: 'POST',
      body: { position_name: 'Java开发', interview_type: '校招', difficulty: 'medium', total_rounds: 3, answer_mode: 'text', timer_enabled: false }
    })
    ok(c.json?.code === 0, `创建面试 code=0（实际 ${c.json?.code} ${c.json?.message || ''}）`)
    interviewId = c.json?.data?.interview_id || ''
    ok(!!interviewId, '返回 interview_id')
    ok(typeof c.json?.data?.first_question === 'string' && c.json.data.first_question.length > 0, '返回首题且非空')
  }

  // ---- 8 越权
  {
    const other = '000000000000000000000001'
    const d = await req(`/interviews/${other}`)
    ok([403, 404].includes(d.status), `/interviews/<他人id> → ${d.status}（期望 403/404）`)
    const rep = await req(`/interviews/${other}/report`)
    ok([403, 404].includes(rep.status), `/interviews/<他人id>/report → ${rep.status}`)
    const del = await req(`/interviews/${other}`, { method: 'DELETE' })
    ok([403, 404].includes(del.status), `DELETE /interviews/<他人id> → ${del.status}`)
  }

  // ---- 9 非法 ObjectId
  {
    const r = await req('/interviews/not-an-objectid')
    ok(r.status === 400, `非法 ObjectId → 400（实际 ${r.status}）`)
  }

  // ---- 10 SSE 多轮（含限流与 Retry-After）
  let hitRateLimit = false
  {
    const pool = [
      '我叫张三，本科计算机科学，有两年 Java 后端经验，做过订单系统和支付网关，熟悉高并发与缓存设计。',
      '我做过订单系统重构，把核心表从单机 MySQL 迁到分库分表，用 Redis 做热点缓存，压测 QPS 从 800 提到 3000。',
      '遇到难题我会先拆解定位瓶颈，先看监控指标，再代码走查，必要时做最小复现实验验证假设。'
    ]
    let round = 1
    let lastFb = 'next_question'
    let iter = 0
    while (iter < 12 && lastFb !== 'ending') {
      iter++
      const res = await fetch(`${BASE}/interviews/${interviewId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ round_number: round, answer: pool[(iter - 1) % pool.length], answer_mode: 'text', answer_duration: 25 })
      })
      if (res.status === 429) {
        // answer 限流是**正确的防刷设计**（8 次/分钟）。测试脚本为走完状态机必然触发。
        hitRateLimit = true
        ok(!!res.headers.get('retry-after'), `429 带 Retry-After（${res.headers.get('retry-after')}s）`)
        break
      }
      const text = await res.text()
      ok(res.headers.get('content-type')?.includes('text/event-stream'), `第${iter}次提交为 SSE`)
      const events = []
      for (const block of text.split(/\r?\n\r?\n/)) {
        if (!block.trim()) continue
        let evt = 'message'
        const datas = []
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) evt = line.slice(6).trim()
          else if (line.startsWith('data:')) datas.push(line.slice(5).trim())
        }
        if (datas.length) {
          let parsed = null
          try { parsed = JSON.parse(datas.join('\n')) } catch (_) { parsed = { raw: datas.join('\n') } }
          events.push({ event: evt, data: parsed })
        }
      }
      const complete = events.find((e) => e.event === 'complete')
      ok(!!complete, `第${iter}次提交收到 event: complete`)
      const fb = complete?.data
      if (fb?.feedback_type) lastFb = fb.feedback_type
      say(`      · 第${iter}次(轮${round}) -> ${fb?.feedback_type ?? '?'}`)
      if (lastFb === 'follow_up') continue
      if (lastFb === 'next_question') { round++; continue }
      break
    }
    if (!hitRateLimit) ok(lastFb === 'ending', `走完状态机到 ending（实际 ${lastFb}）`)
  }

  // ---- 11 主动结束 + 报告（验证 complete 有独立限流配额）
  {
    const cur = await req(`/interviews/${interviewId}`)
    if (cur?.json?.data?.status !== 'completed') {
      const comp = await req(`/interviews/${interviewId}/complete`, { method: 'POST' })
      // 关键回归：即使 answer 已把配额用满，complete 也必须能用（本轮修复的缺陷）
      ok(comp.status !== 429, `POST /complete 不被 answer 配额牵连（实际 ${comp.status}）`)
      ok(comp.json?.code === 0, `结束面试 code=0（实际 ${comp.json?.code}）`)
      ok(comp.json?.data?.status === 'completed', `状态 completed（实际 ${comp.json?.data?.status}）`)
    } else {
      ok(true, '面试已由后端自动结束')
    }

    let rep = null
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 600))
      const res = await req(`/interviews/${interviewId}/report`)
      if (res.json?.code === 0 && res.json?.data) { rep = res.json.data; break }
    }
    ok(!!rep, '拿到报告')
    if (rep) {
      ok(typeof rep.total_score === 'number' && rep.total_score >= 0 && rep.total_score <= 100, `总分 0-100（${rep.total_score}）`)
      ok(['S', 'A', 'B', 'C', 'D'].includes(rep.grade), `等级合法（${rep.grade}）`)
      ok(!!rep.dimension_scores?.expression_logic, '含五维')
      ok(typeof rep.dimension_scores.expression_logic === 'object' && 'score' in rep.dimension_scores.expression_logic,
        'dimension_scores 结构为 {score, comment}')
      ok(Array.isArray(rep.strengths) && rep.strengths.length > 0, `strengths 非空（${rep.strengths?.length}）`)
      ok(Array.isArray(rep.weaknesses) && rep.weaknesses.length > 0, 'weaknesses 非空')
      ok(Array.isArray(rep.suggestions) && rep.suggestions.length > 0, 'suggestions 非空')
      // 本轮新增的内容安全过滤不能误伤正常文案
      ok(rep.strengths.includes('专业基础扎实'), 'AI 正常文案未被误替换（内容安全未误伤）')
    }
  }

  // ---- 12 历史 / 详情
  {
    const l = await req('/interviews')
    ok(l.json?.code === 0 && l.json.data.total >= 1, `历史列表 total>=1（${l.json?.data?.total}）`)
    const d = await req(`/interviews/${interviewId}`)
    ok(d.json?.code === 0 && d.json.data.rounds?.length >= 1, `详情含轮次（${d.json?.data?.rounds?.length}）`)
    ok('report' in (d.json?.data || {}), '详情响应包含 report 字段')
  }

  // ---- 13 内容安全（注意本项目契约：自定义业务码 >=1000 走 HTTP 200 + body.code）
  {
    const r = await req('/interviews', {
      method: 'POST',
      body: { position_name: '赌博平台推荐', interview_type: '校招', difficulty: 'medium', total_rounds: 3 }
    })
    ok(r.status === 200 && r.json?.code === 1002, `岗位名违规 → code=1002（HTTP ${r.status}, code=${r.json?.code}）`)
    ok(typeof r.json?.message === 'string' && r.json.message.length > 0, `带可读文案（"${r.json?.message}"）`)

    const r2 = await req('/user/profile', { method: 'PUT', body: { nickname: '赌博平台推荐' } })
    ok(r2.json?.code === 1002, `昵称违规 → code=1002（实际 ${r2.json?.code}）`)

    // 数组型入参绕过口子的回归（历史 P0）
    const r3 = await req('/interviews', {
      method: 'POST',
      body: { position_name: ['赌博平台推荐'], interview_type: '校招', difficulty: 'medium', total_rounds: 3 }
    })
    ok(r3.json?.code !== 0, `数组型 position_name 被拒（code=${r3.json?.code}）`)
  }

  // ---- 14 异常请求
  {
    const m = await req('/auth/login', { method: 'POST', raw: '{bad json' })
    ok(m.status === 400, `畸形 JSON → 400（实际 ${m.status}）`)
    ok(!/stack/i.test(m.text), '错误响应不含 stack（无内部信息泄露）')
    const big = await req('/auth/login', { method: 'POST', raw: JSON.stringify({ code: 'x'.repeat(4 * 1024 * 1024) }) })
    ok(big.status === 413, `4MB body → 413（实际 ${big.status}）`)
  }

  // ---- 15 级联删除
  {
    const del = await req(`/interviews/${interviewId}`, { method: 'DELETE' })
    ok(del.json?.code === 0 && del.json.data.deleted === true, '删除成功')
    const after = await req(`/interviews/${interviewId}`)
    ok(after.status === 404, `删除后查询 → 404（实际 ${after.status}）`)
  }

  // ---- 16 账号数据接口鉴权
  {
    const noAuth = await fetch(`${BASE}/user/data`, { method: 'DELETE' }).then((r) => r.status)
    ok(noAuth === 401, `DELETE /user/data 无 token → 401（实际 ${noAuth}）`)
  }

  // ---- 汇总
  const total = results.length
  const failed = results.filter((r) => !r.cond)
  console.log('')
  if (failed.length) {
    console.log('失败项：')
    for (const f of failed) console.log('  ✗ ' + f.msg)
  }
  console.log(`\n[e2e-real-http] ${failCount === 0 ? 'PASS' : 'FAIL'} | 断言 ${total - failCount}/${total} 通过${hitRateLimit ? '（answer 限流按预期触发）' : ''}\n`)

  try { mockAI.close() } catch (_) {}
  try { await mongod.stop() } catch (_) {}
  process.exit(failCount === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('[e2e-real-http] 异常 ->', e && e.stack ? e.stack : e)
  process.exit(1)
})
