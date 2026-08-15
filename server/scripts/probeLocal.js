// 一次性探测脚本：检查 3000 端口、MongoDB 27017、Redis 6379 是否可连接
const net = require('net')

const checkPort = (host, port, timeout = 3000) =>
  new Promise((resolve) => {
    const socket = new net.Socket()
    let done = false
    const finish = (ok, info = '') => {
      if (!done) { done = true; clearTimeout(timer); socket.destroy(); resolve({ host, port, ok, info }) }
    }
    const timer = setTimeout(() => finish(false, 'timeout'), timeout)
    socket.once('connect', () => {
      // 对 HTTP 端口做一个简单请求，判断是不是我们的后端（响应包含 mianba 或 code 字段）
      finish(true, 'open')
    })
    socket.once('error', (err) => finish(false, err.code))
    socket.connect(port, host)
  })

const httpProbe = (host, port) =>
  new Promise((resolve) => {
    const req = require('http').request({ host, port, path: '/health', method: 'GET', timeout: 3000 }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode, body: body.slice(0, 200) }))
    })
    req.on('error', (err) => resolve({ error: err.code }))
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout' }) })
    req.end()
  })

;(async () => {
  console.log('=== 端口探测 ===')
  const [p3000, mongo, redis] = await Promise.all([
    checkPort('127.0.0.1', 3000),
    checkPort('127.0.0.1', 27017),
    checkPort('127.0.0.1', 6379)
  ])
  console.log(`3000 (后端): ${p3000.ok ? '开放' : '未开放/' + p3000.info}`)
  console.log(`27017 (MongoDB): ${mongo.ok ? '开放' : '未开放/' + mongo.info}`)
  console.log(`6379 (Redis): ${redis.ok ? '开放' : '未开放/' + redis.info}`)

  if (p3000.ok) {
    console.log('=== 3000 端口 /health 探测 ===')
    console.log(await httpProbe('127.0.0.1', 3000))
  }
})().catch((e) => console.error(e))