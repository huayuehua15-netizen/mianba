/**
 * 存量数据加密回填脚本
 *
 * 背景：字段级加密上线前入库的数据是明文（读取时 decryptField 对无前缀值透传兼容，
 * 业务无感）。本脚本一次性把存量明文转密；已加密的文档自动跳过，可重复执行（幂等）。
 *
 * 用法：npm run encrypt-backfill   （或 node scripts/encryptBackfill.js）
 *
 * 实现：绕过 mongoose 中间件直读原生集合（拿到的是密文原样），
 * 按 schema.__fieldEncryptionSpecs 规格收集需加密的点路径，逐文档 $set 回写。
 * 不走 doc.save()，避免触发 updated_at / 时间戳等副作用。
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const mongoose = require('mongoose')
const config = require('../src/config')
const { collectEncryptedFields } = require('../src/utils/fieldCrypto')

// require 即注册模型与加密插件（规格挂在 schema.__fieldEncryptionSpecs）
require('../src/models/InterviewRound')
require('../src/models/ScoreReport')
require('../src/models/CustomQuestion')
require('../src/models/User')

const MODEL_NAMES = ['InterviewRound', 'ScoreReport', 'CustomQuestion', 'User']

if (!process.env.DATA_ENCRYPTION_KEY) {
  console.error('[encrypt-backfill] DATA_ENCRYPTION_KEY 未配置，拒绝执行（避免用兜底密钥加密生产数据后无法用正式密钥解密）')
  process.exit(1)
}

const run = async () => {
  await mongoose.connect(config.mongodbUri)
  let totalChanged = 0

  for (const name of MODEL_NAMES) {
    const Model = mongoose.model(name)
    const specs = Model.schema.__fieldEncryptionSpecs || []
    if (specs.length === 0) continue

    const docs = await Model.collection.find({}).toArray()
    let changed = 0
    for (const doc of docs) {
      const updates = collectEncryptedFields(doc, specs)
      if (Object.keys(updates).length === 0) continue
      await Model.collection.updateOne({ _id: doc._id }, { $set: updates })
      changed += 1
    }
    console.log(`[encrypt-backfill] ${name}: 扫描 ${docs.length} 条，加密 ${changed} 条`)
    totalChanged += changed
  }

  await mongoose.disconnect()
  console.log(`[encrypt-backfill] 完成，共加密 ${totalChanged} 条文档`)
}

run().catch((e) => {
  console.error(`[encrypt-backfill] 失败: ${e.message}`)
  process.exit(1)
})
