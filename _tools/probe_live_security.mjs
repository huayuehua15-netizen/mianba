/** 线上安全探测 2：aiSkill 签名保护 + 限流（v30 上线前） */
const BASE = 'http://47.102.152.63:3100/api/v1'

async function probe(label, path, opts = {}) {
  try {
    const res = await fetch(BASE + path, opts)
    const t = await res.text()
    console.log(`  ${label.padEnd(46)} HTTP ${res.status}  ${t.slice(0, 90).replace(/\n/g, ' ')}`)
    return res.status
  } catch (e) {
    console.log(`  ${label.padEnd(46)} ERROR ${e.message}`)
    return 0
  }
}

const main = async () => {
  console.log('\n=== aiSkill 签名保护（生产必须拒绝无签名调用）===')
  await probe('POST /ai-skill/start-interview (无签名)',
    '/ai-skill/start-interview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  await probe('POST /ai-skill/quick-practice (无签名)',
    '/ai-skill/quick-practice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  await probe('GET  /ai-skill/practice-stats (无签名)',
    '/ai-skill/practice-stats')
  await probe('POST /ai-skill/review-answer (伪造签名)',
    '/ai-skill/review-answer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-wx-ai-timestamp': String(Date.now()),
        'x-wx-ai-nonce': 'abc',
        'x-wx-ai-signature': 'deadbeef',
      },
      body: '{}',
    })

  console.log('\n=== 全局限流（battle test：连打 12 次，看是否出现 429）===')
  const codes = []
  for (let i = 0; i < 12; i++) {
    const r = await fetch(BASE + '/positions')
    codes.push(r.status)
  }
  const tally = codes.reduce((a, c) => ((a[c] = (a[c] || 0) + 1), a), {})
  console.log(`  12 次 /positions -> ${JSON.stringify(tally)}`)

  console.log('\n=== 登录限流（loginLimiter 应拦住连续失败）===')
  const loginCodes = []
  for (let i = 0; i < 12; i++) {
    const r = await fetch(BASE + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: `probe_${i}` })
    })
    loginCodes.push(r.status)
  }
  const lt = loginCodes.reduce((a, c) => ((a[c] = (a[c] || 0) + 1), a), {})
  console.log(`  12 次失败登录 -> ${JSON.stringify(lt)}`)
  if (lt[429]) console.log('  ✅ 登录限流生效')
  else console.log('  ⚠️ 未触发 429 —— 复核 loginLimiter 阈值是否过宽')

  console.log('\n=== 大体积 body（3mb 上限应返回 413 而非 500）===')
  const big = 'x'.repeat(4 * 1024 * 1024)
  try {
    const r = await fetch(BASE + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: big })
    })
    const t = await r.text()
    console.log(`  4MB body -> HTTP ${r.status} ${t.slice(0, 80)}`)
  } catch (e) { console.log(`  4MB body -> ${e.message}`) }
}

main().catch((e) => { console.error('探测异常:', e.message); process.exit(1) })
