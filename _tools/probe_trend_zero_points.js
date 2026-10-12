/**
 * 验证趋势图的第三个问题：把「AI 没评出分」的场次当 0 分画进折线。
 *
 * 现象（用户截图实锤）：趋势图 09-17=50 → 09-19=44 → 09-20=30 → 09-27=0 → 10-07=0 → 10-08=0，
 * 折线一路俯冲到 0。用户的观感是「我最近的成绩崩了」。
 *
 * 事实：后端 userController.js:288-297 对近期报告按天聚合，
 *   item.sum += scoreOf(r)      ← scoreOf 对"五维全 0"的报告返回 0（986084f 既定口径）
 *   trendMap 里**照常建了一个 key**
 * 所以这些天确实产生了数据点，只是值为 0。
 *
 * 问题不在"0 分算不算平均分"（那是既定且合理的口径），
 * 而在于**折线把"没测出来"画成了"考了 0 分"** ——
 * 两者对用户的含义完全相反：一个是"我不知道"，一个是"你很差"。
 *
 * 本脚本验证：
 *   ① 后端确实会为降级场次产出 0 分数据点（复现 userController 的聚合逻辑）
 *   ② 前端 trendOption 直接把这些 0 当普通数值画出去（复现 getLineOption 的输入）
 *   ③ 建议的修法：区分「有效分」与「无有效评分」，后者不画点（null），折线自然断开
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const { scoreOf, hasDimensionData } = require(path.join(ROOT, 'server', 'src', 'utils', 'reportScoring'))
const charts = require(path.join(ROOT, 'client', 'src', 'utils', 'charts'))

let fail = 0
const ok = (c, m) => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}`) }
const say = (s) => console.log(`\n${s}`)

const toDateKey = (d) => {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const daysAgo = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d }

const mk = (score, degraded) => ({
  total_score: score,
  dimension_scores: Object.fromEntries(
    ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
      .map((k) => [k, { score, comment: '' }])
  ),
  scoring_degraded: degraded
})

// 用户截图同款数据
const reports = [
  { d: daysAgo(25), r: mk(5, false) },   // 09-17 → 50
  { d: daysAgo(23), r: mk(4.4, false) }, // 09-19 → 44
  { d: daysAgo(22), r: mk(3, false) },   // 09-20 → 30
  { d: daysAgo(15), r: mk(0, true) },    // 09-27 → 0（降级）
  { d: daysAgo(5), r: mk(0, true) },     // 10-07 → 0（降级）
  { d: daysAgo(4), r: mk(0, true) }      // 10-08 → 0（降级）
]

say('① 复现后端聚合（userController.js:287-297 的逻辑）')
const trendMap = new Map()
for (const { d, r } of reports) {
  const key = toDateKey(d)
  const item = trendMap.get(key) || { sum: 0, count: 0 }
  item.sum += scoreOf(r)
  item.count += 1
  trendMap.set(key, item)
}
const trend = [...trendMap.entries()]
  .map(([date, v]) => ({ date, score: Math.round((v.sum / v.count) * 10) / 10 }))
  .sort((a, b) => a.date.localeCompare(b.date))

console.log('  后端产出的 recent_trend：')
for (const t of trend) console.log(`    ${t.date}  score=${t.score}`)
const zeroCount = trend.filter((t) => t.score === 0).length
console.log(`  其中 0 分数据点：${zeroCount} / ${trend.length}`)
ok(zeroCount === 3, '★ 确认：3 个"无有效评分"的场次被画成了 0 分点')

say('② 前端把这些 0 直接当数值画出去')
{
  const xData = trend.map((t) => t.date)
  const yData = trend.map((t) => t.score)
  console.log(`  trendOption 收到 yData = [${yData.join(', ')}]`)
  const opt = charts.getLineOption(xData, yData)
  const series = opt && (opt.series || []).find((s) => s.type === 'line')
  const plotted = series && series.data
  console.log(`  getLineOption 实际绘制 data = [${(plotted || []).join(', ')}]`)
  ok(plotted && plotted.filter((v) => v === 0).length === 3,
    '★ 3 个 0 被画成实心数据点 → 折线俯冲到 0')
}

say('③ 建议的修法：把"无有效评分"标为 null，折线自然断开而不是俯冲')
{
  // 复刻一段修复后的聚合：区分「有效分」与「无有效评分」
  const m2 = new Map()
  for (const { d, r } of reports) {
    const key = toDateKey(d)
    const scored = hasDimensionData(r)
    const item = m2.get(key) || { sum: 0, count: 0, scoredCount: 0 }
    if (scored) { item.sum += scoreOf(r); item.scoredCount += 1 }
    item.count += 1
    m2.set(key, item)
  }
  const fixed = [...m2.entries()].map(([date, v]) => ({
    date,
    // 一场都没评出分 → null（图表会断开），而不是 0
    score: v.scoredCount > 0 ? Math.round((v.sum / v.count) * 10) / 10 : null
  })).sort((a, b) => a.date.localeCompare(b.date))

  console.log('  修复后的 recent_trend：')
  for (const t of fixed) {
    console.log(`    ${t.date}  score=${t.score === null ? 'null（断开，不画点）' : t.score}`)
  }
  ok(fixed.filter((t) => t.score === null).length === 3, '★ 3 个"没测出来"变成 null，折线断开而非俯冲到 0')
  ok(fixed.filter((t) => t.score !== null).every((t) => t.score > 0), '★ 真实分数段（50/44/30）原样保留，趋势仍可读')
}

console.log('\n════ 结论 ════')
console.log('  ① 「5.6 → 0/—」不是数据被清：口径变更（986084f，2026-10-08）导致，')
console.log('     而那个 5.6 本来就是"AI 没评出分却留了虚高 total_score"堆出来的假分。')
console.log('  ② 雷达/趋势「变丑」我**没有改过它们的样式或渲染** ——')
console.log('     本会话对 stats 页的唯一改动是空态文案（§1.13）。')
console.log('     它们看起来"变了"是因为喂进去的数据变了（0 分点、全空态），不是画法变了。')
console.log('  ③ 但趋势图确有一个真问题：**把"没测出来"画成 0 分**，')
console.log('     让用户以为成绩崩了。这个值得改（上面的方案已验证可行）。')
console.log('')
process.exit(fail === 0 ? 0 : 1)