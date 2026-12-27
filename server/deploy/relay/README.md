# 云托管 relay · 自有服务器接入层

> **一句话**：把这一层放上微信云托管，你的服务器就能继续跑全部业务和数据库，
> 而且**不需要域名备案**。云侧只做转发，不碰任何数据。

---

## 0. 它解决什么

微信小程序 `wx.request` 要求服务器域名必须 ICP 备案。
但 `wx.cloud.callContainer` 走微信私有协议，**免域名、免备案**。

于是把链路拆成两段：

```
小程序 ──callContainer（微信私有协议）──▶ 云托管 relay ──HTTPS──▶ 你的服务器
                                          免备案                  业务 + MongoDB + Redis
```

云托管出站访问公网不受备案限制，所以中间这一跳可以直达你的服务器 IP。

---

## 1. 自有服务器侧要做的事

### 1.1 后端监听外网地址
确认 `server/src/app.js` 监听 `0.0.0.0`（不是 `127.0.0.1`），否则 relay 连不上。

### 1.2 放行端口
建议用 **8443**，不要用 80/443。
原因：境内云厂商的未备案阻断策略主要覆盖 80/443 + 域名访问，换高位端口可以避开这一层。

### 1.3 解决 HTTPS 证书（关键，且不需要备案）
relay → 上游是服务端到服务端调用，但 Node `fetch` 会校验证书。
未备案域名**完全可以申请 Let's Encrypt 免费证书**——用 DNS-01 验证，不依赖 80 端口，也不看备案：

```bash
# 以 example.com 的子域 relay-in.example.com 为例
certbot certonly --manual --preferred-challenges dns -d relay-in.example.com
# 按提示在阿里云 DNS 加一条 TXT 记录即可
```

拿到证书后让后端在 8443 上启用 HTTPS 即可。

> 应急替代：relay 容器设 `NODE_TLS_REJECT_UNAUTHORIZED=0` 跳过校验。
> 能用，但等于放弃中间人防护，只建议临时联调。

### 1.4 校验 relay 身份（必做）
云托管出口 IP **不固定**，做不了 IP 白名单，改用共享密钥。
在 `server/src/app.js` 的路由挂载前加一层：

```js
// 只信任带正确密钥的请求，其余一律 403
app.use((req, res, next) => {
  if (req.path === '/health') return next()          // 健康检查放行
  const secret = req.get('x-relay-secret')
  if (!secret || secret !== process.env.RELAY_SECRET) {
    return res.status(403).json({ code: 403, message: 'forbidden' })
  }
  next()
})
```

并在 `server/.env` 里补 `RELAY_SECRET=<长随机串>`。

---

## 2. 云托管侧部署 relay

1. 微信公众平台 → 左侧 `云托管` → 开通环境（地域建议上海）。
2. `服务管理` → `新建服务` → 服务名 `mianba-relay`。
3. 部署方式选 `本地代码上传`，把这个 `relay/` 目录打成 zip 上传（含 `Dockerfile` 与 `index.js`）。
4. 端口填 **80**（与 Dockerfile 的 `EXPOSE 80` 一致）。
5. 健康检查路径填 `/health`。
6. 环境变量（`服务配置 → 环境变量`）：

| 变量名 | 值 |
|---|---|
| `UPSTREAM_BASE` | `https://relay-in.example.com:8443`（你的服务器地址，不要带结尾斜杠） |
| `RELAY_SECRET` | 与 `server/.env` 里完全一致的那个长随机串 |
| `MAX_WAIT_MS` | `14000` |

7. 实例规格选最小（0.25 核 / 0.5 GB），**实例副本数最小值设 0** —— 无访问时缩容到 0，不产生费用。
8. 点 `部署`，等状态变「正常」。
9. `服务设置 → 默认域名` 复制备用（**注意：默认域名不能配到小程序后台，只能通过 callContainer 调用**）。

---

## 3. 前端改造

`client/src/api/request.js` 里把 `uni.request` 换成 `wx.cloud.callContainer`，
`path` 保持与原 `options.url` 一致，header 里补 `X-WX-SERVICE: mianba-relay`。

```js
// #ifdef MP-WEIXIN
const cloud = new wx.cloud.Cloud({ resourceEnv: '<云托管环境ID>' })
await cloud.init()
const res = await cloud.callContainer({
  path: options.url,                        // 与原来一样，如 '/interviews'
  method: options.method || 'GET',
  data: options.data || {},
  header: {
    'X-WX-SERVICE': 'mianba-relay',         // 区分大小写，写错会 404
    'Authorization': token ? `Bearer ${token}` : ''
  }
})
// #endif
```

首次调用前需 `wx.cloud.init({ env: '<环境ID>' })`，放在 `App.vue` 的 `onLaunch` 里。

---

## 4. 必须处理的 15 秒天花板

`callContainer` 单次请求**不得超过 15 秒**（微信官方硬规定）。
而本项目面试主链路是 SSE，`server/src/routes/interview.js` 已注明「AI 调用一次 30-60s」。

**目前只有 `/interviews/:id/answer` 一个接口会超**，其余接口（登录、列表、报告、统计）都在 15s 内，relay 直通即可。

该接口的两个解法：

| 解法 | 做法 | 改动量 |
|---|---|---|
| **WebSocket** | 云托管支持 `connectContainer`，长连接不受单次 15s 限制。服务端把现有 SSE 路由复刻一份 WS 版本 | 中，但需真机实测确认 15s 是否真的不适用于 WS |
| **异步任务 + 轮询** | `POST /answer` 立即返回 `taskId`，前端每 1s 调 `GET /answer/:taskId` 拉增量 | 小，但要重写面试页流式渲染 |

> 建议先用**轮询**打通，风险最低。前端已有打字机组件，可本地模拟流式观感。

---

## 5. 验证清单

- [ ] `GET https://<默认域名>/health`（或云托管控制台点开测试）返回 `{ code: 0, ... }`
- [ ] relay 日志出现 `upstream` 地址，无 `ECONNREFUSED` / `ETIMEDOUT`
- [ ] 小程序调用登录接口通
- [ ] 面试提交回答接口 —— 确认是否触发 504，触发则按第 4 节改造
- [ ] 直连自有服务器、跳过 relay，确认后端本身正常（排除后端问题）

---

## 6. 常见坑

| 现象 | 原因 |
|---|---|
| `404` | `X-WX-SERVICE` 写错或与实际服务名不一致（**区分大小写**） |
| `502` | 自有服务器不可达：端口未放行 / 后端监听在 127.0.0.1 / 防火墙拦截 |
| `403` | `RELAY_SECRET` 两边不一致 |
| `504` | 命中 15s 上限，该接口需改异步（见第 4 节） |
| 证书校验失败 | 上游用了自签证书，改用 Let's Encrypt 正式证书 |
| 首次请求很慢 | 最小实例数为 0 时的冷启动，属正常；要消除就把最小值设为 1（会产生常驻费用） |
