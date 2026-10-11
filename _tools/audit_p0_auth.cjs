/**
 * P0-1 复核探针：验证「req.userId === undefined」会不会导致全表操作
 *
 * 这是后端审计最严重的结论（fail-open -> 可能删除所有用户数据），
 * 必须自己复现，不能只采信报告。
 *
 * 待验证点：
 *   1) 载荷里没有 userId 的 token，能否通过 authMiddleware
 *   2) Mongoose 是否把 { user_id: undefined } 剥成 {}（-> 匹配全部文档）
 *   3) 哪些删除接口受影响
 *
 * 只用 mongoose 的查询构造能力（Query.getFilter），不连数据库、不执行写操作。
 *
 * 用法：cd server && node ../_tools/audit_p0_auth.cjs
 */
process.env.NODE_ENV = 'development'

const path = require('node:path')
const SERVER = path.join(__dirname, '..', 'server')
const fromServer = (m) => require(path.join(SERVER, m))

const mongoose = fromServer('node_modules/mongoose')
const jwt = fromServer('node_modules/jsonwebtoken')
const config = fromServer('src/config')

const line = (s) => console.log(s)

line('')
line('======== P0-1 复核：auth fail-open + 空过滤器 ========')
line('')

/* ---------- 1) token 载荷缺 userId ---------- */
line('【1】构造「有 openid、无 userId」的合法签名 token')

const variants = [
  ['A: 带 tv', { openid: 'o_attacker', tv: 0 }],
  ['B: 不带 tv', { openid: 'o_attacker' }],
]

for (const [label, payload] of variants) {
  const token = jwt.sign(payload, config.jwt.secret, { expiresIn: '1h' })
  const decoded = jwt.verify(token, config.jwt.secret)
  line(`   ${label}`)
  line(`     载荷           : ${JSON.stringify({ openid: decoded.openid, userId: decoded.userId, tv: decoded.tv })}`)
  line(`     decoded.userId : ${String(decoded.userId)}  <- undefined 即漏洞前提`)
  line(`     auth.js:40     : req.userId = decoded.userId   （无任何校验）`)
  if (typeof decoded.tv === 'number') {
    line(`     auth.js:46     : tv 是 number -> 会查库；用户不存在时返回 401（这条被兜住）`)
  } else {
    line(`     auth.js:46     : tv 非 number -> 整段 DB 校验被跳过`)
    line(`     auth.js:64     : 直接 next()，req.userId = ${String(decoded.userId)}  [WARN] 完全无校验`)
  }
  line('')
}

/* ---------- 2) Mongoose 剥不剥 undefined ---------- */
line('【2】Mongoose 查询过滤器：{ user_id: undefined } 变成什么？')

const realId = new mongoose.Types.ObjectId()
const models = {
  Interview: fromServer('src/models/Interview'),
  ScoreReport: fromServer('src/models/ScoreReport'),
  InterviewRound: fromServer('src/models/InterviewRound'),
  User: fromServer('src/models/User'),
}

let strippedCount = 0
for (const [name, Model] of Object.entries(models)) {
  const emptyFilter = Model.find({ user_id: undefined }).getFilter()
  const realFilter = Model.find({ user_id: realId }).getFilter()
  const isEmpty = JSON.stringify(emptyFilter) === '{}'
  if (isEmpty) strippedCount++
  line(`   ${name}`)
  line(`     { user_id: undefined } -> ${JSON.stringify(emptyFilter)}${isEmpty ? '   [WARN] 空过滤器 = 匹配全部文档' : '   [OK] 保留'}`)
  line(`     { user_id: <真实id> }  -> ${JSON.stringify(realFilter)}`)
}

line('')
line(`   mongoose strictQuery = ${mongoose.get('strictQuery')}  （true 会剥掉未定义路径，这正是 {} 的成因）`)
line('')

/* ---------- 3) 受影响的写路径 ---------- */
line('【3】后果链：req.userId = undefined 时各删除接口的实际过滤器')

const CustomQuestion = fromServer('src/models/CustomQuestion')
const paths = [
  ['DELETE /user/data', 'Interview.deleteMany', () => models.Interview.deleteMany({ user_id: undefined }).getFilter()],
  ['DELETE /user/data', 'ScoreReport.deleteMany', () => models.ScoreReport.deleteMany({ user_id: undefined }).getFilter()],
  ['DELETE /user/data', 'CustomQuestion.deleteMany', () => CustomQuestion.deleteMany({ user_id: undefined }).getFilter()],
  ['DELETE /user/account', 'User.findByIdAndDelete', () => models.User.findByIdAndDelete(undefined).getFilter()],
]

for (const [route, expr, fn] of paths) {
  const f = fn()
  const bad = JSON.stringify(f) === '{}'
  line(`   ${route.padEnd(22)} ${expr.padEnd(26)} -> ${JSON.stringify(f)} ${bad ? '[WARN] 全表' : '[OK]'}`)
}

line('')
line('======== 结论 ========')
if (strippedCount > 0) {
  line(`  [WARN] 复现成功：user_id: undefined 被剥成 {}，会匹配全部用户的文档（${strippedCount} 个模型）。`)
  line('  前置条件：拿到一个「载荷里没有 userId」的合法签名 token。')
  line('  -> 修复点：auth.js 在 next() 之前必须断言 decoded.userId 存在。')
} else {
  line('  [OK] 未复现：Mongoose 未剥掉该字段。')
}
line('')
