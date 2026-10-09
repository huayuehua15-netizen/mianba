/**
 * 图标重复使用审计
 * ============================================================================
 * 用户反馈"还有很多图标都重复了"—— 这是可量化的真实缺陷，不是观感问题。
 *
 * ⚠️ 关键区分（第一版没做，导致把**正常设计**报成缺陷）：
 *   · 合理重复 = **导航/操作的可复用符号**，本来就该处处一致：
 *       chevron-right —— 每个可进入的列表行都该有一个（iOS 设置页同理）
 *       arrow-left    —— 每个页面的返回键
 *       close / check —— 关闭、选中
 *     这类重复正是"一致性"，改得五花八门反而更糟。
 *   · 问题重复 = **语义不同却共用同一图标**，让用户/维护者混淆：
 *       如设置页 `info-circle` ⓘ 曾同时表示「用户协议」「登录方式」「检查更新」，
 *       三个完全不同的东西长一个样 —— 这才是用户说的"图标都重复了"。
 *
 * 运行：node _tools/audit_icon_reuse.mjs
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

/** 可复用符号白名单：重复出现是正确的一致性，不算缺陷 */
const AFFORDANCE = new Set([
  'chevron-right', 'chevron-right-ash', 'chevron-right-gray', 'chevron-right-white',
  'chevron-down', 'chevron-down-gray', 'arrow-left', 'arrow-right', 'arrow-up', 'arrow-down',
  'close', 'close-ash', 'close-white', 'check', 'check-white', 'plus', 'minus', 'minus-white',
  'search', 'setting', 'more-horizontal',
  /* TTS 播报三态：主问题气泡与追问气泡各有**一个**播报钮，
     同一 affordance 在两个气泡上重复是正确的（不是语义冲突）。
     它们同时是 morph-icon 的降级 fallback，故一并计入。 */
  'play', 'pause-white', 'volume-deep'
])

console.log('图标重复使用审计')
console.log('='.repeat(78))

let totalDup = 0
let realProblems = 0
const report = []

for (const f of walk(SRC)) {
  const rel = path.relative(SRC, f)
  const code = stripComments(fs.readFileSync(f, 'utf8'))

  const counts = new Map()
  for (const m of code.matchAll(/ICONS\[['"]([a-z0-9\-]+)['"]\]/g)) {
    const n = m[1]
    counts.set(n, (counts.get(n) || 0) + 1)
  }
  // 动态键（如 ICONS[m.icon]）无法静态统计，单独标注
  const dynamic = [...code.matchAll(/ICONS\[(?!['"])/g)].length

  const dups = [...counts.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1])
  if (dups.length) {
    report.push({ rel, dups, dynamic })
    totalDup += dups.length
    realProblems += dups.filter(([n]) => !AFFORDANCE.has(n)).length
  }
}

report.sort((a, b) => (b.dups[0]?.[1] || 0) - (a.dups[0]?.[1] || 0))

for (const r of report) {
  const bad = r.dups.filter(([n]) => !AFFORDANCE.has(n))
  const ok = r.dups.filter(([n]) => AFFORDANCE.has(n))
  console.log(`\n${r.rel}`)
  for (const [icon, c] of bad) {
    console.log(`  🔴 ${icon.padEnd(20)} 用了 ${c} 次   ← 语义不同却共用，需要拆`)
  }
  for (const [icon, c] of ok) {
    console.log(`  ✅ ${icon.padEnd(20)} 用了 ${c} 次   （可复用符号，一致性正确）`)
  }
  if (r.dynamic) console.log(`  （另有 ${r.dynamic} 处动态键 ICONS[expr]，无法静态统计）`)
}

console.log('\n' + '='.repeat(78))
console.log(`涉及 ${report.length} 个文件，${totalDup} 个重复条目，其中**真问题 ${realProblems} 个**`)

/* 全局统计 */
console.log('\n=== 全局：被引用最多的图标 ===')
const global = new Map()
for (const f of walk(SRC)) {
  const code = stripComments(fs.readFileSync(f, 'utf8'))
  for (const m of code.matchAll(/ICONS\[['"]([a-z0-9\-]+)['"]\]/g)) {
    global.set(m[1], (global.get(m[1]) || 0) + 1)
  }
}
for (const [icon, c] of [...global.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
  const tag = AFFORDANCE.has(icon) ? '可复用符号' : '⚠️ 语义图标'
  console.log(`  ${icon.padEnd(22)} ${String(c).padStart(2)} 次   ${tag}`)
}

console.log(`\n${realProblems === 0 ? '✅ 无"语义不同却共用图标"的问题' : `⚠️ ${realProblems} 处需要拆分`}`)
process.exitCode = realProblems ? 1 : 0
