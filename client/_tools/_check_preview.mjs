/**
 * 预览页自检：确认 HTML 里的帧序列与产物**逐条一致**
 * ============================================================================
 * ⚠️ 第一版检查写的是"统计 data URI 出现次数并比较" —— 恒不相等：
 *   帧在预览页里出现两次（<img src> 一次、播放脚本的 JSON 数组一次），
 *   45 帧 → 50 个 <img>（每个键多一张首帧大图）+ 45 个脚本条目 = 95 次。
 * 正确做法：把 HTML 里的帧**按序列取出来**，与产物逐条比对。
 *
 * 运行：node _tools/_check_preview.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MORPH_FRAMES } from '../src/utils/morph-icons.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const HTML = path.join(__dirname, 'morph-preview.html')

let fail = 0
const html = fs.readFileSync(HTML, 'utf8')

// 从播放脚本里取回每个键的帧数组
const found = new Map()
for (const m of html.matchAll(/const F=(\[[\s\S]*?\]);const el=document\.getElementById\('anim-([a-z0-9\-]+)'\)/g)) {
  found.set(m[2], JSON.parse(m[1]))
}

console.log(`预览页含 ${found.size} 组帧序列，产物 ${Object.keys(MORPH_FRAMES).length} 组`)

const missing = Object.keys(MORPH_FRAMES).filter((k) => !found.has(k))
const extra = [...found.keys()].filter((k) => !(k in MORPH_FRAMES))
if (missing.length) { console.log('❌ 预览页缺少:', missing.join(', ')); fail++ }
if (extra.length) { console.log('❌ 预览页多出:', extra.join(', ')); fail++ }

// 逐条比对帧内容
let frameMismatch = 0
for (const [k, frames] of found) {
  const ref = MORPH_FRAMES[k]
  if (!ref) continue
  if (frames.length !== ref.length) { console.log(`❌ ${k}: 帧数 ${frames.length} ≠ ${ref.length}`); frameMismatch++; continue }
  for (let i = 0; i < ref.length; i++) {
    if (frames[i] !== ref[i]) { console.log(`❌ ${k}[${i}]: 内容不一致`); frameMismatch++; break }
  }
}
if (frameMismatch) fail += frameMismatch
else console.log('✅ 全部帧与产物逐条一致')

// 结构自检：每个键都要有播放脚本（否则只是静态展示）
const scripts = [...html.matchAll(/getElementById\('anim-/g)].length
if (scripts !== found.size) { console.log(`❌ 播放脚本数 ${scripts} ≠ 序列数 ${found.size}`); fail++ }

// 动画必须真的在动：脚本里要有 setInterval 与帧索引推进
if (!/setInterval\(/.test(html)) { console.log('❌ 预览页没有 setInterval，动画不会播放'); fail++ }
if (!/el\.src=F\[i\]/.test(html)) { console.log('❌ 预览页没有切换 src 的语句'); fail++ }

console.log(`\n${fail === 0 ? '✅ 预览页自检通过' : `⚠️ ${fail} 项未通过`}`)
if (fail) process.exitCode = 1
