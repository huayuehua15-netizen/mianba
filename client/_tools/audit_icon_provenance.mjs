/**
 * 图标"血统"审计 —— 找出混在库里的**非同一套**图标
 * ============================================================================
 * 用户质疑："怎么感觉有些不是同一套的呢" —— 这个怀疑是对的，原因：
 * gen-icons.mjs 里曾有一份 KEEP 名单（chevron-right/down、plus、minus、
 * setting、setting-grid），它们在生成时**保留项目 v22 的手工几何**，没换成 Lucide。
 * v29 已清空 KEEP，全库统一 Lucide + 光学归一化。本脚本用于**守住**这个状态。
 *
 * 三项检查：
 *   ① 同形不同名（几何完全相同的两个条目 —— 浪费，且观感上就是重复）
 *   ② 非 Lucide 血统的图标（混血，观感不统一）
 *   ③ 光学尺寸离散度（归一化是否真的生效）
 *
 * ⚠️ 与 Lucide 比对时必须先把 Lucide 也做**同样的光学归一化**。
 * v29 起 svg-icons.js 里的几何是归一化后的（墨迹长边统一 20），
 * 直接拿 Lucide 原始几何比会全部误报"非 Lucide"。
 * 实现与审计必须用同一套变换 —— 这个坑本轮已经踩过一次。
 *
 * 运行：node _tools/audit_icon_provenance.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconToCubics, cubicsToPathD } from 'morphicons'
import * as L from 'lucide'
import { normalizeIconD, OPTICAL_TARGET } from './_morph-lib.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const REGISTRY = path.join(ROOT, 'src/utils/svg-icons.js')

/* ---------- 解析注册表 ---------- */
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

/* SVG 内部标记 → IconNode
 * ⚠️ 属性名必须允许数字：x1/x2/y1/y2 含数字，用 [a-zA-Z-]+ 会把坐标整条丢掉。 */
function toIconNode(inner) {
  const nodes = []
  for (const m of inner.matchAll(/<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const a of m[2].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    nodes.push([m[1], attrs])
  }
  return nodes
}

const reg = parseRegistry()
const names = Object.keys(reg).sort()
const baseOf = (n) => n.replace(/-(white|ash|gray|muted|danger)$/, '')

console.log('图标"血统"审计')
console.log('='.repeat(78))
console.log(`注册表共 ${names.length} 个条目`)

/* ---------- ① 同形不同名 ---------- */
/* 有意的"同形别名"：两个名字都**真的被页面引用**（一个都不能删），
 * 只是历史上给同一个 Lucide 图标起了两个名字。
 * 与"死条目冗余"（某个名字零引用、纯浪费）不同 —— 那种要退役，这种要登记豁免。
 *
 * 本轮实例：`volume`（设置页 ICONS.volume，点记法）与 `volume-deep`（面试页 TTS）
 * 都映射 Lucide Volume2，两个名字都在用。理想是统一改名，但改名要动两处页面，
 * 收益只是省 ~0.5KB —— 不抵风险，登记为有意别名，审计不再报。 */
const INTENTIONAL_ALIASES = new Set([
  ['volume', 'volume-deep'].sort().join('|')
])

const byGeom = new Map()
for (const n of names) {
  let k
  try { k = cubicsToPathD(iconToCubics(toIconNode(reg[n].inner))) } catch { continue }
  if (!byGeom.has(k)) byGeom.set(k, [])
  byGeom.get(k).push(n)
}

console.log('\n【一】几何完全相同的条目（同形不同名）')
let dupGroups = 0
for (const [k, group] of byGeom) {
  if (group.length < 2) continue
  const bases = [...new Set(group.map(baseOf))]
  if (bases.length < 2) continue   // 同 base 的颜色变体是预期内的
  const aliasKey = bases.sort().join('|')
  if (INTENTIONAL_ALIASES.has(aliasKey)) {
    console.log(`  ✅ ${bases.join(' == ')}   （有意别名：两个名字均被页面引用）`)
    continue
  }
  dupGroups++
  console.log(`  🔴 ${bases.join('  ==  ')}   （条目: ${group.join(', ')}）`)
}
if (!dupGroups) console.log('  ✅ 无死条目冗余（有意别名除外）')
if (!dupGroups) console.log('  ✅ 无（同 base 的颜色变体不计）')

/* ---------- ② 非 Lucide 血统 ---------- */
/* 先把 Lucide 全量做归一化指纹（与 svg-icons.js 同一变换）。
 *
 * ⚠️ 必须按**每个图标自己的 stroke-width** 建表，不能只用 sw=2。
 * 归一化公式是 k=(target−sw)/几何长边，sw 不同结果就不同：
 * `arrow-up` 的描边是 2.5（比别的粗，为了在深色 CTA 上够醒目），
 * 用 sw=2 去比就永远匹配不上，被误报成"非 Lucide"。
 * 现在按 sw ∈ {2, 2.5} 各建一份，比对时用产物里记录的 sw。 */
const lucideByGeomSw = new Map()   // `${sw}|${d}` → lucide 名
for (const name of Object.keys(L)) {
  if (!/^[A-Z]/.test(name)) continue
  const node = L[name]
  if (!Array.isArray(node)) continue
  for (const sw of [2, 2.5, 1.5, 1.75, 3]) {
    try {
      const k = `${sw}|${normalizeIconD(node, sw, OPTICAL_TARGET)}`
      if (!lucideByGeomSw.has(k)) lucideByGeomSw.set(k, name)
    } catch { /* 非图标数据，跳过 */ }
  }
}

console.log('\n【二】非 Lucide 血统的图标')
console.log(`  （Lucide 归一化指纹表 ${lucideByGeomSw.size} 条，覆盖 sw ∈ {1.5, 1.75, 2, 2.5, 3}）`)
const nonLucide = []
const bases = names.filter((n) => baseOf(n) === n)
for (const n of bases) {
  let k
  try { k = `${reg[n].sw}|${cubicsToPathD(iconToCubics(toIconNode(reg[n].inner)))}` } catch { nonLucide.push(n); continue }
  if (!lucideByGeomSw.has(k)) nonLucide.push(n)
}
if (!nonLucide.length) console.log('  ✅ 全部来自 Lucide（单一血统）')
else for (const n of nonLucide) console.log(`  🔴 ${n}`)
console.log(`  非 Lucide: ${nonLucide.length} / ${bases.length}`)

/* ---------- ③ 光学尺寸离散度 ---------- */
console.log('\n【三】光学尺寸离散度（归一化验收）')
function inkLong(inner, sw) {
  const cubics = iconToCubics(toIconNode(inner))
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const sub of cubics) {
    const p = sub.pts
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i]
      if (p[i] > x1) x1 = p[i]
      if (p[i + 1] < y0) y0 = p[i + 1]
      if (p[i + 1] > y1) y1 = p[i + 1]
    }
  }
  if (!Number.isFinite(x0)) return null
  return Math.max(x1 - x0, y1 - y0) + sw
}
const longs = bases.map((n) => inkLong(reg[n].inner, reg[n].sw)).filter((v) => v != null)
const min = Math.min(...longs), max = Math.max(...longs)
const mean = longs.reduce((s, v) => s + v, 0) / longs.length
const spread = (max - min) / mean
console.log(`  墨迹长边: ${min.toFixed(2)} ~ ${max.toFixed(2)}  均值 ${mean.toFixed(2)}  离散度 ${(spread * 100).toFixed(2)}%`)
console.log(`  目标值 ${OPTICAL_TARGET}`)
const spreadOk = spread < 0.01
if (!spreadOk) console.log(`  ⚠️ 离散度 >1%，归一化未完全生效`)
else console.log(`  ✅ 离散度 ≈0，同排图标视觉份量一致`)

/* ---------- 汇总 ---------- */
console.log('\n' + '='.repeat(78))
const problems = dupGroups + nonLucide.length + (spreadOk ? 0 : 1)
if (problems) {
  console.log(`⚠️ ${problems} 类问题：`)
  if (dupGroups) console.log(`   · ${dupGroups} 组同形不同名`)
  if (nonLucide.length) console.log(`   · ${nonLucide.length} 个非 Lucide 图标（混血）`)
  if (!spreadOk) console.log(`   · 光学尺寸离散度 ${(spread * 100).toFixed(2)}% > 1%`)
} else {
  console.log('✅ 单一血统 + 光学尺寸统一 + 无同形冗余')
}
process.exitCode = problems ? 1 : 0
