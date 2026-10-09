/**
 * 诊断："设置页图标不好看"的真实原因
 * ============================================================================
 * 假设：不是图标库的问题，而是**光学尺寸不一致** ——
 * 同一排 80rpx 图标块里，有的图标墨迹 16px、有的 22px，相差 37%。
 * 这会被眼睛读成"大小不一/不是一套"，比换库影响大得多。
 *
 * 本脚本量出设置页每行图标的墨迹尺寸，量化离散程度。
 *
 * 运行：node _tools/diagnose_settings_icons.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconToCubics } from 'morphicons'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const REGISTRY = path.join(ROOT, 'src/utils/svg-icons.js')

function parseRegistry() {
  const src = fs.readFileSync(REGISTRY, 'utf8')
  const out = {}
  for (const m of src.matchAll(/'([A-Za-z0-9\-]+)':\s*"data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)"/g)) {
    const svg = Buffer.from(m[2], 'base64').toString('utf8')
    const gi = svg.indexOf('>', svg.indexOf('<g '))
    const gj = svg.lastIndexOf('</g>')
    out[m[1]] = {
      inner: svg.slice(gi + 1, gj),
      sw: Number((svg.match(/stroke-width="([\d.]+)"/) || [])[1] || 2)
    }
  }
  return out
}

function toIconNode(inner) {
  const nodes = []
  for (const m of inner.matchAll(/<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const a of m[2].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    nodes.push([m[1], attrs])
  }
  return nodes
}

/** 墨迹 bbox（含描边外扩），单位 = 24 网格 */
function span(inner, sw) {
  const cubics = iconToCubics(toIconNode(inner))
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const sub of cubics) {
    const p = sub.pts
    // pts 每 6 个一组：c1 c2 end；用控制点包围盒足够近似（用于比较相对大小）
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i]
      if (p[i] > x1) x1 = p[i]
      if (p[i + 1] < y0) y0 = p[i + 1]
      if (p[i + 1] > y1) y1 = p[i + 1]
    }
  }
  if (!Number.isFinite(x0)) return null
  return { w: x1 - x0 + sw, h: y1 - y0 + sw }
}

const reg = parseRegistry()

// 设置页 11 行（按页面顺序）
const SETTINGS = [
  ['对话字号', 'type'],
  ['自动播报题目', 'volume'],
  ['震动反馈', 'smartphone'],
  ['数据可见性', 'eye'],
  ['存储与缓存', 'database'],
  ['隐私政策', 'shield'],
  ['用户协议', 'file-text-2'],
  ['清空我的数据', 'trash'],
  ['注销账号', 'man-delete'],
  ['个人资料', 'user'],
  ['登录方式', 'log-in'],
  ['恢复默认设置', 'rotate-ccw'],
  ['帮助与反馈', 'help-circle'],
  ['检查更新', 'refresh-cw']
]

console.log('设置页图标 —— 光学尺寸诊断')
console.log('='.repeat(72))
console.log('行'.padEnd(16) + '图标'.padEnd(16) + '墨迹(宽×高)'.padEnd(16) + '长边  相对中位数')
console.log('-'.repeat(72))

const rows = []
for (const [label, icon] of SETTINGS) {
  const r = reg[icon]
  if (!r) { console.log(`${label.padEnd(16)} ${icon.padEnd(16)} 缺失`); continue }
  const s = span(r.inner, r.sw)
  if (!s) continue
  rows.push({ label, icon, w: s.w, h: s.h, long: Math.max(s.w, s.h) })
}

const longs = rows.map((r) => r.long).sort((a, b) => a - b)
const median = longs.length % 2 ? longs[(longs.length - 1) / 2] : (longs[longs.length / 2 - 1] + longs[longs.length / 2]) / 2

for (const r of rows) {
  const rel = r.long / median
  const flag = rel < 0.9 ? '  ← 偏小' : rel > 1.08 ? '  ← 偏大' : ''
  console.log(
    r.label.padEnd(16) + r.icon.padEnd(16) +
    `${r.w.toFixed(1)}×${r.h.toFixed(1)}`.padEnd(16) +
    r.long.toFixed(1).padEnd(6) + `${(rel * 100).toFixed(0)}%${flag}`
  )
}

const min = Math.min(...longs), max = Math.max(...longs)
console.log('\n' + '='.repeat(72))
console.log(`长边范围: ${min.toFixed(1)} ~ ${max.toFixed(1)}（中位数 ${median.toFixed(1)}）`)
console.log(`离散度: ${(((max - min) / median) * 100).toFixed(0)}%  ← 同一排图标里的大小差异`)

console.log('\n判定:')
if ((max - min) / median > 0.25) {
  console.log('  ⚠️ 离散度 >25% —— 在等大的图标块里会明显读出"大小不一"，')
  console.log('     这正是"感觉不是同一套/有点怪"的主因（比换库影响大）。')
  console.log('     修法：光学尺寸归一化 —— 把每个图标按墨迹长边缩放到统一目标值。')
} else {
  console.log('  ✅ 离散度可接受')
}
