/**
 * 手绘/文字符号 当图标用 —— 全站扫描
 * ============================================================================
 * 用户反馈"图标重复"，排查时顺带发现更根本的问题：项目里有若干地方**不用图标**，
 * 而是用「文字字符」或「CSS 拼装」来充当图标。这类做法的共同问题：
 *   · 与全站线性图标不同源（字体设计 ≠ 图标设计，粗细/形态随字体漂移）
 *   · 语义错位（如 plus + rotate(45deg) 当 ✕，读代码的人以为是"加号"）
 *   · 无法参与统一的光学尺寸标定
 *
 * 本脚本扫出全部此类位置，作为"待收编清单"。
 *
 * 运行：node _tools/audit_fake_icons.mjs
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

// 被当作图标的符号字符
const SYMBOLS = ['✕', '✓', '✗', '×', '√', '⌄', '⌃', '‹', '›', '→', '←', '↑', '↓', '＋', '－']

/**
 * 判定"符号是否真的当图标用"（而不是正文文案的一部分）。
 *
 * ⚠️ 第一版把所有含 → 的行都报成问题，结果 9/13 是**正文文案**
 * （如隐私政策里的"我的 → 设置 → 清空我的数据"、帮助页的路径说明），
 * 那些箭头是**文字内容**，本来就该是文字，不是图标。
 * 只有出现在**模板标签内**（<text ...>→</text> 这种独立成节点）的才算 UI 图标。
 */
const isUiSymbol = (ln) => {
  const t = ln.trim()
  // 模板里独立成节点的符号：<text class="...">→</text> 或 >✕<
  if (/<text[^>]*>\s*[✕✓✗×√⌄⌃‹›→←↑↓＋－]\s*<\/text>/.test(t)) return true
  // 裸符号作为元素内容（如 <text ...>×</text> 的变体）
  if (/>\s*[✕✓✗×√⌄⌃‹›→←↑↓＋－]\s*</.test(t)) return true
  return false
}

const findings = { symbol: [], textArrow: [], cssHack: [] }

for (const f of walk(SRC)) {
  const rel = path.relative(SRC, f)
  const raw = fs.readFileSync(f, 'utf8')
  const code = stripComments(raw)
  const lines = code.split('\n')

  lines.forEach((ln, i) => {
    for (const s of SYMBOLS) {
      if (!ln.includes(s)) continue
      const item = { rel, line: i + 1, s, text: ln.trim().slice(0, 100) }
      if (isUiSymbol(ln)) findings.symbol.push(item)
      else findings.textArrow.push(item)
      break
    }
    if (/rotate\(\s*-?4?5?90?deg\s*\)/.test(ln) && !/^\s*(\/\/|\*)/.test(ln)) {
      findings.cssHack.push({ rel, line: i + 1, text: ln.trim().slice(0, 100) })
    }
  })
}

console.log('「文字符号 / CSS 拼装」当图标用 —— 待收编清单')
console.log('='.repeat(78))

console.log(`\n【一】真正当 UI 图标用的符号（${findings.symbol.length} 处）★ 需要收编`)
if (!findings.symbol.length) console.log('  ✅ 无')
for (const x of findings.symbol) console.log(`  ${x.rel}:${x.line}  「${x.s}」  ${x.text}`)

console.log(`\n【二】出现在正文文案里的符号（${findings.textArrow.length} 处）— 不是问题，保持文字`)
for (const x of findings.textArrow) console.log(`  ${x.rel}:${x.line}  ${x.text}`)

console.log(`\n【三】CSS rotate 拼装（${findings.cssHack.length} 处）`)
if (!findings.cssHack.length) console.log('  ✅ 无')
for (const x of findings.cssHack) console.log(`  ${x.rel}:${x.line}  ${x.text}`)

console.log('\n注：CSS rotate 并非都该删 —— 用于**动画**是合理的；')
console.log('    只有"用方块/加号拼出一个图标"才属于本清单要收编的对象。')

process.exitCode = findings.symbol.length ? 1 : 0
