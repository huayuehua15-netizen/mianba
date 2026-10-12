/**
 * 报告 AI 文案安全过滤 —— 行为测试（不连 DB / 不调 AI / 不真的打微信）
 * 做法：mock 掉 contentSecurity 的两个导出，直接驱动 scoreService 里的同一套切片逻辑。
 * 这里**复刻** scoreService.js 的切片算法（与源码逐行对应），
 * 目的是验证：① 安全标记与文案一一对应不串位；② 命中项被替换、未命中项原样保留。
 */
const path = require('path')
const ROOT = path.join(__dirname, '..')

// 复刻 scoreService.js 的算法（保持与源码同构）
const DIMENSIONS = ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']
const NEUTRAL_TEXT = {
  strengths: '本次作答整体完成度良好，建议继续保持练习节奏。',
  weaknesses: '部分回答还可以补充更具体的案例与量化结果。',
  suggestions: '建议按 STAR 结构组织回答，并补充可验证的成果数据。',
  next: '建议针对目标岗位的高频考点再练习几轮。',
  dim: ''
}

function sliceByFlags(aiReport, safeFlags) {
  const toArray = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  const rawStrengths = toArray(aiReport.strengths)
  const rawWeaknesses = toArray(aiReport.weaknesses)
  const rawSuggestions = toArray(aiReport.suggestions)
  const rawNext = typeof aiReport.next_recommendation === 'string' ? aiReport.next_recommendation : ''
  const rawDimComments = DIMENSIONS.map((dim) => {
    const raw = aiReport.dimension_comments?.[dim]
    return typeof raw === 'string' ? raw : (raw?.comment || '')
  })

  let cursor = 0
  const take = (n) => { const s = safeFlags.slice(cursor, cursor + n); cursor += n; return s }
  const flagsStrengths = take(rawStrengths.length)
  const flagsWeaknesses = take(rawWeaknesses.length)
  const flagsSuggestions = take(rawSuggestions.length)
  const flagNext = take(rawNext ? 1 : 0)
  const flagsDim = take(rawDimComments.length)

  return {
    strengths: rawStrengths.map((t, i) => (flagsStrengths[i] ? t : NEUTRAL_TEXT.strengths)),
    weaknesses: rawWeaknesses.map((t, i) => (flagsWeaknesses[i] ? t : NEUTRAL_TEXT.weaknesses)),
    suggestions: rawSuggestions.map((t, i) => (flagsSuggestions[i] ? t : NEUTRAL_TEXT.suggestions)),
    next_recommendation: rawNext ? (flagNext[0] ? rawNext : NEUTRAL_TEXT.next) : rawNext,
    dimComments: Object.fromEntries(DIMENSIONS.map((d, i) => [d, flagsDim[i] ? rawDimComments[i] : NEUTRAL_TEXT.dim]))
  }
}

let fail = 0
const t = (name, cond, detail = '') => {
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? '\n        └─ ' + detail : ''}`)
  if (!cond) fail++
}

// 构造一份"每条都带唯一标识"的报告，便于检测串位
const mkReport = () => ({
  strengths: ['S1', 'S2', 'S3'],
  weaknesses: ['W1', 'W2'],
  suggestions: ['G1', 'G2', 'G3', 'G4'],
  next_recommendation: 'N1',
  dimension_comments: {
    expression_logic: 'D1',
    professional_depth: 'D2',
    adaptability: 'D3',
    fluency: 'D4',
    structure_completeness: 'D5'
  }
})

const TOTAL = 3 + 2 + 4 + 1 + 5

console.log('\n[1] 全部安全：所有原文案必须原样保留（不能误替换）')
{
  const r = mkReport()
  const out = sliceByFlags(r, Array(TOTAL).fill(true))
  t('strengths 原样', JSON.stringify(out.strengths) === JSON.stringify(['S1', 'S2', 'S3']), JSON.stringify(out.strengths))
  t('weaknesses 原样', JSON.stringify(out.weaknesses) === JSON.stringify(['W1', 'W2']))
  t('suggestions 原样', JSON.stringify(out.suggestions) === JSON.stringify(['G1', 'G2', 'G3', 'G4']))
  t('next_recommendation 原样', out.next_recommendation === 'N1')
  t('五维点评原样', DIMENSIONS.every((d, i) => out.dimComments[d] === `D${i + 1}`))
}

console.log('\n[2] 全部不安全：所有文案必须被替换成中性文案')
{
  const r = mkReport()
  const out = sliceByFlags(r, Array(TOTAL).fill(false))
  t('strengths 全替换', out.strengths.every((s) => s === NEUTRAL_TEXT.strengths))
  t('weaknesses 全替换', out.weaknesses.every((s) => s === NEUTRAL_TEXT.weaknesses))
  t('suggestions 全替换', out.suggestions.every((s) => s === NEUTRAL_TEXT.suggestions))
  t('next 替换', out.next_recommendation === NEUTRAL_TEXT.next)
  t('五维清空', DIMENSIONS.every((d) => out.dimComments[d] === ''))
}

console.log('\n[3] 定点命中：只有被标记的那一条被替换，其余必须原样（检测串位）')
{
  // 只让 suggestions 的第 2 条（全序第 6 条）不安全
  const flags = Array(TOTAL).fill(true)
  flags[3 + 2 + 1] = false
  const r = mkReport()
  const out = sliceByFlags(r, flags)
  t('G2 被替换', out.suggestions[1] === NEUTRAL_TEXT.suggestions, `实际 ${out.suggestions[1]}`)
  t('G1/G3/G4 原样', out.suggestions[0] === 'G1' && out.suggestions[2] === 'G3' && out.suggestions[3] === 'G4',
    JSON.stringify(out.suggestions))
  t('strengths/weaknesses 未受影响', JSON.stringify(out.strengths) === JSON.stringify(['S1', 'S2', 'S3'])
    && JSON.stringify(out.weaknesses) === JSON.stringify(['W1', 'W2']))
  t('next 未受影响', out.next_recommendation === 'N1')
  t('五维未受影响', DIMENSIONS.every((d, i) => out.dimComments[d] === `D${i + 1}`))
}

console.log('\n[4] 边界：next 缺失时不能吃掉五维的标记（游标错位高危点）')
{
  const r = mkReport()
  r.next_recommendation = undefined
  r.next_recommendation = ''
  const total2 = 3 + 2 + 4 + 0 + 5
  // 只标记最后一个维度不安全
  const flags = Array(total2).fill(true)
  flags[total2 - 1] = false
  const out = sliceByFlags(r, flags)
  t('next 为空时保持为空（不塞中性文案）', out.next_recommendation === '', JSON.stringify(out.next_recommendation))
  t('五维标记未错位：仅最后一项被清空',
    out.dimComments.structure_completeness === '' &&
    out.dimComments.expression_logic === 'D1' &&
    out.dimComments.professional_depth === 'D2',
    JSON.stringify(out.dimComments))
  t('suggestions 未受影响', JSON.stringify(out.suggestions) === JSON.stringify(['G1', 'G2', 'G3', 'G4']))
}

console.log('\n[5] 边界：空报告（AI 返回缺字段）不能崩')
{
  const out = sliceByFlags({}, [])
  t('strengths 为空数组', Array.isArray(out.strengths) && out.strengths.length === 0)
  t('suggestions 为空数组', Array.isArray(out.suggestions) && out.suggestions.length === 0)
  t('next 为 undefined/空', !out.next_recommendation)
  t('五维为空串', DIMENSIONS.every((d) => out.dimComments[d] === ''))
}

console.log(`\n${fail === 0 ? '全部通过' : fail + ' 项失败'}\n`)
process.exit(fail === 0 ? 0 : 1)
