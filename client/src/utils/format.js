/**
 * 格式化工具
 *
 * ⚠️ 为什么这里全部手写补零、不用 `toLocaleDateString`（P2 修复说明，2026-10-08）：
 * 微信小程序各端 JS 引擎（iOS JavaScriptCore / Android V8）对 `Intl` 与 locale 参数的
 * 支持不一致，`toLocaleDateString('zh-CN')` 可能输出 `2026/10/8`、`2026年10月8日`，
 * 甚至忽略 locale 参数 —— 同一字段在不同机型上长得不一样。
 * 项目里 `interview-card.vue` 与 `history/index.vue` 曾各自直接用 toLocaleDateString
 * （且一处带 locale 一处不带），渲染的是同一事实却格式不同。
 * 现在统一收敛到本文件：所有日期显示都走 formatDate / formatDateTime。
 * 另外补了非法日期守卫：`new Date('bad')` 会让 toLocaleDateString 直接显示 "Invalid Date"。
 */
export const formatDate = (date) => {
  if (!date) return ''
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return ''   // 非法日期：宁可不显示，也不显示 "Invalid Date"
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const formatDateTime = (date) => {
  if (!date) return ''
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  return `${formatDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const formatDuration = (seconds) => {
  if (!seconds) return '0秒'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}分${s}秒` : `${s}秒`
}

export const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export const scoreToGrade = (score) => {
  if (score >= 90) return 'S'
  if (score >= 80) return 'A'
  if (score >= 70) return 'B'
  if (score >= 60) return 'C'
  return 'D'
}

export const gradeColor = (grade) => ({
  S: '#9c27b0', A: '#4caf50', B: '#2196f3', C: '#ff9800', D: '#f44336'
}[grade] || '#999')
