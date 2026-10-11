/**
 * 可点元素触控热区普查（v30 候选缺陷验证）
 * ------------------------------------------------------------------
 * 微信官方建议的可点元素最小触控尺寸是 44pt（≈ 88rpx @750 基准 / 375pt 机型）。
 * 低于这个值，用户点不准 —— 这不是"审美"问题，是**可用性**问题，
 * 而且在小屏/大字体下会真的点不中。
 *
 * 判定方式：拍平 <template> 的每个标签 → 取它的 class → 在 <style> 里
 * 找同名规则的 width/height/min-width/min-height → 算短边。
 * ⚠️ 只报「有明确尺寸声明」的；靠内容撑开的不猜（宁可漏报不误报）。
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')
const MIN_TOUCH_RPX = 88   // 44pt @750 设计基准

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

const findings = []

for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const src = fs.readFileSync(file, 'utf8')
  const tpl = src.match(/<template>([\s\S]*?)<\/template>/)
  if (!tpl) continue
  const css = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')

  // 收集该文件里所有 class 的显式尺寸
  const sizeOf = (cls) => {
    const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`\\.${esc}(?![-\\w])[^{]*\\{([^}]*)\\}`, 'g')
    let m
    while ((m = re.exec(css))) {
      const blk = m[1]
      const num = (re2) => { const x = blk.match(re2); return x ? Number(x[1]) : null }
      const w = num(/width:\s*(\d+)rpx/)
      const h = num(/height:\s*(\d+)rpx/)
      const mw = num(/min-width:\s*(\d+)rpx/)
      const mh = num(/min-height:\s*(\d+)rpx/)
      const padY = num(/padding:\s*(\d+)rpx/)
      if (h != null) return { short: Math.min(w ?? 9999, h), src: `${w ?? '-'}×${h}` }
      if (mh != null) return { short: Math.min(w ?? 9999, mh), src: `h${mh}` }
      if (w != null && padY != null) return { short: Math.min(w, h ?? 9999), src: `w${w}+pad${padY}` }
      if (w != null) return { short: w, src: `w${w}` }
    }
    return null
  }

  const tags = tpl[1].match(/<[a-zA-Z][^>]*>/g) || []
  for (const tag of tags) {
    if (!/@(?:click|tap)="/.test(tag)) continue
    if (/@click\.(stop|self)|@click="noop"|catchtouchmove/.test(tag)) continue
    const cls = (tag.match(/class="([^"]*)"/) || [, ''])[1]
    if (!cls) continue
    const names = cls.split(/\s+/).filter((c) => c && !/^(anim-in|d\d|light|show|active|open|on|no-anim|red|dim)$/.test(c))
    for (const n of names) {
      const s = sizeOf(n)
      if (s && s.short < MIN_TOUCH_RPX) {
        findings.push({ rel, cls: n, size: s.src, short: s.short })
      }
    }
  }
}

console.log(`\n[touch-audit] 可点元素短边 < ${MIN_TOUCH_RPX}rpx (44pt)：${findings.length}\n`)
const byFile = findings.reduce((a, f) => ((a[f.rel] ||= []).push(f), a), {})
for (const [rel, list] of Object.entries(byFile)) {
  console.log(`── ${rel}`)
  for (const f of list) {
    console.log(`   .${f.cls.padEnd(24)} ${f.size.padEnd(14)} 短边 ${f.short}rpx (${(f.short * 0.5).toFixed(0)}px)`)
  }
  console.log('')
}
