// 面霸AI · 云托管入口转发层（relay）
//
// 作用：微信云托管只跑这一个「门」，把请求原样转发到自有服务器。
// 业务逻辑、MongoDB、Redis 全部留在你自己的服务器上，云侧零数据处理。
//
// 为什么必须存在：微信小程序 wx.request 的服务器域名必须 ICP 备案，
// 而 wx.cloud.callContainer 走微信私有协议，免域名、免备案。
//
// 零依赖：只用 Node 内置模块 + Node 20 全局 fetch，镜像构建秒级完成。
//
// 环境变量：
//   UPSTREAM_BASE  必填，自有服务器地址，如 https://1.2.3.4 或 https://svc.example.com
//   RELAY_SECRET   必填，与自有服务器约定的共享密钥，用于替代 IP 白名单（云托管出口 IP 不固定）
//   MAX_WAIT_MS    选填，单次转发最长等待，默认 14000（必须 < 15000，callContainer 硬上限 15s）
//   PORT           选填，监听端口，默认 80

const http = require('http')

const PORT = Number(process.env.PORT || 80)
const UPSTREAM_BASE = String(process.env.UPSTREAM_BASE || '').replace(/\/+$/, '')
const RELAY_SECRET = String(process.env.RELAY_SECRET || '')
const MAX_WAIT_MS = Number(process.env.MAX_WAIT_MS || 14000)

if (!UPSTREAM_BASE || !RELAY_SECRET) {
  console.error('[relay] 启动失败：必须配置 UPSTREAM_BASE 与 RELAY_SECRET')
  process.exit(1)
}
if (MAX_WAIT_MS >= 15000) {
  console.error('[relay] 启动失败：MAX_WAIT_MS 必须小于 15000（callContainer 硬上限）')
  process.exit(1)
}

const writeJson = (res, status, payload) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(payload))
}

const readBody = async (req) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks)
}

const server = http.createServer(async (req, res) => {
  // 云托管健康检查路径
  if (req.url === '/health' || req.url === '/healthz') {
    return writeJson(res, 200, { code: 0, message: 'relay ok', upstream: UPSTREAM_BASE })
  }

  let body = Buffer.alloc(0)
  try {
    body = await readBody(req)
  } catch (e) {
    return writeJson(res, 400, { code: 400, message: '请求体读取失败' })
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), MAX_WAIT_MS)
  const startedAt = Date.now()

  try {
    const upstreamRes = await fetch(UPSTREAM_BASE + req.url, {
      method: req.method,
      headers: {
        'content-type': req.headers['content-type'] || 'application/json',
        // 透传登录态
        authorization: req.headers['authorization'] || '',
        // 云托管平台自动注入调用者 openid，透传给业务层可直接用
        'x-wx-openid': req.headers['x-wx-openid'] || '',
        // 身份凭证：自有服务器凭此判断请求确实来自 relay
        'x-relay-secret': RELAY_SECRET,
        'x-forwarded-for': req.headers['x-forwarded-for'] || ''
      },
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      signal: controller.signal
    })

    clearTimeout(timer)
    const buf = Buffer.from(await upstreamRes.arrayBuffer())
    res.writeHead(upstreamRes.status, {
      'content-type': upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8'
    })
    res.end(buf)
  } catch (err) {
    clearTimeout(timer)
    const timedOut = err && err.name === 'AbortError'
    const cost = Date.now() - startedAt
    console.error(`[relay] ${req.method} ${req.url} ${timedOut ? '超时' : '失败'} ${cost}ms ${err && err.message}`)
    writeJson(res, timedOut ? 504 : 502, {
      code: timedOut ? 504 : 502,
      message: timedOut
        ? '上游响应超过 15 秒上限，该接口需改为异步任务 + 轮询'
        : '自有服务器不可达，请检查 UPSTREAM_BASE 与防火墙'
    })
  }
})

server.listen(PORT, () => {
  console.log(`[relay] listening on ${PORT} -> ${UPSTREAM_BASE} (maxWait=${MAX_WAIT_MS}ms)`)
})
