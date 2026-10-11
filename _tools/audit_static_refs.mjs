/** 静态资源引用完整性：代码里引用的 /static/xxx 是否真实存在（v30 上线检查） */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const files = walk(SRC).filter((f) => /\.(vue|js|json)$/.test(f))
const missing = new Map()
const referenced = new Set()

for (const f of files) {
  const c = fs.readFileSync(f, 'utf8')
  for (const m of c.matchAll(/["'`](\/static\/[^"'`\s)]+)["'`]/g)) {
    const rel = m[1]
    referenced.add(rel)
    if (!fs.existsSync(path.join(SRC, rel))) {
      if (!missing.has(rel)) missing.set(rel, [])
      missing.get(rel).push(path.relative(ROOT, f))
    }
  }
}

console.log(`\n[static-audit] 引用了 ${referenced.size} 个 /static 资源\n`)
if (missing.size === 0) {
  console.log('  ✅ 全部存在\n')
} else {
  console.log(`  ❌ ${missing.size} 个引用缺失：`)
  for (const [r, list] of missing) {
    console.log(`     ${r}`)
    for (const f of [...new Set(list)].slice(0, 3)) console.log(`        ← ${f}`)
  }
  console.log('')
}

/* 反查：static 下有没有从未被引用的文件（可能是死资源，不影响上线，仅提示） */
const statics = walk(path.join(SRC, 'static')).map((f) => '/' + path.relative(SRC, f).replace(/\\/g, '/'))
const unused = statics.filter((s) => !referenced.has(s))
console.log(`  static 下共 ${statics.length} 个文件，未被代码直接引用 ${unused.length} 个`)
if (unused.length && unused.length <= 30) unused.forEach((u) => console.log(`     (未引用) ${u}`))
console.log('')

process.exit(missing.size === 0 ? 0 : 1)
