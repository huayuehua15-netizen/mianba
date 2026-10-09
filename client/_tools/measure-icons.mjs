/**
 * 图标光学尺寸测量（解析法，无需浏览器）
 * ============================================================================
 * 项目原有用 Chrome headless 栅格化后测非白像素 bbox（_tools/icon_measure.py）。
 * 本机沙箱禁止 Chrome 启动（mojo 命名管道 EPERM），因此改用**解析法**：
 *   用 morphicons 自带的 iconToCubics() 把图标（IconNode 或 d 字符串）降级为三次贝塞尔，
 *   再对每段贝塞尔求**精确极值**（解 B'(t)=0），得到不含描边的几何 bbox，
 *   最后按 stroke-width/2 向两侧外扩 —— 即栅格化后的主体范围。
 *
 * 这与栅格法在本项目关心的问题上等价：判断新图标相对旧图标是否「跳档」。
 * 输出：旧/新逐图标 span 对比 + 全局中位数比值（决定是否需要统一缩放）。
 *
 * 运行：node _tools/measure-icons.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconToCubics } from 'morphicons'
import * as L from 'lucide'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

/* ---------- 旧注册表解析 ---------- */
function parseRegistry(file) {
  const src = fs.readFileSync(file, 'utf8')
  const out = {}
  const re = /'([A-Za-z0-9\-]+)':\s*"data:image\/svg\+xml;(?:base64,([A-Za-z0-9+/=]+)|charset=utf-8,([^"]+))"/g
  let m
  while ((m = re.exec(src))) {
    const [, name, b64, plain] = m
    const svg = b64 ? Buffer.from(b64, 'base64').toString('utf8') : decodeURIComponent(plain)
    const color = (svg.match(/stroke="(#[0-9A-Fa-f]{6})"/) || [])[1] || '#1A1A1A'
    const sw = Number((svg.match(/stroke-width="([\d.]+)"/) || [])[1] || 2)
    // 取出 <g ...> 内部标记
    const gi = svg.indexOf('>', svg.indexOf('<g '))
    const gj = svg.lastIndexOf('</g>')
    const inner = svg.slice(gi + 1, gj)
    out[name] = { inner, color: color.toUpperCase(), sw }
  }
  return out
}

/* SVG 内部标记 → IconNode（[tag, attrs][]），供 iconToCubics 消费
 *
 * ⚠️ 属性名正则必须允许**数字**：`x1` / `x2` / `y1` / `y2` 含数字，
 * 用 [a-zA-Z-]+ 会把它们整条丢掉 —— <line x1="8" y1="6" x2="21" y2="6"> 变成
 * 一条没有坐标的线，于是 order 图标被误测成 4.4 宽（真实 20 宽）。
 * 正确的字符类是 [a-zA-Z0-9-]+。
 */
function markupToIconNode(inner) {
  const nodes = []
  const re = /<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g
  let m
  while ((m = re.exec(inner))) {
    const attrs = {}
    const ar = /([a-zA-Z0-9-]+)="([^"]*)"/g
    let a
    while ((a = ar.exec(m[2]))) attrs[a[1]] = a[2]
    nodes.push([m[1], attrs])
  }
  return nodes
}

/* ---------- 三次贝塞尔精确 bbox ---------- */
// 一维三次贝塞尔极值：B(t) = (1-t)^3 p0 + 3(1-t)^2 t p1 + 3(1-t) t^2 p2 + t^3 p3
function cubicExtrema(p0, p1, p2, p3) {
  const ts = [0, 1]
  const a = -p0 + 3 * p1 - 3 * p2 + p3
  const b = 2 * (p0 - 2 * p1 + p2)
  const c = -p0 + p1
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) {
      const t = -c / b
      if (t > 0 && t < 1) ts.push(t)
    }
  } else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const s = Math.sqrt(disc)
      for (const t of [(-b + s) / (2 * a), (-b - s) / (2 * a)]) {
        if (t > 0 && t < 1) ts.push(t)
      }
    }
  }
  const at = (t) => {
    const u = 1 - t
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
  }
  let lo = Infinity, hi = -Infinity
  for (const t of ts) { const v = at(t); if (v < lo) lo = v; if (v > hi) hi = v }
  return [lo, hi]
}

/**
 * 计算图标的几何 bbox（不含描边外扩）
 *
 * ⚠️ CubicPath 的真实结构是 { pts: Float64Array, closed }，pts 是**每 6 个数一组**
 * 的三次贝塞尔段：首段以 P0x P0y 开头，之后每段为 C1x C1y C2x C2y P1x P1y。
 * 初版按 {start, curves[]} 解析，导致 44 个图标全部报 "sub.curves is not iterable"。
 * 教训（项目 README 亦有记载）：先探测真实数据结构，再写解析代码。
 */
function geomBBox(input) {
  const cubics = iconToCubics(input)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const acc = (v, lo, hi) => [v < lo ? v : lo, v > hi ? v : hi]

  for (const sub of cubics) {
    const p = sub.pts
    if (!p || p.length < 2) continue
    ;[x0, x1] = acc(p[0], x0, x1)
    ;[y0, y1] = acc(p[1], y0, y1)
    for (let i = 2; i + 5 < p.length; i += 6) {
      const px = p[i - 2], py = p[i - 1]              // 段起点
      const c1x = p[i], c1y = p[i + 1]
      const c2x = p[i + 2], c2y = p[i + 3]
      const ex = p[i + 4], ey = p[i + 5]
      const [lx, hx] = cubicExtrema(px, c1x, c2x, ex)
      const [ly, hy] = cubicExtrema(py, c1y, c2y, ey)
      ;[x0, x1] = acc(lx, x0, x1); [x0, x1] = acc(hx, x0, x1)
      ;[y0, y1] = acc(ly, y0, y1); [y0, y1] = acc(hy, y0, y1)
    }
  }
  if (!Number.isFinite(x0)) return null
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }
}

/** 主体范围 = 几何 bbox + 描边外扩（与栅格法一致） */
function opticalSpan(input, sw) {
  const b = geomBBox(input)
  if (!b) return null
  const pad = sw / 2
  return {
    w: b.w + sw,
    h: b.h + sw,
    cx: (b.x0 + b.x1) / 2,
    cy: (b.y0 + b.y1) / 2,
    bx0: b.x0 - pad, by0: b.y0 - pad, bx1: b.x1 + pad, by1: b.y1 + pad
  }
}

/* ---------- Lucide 映射（与 gen-icons.mjs 保持一致） ---------- */
const MAP = {
  'edit-pen': 'PenLine', 'order': 'List', 'setting-grid': 'Settings', 'setting': 'Settings',
  'calendar': 'Calendar', 'volume': 'Volume2', 'volume-deep': 'Volume2', 'bell': 'Bell',
  'trash': 'Trash2', 'man-delete': 'UserX', 'info-circle': 'Info', 'mic': 'Mic',
  'keyboard': 'Keyboard', 'arrow-left': 'ArrowLeft', 'arrow-up': 'ArrowUp', 'zap': 'Zap',
  'file-text': 'FileText', 'briefcase': 'Briefcase', 'flag': 'Flag', 'flame': 'Flame',
  'star': 'Star', 'sword': 'Sword', 'trophy': 'Trophy', 'shield': 'Shield', 'user': 'User',
  'type': 'Type', 'rotate-ccw': 'RotateCcw', 'smartphone': 'Smartphone', 'database': 'Database',
  'help-circle': 'CircleHelp', 'log-out': 'LogOut', 'eye': 'Eye', 'plus': 'Plus',
  'minus': 'Minus', 'check': 'Check', 'camera': 'Camera', 'graduation-cap': 'GraduationCap',
  'target': 'Target', 'chevron-right': 'ChevronRight', 'chevron-down': 'ChevronDown',
  'pause': 'Pause', 'play': 'Play', 'search': 'Search', 'clock': 'Clock'
}

/* ---------- 主流程 ---------- */
const OLD_FILE = path.join(ROOT, 'src/utils/svg-icons.js')
const old = parseRegistry(OLD_FILE)

// 只看非白色变体（几何相同，避免重复计数）
const bases = [...new Set(Object.keys(old).map((n) => n.replace(/-white$/, '')))].sort()

console.log('图标名'.padEnd(18) + '旧(宽×高)'.padEnd(18) + 'Lucide(宽×高)'.padEnd(20) + '宽比   高比')
console.log('-'.repeat(84))

const rows = []
for (const base of bases) {
  const o = old[base]
  if (!o) continue
  const lucideName = MAP[base]
  if (!lucideName || !L[lucideName]) continue

  const oldNode = markupToIconNode(o.inner)
  let oldSpan, newSpan
  try { oldSpan = opticalSpan(oldNode, o.sw) } catch (e) { console.log(`${base.padEnd(18)} 旧图标解析失败: ${e.message}`); continue }
  try { newSpan = opticalSpan(L[lucideName], 2) } catch (e) { console.log(`${base.padEnd(18)} Lucide 解析失败: ${e.message}`); continue }
  if (!oldSpan || !newSpan) continue

  const wr = newSpan.w / oldSpan.w
  const hr = newSpan.h / oldSpan.h
  rows.push({ base, lucideName, oldSpan, newSpan, wr, hr })
  console.log(
    base.padEnd(18) +
    `${oldSpan.w.toFixed(1)}×${oldSpan.h.toFixed(1)}`.padEnd(18) +
    `${newSpan.w.toFixed(1)}×${newSpan.h.toFixed(1)}`.padEnd(20) +
    wr.toFixed(2).padEnd(7) + hr.toFixed(2)
  )
}

/* ---------- 全局比值统计 ---------- */
const med = (arr) => {
  const s = [...arr].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const wr = rows.map((r) => r.wr)
const hr = rows.map((r) => r.hr)
console.log('\n=== 全局统计 ===')
console.log('图标对数:', rows.length)
console.log('宽比  中位数:', med(wr).toFixed(3), ' 范围:', Math.min(...wr).toFixed(2), '~', Math.max(...wr).toFixed(2))
console.log('高比  中位数:', med(hr).toFixed(3), ' 范围:', Math.min(...hr).toFixed(2), '~', Math.max(...hr).toFixed(2))
console.log('\n旧集合 span 中位数:',
  med(rows.map((r) => r.oldSpan.w)).toFixed(1), '×', med(rows.map((r) => r.oldSpan.h)).toFixed(1))
console.log('Lucide 集合 span 中位数:',
  med(rows.map((r) => r.newSpan.w)).toFixed(1), '×', med(rows.map((r) => r.newSpan.h)).toFixed(1))

console.log('\n=== 尺寸差 >15% 的图标（潜在跳档）===')
const jumps = rows.filter((r) => Math.abs(r.wr - 1) > 0.15 || Math.abs(r.hr - 1) > 0.15)
if (!jumps.length) console.log('（无）')
for (const r of jumps) {
  console.log(`  ${r.base.padEnd(16)} 宽 ${r.oldSpan.w.toFixed(1)}→${r.newSpan.w.toFixed(1)} (${((r.wr - 1) * 100).toFixed(0)}%)   高 ${r.oldSpan.h.toFixed(1)}→${r.newSpan.h.toFixed(1)} (${((r.hr - 1) * 100).toFixed(0)}%)`)
}

fs.writeFileSync(path.join(__dirname, '_measure-report.json'), JSON.stringify(rows, null, 1))
console.log('\n明细已写入 _tools/_measure-report.json')
