/**
 * 页面留白与浮层层级普查（v30 候选缺陷验证）
 * ------------------------------------------------------------------
 * 只做「测量」，不下结论。把每页的实际数值摊开，
 * 由人来判断哪些是真瑕疵、哪些是合理差异。
 *
 * ⚠️ 上一版教训：正则跨文件匹配导致 index.vue 的结果重复出现 12 次
 *    （因为它被 12 次 <style> 块扫描命中）。本版严格按文件独立解析。
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

const pages = walk(path.join(SRC, 'pages')).sort()

console.log('\n══ 1. 页面根容器左右留白 ══\n')
const padTally = {}
for (const f of pages) {
  const src = fs.readFileSync(f, 'utf8')
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  // 只取该文件自己的最后一个 style 块（页面主体样式）
  const styles = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1])
  const css = styles.join('\n')
  const found = []
  for (const sel of ['page', 'page-shell']) {
    const re = new RegExp(`\\.${sel}\\s*\\{([^}]*)\\}`, 'g')
    let m
    while ((m = re.exec(css))) {
      const blk = m[1]
      const pl = blk.match(/(?<![\w-])padding:\s*([^;]+);/)
      const l = blk.match(/(?<![\w-])padding-left:\s*([^;]+);/)
      if (pl || l) found.push((pl || l)[1].trim())
    }
  }
  const uniq = [...new Set(found)]
  uniq.forEach((v) => (padTally[v] = (padTally[v] || 0) + 1))
  console.log(`  ${rel.split('/').slice(-2).join('/').padEnd(28)} ${uniq.join('  |  ') || '(继承全局)'}`)
}
console.log('\n  ── 取值分布 ──')
Object.entries(padTally)
  .sort((a, b) => b[1] - a[1])
  .forEach(([v, n]) => console.log(`     ${String(n).padStart(2)} 页  ${v}`))

console.log('\n\n══ 2. 全站 z-index 分布（浮层时序）══\n')
const zTally = {}
for (const f of walk(SRC)) {
  const src = fs.readFileSync(f, 'utf8')
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  for (const m of src.matchAll(/z-index:\s*(\d+)/g)) {
    const z = m[1]
    ;(zTally[z] ||= []).push(rel)
  }
}
Object.entries(zTally)
  .sort((a, b) => Number(b[0]) - Number(a[0]))
  .forEach(([z, list]) => {
    const uniq = [...new Set(list)]
    console.log(`  z=${z.padStart(4)}  ${String(uniq.length).padStart(2)} 处  ${uniq.slice(0, 3).join(', ')}`)
  })

console.log('\n\n══ 3. 固定底栏：为滚动内容预留的底部留白 vs 底栏实际高度 ══\n')
for (const f of pages) {
  const src = fs.readFileSync(f, 'utf8')
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const reserve = src.match(/padding[^;]*calc\((\d+)rpx\s*\+\s*env\(safe-area-inset-bottom\)\)/g)
  const footer = src.match(/\.(?:footer|input-area|bottom-bar)[\s\S]{0,400}?height:\s*(\d+)rpx/)
  const footerPad = src.match(/\.(?:footer|input-area|bottom-bar)\s*\{[^}]*padding:\s*([^;]+);/)
  if (reserve || footer || footerPad) {
    const r = reserve ? [...new Set(reserve)].join(' ') : '-'
    const h = footer ? `${footer[1]}rpx` : '-'
    const p = footerPad ? footerPad[1].trim() : '-'
    console.log(`  ${rel.split('/').slice(-2).join('/').padEnd(28)} 预留:${r.padEnd(42)} 高:${h.padEnd(8)} padding:${p}`)
  }
}

console.log('\n\n══ 4. 区块间距（基座铁律：区块间距 ≥ 48rpx）══\n')
for (const f of pages) {
  const src = fs.readFileSync(f, 'utf8')
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const hits = []
  for (const m of src.matchAll(/\.(?:section|block|group)\s*\{[^}]*margin-bottom:\s*(\d+)rpx/g)) {
    const v = Number(m[1])
    if (v > 0 && v < 48) hits.push(v)
  }
  if (hits.length) {
    console.log(`  ${rel.split('/').slice(-2).join('/').padEnd(28)} 越铁律: ${[...new Set(hits)].sort((a,b)=>a-b).join('rpx, ')}rpx`)
  }
}
console.log('')
