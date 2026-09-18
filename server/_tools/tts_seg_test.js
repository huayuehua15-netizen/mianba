/* 分段并行 TTS 时序实测：POST → 1s 轮询 → 完成耗时 + urls 数 + 缓存命中 */
require('dotenv').config()
const jwt = require('jsonwebtoken')
const http = require('http')
const token = jwt.sign({ id: '000000000000000000000000' }, process.env.JWT_SECRET, { expiresIn: '5m' })
const text = '你好，欢迎参加今天的前端开发校招面试。我是你的技术面试官，咱们这一轮是技术面，总共有八轮，整个流程会涉及编程基础、框架、数据库、分布式等多个方面，不用紧张，我们一步步来。首先，请你做一个简单的自我介绍，包括你的技术栈、项目经验以及为什么选择前端方向。'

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
  const t0 = Date.now()
  const post = await request({ path: '/api/v1/tts', method: 'POST', body: JSON.stringify({ text: text + ' 测A' }) })
  console.log('POST:', JSON.stringify(post).slice(0, 120))

  if (post.data.job_id) {
    for (let i = 1; i <= 30; i++) {
      await new Promise((r) => setTimeout(r, 1000))
      const job = await request({ path: '/api/v1/tts/job/' + post.data.job_id, method: 'GET' })
      if (job.data.done) {
        console.log('完成耗时: ' + ((Date.now() - t0) / 1000).toFixed(1) + 's, 段数: ' + job.data.urls.length)
        console.log('urls[0]:', (job.data.urls[0] || '').slice(0, 80))
        break
      }
    }
  }

  const t1 = Date.now()
  const again = await request({ path: '/api/v1/tts', method: 'POST', body: JSON.stringify({ text: text + ' 测A' }) })
  console.log('重复请求: ' + (Date.now() - t1) + 'ms, done=' + again.data.done + ', urls=' + (again.data.urls || []).length)
})().catch((e) => { console.error(e.message); process.exit(1) })
