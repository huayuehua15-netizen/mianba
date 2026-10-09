/**
 * 图标库 A/B 选型对比：Lucide vs Tabler
 * ============================================================================
 * 用户要求"统一为 Tabler 或 Lucide 中更好看的一套"，并且觉得设置页图标"有点怪"。
 * 选型不该靠感觉描述，应该把**同一批图标**用两个库各渲染一遍并排看。
 *
 * 做法：
 *   1. 取项目实际用到的全部图标语义（按设置页 + 全站高频）
 *   2. 为每个语义在 Lucide 与 Tabler 各找对应图标
 *   3. 按**真机显示尺寸**（44rpx ≈ 22px，图标块内）并排渲染
 *   4. 输出对比图 + 缺失/差异清单
 *
 * 产出：_tools/library-ab.png
 * 运行：node _tools/library_ab.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconToCubics, resamplePath } from 'morphicons'
import * as L from 'lucide'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const TABLER = path.join(ROOT, 'node_modules/@tabler/icons/icons/outline')

/* ---------- 语义 → 两个库的图标名 ---------- */
// 覆盖设置页 11 行 + 全站高频，便于一次选定
const MAP = [
  // 设置页
  ['用户协议', 'FileText', 'file-text'],
  ['登录方式', 'LogIn', 'login'],
  ['检查更新', 'RefreshCw', 'refresh'],
  ['数据可见性', 'Eye', 'eye'],
  ['存储与缓存', 'Database', 'database'],
  ['隐私政策', 'Shield', 'shield'],
  ['清空数据', 'Trash2', 'trash'],
  ['注销账号', 'UserX', 'user-x'],
  ['个人资料', 'User', 'user'],
  ['恢复默认', 'RotateCcw', 'rotate-clockwise-2'],
  ['帮助反馈', 'CircleHelp', 'help-circle'],
  ['保留进度', 'Bookmark', 'bookmark'],
  ['自定义题', 'SquarePen', 'edit'],
  ['对话字号', 'Type', 'typography'],
  ['自动播报', 'Volume2', 'volume'],
  ['震动反馈', 'Smartphone', 'device-mobile'],
  // 全站高频
  ['返回', 'ArrowLeft', 'arrow-left'],
  ['麦克风', 'Mic', 'microphone'],
  ['键盘', 'Keyboard', 'keyboard'],
  ['设置', 'Settings', 'settings'],
  ['搜索', 'Search', 'search'],
  ['加号', 'Plus', 'plus'],
  ['减号', 'Minus', 'minus'],
  ['右箭头', 'ChevronRight', 'chevron-right'],
  ['下箭头', 'ChevronDown', 'chevron-down'],
  ['对勾', 'Check', 'check'],
  ['关闭', 'X', 'x'],
  ['岗位', 'Briefcase', 'briefcase'],
  ['旗帜', 'Flag', 'flag'],
  ['火焰', 'Flame', 'flame'],
  ['星标', 'Star', 'star'],
  ['奖杯', 'Trophy', 'trophy'],
  ['盾牌', 'Shield', 'shield'],
  ['时钟', 'Clock', 'clock'],
  ['日历', 'Calendar', 'calendar'],
  ['相机', 'Camera', 'camera'],
  ['喇叭', 'Volume2', 'volume'],
  ['退出', 'LogOut', 'logout'],
  ['闪电', 'Zap', 'bolt'],
  ['靶心', 'Target', 'target'],
  ['学士帽', 'GraduationCap', 'school'],
  ['列表', 'List', 'list'],
  ['笔', 'PenLine', 'pencil'],
  ['数据库', 'Database', 'database'],
  ['手机', 'Smartphone', 'device-mobile'],
  ['播放', 'Play', 'player-play'],
  ['暂停', 'Pause', 'player-pause']
]

/* ---------- 取 Tabler 折线（直接解析 SVG 文件） ---------- */
function tablerPolys(name, n = 28) {
  const f = path.join(TABLER, `${name}.svg`)
  if (!fs.existsSync(f)) return null
  const svg = fs.readFileSync(f, 'utf8')
  // Tabler 的 SVG 里第一个 <path stroke="none" d="M0 0h24v24H0z"> 是占位背景，必须剔除
  const nodes = []
  for (const m of svg.matchAll(/<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const a of m[2].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    // 跳过 stroke="none" 的占位路径
    if (attrs.stroke === 'none') continue
    if (attrs.d === 'M0 0h24v24H0z') continue
    nodes.push([m[1], attrs])
  }
  if (!nodes.length) return null
  try {
    return iconToCubics(nodes).map((c) => {
      const a = Array.from(resamplePath(c, n))
      const pts = []
      for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i + 1]])
      return pts
    })
  } catch (e) {
    return { error: e.message }
  }
}

/* ---------- 取 Lucide 折线 ---------- */
function lucidePolys(name, n = 28) {
  const node = L[name]
  if (!node) return null
  try {
    return iconToCubics(node).map((c) => {
      const a = Array.from(resamplePath(c, n))
      const pts = []
      for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i + 1]])
      return pts
    })
  } catch (e) {
    return { error: e.message }
  }
}

/* ---------- 度量：几何 bbox（含描边外扩），用于判定视觉重量 ---------- */
function span(polys, sw = 2) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const poly of polys) {
    for (const [x, y] of poly) {
      if (x < x0) x0 = x; if (x > x1) x1 = x
      if (y < y0) y0 = y; if (y > y1) y1 = y
    }
  }
  if (!Number.isFinite(x0)) return null
  return { w: x1 - x0 + sw, h: y1 - y0 + sw, segs: polys.length }
}

/* ---------- 输出数据供 Python 渲染 ---------- */
const out = []
for (const [label, lucide, tabler] of MAP) {
  const lp = lucidePolys(lucide)
  const tp = tablerPolys(tabler)
  out.push({
    label,
    lucide: { name: lucide, polys: lp && !lp.error ? lp : null, err: lp && lp.error ? lp.error : (lp ? null : 'NO_EXPORT'), span: lp && !lp.error ? span(lp) : null },
    tabler: { name: tabler, polys: tp && !tp.error ? tp : null, err: tp && tp.error ? tp.error : (tp ? null : 'NO_FILE'), span: tp && !tp.error ? span(tp) : null }
  })
}

fs.writeFileSync(path.join(__dirname, '_ab-data.json'), JSON.stringify(out), 'utf8')

/* ---------- 控制台小结 ---------- */
const missT = out.filter((x) => !x.tabler.polys)
const missL = out.filter((x) => !x.lucide.polys)
console.log(`对比 ${out.length} 个语义`)
console.log(`Tabler 缺失 ${missT.length} 个: ${missT.map((x) => `${x.label}(${x.tabler.name})`).join(', ') || '无'}`)
console.log(`Lucide 缺失 ${missL.length} 个: ${missL.map((x) => `${x.label}(${x.lucide.name})`).join(', ') || '无'}`)

// 视觉重量：span 中位数（越大越"满"，越小越"轻"）
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const lSpans = out.filter((x) => x.lucide.span).map((x) => Math.max(x.lucide.span.w, x.lucide.span.h))
const tSpans = out.filter((x) => x.tabler.span).map((x) => Math.max(x.tabler.span.w, x.tabler.span.h))
console.log(`\n视觉重量（几何 bbox 长边中位数，24 网格）`)
console.log(`  Lucide: ${med(lSpans).toFixed(2)}`)
console.log(`  Tabler: ${med(tSpans).toFixed(2)}`)
console.log(`  → ${med(tSpans) > med(lSpans) ? 'Tabler 整体更满/更重' : 'Lucide 整体更满/更重'}`)

const lSeg = out.filter((x) => x.lucide.span).map((x) => x.lucide.span.segs)
const tSeg = out.filter((x) => x.tabler.span).map((x) => x.tabler.span.segs)
console.log(`\n图元数量（子路径数中位数，越多越"繁"）`)
console.log(`  Lucide: ${med(lSeg)}`)
console.log(`  Tabler: ${med(tSeg)}`)

console.log('\n数据已写入 _tools/_ab-data.json')
