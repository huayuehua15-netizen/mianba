const mongoose = require('mongoose')

const positionSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  /* v31：补 '设计' 与 '职能' 两个分类。
     ⚠️ 这里的 enum 是**硬闸**：runSeed 用 Position.insertMany 批量导入，
     只要有一条数据的 category 不在 enum 内，Mongoose 校验会让**整批导入失败**
     —— 表现是 `npm run seed` 抛错、岗位库与题库都进不去（不是"跳过那一条"）。
     所以新增分类时必须同步改这里，否则扩岗位库的动作会整体回滚。 */
  category: {
    type: String,
    enum: ['技术', '产品', '运营', '市场', '设计', '职能', '专升本专业', '考研专业', '其他'],
    default: '技术'
  },
  description: { type: String },
  interviewer_persona: { type: String },
  key_skills: [{ type: String }],
  question_count: { type: Number, default: 0 },
  is_active: { type: Boolean, default: true },
  sort_order: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
})

positionSchema.index({ category: 1, is_active: 1 })
positionSchema.index({ name: 'text' })

module.exports = mongoose.model('Position', positionSchema)
