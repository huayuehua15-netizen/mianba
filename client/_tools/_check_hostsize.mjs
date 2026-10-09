// 检查 morph-icon 宿主节点的尺寸链路：页面 CSS 类 vs 组件 size 属性
//
// 风险：morph-icon 内部一律 width/height:100% 跟随宿主，宿主尺寸由**页面 CSS** 决定。
// 若同时传了 size 属性，组件会把它写成宿主的**内联** style —— 内联优先级高于页面 class，
// 于是 size 与页面 class 尺寸不一致时，内层比宿主大（溢出）或小（缩在中间），
// 切换瞬间看着像"跳一下"。本脚本把这类不一致自动抓出来。
//
// 运行：node _tools/_check_hostsize.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

let fail = 0
const files = ['src/pages/help/index.vue', 'src/pages/interview/index.vue', 'src/pages/index/index.vue']

console.log('文件'.padEnd(30) + 'frames'.padEnd(20) + 'size'.padEnd(8) + '宿主 class 尺寸    判定')
console.log('-'.repeat(96))

for (const rel of files) {
  const full = path.join(ROOT, rel)
  if (!fs.existsSync(full)) continue
  const t = fs.readFileSync(full, 'utf8')

  for (const m of t.matchAll(/<morph-icon[\s\S]*?\/>/g)) {
    const block = m[0]
    const frames = (block.match(/frames="([^"]+)"/) || [])[1] || '?'
    const size = (block.match(/:size="(\d+)"/) || [])[1] || null
    const cls = (block.match(/class="([^"]+)"/) || [])[1] || null

    // 在同一个 .vue 的 <style> 里找该 class 的宽高
    let cssW = null
    if (cls) {
      const re = new RegExp('\\.' + cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g')
      for (const cm of t.matchAll(re)) {
        const wm = cm[1].match(/width:\s*([\d.]+)rpx/)
        if (wm) { cssW = Number(wm[1]); break }
      }
    }

    let verdict
    if (cssW === null) {
      verdict = size ? 'OK（无 class 尺寸，靠 size）' : '⚠️ 既无 class 尺寸也无 size → 尺寸为 0'
      if (!size) fail++
    } else if (size === null) {
      verdict = 'OK（仅 class 定尺寸，推荐）'
    } else if (Number(size) === cssW) {
      verdict = 'OK（size 与 class 一致）'
    } else {
      verdict = `⚠️ 冲突：size=${size}rpx ≠ class=${cssW}rpx → 内层会溢出/缩小`
      fail++
    }

    console.log(
      rel.padEnd(30) + frames.padEnd(20) + String(size || '—').padEnd(8) +
      (cssW !== null ? `${cssW}rpx`.padEnd(18) : '(无)'.padEnd(18)) + verdict
    )
  }
}

console.log(`\n${fail === 0 ? '✅ 尺寸链路一致' : `⚠️ ${fail} 处尺寸不一致`}`)
if (fail) process.exitCode = 1
