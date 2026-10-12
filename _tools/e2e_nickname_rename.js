/**
 * 验证「存量默认昵称更名」脚本的正确性（内存库，不碰生产）
 * ============================================================================
 * 重点验证**边界安全**：只改"恰好等于旧默认值"的昵称，
 * 绝不能误伤用户自己起的名字（哪怕也含旧代号）。
 *
 * 默认昵称演进：面霸用户 → 面试练习者 → 同学（当前）
 * 所以脚本必须能把**两个历史默认值**都换掉（否则更早的环境永远改不完）。
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))
const { execFileSync } = require('child_process')

let fail = 0
const ok = (c, m, d = '') => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}${!c && d ? '  → ' + d : ''}`) }

const NEW_DEFAULT = '同学'
const LEGACY = ['面霸用户', '面试练习者']

;(async () => {
  const mongod = await MongoMemoryServer.create()
  const uri = mongod.getUri()
  process.env.MONGODB_URI = uri
  process.env.JWT_SECRET = 'e2e_test_secret_that_is_long_enough_1234'

  const mongoose = require(path.join(SERVER, 'node_modules', 'mongoose'))
  await mongoose.connect(uri)
  const User = require(path.join(SERVER, 'src', 'models', 'User'))

  /* 造五类用户，覆盖所有边界：
     - 两个历史默认值（都该改）
     - 两个用户自定义（都不该改，其中一个刻意含旧代号，验证"含关键字但非默认值"也不动）
     - 一个已是当前默认值（跳过）
     ⚠️ 下面这些昵称**全是我为测试编的夹具**，只存在于内存库，不进生产。
        "面霸小王子"这个反例刻意做成"含旧代号但属于用户自定义"，
        用来证明迁移脚本按**完全相等**匹配、不是按关键字模糊匹配。 */
  await User.create([
    { openid: 'u_legacy1', nickname: '面霸用户' },      // ← 该改（第一代默认值）
    { openid: 'u_custom1', nickname: '面霸小王子' },    // ← 不该改（编造的反例：含旧代号但非默认值）
    { openid: 'u_custom2', nickname: '我自己起的名字' }, // ← 不该改（编造的用户自定义）
    { openid: 'u_new', nickname: NEW_DEFAULT }          // ← 不该改：已是当前默认值
  ])
  /* 第二代默认值单独用 updateMany 造：直接 create 时若传了 nickname 就按传的存，
     这里为了明确表达"库里存的是历史值"用 updateOne 写死。 */
  await User.create({ openid: 'u_legacy2', nickname: '占位' })
  await User.updateOne({ openid: 'u_legacy2' }, { $set: { nickname: '面试练习者' } })

  console.log('\n════ 造 5 个用户 ════')
  const before = await User.find({}).select('openid nickname').sort({ openid: 1 }).lean()
  before.forEach((u) => console.log(`  ${u.openid.padEnd(12)} ${u.nickname}`))

  const runScript = (args = []) => execFileSync(
    process.execPath,
    [path.join(SERVER, 'scripts', 'renameDefaultNickname.js'), ...args],
    { cwd: SERVER, encoding: 'utf8', env: { ...process.env, MONGODB_URI: uri } }
  )

  console.log('\n════ ① dry-run（不应写入）════')
  {
    const out = runScript(['--dry-run'])
    console.log(out.split('\n').filter(Boolean).map((l) => '    ' + l).join('\n'))
    const stillLegacy = await User.countDocuments({ nickname: { $in: LEGACY } })
    ok(stillLegacy === 2, `dry-run 未写入（仍为历史默认值的 = ${stillLegacy}，期望 2）`)
  }

  console.log('\n════ ② 实际执行 ════')
  {
    const out = runScript()
    console.log(out.split('\n').filter(Boolean).map((l) => '    ' + l).join('\n'))
  }

  console.log('\n════ ③ 结果核对 ════')
  const after = await User.find({}).select('openid nickname').sort({ openid: 1 }).lean()
  after.forEach((u) => console.log(`  ${u.openid.padEnd(12)} ${u.nickname}`))
  const by = Object.fromEntries(after.map((u) => [u.openid, u.nickname]))

  ok(by.u_legacy1 === NEW_DEFAULT, `★ 第一代默认值「面霸用户」已改（实际「${by.u_legacy1}」）`)
  ok(by.u_legacy2 === NEW_DEFAULT, `★ 第二代默认值「面试练习者」也已改（实际「${by.u_legacy2}」）`)
  ok(by.u_custom1 === '面霸小王子', `★ 用户自定义「面霸小王子」**未被误伤**（实际「${by.u_custom1}」）`)
  ok(by.u_custom2 === '我自己起的名字', `★ 用户自定义「我自己起的名字」未被动（实际「${by.u_custom2}」）`)
  ok(by.u_new === NEW_DEFAULT, '已是当前默认值的不受影响')

  console.log('\n════ ④ 幂等：再跑一次 ════')
  {
    const out = runScript()
    ok(out.includes('无需处理'), '★ 第二次执行识别出"无需处理"（幂等）')
    const c = await User.countDocuments({ nickname: { $in: LEGACY } })
    ok(c === 0, '仍为历史默认值的用户数 = 0')
  }

  console.log('\n════ ⑤ 模型默认值确认（新建用户应为「同学」）════')
  {
    const fresh = await User.create({ openid: 'u_fresh' })
    ok(fresh.nickname === NEW_DEFAULT, `★ 新建用户默认昵称 = 「${fresh.nickname}」`)
  }

  console.log(`\n[e2e-nickname-rename] ${fail === 0 ? 'PASS' : 'FAIL'} | 失败 ${fail} 项\n`)
  await mongoose.disconnect()
  await mongod.stop()
  process.exit(fail === 0 ? 0 : 1)
})().catch((e) => { console.error('异常:', e.stack || e.message); process.exit(1) })
