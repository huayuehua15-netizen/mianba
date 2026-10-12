/**
 * 存量默认昵称更名脚本（一次性，幂等，可重复执行）
 * ============================================================================
 * 背景：默认昵称演进过两次 ——
 *   面霸用户 →（去「面霸」代号）→ 面试练习者 →（最终定名）→ 同学
 *   代码里的默认值已改，但**存量用户库里存的仍是旧值**：
 *   默认值只在"创建用户那一刻"写入，改代码不会回填已存在的数据。
 *   只改代码不动数据的话，老账号进首页/我的页看到的还是旧名。
 *
 * 本脚本把**恰好等于任一旧默认值**的昵称改为当前默认值「同学」。
 *
 * ⚠️ 为什么只改"恰好等于旧默认值"的：
 *   昵称是用户可编辑字段（profile-edit 页可改）。如果用户自己起过名字，
 *   哪怕只是恰好含旧代号（比如「面霸小王子」），**那是用户的内容，不能动**。
 *   只替换"从未改过名、仍是系统默认值"的那批，是唯一安全的边界。
 *
 * 幂等：已经是新默认值的会被跳过，重复执行无副作用。
 *
 * 用法：npm run rename-default-nickname   （或 node scripts/renameDefaultNickname.js）
 *      加 --dry-run 只统计不写入。
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const mongoose = require('mongoose')
const config = require('../src/config')
require('../src/models/User')

/* 历史默认值清单（按时间顺序）。新增默认值时**追加**，不要删旧的 ——
   否则更早的历史数据会漏掉（比如这次若不保留「面霸用户」，
   上一轮没跑过脚本的环境就永远改不掉）。 */
const LEGACY_DEFAULTS = ['面霸用户', '面试练习者']
const NEW_DEFAULT = '同学'
const DRY_RUN = process.argv.includes('--dry-run')

const run = async () => {
  await mongoose.connect(config.mongodbUri)
  const User = mongoose.model('User')

  // 只匹配"恰好等于任一旧默认值"的，保护用户自定义昵称
  const filter = { nickname: { $in: LEGACY_DEFAULTS } }
  const targets = await User.find(filter).select('_id openid nickname').lean()

  console.log(`[rename-nickname] 旧默认值 ${JSON.stringify(LEGACY_DEFAULTS)} →「${NEW_DEFAULT}」`)
  console.log(`[rename-nickname] 待处理 ${targets.length} 个用户${DRY_RUN ? '（dry-run，不写入）' : ''}`)

  if (targets.length === 0) {
    console.log('[rename-nickname] 无需处理，退出')
    await mongoose.disconnect()
    return
  }

  if (DRY_RUN) {
    const byOld = {}
    targets.forEach((u) => { byOld[u.nickname] = (byOld[u.nickname] || 0) + 1 })
    Object.entries(byOld).forEach(([k, v]) => console.log(`  · 「${k}」× ${v}`))
    console.log('[rename-nickname] dry-run 结束，未写入任何数据')
    await mongoose.disconnect()
    return
  }

  /* 绕过 doc.save() 直接 updateMany：避免触发 updated_at 等副作用，
     也避免逐个文档跑校验（这个改动不涉及加密字段）。
     ⚠️ 过滤条件里再写一次旧值集合 ——
        防止"查询与更新之间用户自己改了名"被覆盖（条件更新是原子的）。 */
  const res = await User.updateMany(filter, { $set: { nickname: NEW_DEFAULT } })
  console.log(`[rename-nickname] 完成：matched=${res.matchedCount} modified=${res.modifiedCount}`)

  // 复核
  const left = await User.countDocuments({ nickname: { $in: LEGACY_DEFAULTS } })
  console.log(`[rename-nickname] 复核：仍为旧默认值的用户数 = ${left}（期望 0）`)

  await mongoose.disconnect()
}

run().catch((e) => {
  console.error('[rename-nickname] 失败:', e.message)
  process.exit(1)
})
