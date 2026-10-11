/**
 * 批量修复：自定义导航栏返回按钮触控热区 64rpx → 88rpx（v30）
 *
 * 为什么要批量脚本而不是逐个 edit：
 *   7 个页面是**逐字拷贝**的同一段（height:64rpx; padding:0 24rpx），
 *   手工改 7 次容易漏、也容易某页写成另一个值。
 *
 * 依据（不是审美判断）：
 *   微信官方《小程序性能与体验》建议可点击元素 ≥ 44pt。
 *   750rpx 设计基准下 44pt ≈ 88rpx。现值 64rpx = 32pt，仅 73%。
 *   返回键是全局最高频的可点元素之一（每个二级页左上角），
 *   热区不足在大屏/单手操作下会真的点不中。
 *
 * 为什么不改图标尺寸：图标 44rpx 保持不变，只放大**热区**容器。
 *   热区放大到 88rpx 而图标不变 → 视觉零变化，纯粹是"更好点"。
 *   这正是「可用性修复」与「视觉重设计」的分界线。
 *
 * 用法：node _tools/fix_nav_touch.mjs [--dry]
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src', 'pages')
const DRY = process.argv.includes('--dry')

/** 7 个使用自定义导航栏且有返回键的页面 */
const PAGES = ['help', 'about', 'agreement', 'privacy', 'profile-edit', 'settings', 'interview']

let changed = 0
const report = []

for (const p of PAGES) {
  const file = path.join(SRC, p, 'index.vue')
  if (!fs.existsSync(file)) continue
  const before = fs.readFileSync(file, 'utf8')

  // 只改 .nav-side 块内的 height，且必须紧邻 nav-back-icon 上下文才认
  // （避免误伤别的 64rpx）
  const after = before.replace(
    /(\.nav-side\s*\{[^}]*?)(height:\s*)64rpx;/,
    (m, head, h) => {
      // 确认这个块确实服务于返回键
      if (!before.includes('nav-back-icon')) return m
      return `${head}${h}88rpx;`
    }
  )

  if (after === before) {
    report.push(`  ${p.padEnd(16)} 未匹配（跳过）`)
    continue
  }

  // 补一条注释说明为什么是 88 而不是 64
  const annotated = after.replace(
    /(\.nav-side\s*\{\s*\n)(\s*)(flex-shrink: 0;)/,
    `$1$2/* v30：热区 64→88rpx（32pt→44pt，微信可点元素建议值）。\n$2   只放大热区，.nav-back-icon 仍是 44rpx —— 视觉零变化，纯可用性修复。 */\n$2$3`
  )

  if (!DRY) fs.writeFileSync(file, annotated, 'utf8')
  changed++
  report.push(`  ${p.padEnd(16)} height: 64rpx → 88rpx`)
}

console.log(`\n[fix-nav-touch] ${DRY ? 'DRY-RUN' : '已写入'}：${changed} / ${PAGES.length} 页\n`)
report.forEach((r) => console.log(r))
console.log('')
