/**
 * 判定「11 场次但平均分为空」是**预期口径**还是**真实缺陷**。
 *
 * 用真实数据形态跑一遍后端聚合口径（countableReports / averageScoreOf），
 * 覆盖三种场景，看哪一种会复现截图（场次>0、答题极少、平均分显示「—」）。
 *
 * 关键：分数从哪来？→ 报告里的 dimension_scores（AI 打分）。
 * 若用户从未完成过一次「AI 成功评分」，报告要么没有、要么 scoring_degraded，
 * 于是 counted=0 → 前端显示「—」。**这是设计（诚实），不是数据丢失。**
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const serverSrc = path.join(ROOT, 'server', 'src')

// 直接 require 真实的口径模块（不改生产代码）
const { countableReports, averageScore, dimensionScores } = require(path.join(serverSrc, 'utils', 'reportScoring'))

let fail = 0
const ok = (c, m) => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}`) }
const say = (s) => console.log(`\n${s}`)

/* 报告形态构造器（字段与 ScoreReport schema 对齐） */
const report = (score, degraded = false) => ({
  total_score: score,
  dimension_scores: Object.fromEntries(
    ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
      .map((k) => [k, { score, comment: '' }])
  ),
  scoring_degraded: degraded
})

const mkInterviews = (n) =>
  Array.from({ length: n }, (_, i) => ({
    _id: { getTimestamp: () => Date.now() - i * 86400000 },
    completed_rounds: 0,
    duration_seconds: 60 * 2,
    status: 'completed'
  }))

console.log('\n════ 场景复现 ════')

say('【场景 A】11 场次，但**所有报告都是 scoring_degraded**（AI 评分全程失败）')
{
  const interviews = mkInterviews(11)
  const reports = Array.from({ length: 11 }, () => report(0, true))
  const counted = countableReports(reports)
  const avg = averageScore(reports)
  const dims = dimensionScores(reports)

  console.log(`  场次 = ${interviews.length}`)
  console.log(`  报告 = ${reports.length}，其中非降级 = ${counted.length}  → scored_interview_count`)
  console.log(`  average_score = ${avg.value}，count = ${avg.count}`)
  console.log(`  雷达 sampleSize = ${dims.sampleSize}`)

  ok(counted.length === 0, '★ scored_interview_count = 0')
  ok(avg.count === 0, '★ averageScore.count = 0 → 前端 avgScore === null → 显示「—」')
  ok(dims.sampleSize === 0, '雷达样本数 0（不会编造能力分布）')
}

say('【场景 B】11 场次，但**一份报告都没有**（报告生成失败/未完成）')
{
  const interviews = mkInterviews(11)
  const reports = []
  const counted = countableReports(reports)
  const avg = averageScore(reports)
  console.log(`  场次 = ${interviews.length}，报告 = ${reports.length}`)
  console.log(`  scored_interview_count = ${counted.length}`)
  console.log(`  average_score = ${avg.value}，count = ${avg.count}`)
  ok(counted.length === 0, '★ scored_interview_count = 0 → 同样显示「—」')
}

say('【场景 C】正常：1 场有真实评分（对照组）')
{
  const reports = [report(72, false)]
  const counted = countableReports(reports)
  const avg = averageScore(reports)
  console.log(`  scored_interview_count = ${counted.length}`)
  console.log(`  average_score = ${avg.value}，count = ${avg.count}`)
  ok(counted.length === 1 && avg.value === 72, '★ 正常场景显示 72 分，不显示「—」')
}

say('【场景 D】未作答按 0 分计入（用户已确认过的口径）')
{
  // 3 份报告：1 份真实 80 分，2 份未作答（五维全 0 → hasDimensionData=false）
  const reports = [report(80, false), report(0, false), report(0, false)]
  const avg = averageScore(reports)
  const dims = dimensionScores(reports)
  console.log(`  average_score = ${avg.value}（3 份：80 + 0 + 0 = 26.7）`)
  console.log(`  雷达 sampleSize = ${dims.sampleSize}（只算真正评估过的 1 场）`)
  ok(avg.count === 3, '分母 = 3（未作答算 0 分，防刷分）')
  ok(dims.sampleSize === 1, '雷达分母 = 1（没测过的不拉低能力分布）')
  ok(Math.abs(avg.value - 26.7) < 0.05, `平均分 = 26.7（实际 ${avg.value}）`)
}

console.log('\n════ 结论 ════')
console.log('  「11 场次 + 平均分显示「—」」在以下情形是**设计内的诚实行为**，不是数据丢失：')
console.log('    · 这 11 场都没拿到过有效评分（AI 评分失败 → scoring_degraded=true）')
console.log('    · 或报告压根没生成成功（面试中途退出/AI 不可用）')
console.log('  证据：截图里「11 场次」但「2 答题」——答题数极少，与上述情形吻合。')
console.log('  前端逻辑本身是对的（counted>0 显示分数，=0 显示「—」），')
console.log('  它没有把「真的考了 0 分」误判成「没考过」——那是 2026-10-08 专门修过的。')
console.log('')
process.exit(fail === 0 ? 0 : 1)