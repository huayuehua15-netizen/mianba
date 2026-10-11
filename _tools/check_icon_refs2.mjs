/**
 * 图标引用完整性（v30 上线检查）
 * ------------------------------------------------------------------
 * 图标是**编译期内联的 SVG data-URL**（client/src/utils/svg-icons.js）。
 * 一旦页面引用了不存在的键，运行时会得到 `undefined` 作为 <image src>，
 * 表现为**图标位置整块空白** —— 不报错、不崩溃，但用户看得见，
 * 属于最典型的「上线后才发现」类缺陷。
 *
 * ⚠️ 必须同时检查两种记法（历史事故：只查了一种，漏掉点记法导致图标空白）：
 *   ICONS['arrow-left']   括号记法
 *   ICONS.arrowLeft       点记法
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')
const ICONS_FILE = path.join(SRC, 'utils', 'svg-icons.js')

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|js)$/.test(e.name)) out.push(p)
  }
  return out
}

const iconSrc = fs.readFileSync(ICONS_FILE, 'utf8')

/* svg-icons.js 的导出形态决定了「哪些键算已定义」 */
const defined = new Set()
// export const ICONS = { key: ..., 'kebab-key': ... }
for (const m of iconSrc.matchAll(/^\s*['"]?([A-Za-z0-9_-]+)['"]?\s*:/gm)) defined.add(m[1])
// export const xxx = ...
for (const m of iconSrc.matchAll(/export\s+const\s+([A-Za-z0-9_]+)/g)) defined.add(m[1])
// 形如  arrowLeft,  的简写成员（无冒号）
for (const m of iconSrc.matchAll(/^\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*,\s*$/gm)) defined.add(m[1])

const missing = new Map()

for (const f of walk(SRC)) {
  if (f === ICONS_FILE) continue
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const c = fs.readFileSync(f, 'utf8')
  // 括号记法
  for (const m of c.matchAll(/ICONS\s*\[\s*['"]([^'"]+)['"]\s*\]/g)) {
    if (!defined.has(m[1])) {
      if (!missing.has(m[1])) missing.set(m[1], new Set())
      missing.get(m[1]).add(`${rel} (ICONS['${m[1]}'])`)
    }
  }
  // 点记法
  for (const m of c.matchAll(/ICONS\.([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    if (!defined.has(m[1])) {
      if (!missing.has(m[1])) missing.set(m[1], new Set())
      missing.get(m[1]).add(`${rel} (ICONS.${m[1]})`)
    }
  }
}

console.log(`\n[icon-audit] svg-icons 定义 ${defined.size} 个键，扫描 ${walk(SRC).length} 个文件\n`)
if (missing.size === 0) {
  console.log('  ✅ 所有 ICONS 引用都有定义\n')
  process.exit(0)
}
console.log(`  ❌ ${missing.size} 个图标引用未定义（运行时表现为图标位置空白）：\n`)
for (const [k, where] of missing) {
  console.log(`     ICONS['${k}']`)
  for (const w of [...where].slice(0, 4)) console.log(`        ← ${w}`)
}
console.log('')
process.exit(1)
