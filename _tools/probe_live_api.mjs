/** 线上接口探测（v30 上线前）：用 Node 取真值，避免 PowerShell 的编码/解析失真 */
const BASE = 'http://47.102.152.63:3100/api/v1'

async function get(path, headers = {}) {
  const res = await fetch(BASE + path, { headers })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch (_) {}
  return { status: res.status, json, text }
}

const main = async () => {
  console.log('\n=== 1. /positions 真实内容 ===')
  const pos = await get('/positions')
  console.log(`  HTTP ${pos.status} code=${pos.json?.code}`)
  const d = pos.json?.data
  console.log(`  data 类型: ${Array.isArray(d) ? 'array' : typeof d}, keys=${d && !Array.isArray(d) ? Object.keys(d).join(',') : '-'}`)
  const list = Array.isArray(d) ? d : (d?.list || d?.positions || [])
  console.log(`  列表长度: ${list.length}`)
  if (list.length) {
    console.log(`  第一条: ${JSON.stringify({ name: list[0].name, category: list[0].category, question_count: list[0].question_count, _id: list[0]._id })}`)
    const names = list.map((p) => p.name).filter(Boolean)
    console.log(`  有 name 的岗位: ${names.length}/${list.length}`)
    const noCount = list.filter((p) => !p.question_count).length
    console.log(`  question_count 为 0 或缺失: ${noCount}/${list.length}`)
    console.log(`  前 5 个岗位名: ${names.slice(0, 5).join(' | ')}`)
  }

  console.log('\n=== 2. 岗位题目接口 ===')
  const firstId = list[0]?._id
  if (firstId) {
    const q = await get(`/positions/${firstId}/questions`)
    console.log(`  HTTP ${q.status} code=${q.json?.code}`)
    const qd = q.json?.data
    const ql = Array.isArray(qd) ? qd : (qd?.list || qd?.questions || [])
    console.log(`  题目数: ${Array.isArray(ql) ? ql.length : 'n/a (data=' + JSON.stringify(qd).slice(0, 120) + ')'}`)
    if (Array.isArray(ql) && ql.length) {
      console.log(`  首题: ${JSON.stringify(ql[0]).slice(0, 200)}`)
    }
  }

  console.log('\n=== 3. 404 行为（不存在的接口）===')
  const nf = await get('/not-exist-endpoint')
  console.log(`  HTTP ${nf.status} body=${nf.text.slice(0, 100)}`)

  console.log('\n=== 4. 越权探测：伪造 token ===')
  const fake = await get('/interviews', { Authorization: 'Bearer fake.jwt.token' })
  console.log(`  伪造 token -> HTTP ${fake.status} (期望 401)`)
  const empty = await get('/interviews', { Authorization: 'Bearer ' })
  console.log(`  空 token -> HTTP ${empty.status} (期望 401)`)

  console.log('\n=== 5. 登录接口（用无效 code，期望失败但不 500）===')
  const login = await fetch(BASE + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'invalid_probe_code' })
  })
  const lt = await login.text()
  console.log(`  HTTP ${login.status} body=${lt.slice(0, 160)}`)

  console.log('\n=== 6. 空 body / 畸形 JSON（不应 500）===')
  for (const [label, body] of [['空 body', ''], ['畸形 JSON', '{bad json']]) {
    const r = await fetch(BASE + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body
    })
    const t = await r.text()
    console.log(`  ${label} -> HTTP ${r.status} ${r.status === 500 ? '⚠️ 服务端错误' : 'ok'} body=${t.slice(0, 90)}`)
  }

  console.log('\n=== 7. CORS 头（生产应无宽松 * ）===')
  const c = await fetch(BASE + '/positions', { headers: { Origin: 'https://evil.example.com' } })
  console.log(`  access-control-allow-origin: ${c.headers.get('access-control-allow-origin') || '(none)'}`)
  console.log(`  access-control-allow-credentials: ${c.headers.get('access-control-allow-credentials') || '(none)'}`)
}

main().catch((e) => { console.error('探测异常:', e.message); process.exit(1) })
