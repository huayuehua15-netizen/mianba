/**
 * 校验岗位种子数据 + 题库的完整性与一致性
 * 1. 每个岗位都有专属题库（SPECIFIC 覆盖）
 * 2. 每个岗位最终可用题量 >= 20（通用题 + 专属题）
 * 3. question_type / difficulty 字段取值合法
 */
const positions = require('../server/src/data/seed/positions')
const { SPECIFIC, buildQuestionsForPosition } = require('../server/src/data/seed/positionQuestions')

const VALID_TYPES = ['自我介绍', '项目经历', '专业知识', '情景题', 'HR问题', '反问', '追问', '结束语', '自定义']
const VALID_DIFF = ['easy', 'medium', 'hard']

let problems = []
const stats = []

for (const pos of positions) {
  const questions = buildQuestionsForPosition(pos.name)
  stats.push({ name: pos.name, category: pos.category, count: questions.length })

  if (questions.length === 0) problems.push(`${pos.name}: 无任何题目`)
  if (questions.length < 20) problems.push(`${pos.name}: 题量 ${questions.length} < 20`)

  // 校验字段合法性
  for (const q of questions) {
    if (!VALID_TYPES.includes(q.question_type)) problems.push(`${pos.name}: 非法 question_type "${q.question_type}"`)
    if (!VALID_DIFF.includes(q.difficulty)) problems.push(`${pos.name}: 非法 difficulty "${q.difficulty}"`)
    if (!q.question || !q.question.trim()) problems.push(`${pos.name}: 存在空题目`)
    if (!Array.isArray(q.tags)) problems.push(`${pos.name}: tags 非数组`)
  }
}

// 岗位名重复检查
const names = positions.map(p => p.name)
const dup = names.filter((n, i) => names.indexOf(n) !== i)
if (dup.length) problems.push(`岗位名重复: ${dup.join(', ')}`)

/* 分类合法性 —— 白名单**必须从模型 enum 读**，不能在这里再抄一份。
 *
 * 教训（2026-10-11）：这里原本写死 ['技术','产品','运营','市场','专升本专业','考研专业','其他']，
 * 而 v31 扩岗时给 Position.js 的 enum 补了 '设计'/'职能'（新增 12 个岗位）。
 * 结果 `npm run seed` 正常、线上数据正常、前端分类也正常（它从接口动态取），
 * **只有这个校验脚本变红** —— 一个"假失败"的守卫比没有守卫更坏：
 * 它会训练人忽略红灯，真出问题时没人看。
 * 现在改为以模型的 enum 为唯一事实来源，模型加分类时脚本自动跟随。 */
const VALID_CATS = require('../server/src/models/Position').schema.path('category').enumValues
for (const p of positions) {
  if (!VALID_CATS.includes(p.category)) problems.push(`${p.name}: 非法 category "${p.category}"（模型 enum: ${VALID_CATS.join('/')}）`)
}

console.log('岗位总数:', positions.length)
console.log('题库覆盖岗位:', Object.keys(SPECIFIC).length)
console.log('---')
stats.forEach(s => console.log(`  ${s.name}（${s.category}）: ${s.count} 题`))
console.log('---')

if (problems.length) {
  console.log('发现问题:')
  problems.forEach(p => console.log('  ✗', p))
  process.exit(1)
} else {
  console.log('全部校验通过：题量充足、字段合法、无重复岗位名')
}
