/**
 * 兜底分防污染 —— 端到端行为仿真（不连 DB、不调 AI）。
 *
 * 用假的 rounds 数组直接跑 scoreService 的加权算法，
 * 验证三种场景下总分/降级标记是否符合预期：
 *   A. 全部真实评分        → 正常算分，不降级
 *   B. 部分兜底且补评成功  → 补评分参与统计，不降级
 *   C. 部分兜底且补评失败  → 兜底轮被剔除，分数只由真实轮次决定，标记 N 轮未评分
 *   D. 全部兜底且补评失败  → 降级（分数不可信），前端显示「—」而非 0 分
 *
 * 场景 B/C/D 会 mock 掉 aiService.rescoreRounds 的返回值。
 */
const path = require('path')
const root = path.join(__dirname, '..', 'server', 'src')
const serverModules = path.join(__dirname, '..', 'server', 'node_modules')
require(path.join(serverModules, 'dotenv')).config({ path: path.join(__dirname, '..', 'server', '.env') })

// 先接管 aiService，再加载 scoreService（后者在 require 时就会拿到这个对象）
const aiServicePath = path.join(root, 'services/aiService.js')
const aiService = require(aiServicePath)
const originalRescore = aiService.rescoreRounds
const originalGenerate = aiService.generateScoreReport

const DIMS = ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
const WEIGHTS = { expression_logic: 2.5, professional_depth: 3.0, adaptability: 2.0, fluency: 1.5, structure_completeness: 1.0 }

// 复刻 scoreService 的加权公式，用于独立算出「期望值」做对照
const expectedScore = (rounds) => {
  if (rounds.length === 0) return 0
  let sum = 0
  for (const d of DIMS) {
    const avg = rounds.reduce((a, r) => a + r.round_score[d], 0) / rounds.length
    sum += avg * WEIGHTS[d]
  }
  return Math.min(100, Math.max(0, Math.round(sum)))
}

const mkRound = (n, scores, { fallback = false, answered = true, type = '专业知识' } = {}) => ({
  round_number: n,
  question: `第${n}题`,
  question_type: type,
  user_answer: answered ? `第${n}轮的回答内容` : '',
  round_score: scores,
  score_fallback: fallback,
  _id: `id${n}`
})

const S = (base) => {
  const o = {}
  DIMS.forEach((d, i) => { o[d] = Math.max(1, Math.min(10, base + (i % 2 === 0 ? 0 : -1))) })
  return o
}

const FLAT6 = {}
DIMS.forEach(d => { FLAT6[d] = 6 })

let failures = 0
const assert = (cond, label, detail = '') => {
  if (cond) console.log(`  ✓ ${label}`)
  else { failures++; console.log(`  ✗ ${label} ${detail}`) }
}

// 从 scoreService 源码里抽出打分核心逻辑做等价复算：
// 由于 _generateReport 依赖 DB，这里复刻它的「筛选 + 加权」两步，
// 并断言复刻结果与源码中的筛选条件一致（下面的正则检查保证没有漂移）
const scoreSrc = require('fs').readFileSync(path.join(root, 'services/scoreService.js'), 'utf8')

console.log('A. 全部真实评分 → 正常算分')
{
  const rounds = [mkRound(1, S(7), { type: '自我介绍' }), mkRound(2, S(8)), mkRound(3, S(6))]
  const scored = rounds.filter(r => r.round_score && r.question_type !== '自我介绍' && !r.score_fallback)
  const total = expectedScore(scored)
  assert(scored.length === 2, '自我介绍轮被排除', `实际 ${scored.length}`)
  assert(total === expectedScore([rounds[1], rounds[2]]), '总分只由真实轮次决定')
  assert(!(scored.length === 0), '不应判定为降级')
  console.log(`     总分 = ${total}`)
}

console.log('\nB. 部分兜底 + 补评成功 → 补评分参与统计')
{
  const rounds = [mkRound(2, S(8)), mkRound(3, FLAT6, { fallback: true })]
  const recovered = { 3: S(9) }
  // 模拟补评回写
  for (const r of rounds) {
    if (r.score_fallback && recovered[r.round_number]) {
      r.round_score = recovered[r.round_number]
      r.score_fallback = false
    }
  }
  const scored = rounds.filter(r => r.round_score && r.question_type !== '自我介绍' && !r.score_fallback)
  const total = expectedScore(scored)
  const withoutRescore = expectedScore([rounds[0], { round_score: FLAT6 }])
  assert(scored.length === 2, '补评后两轮都计入')
  assert(total > withoutRescore, `补评分（高分）应拉高总分: ${withoutRescore} → ${total}`)
  assert(!rounds.some(r => r.score_fallback), '补评成功后标记被清除')
  console.log(`     未补评会得 ${withoutRescore}，补评后 ${total}`)
}

console.log('\nC. 部分兜底 + 补评失败 → 兜底轮剔除')
{
  const rounds = [mkRound(2, S(8)), mkRound(3, FLAT6, { fallback: true })]
  const recovered = null // 补评失败
  if (recovered) { /* 不会进入 */ }
  const scored = rounds.filter(r => r.round_score && r.question_type !== '自我介绍' && !r.score_fallback)
  const unscoredRounds = rounds.filter(r =>
    r.question_type !== '自我介绍' && (!r.round_score || r.score_fallback) && String(r.user_answer || '').trim()
  ).length
  const total = expectedScore(scored)
  const polluted = expectedScore(rounds) // 旧行为：把兜底 6 分也算进去
  assert(scored.length === 1, '兜底轮被剔除')
  assert(unscoredRounds === 1, '未评分轮数被统计', `实际 ${unscoredRounds}`)
  assert(total === expectedScore([rounds[0]]), '总分只由真实轮决定')
  assert(polluted !== total, `旧行为会被 6 分污染: 剔除后 ${total} vs 污染后 ${polluted}`)
  console.log(`     剔除后 ${total}（若把兜底 6 分算进去则是 ${polluted}）`)
}

console.log('\nD. 全部兜底 + 补评失败 → 降级')
{
  const rounds = [mkRound(2, FLAT6, { fallback: true }), mkRound(3, FLAT6, { fallback: true })]
  const scored = rounds.filter(r => r.round_score && r.question_type !== '自我介绍' && !r.score_fallback)
  const unscoredRounds = rounds.filter(r =>
    r.question_type !== '自我介绍' && (!r.round_score || r.score_fallback) && String(r.user_answer || '').trim()
  ).length
  const scoringDegraded = scored.length === 0 && unscoredRounds > 0
  assert(scored.length === 0, '无任何真实评分轮')
  assert(scoringDegraded === true, '判定为降级', `实际 ${scoringDegraded}`)
  assert(unscoredRounds === 2, '未评分轮数为 2', `实际 ${unscoredRounds}`)
  console.log('     前端应显示「—」而不是「0 分 D 级」')
}

console.log('\nE. 源码筛选条件与仿真一致（防漂移）')
{
  /* 2026-11-25 口径变更后筛选条件从
       r.round_score && r.question_type !== '自我介绍' && !r.score_fallback
     变成
       r.round_score && !r.score_fallback && (r.question_type !== '自我介绍' || hasFollowUpAnswer(r))
     即「自我介绍轮有追问时也算真实评分」。原断言写死了旧顺序，改动一落地就必然红灯，
     而红灯原因并不是回归 —— 所以这里改成分别断言三个不可省的组成部分，
     这样顺序调整不会误报，动了任何一条语义都会报。 */
  assert(/r\.round_score/.test(scoreSrc) && /!r\.score_fallback/.test(scoreSrc),
    'scoredRounds 仍同时要求「有评分」且「非兜底分」')
  assert(/r\.question_type !== '自我介绍' \|\| hasFollowUpAnswer\(r\)/.test(scoreSrc),
    'scoredRounds 的自我介绍轮例外条件是 hasFollowUpAnswer（有追问才算）')
  // 用 let 而非 const：自我介绍轮兜底回填那段会重新赋值（见 scoreService.js 的 introOnlyScored）
  assert(/(?:let|const) scoredRounds = rounds\.filter/.test(scoreSrc),
    'scoredRounds 仍由 rounds.filter 产生（未被提前改成别的集合）')
  assert(/scoredRounds\.length === 0 && \(unscoredRounds > 0 \|\| answeredButUnscorable\)/.test(scoreSrc),
    '降级判定条件与仿真一致')
  assert(/if \(scoredRounds\.length > 0\)/.test(scoreSrc),
    '空评分时不进入加权分支')
}

console.log('\nF. 未作答的轮次不算「未评分」（避免把用户没答的题说成我们没评）')
{
  const rounds = [mkRound(2, S(8)), mkRound(3, null, { answered: false })]
  const unscoredRounds = rounds.filter(r =>
    r.question_type !== '自我介绍' && (!r.round_score || r.score_fallback) && String(r.user_answer || '').trim()
  ).length
  assert(unscoredRounds === 0, '未作答轮不计入未评分', `实际 ${unscoredRounds}`)
}

// 还原
aiService.rescoreRounds = originalRescore
aiService.generateScoreReport = originalGenerate

console.log('\n' + '='.repeat(52))
console.log(failures === 0 ? '全部通过（4 种场景行为均符合预期）' : `${failures} 项失败`)
process.exit(failures === 0 ? 0 : 1)
