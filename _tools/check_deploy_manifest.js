// 部署清单完整性检查：DEFAULT_FILES 是否覆盖了全部会产生产物行为的源文件
const fs = require('fs')
const path = require('path')

const py = fs.readFileSync('scripts/deploy-backend.py', 'utf8')
const block = py.match(/DEFAULT_FILES = \[([\s\S]*?)\n\]/)
if (!block) { console.log('未找到 DEFAULT_FILES'); process.exit(1) }
const listed = new Set([...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]))

const walk = (d, base = '') => {
  const out = []
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    const rel = base ? base + '/' + e.name : e.name
    if (e.isDirectory()) out.push(...walk(p, rel))
    else if (e.name.endsWith('.js')) out.push(rel)
  }
  return out
}

const actual = walk('server/src')
const missing = actual.filter((f) => !listed.has(f))
const stale = [...listed].filter((f) => !actual.includes(f))

console.log('\n[deploy-manifest] 部署清单完整性\n')
console.log(`  server/src 源文件 = ${actual.length}`)
console.log(`  DEFAULT_FILES 条目 = ${listed.size}`)

console.log(`\n  ❌ 源码存在但不在部署清单（${missing.length}）—— 这些文件的改动【不会上线】:`)
for (const f of missing) console.log(`     ${f}`)

if (stale.length) {
  console.log(`\n  ⚠️  清单有但源码已不存在（${stale.length}）:`)
  for (const f of stale) console.log(`     ${f}`)
}

// 只把「会跑到线上的运行时代码」算作硬失败；seed 与纯工具文件另计
const RUNTIME_CRITICAL = /^(controllers|services|routes|middleware|models|utils|config)\//
const criticalMissing = missing.filter((f) => RUNTIME_CRITICAL.test(f))
console.log(`\n  其中【运行时代码】缺失 = ${criticalMissing.length}`)
for (const f of criticalMissing) console.log(`     ${f}`)

console.log('')
process.exit(criticalMissing.length === 0 ? 0 : 1)
