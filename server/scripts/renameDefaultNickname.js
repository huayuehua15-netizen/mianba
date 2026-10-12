/**
 * 存量默认昵称更名脚本（一次性，幂等，可重复执行）
 * ============================================================================
 * 背景：小程序正式名定为「我的面试小屋」（原名含「面霸」，官方要求更换）。
 *   代码里的默认昵称已改为「面试练习者」，但**存量用户库里存的仍是旧值**
 *   「面霸用户」—— 只改代码不动数据的话，老账号进「我的」页/首页看到的还是旧名，
 *   而这个名字带已弃用的产品代号。
 *
 * 本脚本把**仅等于旧默认值**的昵称改为新默认值。
 *
 * ⚠️ 为什么只改"恰好等于旧默认值"的：
 *   昵称是用户可编辑字段（profile-edit 页可改）。如果用户自己起过名字，
 *   哪怕只是恰好也含「面霸」二字（比如"面霸小王子"），**那是用户的内容，不能动**。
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

const OLD_DEFAULT = '面霸用户'
const NEW_DEFAULT = '面试练习者'
const DRY_RUN = process.argv.includes('--dry-run')

const run = async () => {
  await mongoose.connect(config.mongodbUri)
  const User = mongoose.model('User')

  // 只匹配"恰好等于旧默认值"的，保护用户自定义昵称
  const filter = { nickname: OLD_DEFAULT }
  const targets = await User.find(filter).select('_id openid').lean()

  console.log(`[rename-nickname] 旧默认值「${OLD_DEFAULT}」→「${NEW_DEFAULT}」`)
  console.log(`[rename-nickname] 待处理 ${targets.length} 个用户${DRY_RUN ? '（dry-run，不写入）' : ''}`)

  if (targets.length === 0) {
    console.log('[rename-nickname] 无需处理，退出')
    await mongoose.disconnect()
    return
  }

  if (DRY_RUN) {
    for (const u of targets) console.log(`  · ${u._id}  openid=${String(u.openid).slice(0, 10)}…`)
    console.log('[rename-nickname] dry-run 结束，未写入任何数据')
    await mongoose.disconnect()
    return
  }

  /* 绕过 doc.save() 直接 updateMany：避免触发 updated_at 等副作用，
     也避免逐个文档跑校验（这个改动不涉及加密字段）。
     ⚠️ 过滤条件里再写一次 nickname: OLD_DEFAULT ——
        防止"查询与更新之间用户自己改了名"被覆盖（条件更新是原子的）。 */
  const res = await User.updateMany(filter, { $set: { nickname: NEW_DEFAULT } })
  console.log(`[rename-nickname] 完成：matched=${res.matchedCount} modified=${res.modifiedCount}`)

  // 复核
  const left = await User.countDocuments({ nickname: OLD_DEFAULT })
  console.log(`[rename-nickname] 复核：仍为旧默认值的用户数 = ${left}（期望 0）`)

  await mongoose.disconnect()
}

run().catch((e) => {
  console.error('[rename-nickname] 失败:', e.message)
  process.exit(1)
})
