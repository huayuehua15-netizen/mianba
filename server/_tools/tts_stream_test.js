/* 客户端视角实测 TTS 流式开播延迟：POST /tts → GET /tts/audio/:id，测首块音频到达时间 */
require('dotenv').config()
const jwt = require('jsonwebtoken')
const http = require('http')
const token = jwt.sign({ id: '000000000000000000000000' }, process.env.JWT_SECRET, { expiresIn: '5m' })
const text = '你好，欢迎参加今天的前端开发校招面试。我是你的技术面试官，咱们这一轮是技术面，总共有八轮，整个流程会涉及编程基础、框架、数据库、分布式等多个方面，不用紧张，我们一步步来。首先，请你做一个简单的自我介绍，包括你的技术栈、项目经验以及为什么选择前端方向。'

const request = (opt) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: 3100, path: opt.path, method: opt.method, headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) } }, resolve)
  req.on('error', reject)
  if (opt.body) req.write(opt.body)
  req.end()
})

;(async () => {
  const t0 = Date.now()
  const r = await request({ path: '/api/v1/tts', method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ text }) })
  let raw = ''
  r.on('data', (d) => { raw += d })
  await new Promise((s) => r.on('end', s))
  const sid = JSON.parse(raw).data.stream_url.split('/').pop()
  console.log('POST 完成: ' + (Date.now() - t0) + 'ms, job=' + sid.slice(0, 8))

  const res = await new Promise((resolve, reject) => {
    const rq = http.get({ host: '127.0.0.1', port: 3100, path: '/api/v1/tts/audio/' + sid }, resolve)
    rq.on('error', reject)
  })
  let first = null, total = 0, marks = []
  res.on('data', (d) => {
    total += d.length
    if (first === null) { first = Date.now() - t0 }
    marks.push(Date.now() - t0)
  })
  res.on('end', () => {
    console.log('首个音频块到达: ' + first + 'ms')
    console.log('音频块到达时间点(ms): ' + marks.join(', '))
    console.log('流结束: 总计 ' + (Date.now() - t0) + 'ms, 音频 ' + total + 'B')
  })
})().catch((e) => { console.error(e); process.exit(1) })
