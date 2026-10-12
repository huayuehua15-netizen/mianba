/**
 * 验证「存量默认昵称更名」脚本的正确性（内存库，不碰生产）
 * ============================================================================
 * 重点验证**边界安全**：只改"恰好等于旧默认值"的昵称，
 * 绝不能误伤用户自己起的名字（哪怕也含「面霸」二字）。
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))
const { execFileSync } = require('child_process')

let fail = 0
const ok = (c, m, d = '') => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}${!c && d ? '  → ' + d : ''}`) }

;(async () => {
  const mongod = await MongoMemoryServer.create()
  const uri = mongod.getUri()
  process.env.MONGODB_URI = uri
  process.env.JWT_SECRET = 'e2e_test_secret_that_is_long_enough_1234'

  const mongoose = require(path.join(SERVER, 'node_modules', 'mongoose'))
  await mongoose.connect(uri)
  const User = require(path.join(SERVER, 'src', 'models', 'User'))

  // 造四类用户，覆盖所有边界
  await User.create([
    { openid: 'u_default', nickname: '面霸用户' },        // ← 该改：旧默认值
    { openid: 'u_custom1', nickname: '面霸小王子' },      // ← 不该改：用户自定义（含面霸）
    { openid: 'u_custom2', nickname: '小明' },            // ← 不该改：用户自定义
    { openid: 'u_new', nickname: '面试练习者' }           // ← 不该改：已是新默认值
  ])
  console.log('\n════ 造 4 个用户 ════')
  const before = await User.find({}).select('openid nickname').lean()
  before.forEach((u) => console.log(`  ${u.openid.padEnd(12)} ${u.nickname}`))

  console.log('\n════ ① dry-run（不应写入）════')
  {
    const out = execFileSync(process.execPath, [path.join(SERVER, 'scripts', 'renameDefaultNickname.js'), '--dry-run'], {
      cwd: SERVER, encoding: 'utf8', env: { ...process.env, MONGODB_URI: uri }
    })
    console.log(out.split('\n').filter(Boolean).map((l) => '    ' + l).join('\n'))
    const stillOld = await User.countDocuments({ nickname: '面霸用户' })
    ok(stillOld === 1, `dry-run 未写入（仍为旧值的 = ${stillOld}，期望 1）`)
  }

  console.log('\n════ ② 实际执行 ════')
  {
    const out = execFileSync(process.execPath, [path.join(SERVER, 'scripts', 'renameDefaultNickname.js')], {
      cwd: SERVER, encoding: 'utf8', env: { ...process.env, MONGODB_URI: uri }
    })
    console.log(out.split('\n').filter(Boolean).map((l) => '    ' + l).join('\n'))
  }

  console.log('\n════ ③ 结果核对 ════')
  const after = await User.find({}).select('openid nickname').sort({ openid: 1 }).lean()
  after.forEach((u) => console.log(`  ${u.openid.padEnd(12)} ${u.nickname}`))

  const byOpenid = Object.fromEntries(after.map((u) => [u.openid, u.nickname]))
  ok(byOpenid.u_default === '面试练习者', `★ 旧默认值已改（实际「${byOpenid.u_default}」）`)
  ok(byOpenid.u_custom1 === '面霸小王子', `★ 用户自定义「面霸小王子」**未被误伤**（实际「${byOpenid.u_custom1}」）`)
  ok(byOpenid.u_custom2 === '小明', `★ 用户自定义「小明」未被动（实际「${byOpenid.u_custom2}」）`)
  ok(byOpenid.u_new === '面试练习者', `已是新默认值的不受影响`)

  console.log('\n════ ④ 幂等：再跑一次 ════')
  {
    const out = execFileSync(process.execPath, [path.join(SERVER, 'scripts', 'renameDefaultNickname.js')], {
      cwd: SERVER, encoding: 'utf8', env: { ...process.env, MONGODB_URI: uri }
    })
    const noNeed = out.includes('无需处理')
    ok(noNeed, `★ 第二次执行识别出"无需处理"（幂等）`)
    const c = await User.countDocuments({ nickname: '面霸用户' })
    ok(c === 0, '仍为旧值的用户数 = 0')
  }

  console.log(`\n[e2e-nickname-rename] ${fail === 0 ? 'PASS' : 'FAIL'} | 失败 ${fail} 项\n`)
  await mongoose.disconnect()
  await mongod.stop()
  process.exit(fail === 0 ? 0 : 1)
})().catch((e) => { console.error('异常:', e.stack || e.message); process.exit(1) })
