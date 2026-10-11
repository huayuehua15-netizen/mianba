/**
 * 交互反馈守卫 v3 —— 逐标签判定，补上「CSS :active 兜底」
 *
 * v1 教训：逐行正则会漏报（uniapp 一个标签常跨 4~6 行）→ v2 拍平标签后修好。
 * v2 教训：只认 hover-class 会误报 —— 小程序里 `<view>` 的 `:active` 伪类
 *          同样会触发，很多元素是用 CSS :active 而非 hover-class 做反馈的。
 * v3 做法：拍平标签 → 若缺 hover-class，再去 <style> 里找同名 class 的 :active
 *         规则，两者皆无才算真缺失。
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

/** 该文件里，这个 class 是否存在 `:active` 规则 */
function hasActiveRule(style, cls) {
  const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\.${esc}[^{]*:active\\s*\\{`).test(style)
}

const STRUCTURAL = /@click\.(stop|self)|@click="noop"|catchtouchmove/
const findings = []

for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const src = fs.readFileSync(file, 'utf8')
  const tpl = src.match(/<template>([\s\S]*?)<\/template>/)
  if (!tpl) continue
  const styles = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')

  const tags = tpl[1].match(/<[a-zA-Z][^>]*>/g) || []
  let offset = src.indexOf(tpl[0])
  for (const tag of tags) {
    offset = src.indexOf(tag, offset)
    const line = src.slice(0, offset).split(/\r?\n/).length
    offset += tag.length

    if (!/@(?:click|tap)="/.test(tag)) continue
    if (STRUCTURAL.test(tag)) continue
    if (/hover-class|hover-stay-time/.test(tag)) continue

    const cls = (tag.match(/class="([^"]*)"/) || [, ''])[1]
    if (!cls) continue
    // 逐个 class 检查（class 串可能有 anim-in d3 之类的修饰类）
    const names = cls.split(/\s+/).filter((c) => c && !/^(anim-in|d\d|light|show|active|open|on)$/.test(c))
    if (!names.length) continue
    if (names.some((c) => hasActiveRule(styles, c))) continue

    findings.push({ rel, line, cls })
  }
}

console.log(`\n[hover-audit v3] 缺按压反馈（hover-class 与 :active 皆无）：${findings.length}\n`)
const byFile = findings.reduce((a, f) => ((a[f.rel] ||= []).push(f), a), {})
for (const [rel, list] of Object.entries(byFile)) {
  console.log(`── ${rel}`)
  for (const f of list) console.log(`   :${String(f.line).padStart(5)}  .${f.cls}`)
  console.log('')
}
