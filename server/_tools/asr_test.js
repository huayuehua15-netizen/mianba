/* ASR 链路实测：下载官方示例音频 → base64 → POST /api/v1/asr → 断言识别文本 */
require('dotenv').config()
const jwt = require('jsonwebtoken')
const http = require('http')
const https = require('https')
const token = jwt.sign({ id: '000000000000000000000000' }, process.env.JWT_SECRET, { expiresIn: '5m' })
const SAMPLE = 'https://dashscope.oss-cn-beijing.aliyuncs.com/samples/audio/paraformer/hello_world_female2.wav'

const getBuffer = (url) => new Promise((resolve, reject) => {
  https.get(url, (r) => {
    const chunks = []
    r.on('data', (c) => chunks.push(c))
    r.on('end', () => resolve(Buffer.concat(chunks)))
  }).on('error', reject)
})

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

;(async () => {
  const buf = await getBuffer(SAMPLE)
  console.log('样本音频:', buf.length, 'bytes')
  const b64 = buf.toString('base64')
  const t0 = Date.now()
  const res = await request({ path: '/api/v1/asr', method: 'POST', body: JSON.stringify({ audio: b64, mime: 'audio/wav' }) })
  console.log('耗时:', ((Date.now() - t0) / 1000).toFixed(1) + 's')
  console.log('响应:', JSON.stringify(res).slice(0, 300))
  if (res.code === 0 && /hello|world|达摩院|阿里巴巴/i.test(res.data?.text || '')) console.log('✅ 识别命中')
  else if (res.code === 0) console.log('⚠️ 链路通但文本待核对:', res.data?.text)
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1) })
