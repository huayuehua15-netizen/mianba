// 定时器泄漏审计：统计每个文件 setInterval/setTimeout 与 clear* 的配对情况
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === '_deprecated') continue
      walk(p, out)
    } else if (/\.(vue|js)$/.test(e.name)) out.push(p)
  }
  return out
}

const rows = []
for (const f of walk(SRC)) {
  const src = fs.readFileSync(f, 'utf8')
  const si = (src.match(/setInterval\(/g) || []).length
  const st = (src.match(/setTimeout\(/g) || []).length
  const ci = (src.match(/clearInterval\(/g) || []).length
  const ct = (src.match(/clearTimeout\(/g) || []).length
  const unmount = /onUnmounted|onUnload|beforeUnmount/.test(src)
  if (si + st === 0) continue
  rows.push({
    file: path.relative(ROOT, f),
    si, st, ci, ct, unmount,
    risky: (si > ci) && !unmount
  })
}

rows.sort((a, b) => (b.si - b.ci) - (a.si - a.ci))
console.log('[timer-audit] 含定时器的文件（si=setInterval st=setTimeout ci=clearInterval ct=clearTimeout）\n')
console.log('  文件'.padEnd(58) + 'si  st  ci  ct  有清理生命周期  风险')
for (const r of rows) {
  const flag = r.si > r.ci && !r.unmount ? '  <== 疑似泄漏' : ''
  console.log(
    '  ' + r.file.padEnd(56) +
    String(r.si).padStart(2) + '  ' + String(r.st).padStart(2) + '  ' +
    String(r.ci).padStart(2) + '  ' + String(r.ct).padStart(2) + '  ' +
    (r.unmount ? '是' : '否').padEnd(14) + flag
  )
}
const risky = rows.filter((r) => r.si > r.ci && !r.unmount)
console.log(`\n疑似 setInterval 未清理且无卸载钩子: ${risky.length} 个文件`)
