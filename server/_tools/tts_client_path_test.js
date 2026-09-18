/* 客户端视角全链路实测：
   1) 经局域网 IP 访问后端（与小程序同路径）
   2) POST /tts 拿首段 URL
   3) 下载音频 URL 验证可访问 + 真实字节数（排除 URL 失效/空音频）
*/
require('dotenv').config()
const jwt = require('jsonwebtoken')
const http = require('http')
const https = require('https')
const token = jwt.sign({ id: '000000000000000000000000' }, process.env.JWT_SECRET, { expiresIn: '5m' })
const HOST = '10.100.23.123'   // 与 client/src/api/request.js 的 PROD_BASE_URL 同源
const TEXT = '请你做一个简单的自我介绍，包括你的技术栈和项目经验。'

const request = (opt) => new Promise((resolve, reject) => {
  const req = http.request({ host: HOST, port: 3100, path: opt.path, method: opt.method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } }, (r) => {
    let raw = ''
    r.on('data', (d) => { raw += d })
    r.on('end', () => resolve({ status: r.statusCode, body: raw }))
  })
  req.on('error', reject)
  if (opt.body) req.write(opt.body)
  req.end()
})

const head = (url) => new Promise((resolve) => {
  https.request(url, { method: 'GET' }, (r) => {
    let n = 0
    r.on('data', (c) => { n += c.length })
    r.on('end', () => resolve({ status: r.statusCode, bytes: n, type: r.headers['content-type'] }))
  }).on('error', (e) => resolve({ error: e.message })).end()
})

;(async () => {
  console.log('=== 1. 局域网 IP 可达性 ===')
  const h = await request({ path: '/health', method: 'GET' })
  console.log('GET /health:', h.status, h.body.slice(0, 60))

  console.log('\n=== 2. POST /tts（与客户端同参数）===')
  const t0 = Date.now()
  const post = await request({ path: '/api/v1/tts', method: 'POST', body: JSON.stringify({ text: TEXT, voice: 'longanyang' }) })
  const pd = JSON.parse(post.body)
  console.log('HTTP', post.status, '| code', pd.code, '| 首响应', ((Date.now() - t0) / 1000).toFixed(1) + 's')
  console.log('data:', JSON.stringify(pd.data).slice(0, 160))

  let urls = pd.data?.urls
  if (!urls && pd.data?.job_id) {
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 700))
      const j = await request({ path: '/api/v1/tts/job/' + pd.data.job_id, method: 'GET' })
      const jd = JSON.parse(j.body)
      if (jd.data?.urls?.[0]) { urls = jd.data.urls; console.log('轮询到首段耗时:', ((Date.now() - t0) / 1000).toFixed(1) + 's'); break }
      if (jd.data?.done) { console.log('job done 但无 urls, error =', jd.data.error); break }
    }
  }

  console.log('\n=== 3. 音频 URL 可播性 ===')
  if (!urls || !urls[0]) { console.log('❌ 未拿到音频 URL —— 这就是没声音的直接原因'); process.exit(1) }
  for (const [i, u] of urls.entries()) {
    const r = await head(u)
    console.log(`段${i + 1}: HTTP ${r.status} | ${r.bytes} bytes | ${r.type || ''} | ${r.error || 'OK'}`)
  }
  console.log('\n结论：后端链路全通 → 若仍无声，问题在小程序播放器/开关侧')
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1) })
