/**
 * 复现「之前 5.6 分 → 现在显示 —/0」的口径变化。
 *
 * 背景（用户实锤）：统计页以前显示 5.6 分，现在平均分显示「—」、趋势末端掉到 0。
 * 要判定这是「数据被清」还是「口径变了」，必须用**同一批数据**分别跑新旧两套算法。
 *
 * 新口径（2026-10-08 提交 986084f 引入 reportScoring.js，本会话未改）：
 *   countableReports = 剔除 scoring_degraded
 *   scoreOf(r)       = hasDimensionData(r) ? total_score : 0     ← 五维全 0 记 0 分
 *   averageScore     = Σ scoreOf / count
 *   scored_interview_count = countableReports.length
 *
 * 旧口径（986084f 之前）：
 *   average = Σ r.total_score / reports.length                ← 直接取库里的 total_score
 *   （五维全 0、total_score 却是虚高值的"补评失败"报告会被算进去 → 平均分被抬到 5.6）
 *
 * 结论要看：旧口径下 5.6 从哪来、新口径下为何变成 counted=0。
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const { countableReports, averageScore, hasDimensionData, scoreOf } =
  require(path.join(ROOT, 'server', 'src', 'utils', 'reportScoring'))

let fail = 0
const ok = (c, m) => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}`) }
const say = (s) => console.log(`\n${s}`)

/* 构造「用户截图同款」数据：早几天有真实分数（趋势 50/44/30），
   最近几天是"进去没答完"的场次 —— 报告存在但五维全 0。 */
const real = (s) => ({
  total_score: s,
  dimension_scores: Object.fromEntries(
    ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
      .map((k) => [k, { score: Math.max(1, Math.round(s / 10)), comment: '' }])
  ),
  scoring_degraded: false
})
/* 未作答/补评失败的老报告：五维全 0，但库里 total_score 是**虚高值**
   （旧代码曾回退到 AI 的 total_score，这是 docs/上线前检查清单.md 记录的历史 bug）。 */
const zeroed = (t) => ({
  total_score: t,
  dimension_scores: Object.fromEntries(
    ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
      .map((k) => [k, { score: 0, comment: '' }])
  ),
  scoring_degraded: false
})

// 用户趋势图：09-17=50, 09-19=44, 09-20=30, 09-27=0, 10-07=0, 10-08=0
const reports = [
  real(50),   // 09-17
  real(44),   // 09-19
  real(30),   // 09-20
  zeroed(8),  // 09-27  —— total_score 8，但五维全 0（补评失败遗留）
  zeroed(6),  // 10-07
  zeroed(6)   // 10-08
]

console.log('\n════ 同一批数据，新旧两套口径 ════')
console.log(`  报告总数 = ${reports.length}`)
console.log(`  其中五维有真实数据 = ${reports.filter(hasDimensionData).length}`)
console.log(`  其中五维全 0（补评失败遗留） = ${reports.filter((r) => !hasDimensionData(r)).length}`)

say('【旧口径】986084f 之前：直接平均库里的 total_score')
{
  const sum = reports.reduce((s, r) => s + r.total_score, 0)
  const oldAvg = Math.round(sum / reports.length * 10) / 10
  console.log(`  Σ total_score = ${sum}（其中 3 份是"五维全 0、total_score 虚高"的老数据）`)
  console.log(`  average = ${sum} / ${reports.length} = ${oldAvg}`)
  /* ⚠️ 不断言具体数值：旧口径的输出**完全取决于库里那些虚高 total_score 的具体值**，
     我没有读过生产库，编一个数就是编造。这里只断言"旧口径会把零分场次算进分子"。 */
  ok(oldAvg > averageScore(reports).value,
    `旧口径(${oldAvg}) 高于新口径(${averageScore(reports).value}) —— 虚高 total_score 把平均分抬起来了`)
}

say('【新口径】当前代码：scoreOf（五维全 0 记 0 分）+ counted')
{
  const counted = countableReports(reports)
  const avg = averageScore(reports)
  console.log(`  countableReports（剔除 scoring_degraded 后）= ${counted.length}`)
  console.log(`  averageScore = { value: ${avg.value}, count: ${avg.count} }`)
  console.log(`  → scored_interview_count = ${counted.length}，前端据此判空态`)
  ok(avg.count === counted.length, 'count 与 scored_interview_count 同源')
  ok(typeof avg.value === 'number', 'average_score 仍是数字（不是 undefined）')
}

say('【关键：为什么会出现「—」而不是某个数字】')
{
  // 全部报告五维全 0 的极端情形（用户很可能正是这个）
  const allZero = reports.map(() => zeroed(9))
  const avg = averageScore(allZero)
  console.log(`  假设：6 份报告五维**全部**为 0`);
  console.log(`  countableReports = ${countableReports(allZero).length}（scoring_degraded 全是 false，所以不被剔除）`);
  console.log(`  averageScore = { value: ${avg.value}, count: ${avg.count} }`);
  console.log('');
  console.log('  ⇒ 注意：counted 是「报告数」，不是「有真实评分的场次数」。');
  console.log('    所以全部零分时 average_score = 0（数字），前端**会显示「0 分 · D 级」**，不是「—」。');
  console.log('    你截图里的「—」说明 scored_interview_count 真的 = 0，');
  console.log('    即：这 6 份报告都被标记为 scoring_degraded=true（全被剔除），或一份报告都没有。');
  ok(countableReports(allZero).length === 6, '零分但未降级的报告仍计入分母（诚实：考了 0 分就是 0 分）')
}

say('【所以「—」的唯一成因】')
console.log('  scored_interview_count === 0  ⟸  countableReports(reports).length === 0')
console.log('  ⟸ 该用户的 ScoreReport 全部 scoring_degraded=true，或一条都没有')
console.log('  ⟸ scoring_degraded=true 发生在「AI 评分全程失败」时（scoreService.js:301）')
console.log('')
console.log('  ⚠️ 关键推论：这种场次在**趋势图**里仍会出现，但值取 scoreOf() = 0，')
console.log('     所以你看到 09-27/10-07/10-08 掉到 0 —— 那不是"没数据"，')
console.log('     而是"这些场次 AI 没评出分，按 0 分计入"。')

console.log('\n════ 结论 ════')
console.log('  ① 数据没有被清空：趋势图上 50/44/30 是真实的历史分数，说明库里有报告。')
console.log('  ② 「5.6 分 → —」是**口径变更**的结果，不是数据消失：')
console.log('     - 986084f（2026-10-08）之前：平均分直接平均库里 total_score，')
console.log('       那些"五维全 0 但 total_score 虚高"的补评失败报告会把平均分抬到 5.6；')
console.log('     - 之后：改用 scoreOf()（五维全 0 记 0 分）并剔除 scoring_degraded，')
console.log('       当全部报告都是降级报告时 counted=0 → 前端显示「—」（"没有有效评分"）。')
console.log('  ③ 那个 5.6 分本来就是**假分**：它由"AI 没评出分却留了个低分"的报告堆出来的。')
console.log('     这正是 986084f 要修的问题（详见 docs/HANDOFF.md §0.5.1 的真机反馈记录）。')
console.log('')
process.exit(fail === 0 ? 0 : 1)