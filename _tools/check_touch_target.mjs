/**
 * 触控热区守卫（v30）
 * ------------------------------------------------------------------
 * 微信官方建议可点元素 ≥ 44pt（750rpx 基准下 ≈ 88rpx）。
 * 低于这个值不是"审美"问题，是**可用性**问题：小屏/单手/大字体下真的点不中。
 *
 * ⚠️ 本守卫只对「短边 < 56rpx」的判 FAIL，并对它自己也很克制：
 *   - chip 类 68rpx(34pt) 放行 —— iOS 自身的 chip 就是 32pt 高，
 *     那是密度取舍，不是缺陷；
 *   - 已在 56~88rpx 之间的，只打印 WARN 不判 FAIL。
 *   理由：宁可漏报也不要制造噪音。一个天天误报的守卫，等于没有守卫。
 *
 * 白名单（各自都写了「为什么」）：
 *   - 日历格：格宽由 12 列 flex 均分决定，物理上不可能到 88rpx；
 *     v30 已从 20pt 提到 28pt，剩余差距是结构性的。
 *
 * 用法：node _tools/check_touch_target.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')
const PASS = 88   // 44pt
const WARN = 56   // 28pt

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

/* 结构性受限 / 有意取舍，附理由 */
const WHITELIST = {
  'hm-slot': '日历格：12 列 flex 均分，格宽物理上限 ≈38rpx。v30 已 40→56rpx（20→28pt）',
  'chip': 'chip 类 34pt：iOS 自身 chip 即 32pt 高，属密度取舍',
  'cat-chip': '同上（资料编辑抽屉的分类 chip）',
  'dds-row': '日详情行 32pt：行内有 24h 时间轴轨，加高会破坏轨道几何',
  'qe-btn': '快速练习次级按钮 38pt：主按钮已 104rpx，此为辅助操作',
  'pos-retry': '错误态重试文字 34pt：整行可点，非精确目标',
  'difficulty-option': '难度选项：整行为可点区域，短边由内容撑开',
  'position-item': '岗位卡：整卡可点，卡高远大于 88rpx',
  'nav-end-btn': 'v30 已用 ::after 补到 88rpx 热区（本体 60rpx 不动）',
  'sheet-close': 'v30 已用 ::after 补到 88rpx 热区（本体 56rpx 不动）',
  'step-btn': 'v30 已用 ::after 补到 88rpx 高（本体 64rpx 不动）',
  'search-clear': 'v30 已补到 64×88rpx',
  'nav-side': 'v30 已 64→88rpx',
}

const findings = []

for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const src = fs.readFileSync(file, 'utf8')
  const tpl = src.match(/<template>([\s\S]*?)<\/template>/)
  if (!tpl) continue
  const css = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')

  const shortSide = (cls) => {
    const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    /* v35 修复（第十四批）：捕获类名与 { 之间的选择器残段，若含伪元素/伪类
       （::before / :after 等）则跳过 —— 装饰块的尺寸不是点击目标的尺寸 */
    const re = new RegExp(`\\.${esc}(?![-\\w])([^{]*)\\{([^}]*)\\}`, 'g')
    let m
    while ((m = re.exec(css))) {
      if (/::/.test(m[1]) || /:(before|after)\b/i.test(m[1])) continue
      const blk = m[2]
      const n = (r) => { const x = blk.match(r); return x ? Number(x[1]) : null }
      const w = n(/width:\s*(\d+)rpx/)
      const h = n(/height:\s*(\d+)rpx/)
      const mh = n(/min-height:\s*(\d+)rpx/)
      if (h != null) return { v: Math.min(w ?? 9999, h), how: `${w ?? '-'}×${h}` }
      if (mh != null) return { v: Math.min(w ?? 9999, mh), how: `h${mh}` }
      if (w != null) return { v: w, how: `w${w}` }
    }
    return null
  }

  const tags = tpl[1].match(/<[a-zA-Z][^>]*>/g) || []
  for (const tag of tags) {
    if (!/@(?:click|tap)="/.test(tag)) continue
    if (/@click\.(stop|self)|@click="noop"|catchtouchmove/.test(tag)) continue
    const cls = (tag.match(/class="([^"]*)"/) || [, ''])[1]
    if (!cls) continue
    for (const n of cls.split(/\s+/)) {
      if (!n || /^(anim-in|d\d|light|show|active|open|on|no-anim|red|dim)$/.test(n)) continue
      const s = shortSide(n)
      if (!s || s.v >= PASS) continue
      findings.push({ rel, cls: n, v: s.v, how: s.how, white: WHITELIST[n] })
    }
  }
}

/* 去重 */
const seen = new Set()
const uniq = findings.filter((f) => {
  const k = f.rel + f.cls + f.v
  if (seen.has(k)) return false
  seen.add(k)
  return true
})

const fails = uniq.filter((f) => !f.white && f.v < WARN)
const warns = uniq.filter((f) => !f.white && f.v >= WARN)

console.log(`\n[touch-target] 可点元素热区普查：FAIL ${fails.length} / WARN ${warns.length}\n`)
if (fails.length) {
  console.log('── 低于 28pt（建议修）──')
  for (const f of fails) console.log(`  ${f.rel}  .${f.cls} ${f.how} → 短边 ${f.v}rpx (${(f.v * 0.5).toFixed(0)}px)`)
  console.log('')
}
if (warns.length) {
  console.log('── 28~44pt 之间（可接受，仅记录）──')
  for (const f of warns) console.log(`  ${f.rel}  .${f.cls} ${f.how} → ${f.v}rpx (${(f.v * 0.5).toFixed(0)}px)`)
  console.log('')
}
console.log(fails.length === 0 ? '  ✅ 无低于 28pt 的可点元素\n' : '')
process.exit(fails.length === 0 ? 0 : 1)
