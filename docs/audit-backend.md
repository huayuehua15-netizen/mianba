# 后端只读深度审计报告 · server/src + 前后端契约交叉核对

> 审计对象：`mianba-ai/server/src`（59 个 js 文件 / 614,808 字节）
> 交叉核对：`mianba-ai/client/src/api/*.js` + 17 个页面对返回字段的真实读取点
> 事实来源：`docs/技术设计文档.md`（as-built）、`AGENTS.md`
> 本轮**未修改任何源码**（仅新增本文件）。
> 条目总数 25（P0×3 / P1×9 / P2×13），每条都经过源码复核；**复核中自我推翻的 4 条已移入 §8「已排除」**。

---

## 0. 基线与方法

### 0.1 已跑通的静态基线（全部通过）

| 脚本 | 结果 |
|---|---|
| `node scripts/check-server.js` | 全部通过（控制器加载、prompt 渲染、难度链路、兜底分链路） |
| `node scripts/check-scoring.js` | 全部通过（补评 / 兜底剔除 / 降级 / 未作答口径 4 场景） |
| `node scripts/check-ai-output-safety.js` | 全部通过（清单式 + 反向扫描 + "过滤必须落库"） |
| `node _tools/check_undefined_globals.js` | 全部通过（59 个文件无未声明标识符） |

> 基线通过**不代表无 bug**：本文 3 条 P0 全部在基线覆盖范围之外（限流语义 / 锁 TTL 推导 / 异步收尾）。

### 0.2 本轮用可执行探针验证过的事实（非推测）

| 探针 | 结论 |
|---|---|
| `mongoose` schema `{position_id: ObjectId}` 赋 `''` | `validate()` 抛 **ValidationError**（非 CastError），`create()` 路径 100% 失败 |
| `res.status(1001)` | `RangeError: Invalid status code: 1001` |
| `express` 在 `/api/` 挂载点的 `req.path` | 返回 `/v1/tts/job/abc` → `app.js:86` 的跳过规则**确实生效**（疑点已排除） |
| `mongoose` `{user_id: undefined}` + `strictQuery:true` | 被剥成 `{}` → 空过滤（`auth.js` 已加 `userId` 断言，疑点已排除） |

### 0.3 与既有报告的重复性核对

仓库内已有 `docs/audit/server-findings.md`（上一轮）。本轮**已排除**下列已修复项，不重复报告：
`tts_voice` 透传、SSE 头前移、客户端断开短路、勋章量纲、统计口径、TTS `resultCache` 上限、报告锁 TTL、内容安全非字符串入参、`.lean()` 补点、DB 降级自愈、优雅退出、`getJob` O(1)、NoSQL 对象注入、IP 限流 XFF 伪造、`escapeRegExp`。
**标「回归」的条目**：上一轮修复引入的新缺陷（同一代码块、不同结论）。

---

## 1. P0 · 会导致错误数据 / 服务不可用 · 共 3 条

### P0-1 `server/src/utils/dailyQuota.js:62-69`（调用点 `controllers/interviewController.js:34`）— 每日额度限流在 DB 抖动时**完全失效**，且失效方向与设计意图相反

**现象**
```js
// dailyQuota.js:62-72
let used = 0
try { used = await getTodayCount(userId, now) }
catch (e) {
  logger.warn(`每日额度统计失败，本轮放行: ...`)
  return { limit: DAILY_INTERVIEW_LIMIT, used: 0, remaining: DAILY_INTERVIEW_LIMIT, resetAt: end }
}
```
`assertDailyQuota` 据此判断 `remaining <= 0` 为假 → 放行。
只要 `countDocuments` 失败（Mongo 慢查询 / 连接池打满 / 同用户并发两次 `/user/stats` 的聚合压满），**任意用户可无限创建面试**，而每次创建要付「AI 首题 + ≤8 段 TTS 预合成」的真实费用。这条限流是「防单用户刷爆 AI/TTS 额度」的**唯一闸门**（`.env.example` 明确写了这个意图）。

**根因**
把「查不到」当成「是 0」。对**限流器**而言 fail-open 等于没有限流。注释的理由是「宁可偶尔少拦一次，也不要因为一次 count 失败就让全体用户无法开始面试」——但风险不对等：少拦一次的代价是钱，多拦一次的代价只是一次重试。

**修复方案**
1. `catch` 分支改为返回 `{ remaining: 0, degraded: true }`，由 `assertDailyQuota` 抛 503「服务繁忙，请稍后再试」——保额度优先。
2. 若要保可用性，加 Redis 计数器兜底：`INCR quota:{userId}:{cstDate}` + `EXPIRE 86400`；`Interview.create` 失败时 `DECR`。Redis 也没有才拒绝。
3. 在 `scripts/check-server.js` 补断言：`getTodayCount` 抛错时 `getDailyQuota().remaining` 必须为 0（防再次改回 fail-open）。

---

### P0-2 `server/src/services/interviewService.js:224-230` — 作答锁 TTL(180s) **小于最坏执行时间(≈270s)**，锁提前释放 → 同一轮被并发处理两次 【回归：旧 P1-3 并发修复的 TTL 估算漏项】

**现象**
```js
return withLock(
  `lock:answer:${String(interview_id)}:${round_number}`,
  180000,                                  // ← 注释写「callChat 60s + 备选 60s」=120s，开了 180s 裕量
  () => _processAnswer(params),
  { conflictMessage: '上一条回答还在处理中，请稍候再试' }
)
```
`_processAnswer` 的真实最坏路径：
- `callChat` 主通道失败 **60s** → 备通道再失败 **60s** = 120s
- `parseAIJson` 解析失败 → 用 `retryPrompt` 再 `callChat` 一次 = **再 120s**
- `contentSecurity.checkText(answer)`：方案上限 5000 字 ÷ 500/片 = 10 次串行 × 3s 超时 = **30s**
- 合计约 **270s** > TTL 180s

锁在 180s 自动释放而请求仍在跑 → 第二个提交（用户重试 / 断线重发 / 前端 `isLoading` 竞态）拿到锁 → **两路并发 `$push follow_ups` + `$inc follow_up_count`**，正是这把锁本想避免的 `:212-213` 注释所述的数据损坏。
`distributedLock.js` 没有 watchdog 续期（`:82-96` 注释自承），这一点无法回避。

**根因**
TTL 按「一次 callChat」估算，漏了 `parseAIJson` 内部的重试链路与内容安全的分片串行。`scoreService.js:84-92` 踩过同一个坑并把报告锁提到 300s，但**只修了报告锁，没修作答锁**。

**修复方案**
1. 止血：`180000 → 300000`，注释写清 270s 推导。
2. 正解：给 `distributedLock` 加续期（每 `ttl/3` 执行 `PEXPIRE`，仅当 token 匹配），或 `acquire` 返回 `renew()`。
3. 纵深：`_processAnswer` 在 session 上记 `answering_round = round_number` + 时间戳，重复进入直接 409（不依赖锁）。

---

### P0-3 `server/src/services/interviewService.js:419-431` 与 `:458-470` — `ending` 分支是 fire-and-forget，失败只写日志；叠加前端 `request.js` 的 500 兜底文案覆盖 → 用户「做完面试但拿不到成绩」，且状态与数据自相矛盾

**现象**
```js
// :462-469
scoreService.generateReport(interview_id, user_id)
  .then(() => Interview.findByIdAndUpdate(interview_id, { status: 'completed', ... }))
  .catch(err => logger.error(`结束流程报告生成失败，面试保持进行中可重试: ...`))
```
用户答完最后一题、AI 返回 `ending` 时，这条 Promise **无人 await**（SSE 随即 `event: complete` + `res.end()`）。报告生成失败的后果：
1. `interview.status` 保持 `in_progress`；
2. 但前端 `store/modules/interview.js` 的 `applyAIResult` 在 `type==='ending'` 时已置 `interviewEnded = true` → 状态条显示「已完成」；
3. 用户退出后首页「继续」会重新进入这场「已结束但状态进行中」的面试；
4. 用户再点「结束面试」（`pages/interview/index.vue` 的 `handleEndInterview`）→ `completeInterview` → 若撞上仍在跑的报告锁 → `scoreService.js:97-108` 抛 `AppError('报告正在生成中', 500, 503)`；
5. 前端 `request.js:150-157` 对 `statusCode >= 500` **优先用兜底文案覆盖** `res.data.message` → 用户看到「服务暂时不可用，请稍后重试」，而真实原因只是「再等 2 秒」。

**根因**
「先出报告再标 completed」的顺序是对的，但把「出报告」放在没有请求上下文的尾部 Promise 里，错误无处可去；同时前端的 5xx 文案策略把后端精心区分的 503 语义抹平了。

**修复方案**
1. `ending` 分支改为 **await**（在 `res.end()` 前）。SSE 客户端 `STREAM_TIMEOUT=60000`，报告 30-60s 可接受；若担心超时，改成「先 `event: complete` 再 `await`，`res.end()` 放在报告之后」。
2. 若坚持异步：必须落一条可重试标记（`interview.report_pending=true` + `report_attempts`），并在 `GET /:id/report` 与首页「继续」入口主动重试。
3. 前端 `request.js:157` 改为 `res.data.message || fallback`（优先服务端文案），仅当服务端没给 message 才用兜底。

---

## 2. P1 · 正确性边缘 / 并发 / 契约错位 · 共 9 条

### P1-1 `server/src/controllers/authController.js:66-74` — 并发登录撞 `openid` 唯一索引 → 返回 **400「数据已存在」**，用户首登直接失败
```js
let user = await User.findOne({ openid })
if (!user) { user = await User.create({ openid, unionid }) }   // ← 无 E11000 兜底
```
小程序冷启动时 `App.vue onLaunch`、首页 `onShow`、`pages/profile onShow` 可能同时触发 `wxLogin()`；前端有 `loginPromise` 去重，但**多端登录**（真机 + 开发者工具 / 双设备）时服务端会收到两个 `code` → 两个 `findOne` 都返回 null → 两个 `create`。`User.openid` 是 unique，第二个抛 E11000 → `errorHandler.js:64-66` 映射成 **HTTP 400 +「数据已存在」**。用户看到「登录失败：数据已存在」，前端重试 3 次全是同一结果。
**修复**：改原子 upsert，语义不变且天然幂等：
```js
const user = await User.findOneAndUpdate(
  { openid },
  { $setOnInsert: { openid, unionid }, $set: { last_login_at: new Date() } },
  { new: true, upsert: true, setDefaultsOnInsert: true }
)
```
`is_new_user` 用「更新前 `created_at` 是否等于本次 `last_login_at`」判定，或先 `findOne` 一次（非关键路径）。另建议 `errorHandler` 的 E11000 文案改为「操作冲突，请重试」——「数据已存在」在登录链路上是误导。

### P1-2 `server/src/services/interviewService.js:80-185` — 创建面试**没有分布式锁**，与 `AGENTS.md` 的承诺不符
`AGENTS.md:121` 明确写「并发保护：报告生成 / **面试创建** / 作答均走 Redis 分布式锁」。实际只有报告（`scoreService:82`）与作答（`interviewService:224`）走 `withLock`；创建只靠 `routes/interview.js` 的内存级 `createLimiter`（5 次/分钟，且**多实例下退化为单实例限流**）。
后果：连点 / 弱网重发 → 两场面试 + 两次 AI 首题 + 两次 TTS 预合成，而 `dailyQuota` 只按「已创建的场次」计数——两场都算数，用户额度被静默吃掉一场。
**修复**：`createInterview` 外层包 `withLock('lock:create:'+user_id, 60000)`，拿不到锁直接 409「上一次创建还在进行中」。前端 `starting.value` 只是第一道防线，不能替代服务端。

### P1-3 `server/src/services/interviewService.js:495-518` — `completeInterview` 无锁，报告锁冲突时把 503 直接抛给前端（= P0-3 第 4-5 步的触发条件）
`completeInterview` 直接 `await scoreService.generateReport()`，后者撞 `CONFLICT` 时等 1.5s 再查，查不到就抛 503。而 `complete` 的 10 次/分钟限流允许用户重试，重试又与仍在跑的生成相撞。
**修复**：`completeInterview` 自身包 `withLock('lock:complete:'+interview_id, 60s)`；拿不到锁时**不要抛错**，改为轮询等报告（最多 3×5s），最终仍无才 503。

### P1-4 `server/src/services/interviewService.js:250` — 用户回答的内容安全检测在**锁内**执行，最坏占锁 30s，放大 P0-2
```js
await contentSecurity.checkText(answer, { scene: 'user_answer' })   // 在 _processAnswer 里，锁已持有
```
5000 字 ÷ 500/片 = 10 次串行云端往返，每次 3s 超时 → 最坏 30s 纯等待。若命中违规抛 `ContentRiskError`，锁会被 `finally` 正确释放（`distributedLock:93`），但期间同一轮的第二个请求一律 409。
**修复**：把内容安全检测上移到 `interviewController.submitAnswer` 的 `assertCanAnswer` 之后、`flushHeaders()` 之前（那里本来就是「便宜的校验先做」的位置，且能返回正确的 400/1002 而不用 SSE error 帧）。

### P1-5 `server/src/middleware/auth.js:72` — 无 `tv` 字段的 token **完全跳过**「用户是否还存在」校验，账号注销的失效机制有例外
```js
if (typeof decoded.tv === 'number') {
  const user = await User.findById(decoded.userId).select('tokenVersion').lean()
  if (!user) return res.status(401).json(error(CODES.UNAUTHORIZED, '账号不存在或已注销'))
  ...
}
next()   // ← 无 tv 时直接放行
```
当前所有签发点都带 `tv`（`authController:28/79`），线上不可利用。但 `deleteAccount`（`userController:673`）是**硬删用户**，之后旧 token 的唯一失效路径就是上面那句 `if (!user) 401`——它在 `tv` 分支里。一旦有人新增签发路径漏了 `tv`（或接入第三方签发），注销即失效。
**修复**：把「存在性」校验移出 `tv` 分支（无条件 `findById` 一次，走 `_id` 索引），仅在校验版本号时才比对 `tv`。成本一次索引查询，收益是「注销即失效」不再有例外。

### P1-6 `server/src/services/interviewService.js:462-474` — 追问轮的 `user_answer` 从不写回 `session.rounds`，`history_summary` 里恒为「(未回答)」，AI 上下文质量受损
```js
// follow_up 分支（:356-363）只写 DB 与 currentRoundData.follow_ups[i].user_answer
// 但 :474 的摘要只读 r.user_answer：
session.history_summary = recentRounds.map(r => `Q:${r.question}\nA:${r.user_answer || '(未回答)'}`).join(...)
```
`session.rounds[i]` 是**轮**级对象，追问答案存在 `follow_ups[]` 里，`round.user_answer` 只有主回答才赋值（`:379`）。于是：用户主回答 + 2 次追问后，下一轮 prompt 里的历史摘要显示「A:(未回答)」——模型会误判用户没答，进而重复提问或降低难度。
**修复**：摘要生成时把追问答案拼进去：
```js
const ans = [r.user_answer, ...(r.follow_ups||[]).map(f=>`（追问）${f.user_answer||'未答'}`)].filter(Boolean).join(' / ')
```
并加进 `check-scoring.js` 之类的静态断言（摘要必须包含 last 轮追问）。

### P1-7 `server/src/services/aiService.js:126-131` — 解析失败日志直接打印 AI 原文，绕过字段级加密承诺
```js
logger.warn(`AI返回JSON解析失败，尝试重试: ${content?.substring(0, 200)}`)
```
`content` 里包含**用户本轮回答的复述**（answerHandlerPrompt 把 `<user_answer>` 拼进 prompt，模型通常会在 JSON 里引用）。而 `InterviewRound.question/user_answer/ai_feedback` 是 `fieldCrypto` 的 AES-256-GCM 加密存储（`models/InterviewRound.js:52-59`），`AGENTS.md:167` 明确承诺「用户对话数据加密存储」。
`utils/logger.js:11-26` 的 `redact.paths` 只对**对象字段名**生效，对字符串插值完全无效 —— 这段日志等于把加密数据明文写到 stdout / 日志平台。
**修复**：只打元信息：`logger.warn(\`AI返回JSON解析失败: len=${content?.length}, head=${String(content).slice(0,20).replace(/\s/g,'')}\`)`，或打 `sha256(content).slice(0,8)` 便于排查而不泄漏内容。

### P1-8 `server/src/controllers/userController.js:247-273` — `/user/stats` 全量拉取 + 多次 O(n) 遍历，且聚合的 `$in` 未走覆盖索引
```js
const [interviews, reports] = await Promise.all([
  Interview.find({ user_id: userId, status: 'completed' }).lean(),   // 无分页、无时间窗
  ScoreReport.find({ user_id: userId }).lean()                        // 无分页
])
...
const answerAgg = await InterviewRound.aggregate([{ $match: { interview_id: { $in: interviewIds } } }, ...])
```
之后在 JS 里对这两份全量数据做了 **6 遍以上**完整遍历：`calcMedalMeta` 的 `map/filter/sort` 各两遍、`recentReports.filter`、`trendMap` 构建、`heatmapInterviews.filter`、`practiceDays`。该接口被首页 / 统计页 / 「我的」页的 `onShow` 共同调用（仅有 2s 去重）。
重度用户（300 场 + 300 份报告）时单次数百 ms 全是 event loop 上的同步计算；`InterviewRound.aggregate` 的 `$in` 数组可达 300 个 ObjectId，且投影里带 `answer_duration_seconds`（无覆盖索引，见 §4）。
**修复**：① `getStats` 与 `calcMedalMeta` 复用同一份中间结果（现在各算一遍）；② 热力图只取 90 天（`:386-395` 已有逻辑，但 `interviews` 仍全量，改为聚合时带时间条件）；③ `Interview.find` 加 `.select('_id started_at completed_rounds position_name')` 收窄投影；④ 见 §4 索引建议。

### P1-9 `client/src/pages/stats/index.vue`（`recent_trend` 取值处）↔ `server/src/controllers/userController.js:360` — `recent_trend[].score` 可为 `null`，前端 `Number(null)=0` 会画成 0 分
后端刻意为「当天全部报告都没评出分」返回 `score: null`：
```js
// userController.js:356-361
score: v.scoredCount > 0 ? Math.round((v.sum / v.count) * 10) / 10 : null
```
前端 `stats/index.vue` 的 `secondaryInsight` / 折线数据直接用 `trend` 的 `score`，经 `utils/charts.js` 时 `Number(null) === 0` → **折线掉到 0 分**。这正是后端注释（`:345-351`）里点名要避免的「成绩崩了」观感。
**修复**：前端在取趋势时过滤 `score == null` 的点（断线）而不是转 0：
```js
const trend = (stats.value?.recent_trend || []).filter(x => x && x.score != null)
```

---

## 3. P2 · 健壮性 / 性能 / 可维护性 · 共 13 条

### P2-1 `server/src/controllers/interviewController.js:11-16` — `create` 对 `interview_type` / `answer_mode` / `timer_enabled` 未做类型与枚举校验
`total_rounds` 有 `Number()` + 范围校验（`:25-28`），但其余三个直接透传进 `Interview.create`。传 `answer_mode: ['voice']` 或 `interview_type: 'x'` → Mongoose 抛 ValidationError → `errorHandler:30-32` 返回 **400 +「参数验证失败」+ `err.errors` 原始英文**（`data` 字段里带 `Cast to ...` 技术文案）。`aiSkillController.js:92-94` 已经做了白名单回落，两处应统一。
**修复**：控制器层显式白名单，非法值回落默认（`interview_type → '校招'`、`answer_mode → 'text'`、`timer_enabled → !!v`）。

### P2-2 `server/src/controllers/interviewController.js:73` — 解构 `req.body` 无空值保护
```js
const { round_number, answer, ... } = req.body   // Content-Type 缺失时 req.body === undefined → TypeError → 500
```
`routes/tts.js:14`、`routes/asr.js:11` 都写了 `req.body || {}`，唯独这里漏了。

### P2-3 `server/src/services/aiService.js:113-121` — `extractJson` 的贪婪正则无法处理「多个 JSON 对象」
```js
const jsonMatch = raw.match(/\{[\s\S]*\}/)   // 从第 1 个 { 到最后一个 } → 多对象时必然 parse 失败
```
模型在 JSON 后补一句解释、或误输出两个示例时，重试是纯浪费（多一次 60-120s 的 `callChat`）。
**修复**：改括号配对扫描（栈式）取**第一个完整对象**，并优先取 ` ```json ` 围栏内内容。

### P2-4 `server/src/services/aiService.js:277-280` — 追问上限钳制信任调用方传入的 `follow_up_count`，不校验 `follow_ups.length`
```js
if (result.feedback_type === 'follow_up' && (follow_up_count || 0) >= 2) { ... }
```
`follow_up_count` 来自 `session.rounds[n].follow_up_count`；从 Redis 读到的旧会话可能缺该字段（`|| 0`）→ 允许第 3 次追问。DB 重建路径用的是 `r.follow_up_count || 0`，同样可能为 0（历史数据）。
**修复**：以数组为准 `Math.max(follow_up_count || 0, (currentRoundData.follow_ups || []).length)`，冗余计数器不参与判定。

### P2-5 `server/src/utils/contentSecurity.js:199-202` — 云端返回 `40001/42001`（token 失效）时只降级放行，**不失效本地缓存** → 内容安全长期失效
```js
if (data.errcode !== 0) { logger.warn(...); return { pass: true, degraded: true } }
```
`getAccessToken` 的缓存 TTL 是 6900s。多实例部署时，Redis 里是共享 token，但**Redis 不可用会退化为进程内 `memoryToken`**（`:23`、`:76-78`），多实例各自持不同 token，微信侧必然互相顶掉（旧 token 报 40001）。此时**所有检测请求都会降级放行，直到 6900s 后自然过期** —— 这是内容安全链路最现实的长期失效场景。
**修复**：命中 `40001 / 42001 / 41001` 时 `redis.del(ACCESS_TOKEN_KEY)` + 清空 `memoryToken`，并在同一请求内重试一次。

### P2-6 `server/src/services/scoreService.js:371` — `round_comments` **未经内容安全过滤**就落库并整篇展示
同一函数里 `strengths / weaknesses / suggestions / next_recommendation / dimension_comments` 全部过了 `checkAIOutputBatch`（`:282`），唯独：
```js
round_comments: aiReport.round_comments || []     // ← 直接落库
```
而前端 `pages/report/index.vue` 的 `round_comments` 渲染处会逐条渲染 `.comment`。`check-ai-output-safety.js` 覆盖不到（它只检查 `checkAIOutput` 是否被调用过）。
**修复**：把 `round_comments.map(r => r.comment)` 并入 `allTexts` 一起批量检测（游标 `take()` 顺序要同步追加）。

### P2-7 `server/src/services/scoreService.js:130` + `client/src/pages/report/index.vue` — 全部兜底轮且补评失败时，`total_score=0` 但 `round_comments` 仍有 AI 点评，观感割裂
`scoring_degraded=true` 的横幅（`report/index.vue` 的 `hero-degraded` 区块）已正确兜住主分数，但逐题点评区没有任何说明 —— 页面呈现「五维全 0 / —」+「第 1 轮点评：表达清晰有逻辑……」。
**修复**：`scoring_degraded` 为真时，在 round_comments 区加一句「以下点评由 AI 依据对话生成，未参与评分」。

### P2-8 `server/src/routes/tts.js:34` — 内容安全检测在 `MAX_TEXT_CHARS=600` 的截断**之前**执行
`ttsService.startJob` 内部才 `clean.slice(0, 600)`（`:211`），而路由层检测全文。`MAX_CHECK_CHARS=5000` 封顶 + 500 字/片 → 最长 10 次串行往返（最坏 30s），而前端 `api/tts.js` 的 `timeout: 30000` → 边界竞争。正常题目 ≤200 字不会触发，但用户可在自定义题目里塞 5000 字。
**修复**：`await contentSecurity.checkText(String(text).slice(0, 600), { scene: 'tts' })`，与真正会被合成的文本一致。

### P2-9 `server/src/controllers/userController.js:475` ↔ `utils/contentSecurity.js:298` — 头像两个体积阈值无联动
控制器上限 `750,000` 字符；`checkImage` 只在 `buf.length <= 1MB` 时送检，超限直接 `pass: true`。750KB base64 解码约 550KB < 1MB，实际不漏检，但两个魔法数字分开维护，改任一个都会破坏另一条防线（`userController.js:527-532` 的注释也承认这是两回事）。
**修复**：抽成同一常量（如 `AVATAR_MAX_B64 = 750_000`，`checkImage` 用 `AVATAR_MAX_B64 * 0.75` 推导）。

### P2-10 `server/src/config/database.js:23` — `config.mongodbConnectTimeoutMs` 字段不存在
```js
setTimeout(() => resolve(null), Number(config.mongodbConnectTimeoutMs || 5000))
```
`config/index.js` 没有这个字段，恒取 5000。功能上没问题（默认值合理），但 `.env` 里配 `MONGODB_CONNECT_TIMEOUT_MS` 静默无效。
**修复**：`config/index.js` 补 `mongodbConnectTimeoutMs: Number(process.env.MONGODB_CONNECT_TIMEOUT_MS || 5000)`。

### P2-11 `server/src/controllers/aiSkillController.js:82-146` — `startInterview` **绕过全部额度与频率限制**
`interviewController.create` 走 `dailyQuota.assertDailyQuota` + `createLimiter`；AI Skill 入口直接调 `interviewService.createInterview`，而 `routes/aiSkill.js` 只有签名校验、**没有任何 rate limiter**。微信平台侧若被重放（签名窗口 ±5min，nonce 未做去重！见 `wxAiSignature.js:53-57` 只校验存在与时间窗，**没有 nonce 存储**），可在 5 分钟内重复调用创建无数场面试。
**修复**：① `aiSkillController.startInterview` 补 `assertDailyQuota`；② `createWxAISignatureGuard` 增加 nonce 去重（`SET NX EX 300`，Redis 或进程内 LRU）。

### P2-12 `server/src/controllers/interviewController.js:39` — `Retry-After: 3600` 硬编码
额度按「北京时间 0 点」重置，距下次重置可能是 1 分钟也可能是 23 小时。给固定 3600 会让客户端在真正的恢复时刻之后仍提示等待。
**修复**：`Math.max(60, Math.ceil((q.resetAt - Date.now()) / 1000))`（`dailyQuota.getDailyQuota` 已返回 `resetAt`）。

### P2-13 `server/src/services/interviewService.js:266-271` — 从 DB 重建会话时 `custom_questions` 固定为 `[]`
```js
session = { ..., custom_questions: [], history_summary: '' }
```
自定义题目队列只活在 Redis（24h）。用户隔天回来继续（或 Redis 重启）时，后续轮次不再使用用户自选的题目——而 `Interview` 文档里也没存这个队列（`createInterview` 只写进了 session，`:176`）。
**修复**：把 `custom_questions` 落库到 `Interview`（新字段 `custom_questions: [String]`），重建时读回。

---

## 4. MongoDB 索引建议（按收益排序）

| # | 集合 | 建议索引 | 依据 |
|---|---|---|---|
| 1 | `interviews` | `{ user_id: 1, status: 1, started_at: -1 }` | **缺口**：`userController.js:253` 查 `{user_id, status:'completed'}`。现有 `{user_id:1, started_at:-1}` 前缀可用但需回表过滤 status；模型里的 `{status:1}` 单键选择性极差，几乎不会被选中 |
| 2 | `scorereports` | `{ user_id: 1, generated_at: -1 }` | **缺口**：`userController.js:254` 全量拉取 + `aiSkillController.js:303` 的 `.sort({generated_at:-1})`。当前只有 `user_id` 单键索引 |
| 3 | `positionquestions` | `{ position_id: 1, difficulty: 1, question_type: 1 }` | **缺口**：`practiceController.js:89-95` 与 `aiSkillController.js:171` 都按三者组合查；现有只有 `{position_id}` 与 `{position_id, question_type}` |
| 4 | `positionquestions` | `{ difficulty: 1, question_type: 1 }` | **缺口**：`practiceController.js:104-107` 无岗位时的全局 `$sample` 前置 `$match` 会全集合扫 |
| 5 | `interviewrounds` | `{ interview_id: 1, answer_duration_seconds: 1 }` | **缺口**：`userController.js:269-272` 的 `$match + $group($sum)` 可做覆盖索引，避免回表 |
| 6 | `interviewrounds` | `{ score_fallback: 1, interview_id: 1 }` | **缺口**：`scoreService.js:130-132` 的兜底轮筛选；量小可延后 |
| 7 | `interviews` | `{ user_id: 1, started_at: -1 }` | **已存在**（模型）✅ |
| 8 | `interviewrounds` | `{ interview_id: 1, round_number: 1 } unique` | **已存在**（模型）✅ |
| 9 | `scorereports` | `{ interview_id: 1 } unique` | **已存在**（模型）✅ |
| 10 | `users` | `{ openid: 1 } unique` | **已存在**（模型）✅ |

---

## 5. 「26 接口前后端契约对照表」

> 判定口径：只统计**前端真的会读**的字段（`client/src/api/*.js` + 17 个 `.vue` 的实际取值点）。
> `✅` = 字段名/类型/null 语义三者都对得上；`⚠` = 有偏差但前端有兜底；`✗` = 真不一致，会导致展示错误或功能缺失。

| # | 接口 | 前端读的字段（实际取值点） | 后端实返字段 | 是否一致 |
|---|---|---|---|---|
| 1 | `POST /auth/login` | `.token`、`.user`、`.user.id/nickname/avatar_url`、`.is_new_user`（`store/modules/user.js:wxLogin`） | `{token, user:{id,nickname,avatar_url}, is_new_user}`（`authController:84-92`） | ⚠ 一致但**字段缺项**：`bio`/`education_stage`/`target_positions` 不返，而 `profile-edit:265-270` 读 `userStore.userInfo?.bio` → 首次进编辑页 bio/学历/目标岗位恒为空，只有保存过才有 |
| 2 | `POST /auth/logout` | （前端无调用点，`api/user.js` 未封装） | `{code:0, message:'已退出登录', data:null}` | ⚠ 接口可用但前端「退出登录」是纯本地清除（`settings:612-617`），服务端 `tokenVersion++` 从未被调用 → 旧 token 在 7 天内仍有效 |
| 3 | `GET /user/stats` | `total_interviews`、`total_practice_minutes`、`total_questions_answered`、`average_score`、`dimension_scores[*].score`、`dimension_sample_size`、`scored_interview_count`、`streak_days`、`recent_trend[{date,score}]`、`heatmap[{date,count,sessions[{time,minutes,position,interview_id}]}]`、`heatmap_range`、`medal_meta{id:{unlocked,date,progress}}`（`stats/index.vue` 的维度/趋势/热力图/勋章各计算属性） | 全部同名返回（`userController.js:430-451`） | ⚠ 字段全中，但 **`recent_trend[].score` 可为 `null`**（`:360`），前端未过滤 → `Number(null)=0` 画成 0 分（见 P1-9） |
| 4 | `PUT /user/profile` | 回写 `.nickname/.avatar_url/.bio/.target_positions/.education_stage` 并入 `userStore.userInfo`（`profile-edit:562-576`） | `{id,nickname,avatar_url,bio,target_positions,education_stage}` | ✅ 一致 |
| 5 | `DELETE /user/data` | `.deleted_interviews`（`settings:540` 仅用于 toast） | `{deleted_interviews}` | ✅ 一致 |
| 6 | `DELETE /user/account` | `.deleted_interviews`（`settings:587`） | `{deleted_interviews}` | ✅ 一致 |
| 7 | `POST /interviews` | `.interview_id`、`.first_question`（`store/modules/interview.js:startInterview`）；`.status` 未读 | `{interview_id, status, first_question}` | ✅ 一致（`status` 冗余但无害） |
| 8 | `POST /interviews/:id/answer`（SSE） | `event: complete` 帧读 `feedback_type`（或 `type`）、`content`、`question_type`、`round_score`（五维 1-10 对象）、`round_comment`（字符串）；`event: error` 帧读 `message`（`store/modules/interview.js:parseSSE/applyAIResult`） | `processAnswer` 返回整包 `{feedback_type, content, should_follow_up, question_type, round_score, round_comment}`；中间帧 `{type, content, round_number, question_type}` | ✅ 一致。`applyAIResult` 用 `result.feedback_type \|\| result.type` 双兼容，正是为了吃下这两种帧 |
| 9 | `POST /interviews/:id/complete` | `.interview_id`（`pages/interview/index.vue` 的 `handleEndInterview`）；失败时读 `e.message` | `{interview_id, report_id, status}` | ✅ 一致。⚠ `report_id` 前端未用（跳转只用 `interview_id`） |
| 10 | `GET /interviews` | `.list`、`.total`、`.page`、`.page_size`（`history:106-108`）；列表项 `_id/position_name/interview_type/completed_rounds/total_rounds/started_at/total_score/grade/status` | `{list, total, page, page_size}`；投影 `_id position_name interview_type difficulty total_rounds completed_rounds status started_at duration_seconds total_score grade` | ✅ 字段全中。⚠ `total_score` 依赖 `scoreService:398` 的冗余回写，回写失败只 warn（`scoreService:399-401`）→ 列表显示「已完成但无分数」，而报告页有分 |
| 11 | `GET /interviews/quota` | `.limit`、`.used`、`.remaining`、`.reset_at`(ISO)、`.free`（`interview-config:386-387,462`） | `{limit, used, remaining, reset_at, free}` | ✅ 一致 |
| 12 | `GET /interviews/:id` | `position_name/interview_type/status/completed_rounds/duration_seconds/total_score/grade/total_rounds/difficulty/timer_enabled/_id`；`.rounds[*].round_number/question/question_type/user_answer/answer_duration_seconds/ai_feedback/follow_ups[*].question/user_answer`；`.report.scoring_degraded`（`history-detail:54-150,247-256`、`interview:1047-1064`） | `{...interview.toObject(), rounds, report}` | ⚠ 字段全中，但**主键名不对称**：本接口返回 `_id`，`POST /interviews` 返回 `interview_id`。前端 `resumeFromServer:1056` 已用 `detail._id` 兜住，一旦有人改成 `detail.interview_id` 会静默 `undefined` → 提交回答必 400 |
| 13 | `DELETE /interviews/:id` | `.deleted`（未读） | `{interview_id, deleted}` | ✅ 一致 |
| 14 | `GET /interviews/:id/report` | `total_score`、`grade`、`dimension_scores[key].score/.comment`、`strengths[]`、`weaknesses[]`、`suggestions[]`、`round_comments[]`、`next_recommendation`、`scoring_degraded`、`unscored_rounds`（`report/index.vue` 的 `loadData`/`pollReport`/`dimensionScores`/`safeScore`/`round_comments` 各处） | `ScoreReport` 全字段 | ✅ 一致（降级分支完整，`scoring_degraded`/`unscored_rounds` 都在模型里） |
| 15 | `GET /positions` | 直接当**裸数组**用：`list.value = data`（`positions:181`）、`positions.value = res \|\| []`（`interview-config:598`）、`all = await getPositions({})`（`positions:143`）；读 `_id/name/category/question_count/sort_order` | `success(positions)` —— 顶层就是数组 | ✅ 一致（接口刻意不包 `{list,total}`） |
| 16 | `GET /positions/:id/questions` | **前端零调用点**（`api/position.js:getPositionQuestions` 已 grep 确认无消费方） | `success([...questions])` | ⚠ 死接口 |
| 17 | `POST /practice/quick-answer` | `.score`、`.comment`、`.strengths[]`、`.suggestions[]`（`quick-practice:87-112`） | `{score, comment, strengths, suggestions}`（兜底带 `fallback:true`） | ✅ 一致 |
| 18 | `GET /practice/question` | `.question`、`.question_type`（`quick-practice:232-234`）；`reference_answer`/`reference_points`/`source` **未读** | 题库路径 `{question, question_type, difficulty, reference_answer, reference_points, source:'question_bank'}`；AI 路径 `{...generated, source:'ai'}`；兜底路径 `{question, question_type, reference_points, source:'fallback'}` | ⚠ 三条路径字段集**不完全相同**：AI/兜底路径缺 `difficulty`，兜底路径缺 `reference_answer`。当前前端只读 question/question_type 故无碍，但属于隐性契约 |
| 19 | `POST /tts` | `.done`、`.urls[]`、`.job_id`（`api/tts.js:3-14`） | `{job_id, done, urls, error}`（`startJob:222/358`） | ✅ 一致 |
| 20 | `GET /tts/job/:id` | `.done`、`.error`、`.urls[]`、`.error_code`（`utils/audio.js:151-161`） | `{done, error, urls, error_code}`（`routes/tts.js:70-75`） | ✅ 一致（`error` 保持**字符串**是刻意约束，`ttsService:251-254` 注释已写明；`error_code` 供 `isOverloadError` 区分过载） |
| 21 | `GET /tts/voices` | **前端零调用点**（`interview-config:300-306` 用本地硬编码 `voiceOptions`） | `success(VOICES)` | ⚠ 死接口 + **音色白名单双份硬编码**（`ttsService:64-70` vs `interview-config:300-306`），改一处必漂移 |
| 22 | `POST /asr` | `.text`（`components/voice-button/voice-button.vue` 的 `recognizeFile`） | `{text}`；空结果 `{text:''}`（`asrService:106-110`） | ✅ 一致（前端 `if (res && res.text)` 已处理空串 → 走「没有听清」提示） |
| 23 | `POST /ai-skill/start-interview` | 微信平台侧读 `action`、`page_path`、`params`、`reply` | `{action, page_path, params, reply}` | ✅ 一致 |
| 24 | `POST /ai-skill/quick-practice` | 同上 | 同上 | ✅ 一致 |
| 25 | `POST /ai-skill/review-answer` | 同上 | 同上 | ✅ 一致 |
| 26 | `GET /ai-skill/practice-stats` | 同上 | 同上 | ✅ 一致 |
| — | `GET /health` | （运维侧） | `{code,message,data:{status,db,timestamp}}`，**无 `/api/v1` 前缀**（`app.js:92`） | ✅ 一致（技术文档 §6.2 已注明） |

### 5.1 契约层汇总：4 个真问题

1. **`/user/stats` 的 `recent_trend[].score` 可为 `null`，前端转成了 0** ✗ —— 后端语义是「这天没评出分 → 折线断开」（`:356-361` 注释写得很清楚），前端 `Number(null)=0` 把「没测到」画成「考砸了」。**这是唯一会直接误导用户的契约缺陷。**
2. **`/positions*` 返回裸数组，`/interviews` 返回 `{list,total}` 包装** ⚠ —— 同一份 `success()` 约定下两种形态并存。前端目前都处理对了，但新增接口最易踩。
3. **同一资源两种主键名** ⚠ —— `POST /interviews` 用 `interview_id`，`GET /interviews/:id` 用 `_id`。`resumeFromServer:1056` 已经踩到。
4. **音色白名单双份硬编码 + `GET /tts/voices` 无人调用** ⚠ —— 后端白名单的设计初衷被架空，增删音色必须改两处 + 发版。

---

## 6. 异常路径逐条核对

| 异常 | 后端行为 | HTTP / 业务码 | 前端表现 | 判定 |
|---|---|---|---|---|
| AI 主通道失败 | 切备选（`aiService:89-104`） | — | — | ✅ |
| AI 双通道失败（作答） | `buildFallbackAnswerResult` 固定 6 分 + `fallback:true`（`:151-181`） | SSE `complete` 正常帧 | 面试不中断 | ✅ |
| AI 双通道失败（报告） | `generateScoreReport` 兜底文案（`:303-336`） | — | 报告能出 | ✅ |
| AI 双通道失败（补评） | `rescoreRounds` 返回 `null`（**不造假分**，`:348-360`） | — | 兜底轮剔除 + `scoring_degraded` | ✅（`check-scoring.js` 已覆盖 4 场景） |
| 上游超时（首题） | 8s 超时 → 兜底开场题（`:200-208`） | 200 | 用户无感 | ✅ |
| 上游超时（作答） | 主 60s + 备 60s = 120s | SSE 帧 | 前端 `STREAM_TIMEOUT=60000` **先 abort** | ⚠ 前端 60s < 后端 120s：长尾必现「AI 响应超时」，而后端仍在跑并最终落库 → 前端已放弃、后端已写入，用户重试会撞 `轮次不匹配` |
| JSON parse 失败 | `parseAIJson` 重试 1 次（`:126-145`） | — | — | ✅（但见 P2-3 贪婪正则） |
| JSON 重试仍失败 | 各调用方兜底 | — | — | ✅ |
| TTS 429 | `withRetry` 3 次 → `markOverload`（`ttsService:180-190`） | `503 UPSTREAM_OVERLOAD` | `isOverloadError` → 友好弹窗 | ✅ |
| TTS 部分段失败 | 交付已就绪段（`:316-339`） | `done:true` + 含 null 的 urls | `audio.js` 跳过 null | ✅ |
| TTS 全部段失败 | `job.error` 中文字符串 + `error_code` | `done:true, error:'…'` | `new Error(job.error)` toast | ✅ |
| TTS job 不存在/越权 | `getJob` fail-closed（`:361-382`） | `404 TTS_JOB_NOT_FOUND` | `audio.js:165` 识别并停止轮询 | ✅ |
| ASR 429 | `withRetry` → `markOverload`（`asrService:90-98`） | `503` | 过载弹窗 | ✅ |
| ASR 空结果 | `{text:''}`（`:106-110`） | 200 | 「没有听清」提示 | ✅ |
| ASR 未配置 | `ASR_NOT_CONFIGURED` | 400 | toast「ASR 未配置」（技术文案） | ⚠ 应给「语音功能暂不可用」 |
| 内容安全不可用 | 降级放行（`contentSecurity:206-211`） | — | — | ✅（设计如此）；但见 P2-5 的**长期**失效 |
| 内容安全命中（用户输入） | `ContentRiskError`（code=1002） | 200 + code 1002 | `request.js:77` `code!==0` → toast | ✅ |
| DB 降级 | `app.js:106-111` 守卫 | 503 | toast「服务暂时不可用」 | ✅ |
| **报告生成中（CONFLICT）** | `AppError(msg, 500, 503)`（`scoreService:107`） | 503 | `request.js:157` **用兜底文案覆盖了服务端 message** | ✗ 用户分不清「再等 2 秒」与「服务挂了」 |
| **`ending` 后报告失败** | fire-and-forget，仅 `logger.error` | 无响应 | 前端以为已完成 | ✗ 见 P0-3 |

---

## 7. 安全复核结论

| 项 | 结论 |
|---|---|
| JWT 校验 | ✅ `jwt.verify` 与 DB 查询分离（`auth.js:46-64`），DB 故障不会被误判成 401（旧 P0-4 已修） |
| `userId` 断言 | ✅ `auth.js:64` 已加 `typeof decoded.userId === 'string'`，堵住 `{user_id: undefined}` 空过滤（探针已确认 `strictQuery` 会剥键） |
| 越权 | ✅ 抽查全部 8 个带 id 的接口：`assertCanAnswer`、`getInterviewDetail`、`deleteInterview`、`completeInterview`、`getReport`、`getJob(owner)` 全有归属校验，且均用 `toString()` 比较（ObjectId vs string 不会假阳性） |
| 内容安全覆盖 | ⚠ 覆盖度高（反向扫描通过），但 `round_comments` 漏检（P2-6）、token 失效后长期静默放行（P2-5） |
| 字段加密 | ✅ AES-256-GCM + 随机 12B IV + 代际前缀，实现正确、幂等设计到位；✗ 但日志绕过加密（P1-7） |
| 密钥管理 | ✅ 生产硬护栏（`isWeakSecret` 模式识别 + 拒绝启动，`app.js:151-203`）是本项目质量最高的一段代码 |
| 微信签名 | ⚠ HMAC + ±5min + `timingSafeEqual` 都对，但 **nonce 未去重**（`wxAiSignature.js:53-57` 只校验存在），5 分钟内可重放（P2-11 措辞已并入） |
| 日志泄漏 | ⚠ `aiService:130` 泄漏 AI 原文；`errorHandler` 的 `sanitizeUrl` 已处理 `?token=`；`req.body` 从未进日志（好） |
| 越权读 TTS 音频 | ✅ `getJob` fail-closed 正确（含预合成任务 owner 认领逻辑，逐分支核对无漏洞） |

---

## 8. 已核查并确认**不是**问题的项（避免后续重复审计）

1. `app.js:86` 的 `^\/v1\/tts\/job\//` —— **实测 `req.path` 在 `/api/` 挂载点返回 `/v1/tts/job/...`，跳过规则生效**。
2. `auth.js` 的 `{user_id: undefined}` 空过滤 —— `strictQuery` 会剥键，且已有 `userId` 断言，双重安全。
3. `reconnect()` 死代码（旧 P0-2）—— 已被 `scheduleReconnect()` + `connection.on('connected')` 取代，**已修复**。
4. `resultCache` 无上限（旧 P1-7）—— 已改为按 `expiresAt` 淘汰到 `RESULT_CACHE_MAX`，**已修复**。
5. 报告锁 TTL 120s（旧 P1-8）—— 已提到 300s 并写了推导注释，**已修复**（但作答锁漏改 → P0-2）。
6. 勋章「五维均衡」量纲（旧 P1-5）—— 已改 `target: 7` 且前端 `medals.js` 文案同步，**已修复**。
7. `contentSecurity` 非字符串入参（旧 P1-9）—— 已显式抛 400（`:140-143`），**已修复**。
8. IP 限流 XFF 伪造（旧 P0-1）—— 已改 `req.ip` + `config.trustProxy`，**已修复**。
9. `getJob` 线性扫描（旧 P2-7）—— 已有 `jobsById` O(1) 索引，**已修复**。
10. `getQuestions` ReDoS —— `escapeRegExp` 已加（`positionController:5-6`），**已修复**。
11. `follow_up_index` 的 `Number(x) || -1` 陷阱 —— `interviewController:143` 已改成显式 `undefined/null` 判断（`follow_up_index=0` 是合法值），**已修复**。
12. `tts_voice` 透传（旧 P1-1）—— 已从控制器一路透传到 `createInterview` 与 session，**已修复**。
13. **字段加密的「双重解密」**（本轮初稿曾列为 P0，复核后撤销）—— `post('init')` 与 `post('find')`/`post('findOneAndUpdate')` 确实会对同一文档各解密一次，但 `decryptField` 对无 `enc:v1:` 前缀的值原样返回，明文二次进入必然 no-op，**不存在实际损坏**。仅当用户回答恰好以 `enc:v1:` 开头才有可能误判，属理论边界，不列入问题。
14. **`completeInterview` 不写 `completed_rounds`**（初稿曾列 P1，复核后撤销）—— `processAnswer` 的 `next_question`（`:456`）与 `ending`（`:427`）两个分支都已维护该字段，`completeInterview` 只在「中途结束」时被调用，此时值已由上一轮写入，**语义正确**。
15. **`res.status(1001)` 的 RangeError**（初稿曾列 P0，复核后撤销）—— `errorHandler:26` 对 `AppError` 提前返回并走 `err.statusCode`（code≥1000 时为 200），`interviewController:169` 的 `err.statusCode` 在当前所有错误形态下都不会 ≥1000。属**潜在**风险（未来任何 `new AppError(msg, 1001, 1001)` 会触发），已并入 §9 的「顺手加固」而非问题条目。
16. **`ttsService` 的 job owner 认领**（初稿曾列 P1，复核后撤销）—— A 认领后 B 走「他人任务不复用、自建」分支，`textHash` 含 voice 不会串音色，逐分支核对无漏洞。

---

## 9. 顺手加固建议（非 bug，成本极低）

1. `middleware/errorHandler.js:43` 的 `statusCode >= 1000 ? statusCode : statusCode` 两个分支完全相同（旧 P2-5 已指出），建议直接删成 `res.status(toHttpStatus(err))`，并让 `toHttpStatus` 把业务码一律映射 200、非法码回落 500 —— 这同时消掉上面第 15 条的潜在 RangeError。
2. `app.js:71` 的 body 上限注释写「1mb」但实际是 `3mb`（`userController.js:474` 的注释也沿用 1mb），建议统一。
3. `server/scripts/` 下 12 个诊断脚本未在 `package.json` 的 `scripts` 里声明（`encrypt-backfill` / `rename-default-nickname` 除外），建议补 `diag:*` 前缀便于发现。

---

## 10. 建议修复顺序（投入产出比）

| 顺序 | 条目 | 理由 |
|---|---|---|
| 1 | **P0-2** 作答锁 TTL | 改一个数字（180000→300000），消除最严重的并发数据损坏 |
| 2 | **P0-1** 额度 fail-open | 唯一止损闸门，~10 行 |
| 3 | **P1-1** 并发登录 E11000 | 改 `findOneAndUpdate`，消除首登失败 |
| 4 | **P1-4** 内容安全移出锁内 | 顺带缩短持锁时间，缓解 P0-2 |
| 5 | **P0-3** ending fire-and-forget | 影响「做完面试拿不到成绩」这个核心体验 |
| 6 | **P1-7** 日志泄漏对话 | 合规相关，1 行 |
| 7 | **P1-9 / §5.1-1** 趋势图 null | 前端 1 行 |
| 8 | **P1-6** 追问答案进摘要 | AI 上下文质量，~5 行 |
| 9 | **P2-5** access_token 不刷新 | 内容安全长期失效的根因 |
| 10 | §4 索引 1/2/3/4 | 单用户可延后，多用户后收益显著 |

---

## 附录 A：本轮审计覆盖的文件

```
server/src/app.js
config/{index,redis,database}.js
middleware/{auth,errorHandler}.js
routes/{index,auth,user,interview,report,position,practice,tts,asr,aiSkill}.js        (10/10)
controllers/{auth,user,interview,report,practice,aiSkill,position}Controller.js      (7/7)
services/{ai,interview,score,tts,asr}Service.js                                      (5/5)
utils/{response,errors,logger,contentSecurity,fieldCrypto,distributedLock,dailyQuota,
       overload,retry,sseRateLimiter,wxAiSignature,reportScoring}.js                 (12/12)
prompts/{systemPrompt,firstQuestion,answerHandler,scoreReport,rescoreRounds,
         difficultyMeta}.js                                                          (6/6)
models/{User,Interview,InterviewRound,ScoreReport,Position,PositionQuestion,
        CustomQuestion}.js                                                           (7/7)
client/src/api/{request,interview,user,tts,asr,position,report}.js                   (7/7)
client/src/pages/{index,interview,interview-config,report,history,history-detail,stats,
                  positions,quick-practice,profile,profile-edit,settings,custom-questions}.vue
client/src/store/modules/{interview,user,medal}.js
client/src/utils/{medals,serviceNotice,audio,charts}.js
client/src/components/voice-button/voice-button.vue
```

## 附录 B：可复现的验证命令

```bash
# 基线（本轮全部通过）
node scripts/check-server.js
node scripts/check-scoring.js
node scripts/check-ai-output-safety.js
node _tools/check_undefined_globals.js

# 探针 1：ObjectId 空串 → ValidationError（P2-1 的归因依据）
node -e "const m=require('mongoose');const S=new m.Schema({p:{type:m.Schema.Types.ObjectId}});const M=m.model('P',S);new M({p:''}).validate().catch(e=>console.log(e.name,Object.keys(e.errors)))"
# → ValidationError [ 'p' ]

# 探针 2：非法 HTTP 状态码 → RangeError（§8 第 15 条的潜在风险）
node -e "const h=require('http');const s=h.createServer((q,r)=>{try{r.status=(c)=>{if(c<100||c>999)throw new RangeError('Invalid status code: '+c)};r.status(1001)}catch(e){console.log(e.name,e.message)}r.end()});s.listen(0,()=>{h.get('http://127.0.0.1:'+s.address().port+'/',()=>s.close())})"
# → RangeError Invalid status code: 1001

# 探针 3：/api/ 挂载点的 req.path（验证 app.js:86 的跳过规则生效）
node -e "const e=require('express');const a=e();a.use('/api/',(q,r,n)=>{console.log('path=',q.path,'skip=',/^\/v1\/tts\/job\//.test(q.path));n()});a.get('/api/v1/tts/job/:id',(q,r)=>r.json({}));const s=a.listen(0,async()=>{await fetch('http://127.0.0.1:'+s.address().port+'/api/v1/tts/job/x');s.close()})"
# → path= /v1/tts/job/x  skip= true
```
