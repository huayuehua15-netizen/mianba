/* mp3 闭环实测：自家 TTS 产出 mp3 URL → 下载 → base64 → /asr → 文本应与 TTS 输入一致 */
require('dotenv').config()
const jwt = require('jsonwebtoken')
const http = require('http')
const https = require('https')
const token = jwt.sign({ id: '000000000000000000000000' }, process.env.JWT_SECRET, { expiresIn: '5m' })
const SENTENCE = '今天我们来聊聊数据库索引的底层原理。'

const request = (opt) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: 3100, path: opt.path, method: opt.method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } }, (r) => {
    let raw = ''
    r.on('data', (d) => { raw += d })
    r.on('end', () => resolve(JSON.parse(raw)))
  })
  req.on('error', reject)
  if (opt.body) req.write(opt.body)
  req.end()
})

const download = (url) => new Promise((resolve, reject) => {
  https.get(url, (r) => {
    if (r.statusCode >= 300 && r.headers.location) return resolve(download(r.headers.location))
    const chunks = []
    r.on('data', (c) => chunks.push(c))
    r.on('end', () => resolve(Buffer.concat(chunks)))
  }).on('error', reject)
})

;(async () => {
  // 1. TTS 产出 mp3
  const tts = await request({ path: '/api/v1/tts', method: 'POST', body: JSON.stringify({ text: SENTENCE }) })
  if (tts.code !== 0) { console.error('TTS 失败:', JSON.stringify(tts).slice(0, 200)); process.exit(1) }
  let mp3Url
  if (tts.data.urls) mp3Url = tts.data.urls[0]
  else {
    // job 模式：轮询拿首段
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 1000))
      const job = await request({ path: '/api/v1/tts/job/' + tts.data.job_id, method: 'GET' })
      if (job.data.urls && job.data.urls[0]) { mp3Url = job.data.urls[0]; break }
    }
  }
  if (!mp3Url) { console.error('未拿到 mp3 URL'); process.exit(1) }
  console.log('TTS mp3 就绪')

  // 2. 下载 mp3 → base64 → ASR
  const buf = await download(mp3Url)
  console.log('mp3 大小:', buf.length, 'bytes')
  const b64 = buf.toString('base64')
  const t0 = Date.now()
  const asr = await request({ path: '/api/v1/asr', method: 'POST', body: JSON.stringify({ audio: b64, mime: 'audio/mp3' }) })
  console.log('ASR 耗时:', ((Date.now() - t0) / 1000).toFixed(1) + 's')
  console.log('识别文本:', JSON.stringify(asr.data?.text))
  if (asr.code === 0 && asr.data?.text && asr.data.text.includes('数据库')) console.log('✅ mp3 识别闭环通过')
  else console.log('❌ 检查响应')
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1) })
