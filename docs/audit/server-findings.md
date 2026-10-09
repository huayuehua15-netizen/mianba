# 服务端只读深度审计报告

- **审计范围**：`server/src/**`（app.js、config/、models/、controllers/、services/、routes/、middleware/、prompts/、utils/、data/seed/）+ `server/scripts/**` + `server/package.json`
- **审计方式**：逐文件精读（非抽样）+ 对每条可疑结论做可复现的本地实验（Node 实跑 Express/Mongoose/ioredis/字段加密/限流器，stub 掉外部网络）
- **代码基线**：mongoose 8.24.3 / express 4.22.2 / ioredis 5.11.1 / jsonwebtoken 9.0.3 / openai 4.104.0 / express-rate-limit 7.5.1 / cors 2.8.6
- **只读声明**：本报告未修改任何源码；未运行任何会改数据的脚本（`diagReport.js` / `encryptBackfill.js` / `runSeed.js` / `smokeReal.js` 均未执行）
- **统计**：P0 × 4，P1 × 9，P2 × 12

> **📌 处置状态（2026-10-08 由 Lead 追加，请先读这一节）**
>
> 本清单共 25 条。Lead 已逐条核实并处置，**不要照着原始清单重复劳动**：
>
> | 状态 | 条目 | 数量 |
> |---|---|---|
> | ✅ 已修 | P0-1、P0-2、P0-3、P0-4、P1-1、P1-2、P1-3、P1-4、P1-5、P1-6、P1-7、P1-8、P1-9、P2-6、P2-7、P2-8、P2-11 | 17 条（**P0/P1 全部**） |
> | ⏳ 有意未修 | P2-1、P2-2、P2-3、P2-4、P2-5、P2-9、P2-10、P2-12 | 8 条 |
>
> **未修理由**：
> - **P2-1（缺 `.lean()`）**：`getStats` 主路径**已加**（加之前先验证了「字段加密的 post-hook 对 lean 结果同样解密、不会把密文返回给前端」）。其余零散查询属微优化，逐条改要对 6 个文件做回归，收益低。
> - **P2-2（callChat 流式分支是死代码）**：技术债而非缺陷；删它需先确认没人打算接真流式（HANDOFF §0.36 记录了这是已知取舍）。
> - **P2-4（`question_type` enum 在 update 路径不生效）**：改动会碰到写库校验语义，需真实 Mongo 集成回归，不宜在没有集成测试时动。
> - **P2-3 / P2-5 / P2-9 / P2-10 / P2-12**：死分支、冗余三元表达式、清理并发上限、脚本硬编码容器路径等健壮性打磨，无用户可见影响。
>   其中 **P2-5**（`errorHandler` 里 `statusCode >= 1000 ? statusCode : statusCode` 这个自反三元）与 **P2-12**（`smokeReal.js` 依赖未写进 package.json）成本极低，适合下次顺手处理。
>
> **验证方式**：✅ 条目均通过 `node --check` + **可执行复现实验**（共 11 组：XFF 绕过 / DB 故障不误判 401 / SSE 状态码 / 并发锁 / 内容安全超时与扇出 / 勋章量纲 / 统计口径 / 客户端断开短路 / 优雅退出关连接 / query parser 加固 / TTS 索引）。
> 详细修复清单见 `docs/HANDOFF.md` §0.43。


> 标注说明：凡写「**已实测**」的条目，都在本机用可复现的最小实验验证过（命令与输出见各条「验证」小节），不是纯静态推断。

---

## P0（崩溃 / 数据错 / 安全）

### P0-1. IP 限流可被 `X-Forwarded-For` 头任意伪造绕过 → 登录接口形同虚设

**位置**：`server/src/utils/sseRateLimiter.js:92`

```js
const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'unknown'
```

**为什么这是真问题**：

这一行**无条件信任**客户端发来的 `x-forwarded-for`，而 `app.js:19-27` 的 `trustProxy` 开关（以及 `express` 的 `trust proxy` 设置）对它**完全不生效**——因为它根本没走 `req.ip`，而是自己手工读原始头。

后果是本项目唯一一处「鉴权前限流」被完全旁路：

- `server/src/routes/auth.js:9` 的 `loginLimiter = createIpRateLimiter(20, 60*1000)` 是 `/auth/login` 的唯一防线。`authController.login` 每次调用都会消耗一次微信 `jscode2session` 配额（`authController.js:47-54`），并可能触发 `User.create`（`authController.js:69`）。
- 攻击者只需每次请求换一个 `X-Forwarded-For: 10.0.0.N`，即可**无限次**调用登录接口：刷爆微信 `jscode2session` 日配额（导致真实用户全部登录失败）、批量注册用户文档、把 `users` 集合撑大。
- 讽刺的是代码注释写着「反向代理场景下信任 X-Forwarded-For 首段」——恰恰是在**没有**代理的生产部署上（`docs/HANDOFF.md` §0.40 D 节明确记录：「线上没有反向代理：`mianba-app` 直接 `0.0.0.0:3100` 对外，`TRUST_PROXY` 未设置且应保持关闭」），这个头就是纯客户端可控的。

**触发路径**：

```
POST /api/v1/auth/login  HTTP/1.1
X-Forwarded-For: 10.0.0.1     ← 每个请求换一个值
Content-Type: application/json

{"code":"任意值"}
```
循环 N 次，每次 `ipBuckets` 都落到不同的 key，`recent.length` 永远是 1，永远不触发 429。

**验证（已实测）**：用真实 Express + 真实 `createIpRateLimiter(3, 60000)`（阈值压到 3 便于观察）：

```
--- 1) XFF 伪造绕过 IP 限流（阈值 3/分钟）---
  req#1 XFF=10.0.0.1 -> HTTP 200 (限流被绕过)
  req#2 XFF=10.0.0.2 -> HTTP 200 (限流被绕过)
  ...
  req#6 XFF=10.0.0.6 -> HTTP 200 (限流被绕过)      ← 6 次全部放行
--- 2) 同一 IP 无 XFF（对照）---
  req#3 -> HTTP 200
  req#4 -> HTTP 429                                 ← 第 4 次正确拦截
```

**修复方向**：删掉手工读头，直接用 `req.ip`（由 `app.set('trust proxy', ...)` 统一决定是否信任 XFF）；或仅在 `config.trustProxy` 为真时才读 XFF。

**严重级别：P0（安全）**

---

### P0-2. MongoDB 降级后**永不恢复**：`reconnect()` 是死代码，一次启动期抖动 = 服务永久 503

**位置**：`server/src/config/database.js:52-56` + `server/src/app.js:93-98`

```js
// database.js:52
const reconnect = async () => {
  if (dbConnection) return dbConnection
  degraded = false
  return connectDB()
}
```

```js
// app.js:93
app.use('/api/v1', (req, res, next) => {
  if (isDBDegraded()) {
    return res.status(503).json({ code: 503, message: '服务正在连接数据库，请稍后重试', data: null })
  }
  next()
})
```

**为什么这是真问题**：

三层缺陷叠加：

1. **`reconnect()` 全项目零调用点**（已用 grep 全仓确认：只有 `database.js:58` 的 `module.exports` 导出它）。写了「供被降级后重试，例如 Docker Mongo 启动完成后」的恢复函数，但没有任何地方调用——**设计意图完全没落地**。
2. **`degraded` 是纯进程内布尔量，没有任何东西会把它重置回 `false`**。`connectDB()` 只在 `start()` 里调用一次（`app.js:157`）。
3. **`mongoose.connection` 上没有任何事件监听**（全仓 grep `connection.on` / `disconnected` / `readyState` → 0 命中）。运行期 Mongo 掉线不会置 `degraded=true`；反过来启动期失败也不会自动重试。

**真实触发路径（生产上极易发生）**：

```
docker compose up -d  →  mianba-app 容器先于 mianba-mongo 就绪
  → connectDB() 5s 超时 → degraded = true（database.js:31-35）
  → app.listen 照常启动，/health 返回 db:"degraded"
  → 之后 Mongo 起来了，但**没有任何代码会再连一次**
  → 此后所有 /api/v1 请求永久 503，直到人工 `docker restart mianba-app`
```

`docker-compose.yml` 只给 mongo/redis 定义了 healthcheck，`mianba-app` 本身**不在 compose 文件里**（是手工 `docker run`），所以没有 `depends_on: condition: service_healthy` 兜底。而 `docs/HANDOFF.md` 记录的部署方式是 `rm -f` + `docker run`——容器重启顺序不受控。

**运行期掉线的第二种表现**（更隐蔽）：`database.js:19` 设了 `mongoose.set('bufferCommands', false)`，Mongo 中途掉线时查询会立刻抛错。已实测：

```
未连接时 findById 抛: MongooseError | Cannot call `xes.findOne()` before initial connection is complete
   if `bufferCommands = fal...
```

这个错误会一路冒泡到 `middleware/auth.js` 的 catch（见 P0-4），被误判成「登录已过期」→ 客户端清 token 静默重登 → 重登也失败 → 用户被强制登出。

**修复方向**：① 在 `app.js` 里加 `mongoose.connection.on('disconnected'|'connected')` 维护 `degraded`；② 在 503 护栏里按节流间隔调用 `reconnect()`（例如距上次尝试 >5s 才重试）；③ `docker run` 加 `--restart` 并把 `depends_on: service_healthy` 补进 compose。

**严重级别：P0（可用性——单点抖动导致全站不可用且不自愈）**

---

### P0-3. 内容安全分片无上限扇出：单次请求可放大成数千次上游调用（可被用来打爆微信配额）

> ⚠️ **审计期间代码发生变更**：`server/src/utils/contentSecurity.js` 在本报告撰写过程中被修改（文件 mtime `2026-10-08 14:23:31`，`git diff` 显示新增了 `fetchWithTimeout`）。下方行号与结论**已按变更后的当前版本重新核对**。该变更修掉了本条目原来的「无单次超时」部分，但**「无分片上限 / 无整体预算」仍然存在**——本条目据此改写。

**位置**：`server/src/utils/contentSecurity.js:144-167`（分片循环）；超时封装在 `:32-41`

```js
// :32-41 —— 审计期间新增的超时封装（当前版本已有）
const FETCH_TIMEOUT_MS = 3000
const fetchWithTimeout = async (url, options = {}) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}
```

```js
// :144-154 —— 分片循环：仍无上限、仍无整体预算
// msg_sec_check 单次限制 500 字符，超长分片检测
const chunks = []
for (let i = 0; i < content.length; i += 500) {
  chunks.push(content.slice(i, i + 500))
}

for (const chunk of chunks) {
  const resp = await fetchWithTimeout(MSG_SEC_CHECK_URL + token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: chunk })
  })
  const data = await resp.json()
  ...
}
```

**为什么这是真问题**：

- **没有总长度上限**，也没有对分片数量的上限——分片数 = `ceil(len/500)`。
- **串行 `await`**，每个分片一次完整 HTTP 往返。单次已有 3s 超时（`:32`），但**超时是逐分片独立计时的**，没有整体预算——最坏耗时 = `分片数 × 3s`。上游「连得上但不回数据」时，每个分片都要吃满 3s。
- 关键：**调用方的限长发生在检测之后**。看 `server/src/routes/tts.js:24-28`：

```js
const { text, voice } = req.body || {}
await contentSecurity.checkText(text, { scene: 'tts' })   // ← 先检测（无长度限制）
const result = ttsService.startJob(text, voice, req.userId) // ← 后才 slice(0, 600)
```
`ttsService.startJob` 里的 `clean.slice(0, MAX_TEXT_CHARS)`（`ttsService.js:169`，`MAX_TEXT_CHARS=600`）是**截断**而非拒绝，所以「先检测全文、再截断」的顺序意味着攻击者可以传任意长度的文本让检测层全量跑完。

- 而 `app.js:57-60` 的 body 上限是 **3MB**。3MB 中文（UTF-8 3 字节/字）≈ 100 万字符 → **约 2000 次串行 fetch**。

**验证（已实测，按变更后的当前版本重跑）**：stub 掉 `global.fetch`（注入 `WX_APPID`/`WX_SECRET` 使云端检测真正启用），统计真实调用次数：

```
=== 当前代码（含 fetchWithTimeout 3s）分片扇出仍无上限 ===
  输入 100 字   -> fetch 调用 2 次；若上游每次都吃满 3s 超时 = 最坏 6s 串行
  输入 5000 字  -> fetch 调用 10 次；若上游每次都吃满 3s 超时 = 最坏 30s 串行
  输入 50000 字 -> fetch 调用 100 次；若上游每次都吃满 3s 超时 = 最坏 300s 串行
```

（变更前的对照实测为 `100/5000/50000/500000 字 → 2/10/100/1000 次`，线性放大且**无超时**。）

**触发路径**：认证用户（`/tts` 需登录，`routes/tts.js:22` 有 `authMiddleware`）发一次 `POST /api/v1/tts`，body `{"text": "<1MB 文本>"}`。注意 `ttsLimiter` 是 20 次/分钟，所以**一个用户一分钟能放大出 4 万次上游调用**——足以打爆本项目的微信 `access_token` 配额（进而让全站内容安全降级、甚至登录链路受影响），也足以把本服务的 event loop 拖满（每个分片都占着一个 3s 定时器与一个在途 socket）。

**修复方向**：`checkText` 开头加硬上限（例如 `if (content.length > 2000) 截断或直接拒绝`）；给每次 `fetch` 加 `AbortSignal.timeout(3000)`；分片改为有并发上限的批量（如 `p-limit` 式 3 并发）；把调用侧的「先限长再检测」顺序反过来。

**严重级别：P0（安全/可用性——单请求可放大数千倍上游调用）**

---

### P0-4. `auth.js` 的 catch-all 把**数据库故障**误判成「token 失效」→ 触发全站强制登出

**位置**：`server/src/middleware/auth.js:24-46`

```js
try {
  const decoded = jwt.verify(token, config.jwt.secret)
  req.userId = decoded.userId
  req.openid = decoded.openid

  if (typeof decoded.tv === 'number') {
    const user = await User.findById(decoded.userId).select('tokenVersion').lean()   // ← DB 调用
    if (!user) { return res.status(401).json(...'账号不存在或已注销') }
    const currentTv = user.tokenVersion || 0
    if (decoded.tv !== currentTv) { return res.status(401).json(...'登录已失效，请重新登录') }
  }
  next()
} catch (err) {
  return res.status(401).json(error(CODES.UNAUTHORIZED, '登录已过期，请重新登录'))   // ← 吞掉一切
}
```

**为什么这是真问题**：

`User.findById` 是**网络 I/O**，它和 `jwt.verify` 被包在同一个 `try` 里，而 catch **不区分错误类型**，一律回 401 + 「登录已过期，请重新登录」。

这不是理论问题，因为客户端对这个文案有**副作用**。`client/src/api/request.js:81-105`：

```js
} else if (res.statusCode === 401) {
  const loggedOut = ... uni.getStorageSync('mianba_logged_out') === '1'
  clearAuth()                                    // ← 清掉 storage 里的 token
  if (!loggedOut && !options._authRetry) {
    useUserStore().wxLogin()                     // ← 静默重登
      .then(() => { ... resolve(request(...)) })
```

于是：

- Mongo 短暂抖动 / 连接池打满 / `bufferCommands=false` 下未连接（见 P0-2）→ 每个带 token 的请求都抛 `MongooseError`
- → 中间件回 401「登录已过期」
- → **所有在线客户端的 token 被清掉**，同时并发触发 `wxLogin()`（客户端虽有并发去重，但每个用户都会走一次）
- → 一次后端抖动被放大成**全站用户强制重新登录**，并叠加一波 `jscode2session` 请求

**验证（已实测）**：`bufferCommands=false` 且未连接时，查询抛 `MongooseError: Cannot call ... before initial connection is complete`——正是会被这个 catch 吞掉的类型。

**修复方向**：把 `User.findById` 移出 `jwt.verify` 的 try；或 catch 里区分错误来源（`err instanceof jwt.JsonWebTokenError` → 401，其余 → `next(err)` 交给 errorHandler 回 500/503，让客户端知道是「服务端问题」而不是「你该重登」）。

**严重级别：P0（安全/可用性——DB 抖动被放大成全站登出风暴）**

---

## P1（正确性边缘 / 并发）

### P1-1. 面试音色 `tts_voice` 从未从控制器传入 service → 服务端预合成**永远用默认音色**

**位置**：`server/src/controllers/interviewController.js:12-15` + `server/src/services/interviewService.js:82,135,150`

```js
// interviewController.js:12 —— 注意解构列表里没有 tts_voice
const {
  position_id, position_name, interview_type, difficulty,
  total_rounds, answer_mode, timer_enabled, custom_questions
} = req.body
```

```js
// interviewService.js:82
const { ..., custom_questions, tts_voice } = params      // ← 永远是 undefined
// interviewService.js:135
if (config.tts?.apiKey && firstQuestion.content) {
  ttsService.prefetch(firstQuestion.content, tts_voice)  // ← 传 undefined
}
// interviewService.js:150
await aiService.sessionManager.saveSession(interview._id, {
  ...
  tts_voice,                                              // ← undefined 落进 session
```

**为什么这是真问题**：

- 客户端**确实**在发送这个字段：`client/src/pages/interview-config/index.vue:279` 定义 `tts_voice: 'longanyang'`，`:372` `const payload = { ...form.value }` 整体透传，`:393` `await interviewStore.startInterview(payload)`。
- 但控制器没有解构它，所以 `createInterview` 收到的是 `undefined`。
- `ttsService.resolveVoice(undefined)`（`ttsService.js:59-63`）→ 落到 `config.tts.voice`（生产 `.env` 为 `longanyang`）。
- 更严重的是 `session.tts_voice = undefined` **被持久化到 Redis**，之后每一轮 `interviewService.js:330` 的 `ttsService.prefetch(aiResult.content, session.tts_voice)` 也全是 `undefined` → **整场面试的服务端预合成都在用默认音色**。

**用户可见后果**：用户选了「热血磁性男」或「专属复刻音」，服务端却预热了默认音色的音频。客户端随后用自己的正确音色发起 `POST /tts`（`client/src/pages/interview/index.vue:452` `voice: interviewStore.config?.tts_voice || ...`），`ttsService.textHash` 把 `voice` 计入哈希（`ttsService.js:65-66`）→ **缓存必然 miss** → 预合成完全白做，用户要等完整的分段合成（≈4.5s）才听到声音。这正是 `ttsService.js:20-22` 注释里声称已经解决的问题。

**触发路径**：任何在面试配置页选了非默认音色的用户，创建面试后第一题的播报延迟。

**修复方向**：控制器解构并透传 `tts_voice`；service 层加白名单校验（`resolveVoice` 已具备，直接用它落库）。

**严重级别：P1（正确性 + 性能，直接违反该模块的核心设计目标）**

---

### P1-2. SSE 响应头在业务校验**之前**发出 → 越权/参数错误一律返回 HTTP 200

**位置**：`server/src/controllers/interviewController.js:82-101`（配合 `:112-117` 的错误分支）

```js
// 设置SSE响应头
res.setHeader('Content-Type', 'text/event-stream')
res.setHeader('Cache-Control', 'no-cache')
res.setHeader('Connection', 'keep-alive')
res.setHeader('X-Accel-Buffering', 'no')
if (typeof res.flushHeaders === 'function') res.flushHeaders()   // ← 状态行此刻已定死为 200

const result = await interviewService.processAnswer({ ... })     // ← 这里才做归属/状态校验
```

而 `processAnswer` 内部会抛：

```js
// interviewService.js:182-184
if (!interview) throw new NotFoundError('面试不存在')                          // 404
if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问此面试')  // 403
if (interview.status === 'completed') throw new BadRequestError('该面试已结束，无法继续作答')        // 400
```

**为什么这是真问题**：

`flushHeaders()` 一旦调用，HTTP 状态行（200）就已写进 socket，**之后无法再改**。所以 `catch` 里 `res.headersSent === true` 分支只能把错误塞进 SSE body：

```js
if (res.headersSent) {
  res.write(`event: error\ndata: ${JSON.stringify({ code, message: safeMessage })}\n\n`)
  res.end()
}
```

**验证（已实测）**：复刻该时序（先 `flushHeaders` 再抛 `AppError('无权访问此面试', 403)`）：

```
越权/校验失败时的 HTTP 状态码 = 200 (期望 403，实际 200)
Content-Type = text/event-stream
body = "event: error\ndata: {\"code\":403,\"message\":\"无权访问此面试\"}\n\n"
```

**触发路径**：用户 A 拿用户 B 的 `interview_id` 调 `POST /interviews/:id/answer` → 服务端语义上正确拒绝了（body 里有 `code:403`），但 HTTP 层是 200。所有依赖 HTTP 状态码的中间设施全部失灵：全局限流/网关/WAF/监控告警无法区分成功与越权；`client/src/api/request.js:189-204` 的 `res.statusCode !== 200` 分支也不会走，只能靠 SSE body 里的 `event: error` 兜——而这条路径**确实**被处理了（`store/modules/interview.js:94-95`），所以功能上能用，但**安全可观测性为零**。

**修复方向**：把 `processAnswer` 的前置校验（面试存在 / 归属 / 状态 / 轮次）提到 `flushHeaders()` 之前，或抽一个 `assertCanAnswer()` 在设置 SSE 头之前调用。

**严重级别：P1（安全可观测性 / 协议正确性）**

---

### P1-3. 同一轮并发提交：重复扣 AI 费 + `follow_ups` 重复写入 + session 轮次数组被污染

**位置**：`server/src/services/interviewService.js:214-220`（校验）、`:336-348`（追问写入）、`:368-374`（session 推进）、`:420`（落盘）

```js
// :214-220 —— 读 session 校验轮次
const currentRoundData = session.rounds[round_number - 1]
if (!currentRoundData) throw new BadRequestError('轮次不存在')
if (Number(round_number) !== Number(session.current_round)) {
  throw new BadRequestError('轮次不匹配，请刷新后重试')
}
```

```js
// :334-348 —— 追问：非幂等 $push + $inc
if (aiResult.feedback_type === 'follow_up') {
  currentRoundData.follow_up_count = (currentRoundData.follow_up_count || 0) + 1
  currentRoundData.follow_ups = currentRoundData.follow_ups || []
  const subRound = `${round_number}.${currentRoundData.follow_up_count}`
  currentRoundData.follow_ups.push({ sub_round: subRound, question: aiResult.content, user_answer: '' })

  await InterviewRound.findOneAndUpdate(
    { interview_id, round_number },
    {
      $push: { follow_ups: { sub_round: subRound, question: aiResult.content, user_answer: '' } },
      $inc: { follow_up_count: 1 }
    }
  )
}
```

**为什么这是真问题**：

`session.current_round` 只在 `next_question` 分支（`:368`）推进，而 `saveSession` 在**整个 AI 调用之后**（`:420`）。AI 调用耗时 30-60s（`aiService.js:21` `AI_TIMEOUT_MS = 60000`），这个窗口里 session 完全没变。

于是两个并发请求（连点、断线重发、客户端重试）**都会通过** `:218` 的轮次一致性校验：

1. **重复计费**：两路都调 `aiService.processAnswer`（`:259`）→ 两次大模型调用。`sseAnswerLimiter` 是 8 次/分钟（`routes/interview.js:13`），**不阻止并发**，只限制速率。
2. **`$push` 非幂等**：`:342` 的 `$push` + `$inc` 会让 `follow_ups` 数组出现**两条相同 sub_round 的追问**、`follow_up_count` 变成 2。`sub_round` 是「修复 P1-1」专门引入的稳定标识（`models/InterviewRound.js:4-8` 注释），但它**不是唯一索引**（`InterviewRound.js:47` 只对 `interview_id + round_number` 建唯一索引），所以数据库层拦不住重复。
3. **session 数组污染**：`:369` 两路都 `session.rounds.push(...)` 同一个下一轮 → 数组里出现两个 `current_round` 相同的条目 → 之后 `session.rounds[round_number - 1]` 的下标映射整体错位，`:214` 取到的 `currentRoundData` 可能是错的轮次。

注意 `:378-387` 的下一轮创建**已经**用了 `upsert + $setOnInsert` 防重（注释明确写了「双提交（连点/断线重发）」），说明作者意识到了并发——但**只在这一处**做了防护，追问 `$push` 与 session 写入两处漏了。

**触发路径**：面试页在 AI 返回前用户快速点两次发送；或网络抖动导致客户端重发（`client/src/store/modules/interview.js:113` 的 `submitAnswer` 无请求级幂等键）。

**修复方向**：把整个 `processAnswer` 的关键段用 `withLock(\`lock:round:${interview_id}:${round_number}\`, ...)` 包住（`distributedLock.js` 已就绪）；或给请求加客户端生成的幂等键并在 Redis 里做 `SETNX` 去重；`follow_ups.sub_round` 可加 `interview_id + sub_round` 唯一索引兜底。

**严重级别：P1（并发数据错 + 重复计费）**

---

### P1-4. 客户端断开后 AI 调用**不中止**，继续跑满 60s 并写库

**位置**：`server/src/controllers/interviewController.js:98-101` + `server/src/services/interviewService.js:321-323`

```js
// interviewController.js:98
onChunk: (chunk) => {
  res.write(`data: ${JSON.stringify(chunk)}\n\n`)     // ← 无 res.destroyed / writableEnded 检查
}
```

全仓 grep 确认：`res.on('close')` / `req.on('close')` / `res.on('finish')` **零命中**。整个服务端**没有任何一处**监听客户端断开。

**为什么这是真问题**：

1. **写已销毁的响应不报错，所以没有任何信号提示「客户端走了」**。已实测：

```
--- client already aborted; now writing + ending ---
write() returned: false destroyed= true writableEnded= false
res.end() returned normally
res error events: 0 | process alive
```

`res.write` 在 `destroyed=true` 时只是**静默返回 false**（不是抛错），`res.end()` 也正常返回，连 `error` 事件都不发。所以这条链路上不存在「写失败 → 抛错 → 提前退出」的兜底，业务会一路跑完。

2. **代价是真实的**：用户在小程序里退出面试页 / 切后台 / 网络断开时，`processAnswer` 仍会：
   - 跑完 `aiService.processAnswer` 的完整大模型调用（最长 60s）
   - 跑完 `contentSecurity.checkAIOutput`（又一次上游调用，见 P0-3）
   - 执行 `InterviewRound.findOneAndUpdate`（`:305-315`）把答案与评分写库
   - 触发 `ttsService.prefetch`（`:330`）→ **≤8 段并行 TTS 合成**（`ttsService.js:196`），这是要按字符计费的
   - 走完 `scoreService.generateReport`（`:395`，内部又是一次大模型调用）

   一个「点了发送就退出」的用户，服务端仍会为他完整消费一次 AI + 一次内容安全 + 8 段 TTS + 一次报告 AI。**这直接对应 `docs/HANDOFF.md` §0.40 记录的线上现象**：「线上日志实测在刷 `TTS 段合成第 1 次失败（限流）… status code 429`」——大量本可避免的 TTS 合成正是限流的主要来源。

3. `res.write` 返回 `false` 是 Node 的**背压信号**（缓冲区满），此处也被完全忽略。慢速客户端下 SSE 缓冲区会持续增长。

**触发路径**：面试进行中，用户答完一题后立刻返回/退出（`client/src/store/modules/interview.js` 的 `isLoading` 只挡同页重复提交，不挡离页）。

**修复方向**：`const onClose = () => { aborted = true; controller.abort() }`，`res.on('close', onClose)`，并把 `aborted` 传进 `processAnswer` 在关键节点短路；`aiService.callChat` 接受 `signal` 传给 OpenAI SDK（SDK 支持 `signal`）；`onChunk` 里检查 `res.writableEnded || res.destroyed`。

**严重级别：P1（成本 + 上游配额；直接对应已记录的线上 429 现象）**

---

### P1-5. 勋章「五维均衡」阈值量纲错误 → **数学上永远不可能解锁**

**位置**：`server/src/controllers/userController.js:65` 与 `:191-193`

```js
// :65
{ id: 10, kind: 'balanced', target: 70 },
```

```js
// :191-193
const minDim = DIM_KEYS.reduce((min, k) => Math.min(min, dimsNow[k]), Infinity)
current = reports.length > 0 ? Math.round(minDim * 10) / 10 : 0
unlocked = reports.length > 0 && DIM_KEYS.every(k => dimsNow[k] >= m.target)
```

**为什么这是真问题**：

`dimsNow[k]` 来自 `:162-163`：

```js
const scores = reports.map(r => r.dimension_scores?.[k]?.score).filter(s => s != null)
dimsNow[k] = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
```

而 `dimension_scores.*.score` 是 **0-10 量纲**——`models/ScoreReport.js:4` `score: { type: Number, min: 0, max: 10 }`，`scoreService.js:236` `Math.min(10, Math.max(0, Math.round(s.score)))` 也把它钳在 0-10。

所以 `DIM_KEYS.every(k => dimsNow[k] >= 70)` 要求**每一维平均分 ≥ 70**，而单维上限是 **10**。`70 > 10` 恒成立为假 → `unlocked` 永远 `false`。

对比同一份 `MEDAL_DEFS` 里的其他阈值，量纲不一致非常明显：
- `{ id: 9, kind: 'avg', target: 85 }` —— `avgNow` 来自 `total_score`，是 **0-100** 量纲 ✅
- `{ id: 10, kind: 'balanced', target: 70 }` —— 却拿它去比 **0-10** 量纲的维度分 ❌

**验证（已实测）**：构造「两场五维全满分 10」的极端理想报告：

```
五维实际取值(0-10): {"expression_logic":10,"professional_depth":10,"adaptability":10,"fluency":10,"structure_completeness":10}
平均总分(0-100): 100

勋章9 (avg, target=85):     unlocked = true  | progress = 1.000
勋章10(balanced,target=70): unlocked = false | progress = 0.143
```

连满分用户都解不开，且进度条上限被卡在 `10/70 = 14.3%`——用户看到的是「五维均衡」永远差 86% 的诡异状态。

**触发路径**：任何用户打开「我的」页 → `getStats` → `medal_meta[10].unlocked` 恒 `false`。

**附带证据**：前端文案 `client/src/utils/medals.js:23` 写的是 `{ id: 10, name: '五维均衡', desc: '五项维度均 70+' }`——「70+」本身就是照搬 0-100 分制写的，与后端 0-10 量纲同样矛盾。两处文案与实现三者不一致。

**修复方向**：`target: 70` → `target: 7`（0-10 量纲），或把 `dimsNow` 乘 10 再比较。同步修 `client/src/utils/medals.js:23` 的描述文案。

**严重级别：P1（用户可见的功能性缺陷——一枚勋章永久不可达）**

---

### P1-6. 统计页平均分把「评分降级」报告的 0 分计入 → 与报告页语义自相矛盾

**位置**：`server/src/controllers/userController.js:214-216`（及 `:159`、`:220-226`、`:243-249`）

```js
// :214-216
const averageScore = reports.length > 0
  ? Math.round(reports.reduce((sum, r) => sum + r.total_score, 0) / reports.length * 10) / 10
  : 0
```

**为什么这是真问题**：

`ScoreReport.scoring_degraded` 的语义在 `models/ScoreReport.js:31-34` 定义得非常明确：

```js
/* 评分降级标记：没有任何一轮拿到过真实评分（AI 全程不可用）时为 true。
   此时 total_score 的 0 分并非「用户答得差」，而是「我们没能评分」——
   前端据此显示「—」而不是「0 分 D 级」，避免把服务故障说成用户的能力问题。 */
scoring_degraded: { type: Boolean, default: false },
```

而 `scoreService.js:207` 正是按这个语义写入的：`const scoringDegraded = scoredRounds.length === 0 && unscoredRounds > 0`。

**报告页遵守了这个语义**（`client/src/pages/report/index.vue:60,282-285`：降级时显示「评分服务暂时不可用…」和「—」），**统计页却把 0 当真实分数算进平均**。

**验证（已实测）**：构造「82 分 + 降级 0 分 + 88 分」三场：

```
userController.getStats:214-216 口径（不排除降级）: 56.7
报告页语义（降级显示「—」）口径（排除降级）: 85
=> 同一用户被拉低 28.3 分
```

**同一口径错误在四处重复**：

| 位置 | 影响 |
|---|---|
| `userController.js:215` | 统计页 `average_score` 被 0 分拉低 |
| `userController.js:159` `avgNow` | 勋章 9「平均分 85+」因降级报告被拉低而解不开 |
| `userController.js:220-226` `dimensionScores` | 五维雷达图被 0 分拉低 |
| `userController.js:243-249` `recent_trend` | 趋势图出现 0 分假谷底 |
| `aiSkillController.js:285-287` `avgScore` | 微信 AI Skill 播报的平均分同样口径 |

值得注意的是 `server/_check_stats.js`（运维排查脚本，未入库但在工作区）**自己就实现了正确口径**：`:20-22` `const valid = reps.filter(r => !r.scoring_degraded)` 然后才算平均，并在 `:22` 打印「后端 getStats 实际口径(排除降级)平均分」——说明这个问题**在排查时已被发现**，但修复只落在排查脚本里，**没有回到 `userController.js`**。

**触发路径**：任一用户只要有一次面试因 AI 不可用而生成降级报告，此后他的平均分/雷达图/趋势线永久偏低（且报告页显示「—」，两个页面数字打架）。

**修复方向**：所有聚合处统一过滤 `!r.scoring_degraded`（建议在 `getStats` 开头就 `const validReports = reports.filter(r => !r.scoring_degraded)`，后续一律用它）。

**严重级别：P1（用户可见的数据自相矛盾，且与已声明的产品口径冲突）**

---

### P1-7. TTS `resultCache` 无上限、清理条件永假 → 内存随唯一文本线性增长

**位置**：`server/src/services/ttsService.js:210-216`

```js
if (okCount === segments.length) {
  resultCache.set(hash, { urls: job.urls.slice(), expiresAt: Date.now() + 23 * 3600 * 1000 })
  if (resultCache.size > 300) {
    const now = Date.now()
    for (const [k, v] of resultCache) if (v.expiresAt <= now) resultCache.delete(k)
  }
}
```

**为什么这是真问题**：

- 缓存条目写入时 `expiresAt = now + 23h`。
- 清理逻辑在 `size > 300` 时执行，但**只删除 `expiresAt <= now` 的条目**——而所有条目都是 23 小时后才过期。所以**在写入后的 23 小时内，这段清理代码一条都删不掉**。
- 没有 `setInterval` 定时清理，没有 LRU，没有条数硬上限。`resultCache` 是模块级 `const resultCache = new Map()`（`:26`），进程生命周期内只增不减（直到 23h 后才可能被那次 `size>300` 的检查顺带清掉）。

**验证（已实测）**：stub `axios.post` 返回成功响应，连续调用 `startJob` 350 次（每次不同文本）：

```
第 0 条仍在缓存中? true (done=true)
=> 已写入 350 条唯一文本，全部未过期（expiresAt=+23h）
   代码里的 "if (resultCache.size > 300)" 只删除 expiresAt<=now 的条目 → 23h 内一条都删不掉
```

**触发路径**：每个用户每轮面试都会产生 1-2 条唯一文本（题目 + 追问），哈希含 `voice` 与 `model`（`:65-66`）。若把音色加入哈希维度，同一文本 × 6 种音色 = 6 条。持续运行的容器里，`Map` 条目数与历史播报过的不同文本数成正比；每条 value 是 `urls` 数组（≤8 个百炼 OSS URL 字符串，每个约 200 字节）→ 单条约 1.6KB。日积月累在长生命周期容器里是稳定的内存泄漏。

**对比**：`jobs` Map 有 `setTimeout(() => jobs.delete(hash), JOB_TTL_MS)` 且 `timer.unref()`（`:192-193`），**`resultCache` 缺了这套机制**——同一个文件里两种缓存，一种有 TTL 一种没有。

**修复方向**：给 `resultCache` 也加 `setInterval` 清理（`unref()`）；或改用有上限的 LRU（如 `Map` + 手动淘汰最旧）；至少把清理条件从 `size > 300` 改成「每次写入后按 `expiresAt` 升序淘汰到 ≤300 条」。

**严重级别：P1（内存泄漏——长生命周期容器稳定增长）**

---

### P1-8. 报告生成锁 TTL（120s）小于最坏执行时间（可达 180s）→ 锁提前失效、并发重复生成

**位置**：`server/src/services/scoreService.js:81-86` + `server/src/utils/distributedLock.js:82-95`

```js
// scoreService.js:81
return await withLock(
  `lock:report:${String(interview_id)}`,
  120000, // 报告生成通常 30-60s，TTL 留足裕量且自动过期防死锁
  () => _generateReport(interview_id, user_id),
  { conflictMessage: '报告正在生成中，请稍后查看' }
)
```

**为什么这是真问题**：

`_generateReport` 的最坏路径包含**三次串行的大模型/上游调用**：

1. `aiService.rescoreRounds`（`:121-129`）→ `callChat`，超时上限 **60s**（`aiService.js:21` `AI_TIMEOUT_MS = 60000`）
2. `aiService.generateScoreReport`（`:181-188`）→ `callChat`，同样 **60s**
3. 每次 `callChat` 失败时还有**备选模型重试**（`aiService.js:77-92`）——最坏情况下单次 `callChat` 是 60s + 60s = **120s**

所以最坏总耗时 120s（rescore）+ 120s（report）= **240s**，远超 120s 的锁 TTL。

`distributedLock` **没有锁续期（watchdog）机制**——`acquire` 用 `SET NX PX ttlMs`（`:45`），之后没有任何延长 TTL 的代码。TTL 一到，Redis 自动删 key，第二个请求就能拿到锁进入 `_generateReport`。

**后果链**：
- 两个进程/请求同时对同一场面试跑完整报告生成 → 重复 AI 计费
- 都走到 `ScoreReport.create`（`:243`）→ 后者撞 `interview_id` 唯一索引 E11000 → `:258-261` 捕获并返回已有报告（**这一层兜底是有效的**，避免了重复报告）
- 但**重复的 AI 调用与费用已经发生**，且这正是 `P0-2 报告生成并发` 注释（`distributedLock.js:8-11`）声称已经修好的问题

另外 `:91` 的 `await new Promise(resolve => setTimeout(resolve, 1500))` 是**固定等待**：拿不到锁的请求只等 1.5s 就再查一次库，而报告生成需要 30-60s。所以「报告正在生成中，请稍后查看」这条路径几乎必然走到 `throw new Error(...)`（`:94`），而这是个**裸 `Error`，没有 `statusCode`** → `errorHandler.js:41` `const statusCode = err.statusCode || 500` → **返回 500**。用户在报告页看到的是「服务器内部错误」，而不是「报告生成中」。

**触发路径**：AI 上游变慢（百炼/DeepSeek 抖动，`docs/HANDOFF.md` 已记录线上 429 频繁）时，报告生成超过 120s → 锁失效 → 并发重复生成；同时报告页轮询（`client/src/pages/report/index.vue:402` `pollTimer`）持续收到 500。

**修复方向**：① 锁 TTL 提到 ≥300s 并加看门狗续期；② `:94` 的 `throw new Error` 改成 `AppError('报告正在生成中，请稍后查看', CODES.SERVER_ERROR, 202)` 之类带明确 `statusCode` 的错误；③ `:91` 的固定 1.5s 改为「按锁 TTL 比例轮询」或直接让客户端轮询。

**严重级别：P1（并发 + 重复计费 + 错误码丢失导致用户看到 500）**

---

### P1-9. `contentSecurity.checkText` 对非字符串入参抛 `TypeError` → 500

**位置**：`server/src/utils/contentSecurity.js:121`

```js
const checkText = async (text, options = {}) => {
  const { scene = 'unknown', throwOnRisk = true } = options
  const content = (text || '').trim()      // ← :121
  if (!content) return { pass: true }
```

**为什么这是真问题**：

`(text || '')` 只对 `null`/`undefined`/`''`/`0`/`false` 做兜底；对**数组和对象**，`||` 会原样返回它们，然后 `.trim` 不存在 → `TypeError`。

这个函数是**所有用户输入的公共入口**，调用点包括：
- `routes/tts.js:27` `checkText(text, { scene: 'tts' })`，其中 `text` 直接来自 `req.body`（`:24` `const { text, voice } = req.body || {}`，**无类型校验**）
- `practiceController.js:20` `checkText(answer, ...)`
- `interviewController.js:22` `checkText(safePositionName, ...)`（此处有 `String()` 包裹，安全）
- `aiSkillController.js:100,226`

**验证（已实测，按变更后的当前版本重跑）**：

```
=== P1-9 复查：当前代码 (text || "").trim() 仍在 121 行 ===
  ["a","b"] -> THREW TypeError: (text || "").trim is not a function
  {"a":1}   -> THREW TypeError: (text || "").trim is not a function
  123       -> THREW TypeError: (text || "").trim is not a function
  true      -> THREW TypeError: (text || "").trim is not a function
  null      -> {"pass":true}
  undefined -> {"pass":true}
```

注意 `["赌博"]` 这个 case 尤其危险：`localCheck`（`:102-109`）内部用 `String(text)` 拼接，**能正确识别出违规词**（实测 `localCheck(["赌博"]) -> {"risky":true,"word":"赌博"}`）——但 `checkText` 在到达 `localCheck` **之前**就在 `:121` 抛了。**敏感词过滤被类型错误短路**。

**触发路径**：

```
POST /api/v1/tts
Authorization: Bearer <token>
Content-Type: application/json

{"text": {"a": 1}}
```
→ `TypeError` → `routes/tts.js:34` `next(e)` → `errorHandler.js:16-21` 记 error 日志 → `:41-43` `statusCode = 500`，生产环境返回「服务器内部错误」。**输入校验绕过 + 500 + 日志噪音**。

**修复方向**：`const content = typeof text === 'string' ? text.trim() : String(text ?? '').trim()`；或在路由层做类型校验（非字符串直接 400）。

**严重级别：P1（输入校验缺口 + 敏感词链路被短路）**

---

## P2（优化 / 健壮性）

### P2-1. 多处查询缺 `.lean()`，返回完整 Mongoose 文档（含字段加密中间件开销）

**位置**：
- `server/src/controllers/positionController.js:15` `Position.find(query).sort({...})`
- `server/src/controllers/positionController.js:25` `PositionQuestion.find({ position_id: id }).sort({ frequency: -1 })`
- `server/src/services/interviewService.js:462-466` `Interview.find({ user_id })...select(...)`（列表，最多 50 条）
- `server/src/services/interviewService.js:480-481` `getInterviewDetail` 的 `rounds` + `report`
- `server/src/services/scoreService.js:108` `InterviewRound.find({ interview_id })`
- `server/src/services/ttsService.js` 无（不涉及 Mongo）
- `server/src/controllers/userController.js:206-209` `getStats` 的 `Interview.find` / `ScoreReport.find`
- `server/src/controllers/aiSkillController.js:272-273`

**为什么这是真问题**：

全仓 grep `.lean()` 只有 **2 处命中**（`middleware/auth.js:33` 和 `interviewService.js:35`），而 `find()` 调用有十几处。

代价不只是「文档体积」——本项目给 4 个 schema 挂了字段加密插件（`models/InterviewRound.js:52`、`ScoreReport.js:44`、`CustomQuestion.js:15`、`User.js:29`），插件在 `find`/`findOne` 的 **post hook 里对每条结果递归遍历规格树做解密**（`fieldCrypto.js:264-277`）。文档越多、字段越深，每次查询的解密开销越大。`getStats` 会一次性拉出用户的**全部** `interviews` 与 `reports`（无分页、无 limit），`reports` 里 `round_comments[]`、`strengths[]` 等都在加密规格内 → 用户用得越久，这个接口越慢。

另外 `getInterviewDetail`（`interviewService.js:482`）返回 `{ ...interview.toObject(), rounds, report }` —— `rounds` 是**未序列化的 Mongoose 文档数组**，`report` 是文档，`interview` 是 plain object，三种形态混在一个响应里，序列化路径不一致。

**严重级别：P2（性能）**

---

### P2-2. `aiService.callChat` 的流式分支是**死代码**，但它是唯一被 `onChunk` 依赖的路径

**位置**：`server/src/services/aiService.js:45,64-94`

```js
const callChat = async (messages, options = {}) => {
  const { temperature = 0.7, maxTokens = 2000, stream = false, onChunk } = options
  ...
  const response = await tryCall(mainClient, config.ai.model)
  if (stream) {
    for await (const chunk of response) {
      const content = chunk.choices[0]?.delta?.content || ''
      if (content && onChunk) onChunk(content)
    }
    return null
  }
```

**为什么这是真问题**：

全仓 grep 确认 **没有任何调用点传 `stream: true`**（`generateFirstQuestion:179`、`processAnswer:232`、`generateScoreReport:281`、`rescoreRounds:336`、`quickReview:394`、`generatePracticeQuestion:441` 全部只传 `temperature`/`maxTokens`）。所以 `stream` 分支永远不执行。

这本身无害，但有两个连带事实值得记录：

1. **`options.onChunk` 这个参数从未被使用**。`interviewController.js:98` 的 `onChunk` 回调（以及 `interviewService.js:321-323` 调用它的那段）**不是**流式通道——它是在 AI 完整返回后**一次性**推一个完整对象。`docs/HANDOFF.md` §0.36 已明确记录了这一点（「最后一公里没接——`aiService.processAnswer` 调 `callChat` 未传 `stream: true`… 改纯展示层：store 打 `lastTyped` 标记…打字机」）。所以这条死代码是**已知的技术债**，不是新 bug，但容易误导后来者以为有真流式。
2. 死分支里的 `return null` 若将来被启用，会让调用方拿到 `null` 而不是字符串——`parseAIJson(null)` 会走 `String(text || '')` → `''` → 抛「返回内容中未找到 JSON」→ 一路降级到兜底。建议若启用流式，要同步重写解析链。

**严重级别：P2（死代码 / 可维护性）**

---

### P2-3. `asrService` 的体积校验**不可达**（在 3MB body 限制下永远为假）

**位置**：`server/src/services/asrService.js:22,43-47`

```js
// base64 体积上限（对应原始音频约 7MB，60s 录音远达不到）
const MAX_B64_CHARS = 10 * 1024 * 1024      // 10MB
...
const dataUri = b64.startsWith('data:') ? b64 : `data:${safeMime};base64,${b64}`
if (dataUri.length > MAX_B64_CHARS) {
  const err = new Error('音频过大，请缩短录音时长')
  err.code = 'ASR_AUDIO_TOO_LARGE'
  throw err
}
```

**为什么这是真问题**：

`app.js:57-60` 的 `express.json({ limit: '3mb' })` 会在 body 解析阶段就拒绝超过 3MB 的请求，返回 413（由 `errorHandler.js:32-34` 处理成「上传内容过大，请压缩后重试」）。

所以 `MAX_B64_CHARS = 10MB` 这个判断**永远不可能为真**——能进到 `recognize()` 的 `dataUri.length` 必然 < 3MB。代码注释写的是「base64 后 ≤10MB（60s mp3 ~1.3MB，充裕）」，说明作者以为上限是 10MB，**与实际生效的 3MB 不一致**。

`routes/asr.js:20-22` 还专门为 `ASR_AUDIO_TOO_LARGE` 写了错误分支，这个分支是死代码。

**后果**：`client/src/api/asr.js` 传 60s 录音（约 1.3MB base64）没问题；但如果用户录了更长的音频，客户端收到的是 413「上传内容过大」，而**不是**「音频过大，请缩短录音时长」——错误文案与用户实际该做的动作不匹配。

**严重级别：P2（死代码 + 错误文案不精确）**

---

### P2-4. `question_type` 的 enum 在 update 路径**不生效**，AI 可写入非法值

**位置**：`server/src/models/InterviewRound.js:28` + `server/src/services/interviewService.js:378-387`

```js
// models/InterviewRound.js:28
question_type: { type: String, enum: ['自我介绍','项目经历','专业知识','情景题','HR问题','追问','反问','结束语','通用','结束','自定义'], default: '专业知识' },
```

```js
// interviewService.js:378 —— upsert 走 updateOne，不触发 validator
await InterviewRound.updateOne(
  { interview_id, round_number: nextRound },
  {
    $setOnInsert: {
      question: aiResult.content,
      question_type: aiResult.question_type || '专业知识'   // ← AI 返回的任意字符串
    }
  },
  { upsert: true }
)
```

**为什么这是真问题**：

Mongoose 的 `enum` 是 **validator**，不是 **caster**。`updateOne` 默认 `runValidators: false`（已实测 `q.options.runValidators === undefined`），所以非法值会被**原样写入**。

**验证（已实测）**：

```
=== updateOne 是否对 enum 做校验（runValidators 默认 false）===
  castUpdate -> {"$set":{"question_type":"AI瞎编的类型"}}
  updateOne 默认 runValidators = undefined
  => 不在 enum 里的 question_type 会被原样写入 Mongo

=== create/save 路径则会被校验（用于对比）===
  validate() 拒绝: `AI瞎编的类型` is not a valid enum value for path `question_type`
```

`aiService.processAnswer` 对 `question_type` **没有任何白名单校验**——它只校验了 `feedback_type`（`aiService.js:248-251`）和 `round_score` 的数值范围（`:262-268`），`question_type` 是直接透传 AI 输出的（grep 确认 `aiService.js` 里没有 `question_type` 的合法值检查）。

**触发路径**：AI 返回 `"question_type": "技术深度"`（模型自由发挥）→ `:378` 写入成功 → 该字段此后在 DB 里是非法枚举值。下游 `scoreService.js:154` `r.question_type !== '自我介绍'` 这类判断仍能工作，但任何基于 enum 的统计/筛选都会漏掉这些轮次。

**严重级别：P2（数据一致性）**

---

### P2-5. `errorHandler.js:43` 的状态码兜底表达式是冗余的，且 4xx 语义丢失

**位置**：`server/src/middleware/errorHandler.js:41-43`

```js
const statusCode = err.statusCode || 500
const message = process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message
res.status(statusCode).json(error(statusCode >= 1000 ? statusCode : statusCode, message))
```

**为什么这是真问题**：

`statusCode >= 1000 ? statusCode : statusCode` 是**三元表达式两个分支完全相同**——恒等于 `statusCode`。这行代码没有任何作用（推测原意是「业务码 ≥1000 时用业务码，否则用 HTTP 码」，但写成了同一个值）。

**真正的问题是这行的前置假设不成立**：`res.status(statusCode)` 要求 `statusCode` 是合法的 HTTP 状态码（100-999）。如果某个错误对象的 `statusCode` 是业务码（≥1000），这里会抛 `RangeError`。

**验证（已实测）**：

```
res.status(1001) THREW: RangeError | Invalid status code: 1001
```

目前**没有实际触发点**，因为：
- `AppError` 的构造函数（`errors.js:32`）已经做了正确转换：`this.statusCode = statusCode || (code >= 1000 ? 200 : code)` —— 业务码 ≥1000 时 `statusCode` 被设成 **200**
- 所有抛出点都用 `AppError` 子类

但 `distributedLock.js:84-88` 手工构造的错误设了 `err.statusCode = 409`（合法），`scoreService.js:269-270` 设了 `e.statusCode = 400`（合法）。所以这是一颗**哑弹**，靠所有调用点自觉才没炸。若将来有人写 `err.statusCode = CODES.AI_ERROR`（1001）就会直接 500 + `RangeError` 被 Express 默认错误处理器吞掉。

**严重级别：P2（潜在崩溃 + 死代码）**

---

### P2-6. 优雅退出不关闭 Mongo / Redis 连接，在途写入可能被截断

**位置**：`server/src/app.js:178-192`

```js
const shutdown = (signal) => {
  logger.info(`收到 ${signal}，正在关闭服务...`)
  if (server) {
    server.close(() => {
      logger.info('HTTP 服务已关闭')
      process.exit(0)          // ← 只关了 HTTP server
    })
    setTimeout(() => process.exit(1), 10000)
  } else {
    process.exit(0)
  }
}
```

**为什么这是真问题**：

- `server.close()` 只是停止接受新连接并等待现有连接结束，**不涉及** `mongoose.connection.close()` 和 `redis.quit()`。
- 进程退出时，Mongoose 的写缓冲（尤其 `updateOne` / `findOneAndUpdate` 这类未等待 `acknowledged` 的操作）与 ioredis 的命令队列可能还有未 flush 的数据。
- `:186` 的 `setTimeout(() => process.exit(1), 10000)` **没有 `.unref()`**，且退出码是 **1**——容器编排（Docker `restart` 策略、K8s）会把正常的 SIGTERM 优雅退出误判为**异常退出**。
- 也没有 `process.on('uncaughtException')`（grep 确认只有 `unhandledRejection`）。`unhandledRejection` 的处理器只记日志（`:193-195`），**不退出进程**——Node 15+ 默认对未捕获的 Promise 拒绝是 `throw`，这里显式覆盖成了仅日志，进程会带着未知状态继续运行。

**触发路径**：`docker stop mianba-app` / 滚动更新 / PM2 restart 时，正在进行的 `processAnswer` 写库可能丢失。

**严重级别：P2（数据完整性 / 运维）**

---

### P2-7. `ttsService.getJob` 每次轮询都全量线性扫描所有 job

**位置**：`server/src/services/ttsService.js:224-232`

```js
const getJob = (id, userId = null) => {
  for (const job of jobs.values()) {
    if (job.id !== id) continue
    if (job.owner && userId && job.owner !== userId) return null
    return job
  }
  return null
}
```

**为什么这是真问题**：

`jobs` 是 `Map`，但 **key 是 `hash`**（`:191` `jobs.set(hash, job)`），而查询用的是 `id`（UUID）。所以无法 `jobs.get(id)`，只能遍历所有 value 找 `id` 匹配。

客户端是**每 500ms 轮询一次** `GET /tts/job/:id`（`app.js:64-67` 注释：「TTS 播报是**逐段轮询**的（客户端每 500ms 一次 GET /tts/job/:id），一轮长回答能刷出几十次请求」）。每次轮询都 O(n) 扫描。

job 的 TTL 是 15 分钟（`:29` `JOB_TTL_MS`），所以 n = 最近 15 分钟内的所有合成任务。按「一轮回答 8 段 + 每个用户并发几场」估算，n 会到几十到几百。虽然单次扫描很便宜，但这是**在一个已知高频路径上的可避免开销**。

**修复方向**：把 `jobs` 改成以 `id` 为 key，另存 `hash → id` 的索引用于去重。

**严重级别：P2（性能）**

---

### P2-8. NoSQL 查询参数对象注入（低危，但属系统性缺口）

**位置**：`server/src/controllers/practiceController.js:44-58`、`server/src/controllers/positionController.js:10-13`、`server/src/services/interviewService.js:33`

**为什么这是真问题**：

Express 的默认 query parser（`extended` / `qs`）会把 `?a[b]=c` 解析成**嵌套对象**。已实测：

```
GET /q?difficulty%5B%24ne%5D=null&question_type%5B%24gt%5D=
-> {"query":{"difficulty":{"$ne":"null"},"question_type":{"$gt":""}},"typeofDifficulty":"object"}
```

而 Mongoose **允许**对象形式的操作符进入 String 路径的查询条件（它把对象识别为操作符表达式而非字面量）。已实测：

```
difficulty = {$ne:null}      -> cast OK, filter = {"difficulty":{"$ne":null}}
question_type = {$regex:".*"} -> cast OK, filter = {"question_type":{"$regex":".*"}}
position_id = {$ne:null}     -> cast OK, filter = {"position_id":{"$ne":null}}
```

具体可利用点：

```js
// practiceController.js:44-51
const { position_name = '', question_type = '', difficulty = 'medium' } = req.query
...
const query = { position_id: position._id }
if (question_type) query.question_type = question_type      // ← 可为对象
if (difficulty) query.difficulty = difficulty              // ← 可为对象
```

**实际影响有限**，因为：
- 这些查询都锚定在 `position_id`（来自 `Position.findOne({ name: position_name })`，`position_name` 若是对象则 `.slice()` 在 `aiSkillController` 会抛、在 `practiceController` 会被 `Position.findOne` 的 cast 处理）
- 被查询的是**公开的题库数据**，不是用户私有数据
- `aiSkillController.resolveUser`（`:60`）有 `WX_OPENID_RE.test(openid)` 正则校验，对象会被 `test` 强制转字符串 `"[object Object]"` 而失败 → 走游客态。**这一层防护是有效的**

所以这不是数据泄露，而是**系统性缺口的征兆**：项目没有统一的入参类型校验层，每个 controller 各自 `String(x).trim()` 或直接透传。本次审计**没有找到**能借此越权读取他人数据的路径（所有用户数据查询都硬编码了 `user_id` / `interview_id` 且带归属校验）。

**修复方向**：引入统一的入参 schema 校验（zod / joi / express-validator），或在 `app.js` 里把 query parser 设为 `'simple'`（`app.set('query parser', 'simple')`）。

**严重级别：P2（纵深防御缺口，当前无实际越权路径）**

---

### P2-9. `wipeBusinessData` 的 Redis 清理无并发上限

**位置**：`server/src/controllers/userController.js:489`

```js
await Promise.all(ids.map(id => aiService.sessionManager.deleteSession(id).catch(() => {})))
```

**为什么这是真问题**：

`ids` 是该用户的**全部**面试 id，数量无上限（一个活跃用户几十到几百场）。这里一次性并发发起 N 个 Redis `DEL` 命令。虽然单个 DEL 很轻，但：
- ioredis 的连接命令队列会瞬间塞入 N 条命令
- `ids` 来自 `:440` `Interview.find({ user_id: userId }).select('_id')`——**未 `.lean()`**，N 条完整 Mongoose 文档常驻内存（与 P2-1 同源）

对比 `:446` `InterviewRound.deleteMany({ interview_id: { $in: ids } })`——单条批量命令，这才是正确做法。Redis 也可以用 pipeline。

**严重级别：P2（性能）**

---

### P2-10. `server/_check_stats.js` 硬编码容器内路径，且未在 `package.json` 声明

**位置**：`server/_check_stats.js:2-3,8-9`

```js
const cfg = require('/opt/mianba-ai/server/src/config')          // ← 绝对路径
...
const ScoreReport = require('/opt/mianba-ai/server/src/models/ScoreReport')
const Interview = require('/opt/mianba-ai/server/src/models/Interview')
```

**为什么这是真问题**：

- `/opt/mianba-ai/server/src/...` 是**生产服务器容器内**的路径。这个文件被 git 跟踪（`git ls-files` 确认在版本控制内），但在任何其他环境（本地开发、CI、新服务器）执行都会 `MODULE_NOT_FOUND` 直接崩。
- 它连接的是 `config.mongodb.uri`——**生产库**，且 `:11` `ScoreReport.find({}).lean()` 是全表扫描。
- 这是排查脚本，本身无害，但**放在仓库根目录且用绝对路径**意味着后来者无法安全复用，容易误以为它是常规工具。

**对比**：`scripts/` 下的脚本都用相对路径（`require('../src/config')`），只有这一个例外。

**严重级别：P2（可维护性 / 误用风险）**

---

### P2-11. `apiSmoke.js` 的岗位数断言（15）与实际种子数据（22）不符 → 冒烟必然失败

**位置**：`server/scripts/apiSmoke.js:49` vs `server/src/data/seed/positions.js`

```js
// apiSmoke.js:49
assert(pos.json?.code === 0 && pos.json?.data?.length === 15, `岗位数=15，实际=${pos.json?.data?.length}`)
```

**验证（已实测）**：

```
positions total: 22 | is_active=true: 22
=> apiSmoke.js:49 断言 data.length === 15 与实际 22 不一致
```

**为什么这是真问题**：

`positions.js` 从 15 个岗位扩充到 22 个（新增了全栈工程师、Go 开发、AI 全栈工程师、AI Agent 开发、算法工程师、产品经理、AI 产品经理等）时，**这个断言没有同步更新**。

后果：`npm run apiSmoke`（全链路冒烟，是 `docs/HANDOFF.md` 反复引用的验证手段）会**在第一步之后就报失败**，`failCount > 0` → `process.exit(1)`。这会让「冒烟通过」这个信号失效——开发者会习惯性忽略它，或者浪费时间去查一个不存在的 bug。

**修复方向**：断言改成 `>= 15` 或直接同步成 22；更好的是从 `positions.js` 动态读取期望值。

**严重级别：P2（验证工具失效——影响所有后续回归的可信度）**

---

### P2-12. `scripts/smokeReal.js` 依赖 `mongodb-memory-server`，但它不在 `package.json` 里

**位置**：`server/scripts/smokeReal.js:21` vs `server/package.json:12-28`

```js
// smokeReal.js:21
const { MongoMemoryServer } = require('mongodb-memory-server')
```

**验证**：脚本引用的非内置依赖（grep `require('...')` 后过滤）为：
```
dotenv, mongodb-memory-server, mongoose
```
而 `package.json` 的 `dependencies` + `devDependencies` 是：
```
axios, cors, dotenv, express, express-rate-limit, helmet, ioredis, jsonwebtoken,
mongoose, nodemon, openai, pino, pino-pretty
```

**为什么这是真问题**：

`mongodb-memory-server` **没有声明**。它目前只存在于本地 `node_modules`（`Test-Path` 确认存在）——大概是某次 `npm i mongodb-memory-server` 时没加 `--save`，或手动装过。

后果：`Dockerfile:14` 用 `npm ci --omit=dev`（**严格按 lockfile 安装**），在 CI / 新克隆的仓库 / 任何干净环境里 `node scripts/smokeReal.js` 会直接 `MODULE_NOT_FOUND`。而这个脚本是「真实数据层 + 全流程冒烟」——`docs/HANDOFF.md` 把它列为关键验证手段。

顺带：`smokeReal.js:13-14` 用 `process.on('uncaughtException', ...)` / `unhandledRejection` **全部忽略**，注释写「收尾阶段 mockServer/mongod 的异步句柄可能在 process.exit 后触发无害异常」。这会让真实的异步 bug 在这个脚本里**静默消失**——与它作为「验证工具」的定位冲突。

**严重级别：P2（工具链缺口）**

---

## 查过但确认没问题（已排除项）

以下项目我做了专门检查（含实测），**确认当前实现是正确的**，记录在此避免后续重复排查。

### 安全类

| 项 | 位置 | 结论 |
|---|---|---|
| **JWT 算法混淆攻击** | `middleware/auth.js:25` `jwt.verify(token, config.jwt.secret)` 未传 `algorithms` 白名单 | **已实测排除**。jsonwebtoken 9.0.3 会按 secret 类型推断允许的算法：`alg:none` → `jwt signature is required`；用 RSA 私钥签的 RS256 → `invalid algorithm`；用公钥当 HMAC secret 的 HS256 混淆 → `invalid signature`。三者全部拒绝。 |
| **JWT 无 `tv` 字段的兼容路径** | `auth.js:32` `if (typeof decoded.tv === 'number')` | 实测 `jwt.sign({userId:'u1'}, secret)` 解出的 `decoded.tv === undefined`（`typeof` 为 `'undefined'`），会**跳过** tokenVersion 校验。这是**刻意设计**（注释「历史 token 走兼容路径」），且签发端 `authController.js:28,79` 都带了 `tv`，所以新 token 全部走校验。兼容窗口在旧 token 7 天过期后自然关闭。**判定：符合设计意图**。 |
| **`timingSafeEqual` 长度不一致导致抛错** | `utils/wxAiSignature.js:64-68` | 先比长度再调 `timingSafeEqual`（该函数要求等长否则抛 `RangeError`），**顺序正确**。`app.js:109` 的 relay secret 校验同样先比 `provided.length === relaySecretBuf.length`。两处都正确。 |
| **CORS 生产默认拒绝** | `app.js:50-51` `{ origin: false, credentials: false }` | **已实测**：带 `Origin: https://evil.example.com` 的 GET 返回 200 但**不带任何 `Access-Control-Allow-Origin` 头**；OPTIONS 预检同样无 ACAO/ACAH/ACAM。浏览器会拒绝读取响应 → 跨域实际不可用。小程序/同源调用不发 Origin，不受影响。**判定：符合设计**。 |
| **CORS 白名单回调抛错** | `app.js:44` `cb(new Error(...))` | 抛错会被 Express 捕获 → `errorHandler` → 500。语义上应回 403，但**不存在安全绕过**（不放行即安全）。已归入「可优化」而非缺陷。 |
| **字段加密：所有写入路径** | `utils/fieldCrypto.js` | **已实测全部 5 条路径均正确加密**：① `$push` 追问对象（`follow_ups.question` 加密、`$inc` 保留）；② 点路径 `$set follow_ups.0.user_answer`；③ 点路径下标 1（`follow_ups.1.user_answer`）；④ 裸键主回答（`user_answer`/`ai_feedback`/`round_comment` 全加密，`round_score` 正确未动）；⑤ `$setOnInsert` 下一轮题目。规格树与 `applyToKey` 的点路径解析实现是对的。 |
| **字段加密：密钥缺失/解密失败** | `fieldCrypto.js:50,77-83` | 密钥缺失时 `sha256('')` 派生确定性兜底密钥 + `warn` 日志；解密失败**保留密文原样返回**（不抛错、不丢数据），且日志节流（`decryptFailLogged < 3`）避免刷屏。`app.js:144-146` 在生产环境用 `hasEncryptionKey()` 硬拦截未配置启动。**判定：设计合理**。 |
| **`.env` 是否入库** | `.gitignore` | `git ls-files --error-unmatch .env` → `error: pathspec '.env' did not match any file(s) known to git`。`.env` 与 `scripts/.deploy.env` 均已被忽略，**真实密钥未进仓库**。 |
| **relay 层共享密钥校验** | `app.js:103-113` | 仅在配置 `RELAY_SECRET` 时启用，用 `timingSafeEqual` 比较，长度先判。逻辑正确。 |

### 并发 / 数据一致性类

| 项 | 位置 | 结论 |
|---|---|---|
| **下一轮创建的双提交防重** | `interviewService.js:378-387` | 用 `updateOne` + `$setOnInsert` + `upsert: true`，配合 `InterviewRound` 的 `{interview_id, round_number}` **唯一索引**（`models/InterviewRound.js:47`，实测 `schema.indexes()` 确认存在）。重复提交不会产生重复轮次文档。**这一处做对了**（P1-3 的问题是同文件里另外两处漏了）。 |
| **报告生成的唯一索引兜底** | `ScoreReport.interview_id` unique（实测确认）+ `scoreService.js:258-261` E11000 捕获 | 即使锁失效（见 P1-8），也不会产生重复报告文档——E11000 被捕获后返回已有报告。 |
| **`scoreService` 的 NaN / 越界防线** | `scoreService.js:230-239` | `safeTotalScore`（`Number.isFinite` + `Math.min/max`）、`safeDimensionScores`（逐维钳 0-10）、`safeGrade`（白名单）三重兜底齐全，且 `:262-271` 还捕获 `CastError`/`ValidationError` 再查一次库。这是针对历史「结束面试 400」事故的正确修复，**保持现状**。 |
| **`withLock` 的释放语义** | `distributedLock.js:90-94` | `finally { if (!degraded) await release(key, token) }`：降级（Redis 不可用）时**不**尝试释放（避免误删他人锁），正常获取时必释放。Lua 脚本先 `GET` 比对 token 再 `DEL`（`:22-28`）——**CAS 释放正确**，不会误删。 |
| **`sseRateLimiter` 的桶隔离与清理** | `utils/sseRateLimiter.js:20-51` | `bucketStore` 按限流器实例分配独立 `Map`（修复了历史上的「5 个路由共享一个数组」串味问题），`limiterSeq` 保证匿名限流器名字唯一；`setInterval` 每 5 分钟清理且 `cleanupTimer.unref()`（`:40`）不阻止进程退出。**实现正确**。唯一遗留问题是 `ipBuckets` 的 IP 来源（见 P0-1）。 |
| **`sseRateLimiter` 的滑动窗口语义** | `:57-76` | `recent = arr.filter(t => now - t < windowMs)` 后 `recent.push(now)` 再 `buckets.set(userId, recent)` —— `recent` 是 filter 产生的**新数组**，覆盖写不会污染旧引用。`Retry-After` 按最旧记录计算（`:63`）。**逻辑正确**。 |
| **限流器跳过 TTS 轮询的正则** | `app.js:73` `/^\/v1\/tts\/job\//.test(req.path)` | **已实测**：挂在 `app.use('/api/', limiter)` 时，`skip` 回调里 `req.path` 是**去掉挂载前缀后**的 `/v1/tts/job/abc`，`req.originalUrl` 才是 `/api/v1/tts/job/abc`。所以这个正则**匹配成功**，跳过逻辑生效。写法正确（容易被误改，值得保留注释）。 |
| **`getInterviewDetail` 是否有 N+1** | `interviewService.js:475-483` | 只有 3 次查询（`Interview` / `InterviewRound` / `ScoreReport`），**无循环内查询**。归属校验（`:478`）在返回数据之前。**无 N+1**。 |
| **`pickQuestionFromBank` 是否有 N+1** | `interviewService.js:30-74` | 单次 `PositionQuestion.find({position_id}).select(...).lean()` 拉全池后在内存里筛选，**没有循环查询**。且已 `.lean()`、已 `try/catch`（失败只 warn 不影响主流程，`:70-73`）。**实现良好**。 |

### 配置 / 数据类

| 项 | 位置 | 结论 |
|---|---|---|
| **种子数据的 enum 合法性** | `src/data/seed/` | **已实测全量校验 22 岗位 / 660 道题**：`category` 全部在 `Position` 的 enum 内、`question_type` 全部在 `PositionQuestion` 的 enum 内、`difficulty` 全部合法、岗位名无重复、无题量为 0 的岗位、无题量 <20 的岗位。**种子数据干净**。 |
| **索引覆盖** | 各 `models/*.js` | **已实测 `schema.indexes()`**：`User.openid` unique；`Interview` 有 `user_id`、`{user_id, started_at:-1}`、`status`；`InterviewRound` 有 `interview_id`、`follow_ups.sub_round`、`{interview_id, round_number}` unique；`ScoreReport` 有 `interview_id` unique、`user_id`；`Position` 有 `name` unique、`{category,is_active}`、text index；`PositionQuestion` 有 `position_id`、`{position_id, question_type}`；`CustomQuestion` 有 `user_id`、`{user_id, created_at:-1}`。**主查询路径均有索引支撑，未发现全表扫描**。 |
| **`positions.js` 岗位数与 `is_active`** | `src/data/seed/positions.js` | 22 个岗位，`is_active` 均为 `true`（或未设，默认 `true`），`Position.find({is_active:true})` 会全部返回。 |
| **TTS 音色白名单** | `ttsService.js:40-63` | `VOICES` 白名单 + `DEPRECATED_VOICES` 重定向（旧复刻音色 → 新 ID）。`resolveVoice` 对未知音色回落到 `config.tts.voice`，**不会把任意字符串透传给百炼**。白名单校验正确（P1-1 的问题在调用方没传参，不在这个函数）。 |
| **`splitSegments` 分段策略** | `ttsService.js:71-110` | 首段取第一句（最短开播路径）、其余贪心打包 ≤60 字、超长句硬切、段数超 `MAX_SEGMENTS` 时末段合并。边界（空文本、无标点、超长单句）都有处理。**逻辑正确**。 |
| **`asrService` MIME 规范化** | `asrService.js:41` | `(!mime || /mp3|mpeg/i.test(mime)) ? 'audio/mpeg' : mime` —— 与客户端 `client/src/api/asr.js` 传的 `audio/mp3` 兼容，统一成上游要求的 `audio/mpeg`。**正确**。 |
| **`withRetry` 的重试判定** | `utils/retry.js:20-37,51-77` | `isTransientError` 覆盖 429 / 5xx / 网络类 `code` / message 正则；`isRateLimited` 单独识别限流并用更长退避；指数递增 `delay * (attempt+1)`；`maxAttempts` 用尽后抛最后一次错误。**逻辑正确**，且 TTS/ASR 共用一份实现（消除了历史上两处漂移的隐患）。 |
| **`getAccessToken` 的缓存** | `contentSecurity.js:55-96` | Redis 缓存 → 内存缓存 → 远程获取三级；TTL 取 `expires_in - 300`（提前 5 分钟过期，`:86`）；Redis 读写失败只 warn 不中断；远程获取已改用带 3s 超时的 `fetchWithTimeout`（`:77`）。**实现正确**。 |
| **`app.js` 生产环境硬护栏** | `app.js:137-147` | 生产环境拒绝启动的条件：`DEV_MOCK_LOGIN=true`、`JWT_SECRET` 为默认/示例值、未配置 `DATA_ENCRYPTION_KEY`。三项都是**事故级别**的配置错误，选择「拒绝启动」而非「打警告」是正确的权衡。 |
| **`app.js` 的 404 / 错误处理顺序** | `app.js:116-124` | 路由 → 404 → errorHandler 顺序正确，`errorHandler` 是 4 参数签名（Express 据此识别为错误中间件）。 |

---

## 附录：验证方法与环境

所有「已实测」结论均通过在本机运行最小复现脚本得到，**未连接生产数据库、未调用真实外部 API**（全部 stub）。用到的技术手段：

1. **真实 Express 实例 + 真实中间件**：用于验证限流绕过（P0-1）、限流跳过正则、CORS 行为、`res.status(1001)` 抛错（P2-5）、SSE 先发头导致 200（P1-2）。
2. **真实 Mongoose schema（不连库）**：用 `castUpdate` / `setDefaultsOnInsert` 内部 helper 直接驱动查询构建，验证空更新对象、enum 在 update 路径不校验（P2-4）、裸键 update。
3. **真实 fieldCrypto 插件 + 手工触发 pre-hook**：`schema.s.hooks._pres.get('findOneAndUpdate')` 取出注册的 hook 手动执行，验证 5 条写入路径的加密结果（确认无误）。
4. **stub `global.fetch` / `axios.post`**：统计 `contentSecurity` 的分片扇出次数（P0-3）、`ttsService.resultCache` 的增长行为（P1-7）。
5. **真实 http server + 客户端主动 `destroy()`**：验证客户端断开后 `res.write` 静默返回 `false` 而非抛错（P1-4）。
6. **真实 jsonwebtoken 9.0.3**：验证 `alg:none` / RS256 / HS256 公钥混淆三种攻击均被拒（排除项）。
7. **纯函数复刻**：对 `calcMedalMeta` 的 `dimsNow`/`balanced` 判定（P1-5）与 `getStats` 的 `average_score` 口径（P1-6）按源码逐行复刻后喂入构造数据。
8. **静态全仓 grep**：确认 `reconnect()`、`res.on('close')`、`connection.on`、`.lean()`、`stream: true` 等关键符号的调用点分布。

**未能执行的验证**（受环境限制，已在对应条目中说明为静态推断）：
- `mongodb-memory-server` 无法在本沙箱启动（`spawn EPERM`，沙箱禁止子进程管道 stdio），所以**没有跑真实 Mongo 集成测试**。凡涉及「实际落库结果」的判断，均改用 mongoose 内部 helper 单测 + 源码逐行推理，并在条目中标注。
- 未连接生产环境，未验证线上实际数据分布（例如 `scoring_degraded` 报告的真实占比）。

---

## 附录二：审计期间的源码变更（重要）

审计过程中检测到 **`server/src/utils/contentSecurity.js` 被并发修改**：

```
Modified       Path
10-08 14:23:31 server\src\utils\contentSecurity.js      ← 审计进行中被改
10-08 00:27:33 server\src\utils\sseRateLimiter.js
10-08 00:22:42 server\src\app.js
...
```

`git diff` 显示该变更新增了 `fetchWithTimeout`（`AbortController` + 3s 超时），并把两处 `fetch` 调用（`getAccessToken` 的取 token、`checkText` 的分片检测）替换为它。

**影响与处置**：

1. **P0-3 已按新版本改写**：原结论「无单次超时」部分**已被该变更修复**；但「无分片上限 / 无整体预算（最坏 = 分片数 × 3s）」**仍然成立**，已重跑实测确认。
2. **P1-9 行号已更新**：`:102` → `:121`（文件新增 21 行导致下移），并已重跑实测确认结论不变。
3. **已排除项表格中的 `getAccessToken` 行号已更新**（`:36-77` → `:55-96`）。
4. 全部 37 条 `file:line` 引用已用脚本逐条回读校验，除上述两处外均与当前磁盘内容一致。

**给后续维护者的提醒**：本报告的行号以 **2026-10-08 14:26** 的磁盘状态为准。由于该文件在审计期间被改过，若后续还有改动，请以**符号名**（如 `checkText`、`fetchWithTimeout`、`loginLimiter`）而非行号定位。
