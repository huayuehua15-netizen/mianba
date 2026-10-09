/**
 * 图标引用完整性守卫 —— 防"退役/漏生成导致页面拿到 undefined"
 * ============================================================================
 * 用户真机截图发现：设置页「自动播报题目」的图标块是**空白**。
 *
 * 根因：gen-icons.mjs 的 RETIRED 清理只 grep 了 `ICONS['x']`（方括号记法），
 * 漏了 `ICONS.x`（点记法）。`volume` 在设置页正是点记法，被误判为"零引用"退役，
 * 页面 `ICONS.volume` 拿到 undefined → 空图标块。
 *
 * 本守卫扫描**全部页面/组件**，同时匹配两种记法：
 *   - 方括号：`ICONS['volume']` / `ICONS["volume"]`
 *   - 点记法：`ICONS.volume`
 * 凡是引用了但注册表里**不存在**的名字，一律报错退出。
 *
 * 这是 RETIRED 机制的**配套校验**：退役一个名字前必须跑这个脚本确认零引用。
 *
 * 运行：node _tools/check_icon_refs.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(__dirname, '..', 'src')

function walk(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(p))
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

const stripComments = (s) => s
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

/* 从注册表取全部存在的图标名 */
const regSrc = fs.readFileSync(path.join(SRC, 'utils', 'svg-icons.js'), 'utf8')
const existing = new Set()
for (const m of regSrc.matchAll(/'([A-Za-z0-9\-]+)':\s*"data:image\/svg/g)) {
  existing.add(m[1])
}

console.log('图标引用完整性检查')
console.log('='.repeat(60))
console.log(`注册表现有 ${existing.size} 个图标`)

/* 扫描页面/组件的引用（两种记法） */
const referenced = new Map()   // name → [{file, line}]
for (const f of walk(SRC)) {
  if (f.endsWith('svg-icons.js') || f.endsWith('morph-icons.js')) continue
  const code = stripComments(fs.readFileSync(f, 'utf8'))
  const rel = path.relative(SRC, f)
  code.split('\n').forEach((ln, i) => {
    // 方括号记法 ICONS['x'] / ICONS["x"]
    for (const m of ln.matchAll(/ICONS\[['"]([A-Za-z0-9\-]+)['"]\]/g)) {
      const n = m[1]
      if (!referenced.has(n)) referenced.set(n, [])
      referenced.get(n).push({ rel, line: i + 1, via: '[]' })
    }
    // 点记法 ICONS.x（属性访问，x 是合法标识符）
    for (const m of ln.matchAll(/ICONS\.([A-Za-z][A-Za-z0-9]*)\b/g)) {
      const n = m[1]
      if (!referenced.has(n)) referenced.set(n, [])
      referenced.get(n).push({ rel, line: i + 1, via: '.' })
    }
  })
}

console.log(`页面/组件引用了 ${referenced.size} 个不同名字`)

/* 凡是引用了但注册表没有的 = 缺失（会导致空白图标） */
let fail = 0
const missing = [...referenced.keys()].filter((n) => !existing.has(n))
if (missing.length) {
  console.log('\n⚠️ 引用了但注册表里不存在（页面会渲染成空白块）:')
  for (const n of missing.sort()) {
    const sites = referenced.get(n)
    console.log(`  🔴 ${n}  （${sites.length} 处引用）`)
    for (const s of sites.slice(0, 5)) {
      console.log(`     ${s.rel}:${s.line}  （${s.via === '[]' ? '方括号' : '点记法'}）`)
    }
    fail += sites.length
  }
} else {
  console.log('  ✅ 所有被引用的图标都存在于注册表')
}

console.log(`\n${fail === 0 ? '✅ 引用完整' : `⚠️ ${fail} 处引用了不存在的图标`}`)
process.exitCode = fail ? 1 : 0
