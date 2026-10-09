// 严格核验：页面里是否还有**真实的**文字箭头 ›（排除注释内的说明文字）
//
// 为什么需要专门做这件事：第一版用"行首是否以注释符号开头"来判断，
// 但 HTML/CSS 注释是**跨行**的 —— 注释块的第 2 行不以 <!-- 开头，
// 于是被误报成"实际代码"。正确做法是先把注释整块剥掉再找。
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

/** 剥掉 HTML 注释与 CSS/JS 块注释、行注释 */
function stripComments(s) {
  return s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const ARROWS = ['›', '‹', '⌄', '⌃']
let fail = 0
let scanned = 0
const hits = []

for (const f of walk(SRC)) {
  scanned++
  const raw = fs.readFileSync(f, 'utf8')
  const code = stripComments(raw)
  const lines = code.split('\n')
  lines.forEach((ln, i) => {
    for (const a of ARROWS) {
      if (ln.includes(a)) {
        hits.push({ file: path.relative(SRC, f), line: i + 1, ch: a, text: ln.trim().slice(0, 110) })
      }
    }
  })
}

console.log(`扫描 ${scanned} 个 .vue 文件（已剥注释）`)
if (hits.length) {
  console.log(`\n⚠️ 仍有 ${hits.length} 处文字箭头残留：`)
  for (const h of hits) {
    console.log(`  ${h.file}:${h.line}  「${h.ch}」  ${h.text}`)
    fail++
  }
} else {
  console.log('✅ 页面里已无文字箭头字符（全部换成 chevron 图标）')
}

// 反向核对：换上的图标必须真的存在于图标库
const iconsSrc = fs.readFileSync(path.join(SRC, 'utils/svg-icons.js'), 'utf8')
const used = new Set()
for (const f of walk(SRC)) {
  const t = fs.readFileSync(f, 'utf8')
  for (const m of t.matchAll(/ICONS\['([a-z0-9\-]+)'\]/g)) used.add(m[1])
}
const missing = [...used].filter((n) => !new RegExp(`'${n}':`).test(iconsSrc))
console.log(`\n页面引用图标 ${used.size} 个；图标库缺失: ${missing.length ? missing.join(', ') : '无'}`)
if (missing.length) fail += missing.length

console.log(`\n${fail === 0 ? '✅ 全部通过' : `⚠️ ${fail} 项问题`}`)
if (fail) process.exitCode = 1
