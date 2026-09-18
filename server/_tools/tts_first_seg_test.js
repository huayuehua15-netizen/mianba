/* 首段就绪时序实测：POST /tts → 高频轮询 → urls[0] 就绪耗时 + 全部就绪耗时 */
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
  const post = await request({ path: '/api/v1/tts', method: 'POST', body: JSON.stringify({ text: text + ' 时序测' }) })
  let firstReadyAt = null, allReadyAt = null
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 400))
    const job = await request({ path: '/api/v1/tts/job/' + post.data.job_id, method: 'GET' })
    const urls = job.data.urls || []
    if (firstReadyAt === null && urls[0]) firstReadyAt = ((Date.now() - t0) / 1000).toFixed(1)
    if (allReadyAt === null && job.data.done && !job.data.error) {
      allReadyAt = ((Date.now() - t0) / 1000).toFixed(1)
      console.log('首段就绪:', firstReadyAt + 's', '| 全部就绪:', allReadyAt + 's', '| 段数:', urls.length)
      break
    }
    if (job.data.done && job.data.error) { console.log('错误:', job.data.error); break }
  }
})().catch((e) => { console.error(e.message); process.exit(1) })
