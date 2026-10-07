/**
 * 统计页数据装配逻辑的无头验证（不依赖浏览器/小程序运行时）
 *
 * 为什么需要它：练习日历与当日抽屉的输入全部来自 /api/user/stats 的 heatmap 数组，
 * 而这层装配是「后端字段 → 组件 props」的唯一转换点。字段缺失/类型异常时
 * 页面必须安全降级（不崩、不显示假数据），这些分支在真机上很难逐个复现，
 * 所以把纯逻辑抽出来在 Node 里跑一遍。
 *
 * 用法: node scripts/check-stats-shaping.js
 */
const assert = require('assert')

/* ===== 以下函数与 client/src/pages/stats/index.vue 的实现逐字对齐 =====
 * 若页面里改了这几段，请同步这里；否则校验就失去意义。 */

const heatmapDataOf = (stats) => {
  const list = stats?.heatmap || []
  const map = {}
  list.forEach((item) => { if (item?.date) map[item.date] = item.count || 1 })
  return map
}

const findDaySessions = (stats, date) => {
  const item = (stats?.heatmap || []).find((x) => x?.date === date)
  return Array.isArray(item?.sessions) ? item.sessions : []
}

const buildDayDetail = (stats, date) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
  const sessions = findDaySessions(stats, date)
  return {
    date,
    md: m ? Number(m[2]) : 0,
    d: m ? Number(m[3]) : 0,
    week: d ? ['日', '一', '二', '三', '四', '五', '六'][d.getDay()] : '',
    sessions,
    count: sessions.length,
    minutes: sessions.reduce((s, x) => s + (Number(x.minutes) || 0), 0)
  }
}

const practiceInfoOf = (stats) => {
  const m = Math.round(stats?.total_practice_minutes || 0)
  if (m < 60) return { value: m, decimals: 0, unit: '分钟' }
  const h = m / 60
  return h < 10
    ? { value: Math.round(h * 10) / 10, decimals: 1, unit: '小时' }
    : { value: Math.round(h), decimals: 0, unit: '小时' }
}

const avgScoreOf = (stats) => {
  const s = stats?.average_score
  return typeof s === 'number' && s > 0 ? s : null
}

/* ===== 真实形状的样本 payload（后端 userController.getStats 的返回结构） ===== */
const fixture = {
  total_interviews: 14,
  total_practice_minutes: 213,
  total_questions_answered: 96,
  average_score: 82.4,
  dimension_scores: { expression_logic: { score: 8.1 }, professional_depth: { score: 7.4 } },
  streak_days: 3,
  recent_trend: [{ date: '2026-09-28', score: 80 }, { date: '2026-09-30', score: 86.5 }],
  heatmap_range: '近90天',
  heatmap: [
    {
      date: '2026-09-30',
      count: 3,
      sessions: [
        { time: '09:12', minutes: 18, position: '前端开发工程师', interview_id: 'a1' },
        { time: '14:35', minutes: 22, position: 'Node.js 后端开发', interview_id: 'a2' },
        // 时长恰好 0（刚建就中断）：诚实显示「不足1分钟」，不能算成 1 分钟
        { time: '21:03', minutes: 0, position: '', interview_id: 'a3' }
      ]
    },
    {
      date: '2026-09-29',
      count: 1,
      sessions: [{ time: '08:05', minutes: 41, position: '产品经理', interview_id: 'b1' }]
    }
  ]
}

let pass = 0
const t = (name, fn) => {
  try { fn(); pass++; console.log(`✓ ${name}`) }
  catch (e) { console.log(`✗ ${name}\n   ${e.message}`); process.exitCode = 1 }
}

/* ===== 1. 热力图映射 ===== */
t('heatmap → map：日期为键，count 原样保留', () => {
  const map = heatmapDataOf(fixture)
  assert.deepStrictEqual(map, { '2026-09-30': 3, '2026-09-29': 1 })
})

t('heatmap 为空数组 → 空对象（组件渲染全空网格，不报错）', () => {
  assert.deepStrictEqual(heatmapDataOf({ heatmap: [] }), {})
})

t('heatmap 缺失 / stats 为 null → 空对象，不抛错', () => {
  assert.deepStrictEqual(heatmapDataOf({}), {})
  assert.deepStrictEqual(heatmapDataOf(null), {})
  assert.deepStrictEqual(heatmapDataOf(undefined), {})
})

t('count 为 0 时回退成 1（有记录但计数缺失，不能显示成"没练"）', () => {
  assert.deepStrictEqual(heatmapDataOf({ heatmap: [{ date: '2026-09-30', count: 0 }] }), { '2026-09-30': 1 })
})

t('缺 date 的脏数据被跳过，不会写入 undefined 键', () => {
  const map = heatmapDataOf({ heatmap: [null, {}, { date: '2026-09-30', count: 2 }] })
  assert.deepStrictEqual(map, { '2026-09-30': 2 })
})

/* ===== 2. 当日明细装配 ===== */
t('当日 detail：count = 明细条数，minutes = 各条之和', () => {
  const d = buildDayDetail(fixture, '2026-09-30')
  assert.strictEqual(d.count, 3)
  assert.strictEqual(d.minutes, 40) // 18 + 22 + 0
})

t('当日 detail：月/日/周几解析正确（2026-09-30 是周三）', () => {
  const d = buildDayDetail(fixture, '2026-09-30')
  assert.strictEqual(d.md, 9)
  assert.strictEqual(d.d, 30)
  assert.strictEqual(d.week, '三')
})

t('当日 detail：非法日期串不崩（md/d/week 归零）', () => {
  const d = buildDayDetail(fixture, 'not-a-date')
  assert.strictEqual(d.md, 0)
  assert.strictEqual(d.d, 0)
  assert.strictEqual(d.week, '')
  assert.strictEqual(d.count, 0)
})

t('当日 detail：日期不在 heatmap 里 → 空明细（组件走空态）', () => {
  const d = buildDayDetail(fixture, '2026-09-01')
  assert.strictEqual(d.count, 0)
  assert.strictEqual(d.minutes, 0)
  assert.deepStrictEqual(d.sessions, [])
})

t('当日 detail：minutes 为字符串/缺失时按 0 计，不会拼成字符串', () => {
  const stats = { heatmap: [{ date: '2026-09-30', count: 2, sessions: [{ minutes: '15' }, { time: '10:00' }] }] }
  const d = buildDayDetail(stats, '2026-09-30')
  assert.strictEqual(d.minutes, 15)
})

t('当日 detail：sessions 非数组时视为空，不抛错', () => {
  const stats = { heatmap: [{ date: '2026-09-30', count: 1, sessions: 'oops' }] }
  assert.strictEqual(buildDayDetail(stats, '2026-09-30').count, 0)
})

t('interview_id 原样透传给组件（决定该行可否点开面试详情）', () => {
  const d = buildDayDetail(fixture, '2026-09-30')
  assert.deepStrictEqual(d.sessions.map((s) => s.interview_id), ['a1', 'a2', 'a3'])
})

/* ===== 3. 练习时长单位切换 ===== */
t('练习时长：<60 分钟用分钟，且不带小数', () => {
  assert.deepStrictEqual(practiceInfoOf({ total_practice_minutes: 20 }), { value: 20, decimals: 0, unit: '分钟' })
  assert.deepStrictEqual(practiceInfoOf({ total_practice_minutes: 59.4 }), { value: 59, decimals: 0, unit: '分钟' })
})

t('练习时长：60 分钟整 → 1.0 小时（不能显示 1 小时去精度）', () => {
  assert.deepStrictEqual(practiceInfoOf({ total_practice_minutes: 60 }), { value: 1, decimals: 1, unit: '小时' })
})

t('练习时长：>=10 小时收成整数，避免长数字撑破格子', () => {
  assert.deepStrictEqual(practiceInfoOf({ total_practice_minutes: 600 }), { value: 10, decimals: 0, unit: '小时' })
  assert.deepStrictEqual(practiceInfoOf({ total_practice_minutes: 726 }), { value: 12, decimals: 0, unit: '小时' })
})

t('练习时长：缺失 → 0 分钟（不是 NaN）', () => {
  assert.deepStrictEqual(practiceInfoOf({}), { value: 0, decimals: 0, unit: '分钟' })
})

/* ===== 4. 平均分空值语义 ===== */
t('平均分：没有报告时 average_score=0 → null（不能显示"0 分 D 级"）', () => {
  assert.strictEqual(avgScoreOf({ average_score: 0 }), null)
  assert.strictEqual(avgScoreOf({}), null)
})

t('平均分：正常值透传', () => {
  assert.strictEqual(avgScoreOf({ average_score: 82.4 }), 82.4)
})

console.log(process.exitCode ? '\n有失败用例' : `\n全部通过（${pass} 项）`)
