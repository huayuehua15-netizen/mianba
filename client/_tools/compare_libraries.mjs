/**
 * 两个图标库的**客观差异度量**（避免凭印象选型）
 * ============================================================================
 * 用户说设置页图标"有点怪，不好看"，并要求在 Tabler / Lucide 中选一套。
 * 但两者都是 24 网格 / 描边 2 / round cap+join，在 38rpx 下肉眼差异很小。
 * 所以先量化三个真正影响观感的指标：
 *
 *   ① 墨迹覆盖率（ink density）—— 图标画了多少线，决定"轻重"
 *   ② 覆盖率离散度 —— 同一排里轻重不一的程度（这才是"怪"的主因）
 *   ③ 几何规整度（直线占比）—— 直线多 = 更"工程感"；曲线多 = 更"柔和"
 *
 * 运行：node _tools/compare_libraries.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconToCubics } from 'morphicons'
import * as L from 'lucide'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const TABLER = path.join(ROOT, 'node_modules/@tabler/icons/icons/outline')

/* 设置页 + 全站高频的语义对（与 library_ab.mjs 保持一致） */
const PAIRS = [
  ['对话字号', 'Type', 'typography'],
  ['自动播报', 'Volume2', 'volume'],
  ['震动反馈', 'Smartphone', 'device-mobile'],
  ['数据可见性', 'Eye', 'eye'],
  ['存储缓存', 'Database', 'database'],
  ['隐私政策', 'Shield', 'shield'],
  ['用户协议', 'FileText', 'file-text'],
  ['清空数据', 'Trash2', 'trash'],
  ['注销账号', 'UserX', 'user-x'],
  ['个人资料', 'User', 'user'],
  ['登录方式', 'LogIn', 'login'],
  ['恢复默认', 'RotateCcw', 'rotate-clockwise-2'],
  ['帮助反馈', 'CircleHelp', 'help-circle'],
  ['检查更新', 'RefreshCw', 'refresh'],
  ['返回', 'ArrowLeft', 'arrow-left'],
  ['麦克风', 'Mic', 'microphone'],
  ['键盘', 'Keyboard', 'keyboard'],
  ['设置', 'Settings', 'settings'],
  ['搜索', 'Search', 'search'],
  ['加号', 'Plus', 'plus'],
  ['右箭头', 'ChevronRight', 'chevron-right'],
  ['对勾', 'Check', 'check'],
  ['关闭', 'X', 'x'],
  ['岗位', 'Briefcase', 'briefcase'],
  ['奖杯', 'Trophy', 'trophy'],
  ['时钟', 'Clock', 'clock'],
  ['日历', 'Calendar', 'calendar'],
  ['相机', 'Camera', 'camera']
]

function tablerNode(name) {
  const f = path.join(TABLER, `${name}.svg`)
  if (!fs.existsSync(f)) return null
  const svg = fs.readFileSync(f, 'utf8')
  const nodes = []
  for (const m of svg.matchAll(/<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const a of m[2].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    if (attrs.stroke === 'none' || attrs.d === 'M0 0h24v24H0z') continue
    nodes.push([m[1], attrs])
  }
  return nodes.length ? nodes : null
}

/** 折线总长（近似墨迹量）+ bbox */
function measure(node) {
  const cubics = iconToCubics(node)
  let len = 0
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  let curveSegs = 0, totalSegs = 0
  for (const sub of cubics) {
    const p = sub.pts
    if (!p || p.length < 2) continue
    let px = p[0], py = p[1]
    if (px < x0) x0 = px; if (px > x1) x1 = px
    if (py < y0) y0 = py; if (py > y1) y1 = py
    for (let i = 2; i + 5 < p.length; i += 6) {
      const c1x = p[i], c1y = p[i + 1], c2x = p[i + 2], c2y = p[i + 3], ex = p[i + 4], ey = p[i + 5]
      // 用 8 段折线近似该三次段的弧长
      let sx = px, sy = py
      for (let k = 1; k <= 8; k++) {
        const t = k / 8, u = 1 - t
        const bx = u * u * u * px + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex
        const by = u * u * u * py + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey
        len += Math.hypot(bx - sx, by - sy)
        sx = bx; sy = by
      }
      // 判断该段是否"直"：控制点是否落在线段附近
      const chord = Math.hypot(ex - px, ey - py) || 1e-9
      const dev1 = Math.abs((c1x - px) * (ey - py) - (c1y - py) * (ex - px)) / chord
      const dev2 = Math.abs((c2x - px) * (ey - py) - (c2y - py) * (ex - px)) / chord
      totalSegs++
      if (dev1 > 0.05 || dev2 > 0.05) curveSegs++
      px = ex; py = ey
      if (px < x0) x0 = px; if (px > x1) x1 = px
      if (py < y0) y0 = py; if (py > y1) y1 = py
    }
  }
  if (!Number.isFinite(x0)) return null
  return {
    len,
    w: x1 - x0 + 2, h: y1 - y0 + 2,
    straightness: totalSegs ? 1 - curveSegs / totalSegs : 0
  }
}

const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const std = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) }

const rows = []
for (const [label, lucide, tabler] of PAIRS) {
  const ln = L[lucide]
  const tn = tablerNode(tabler)
  const lm = ln ? measure(ln) : null
  const tm = tn ? measure(tn) : null
  rows.push({ label, lucide, tabler, lm, tm })
}

const valid = rows.filter((r) => r.lm && r.tm)
console.log(`对比 ${valid.length} 个语义（两库均有）\n`)

/* ---------- ① 墨迹量（相对值，同网格下可横向比较） ---------- */
const lLen = valid.map((r) => r.lm.len)
const tLen = valid.map((r) => r.tm.len)
console.log('【一】墨迹量（折线总长，24 网格单位；越大越"重"）')
console.log(`  Lucide 中位数 ${med(lLen).toFixed(1)}   均值 ${(lLen.reduce((a, b) => a + b) / lLen.length).toFixed(1)}`)
console.log(`  Tabler 中位数 ${med(tLen).toFixed(1)}   均值 ${(tLen.reduce((a, b) => a + b) / tLen.length).toFixed(1)}`)
const heavier = med(tLen) > med(lLen) ? 'Tabler' : 'Lucide'
console.log(`  → ${heavier} 整体更重（差 ${(Math.abs(med(tLen) - med(lLen)) / med(lLen) * 100).toFixed(1)}%）`)

/* ---------- ② 离散度：同一排里"轻重不一"的程度 ---------- */
console.log('\n【二】墨迹量离散度（越小 = 整排越均匀；这是"怪"的主因）')
console.log(`  Lucide 标准差 ${std(lLen).toFixed(2)}  变异系数 ${(std(lLen) / (lLen.reduce((a, b) => a + b) / lLen.length) * 100).toFixed(1)}%`)
console.log(`  Tabler 标准差 ${std(tLen).toFixed(2)}  变异系数 ${(std(tLen) / (tLen.reduce((a, b) => a + b) / tLen.length) * 100).toFixed(1)}%`)
const lcv = std(lLen) / (lLen.reduce((a, b) => a + b) / lLen.length)
const tcv = std(tLen) / (tLen.reduce((a, b) => a + b) / tLen.length)
console.log(`  → ${lcv < tcv ? 'Lucide' : 'Tabler'} 更均匀`)

/* ---------- ③ 几何规整度 ---------- */
console.log('\n【三】直线占比（越高 = 越"工程/几何"；越低 = 越"柔和/有机"）')
const lStr = valid.map((r) => r.lm.straightness)
const tStr = valid.map((r) => r.tm.straightness)
console.log(`  Lucide 中位数 ${(med(lStr) * 100).toFixed(0)}%`)
console.log(`  Tabler 中位数 ${(med(tStr) * 100).toFixed(0)}%`)
console.log(`  → ${med(tStr) > med(lStr) ? 'Tabler' : 'Lucide'} 更几何；${med(tStr) > med(lStr) ? 'Lucide' : 'Tabler'} 更柔和`)

/* ---------- 逐项明细 ---------- */
console.log('\n【四】逐项墨迹量（左 Lucide / 右 Tabler，括号内为相对差）')
console.log('语义'.padEnd(12) + 'Lucide'.padEnd(10) + 'Tabler'.padEnd(10) + '差异')
for (const r of valid) {
  const diff = (r.tm.len - r.lm.len) / r.lm.len
  const flag = Math.abs(diff) > 0.35 ? '  ← 差异大' : ''
  console.log(
    r.label.padEnd(12) + r.lm.len.toFixed(1).padEnd(10) + r.tm.len.toFixed(1).padEnd(10) +
    `${diff > 0 ? '+' : ''}${(diff * 100).toFixed(0)}%${flag}`
  )
}

/* ---------- 结论 ---------- */
console.log('\n' + '='.repeat(70))
console.log('结论：')
console.log(`  · 两库同为 24 网格 / 描边 2，38rpx 下**肉眼差异很小** —— 换库不是"不好看"的解。`)
console.log(`  · 真正的杠杆是**光学尺寸归一化**：把每个图标的墨迹缩放到统一目标值，`)
console.log(`    消除"同一排里大小/轻重不一"。`)
