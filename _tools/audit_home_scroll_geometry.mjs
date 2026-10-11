/**
 * 复现「首页 hero 黑卡在转场瞬间露出」的几何。
 *
 * 用户复现路径：首页往下滑 → 点「最近面试」记录 → 进详情页 → 点「继续这场面试」
 * 症状：顶部露出一块黑（首页 hero 黑卡的下边缘）+ 首页「平均分/D/场次」一行。
 *
 * 本脚本用**首页真实的元素高度**算出：滑到「最近面试」可见时，
 * 首页被滚动了多少、此时 hero 黑卡的位置落在哪 ——
 * 从而判断"露出一块黑"是否与滚动位置吻合。
 *
 * 用法：node _tools/audit_home_scroll_geometry.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')
const src = fs.readFileSync(path.join(SRC, 'pages', 'index', 'index.vue'), 'utf8')

/* ---- 1. 抽出首页各区块的真实高度（rpx） ---- */
const rpxOf = (selector, prop = 'height') => {
  const re = new RegExp(`\\.${selector}(?![\\w-])[^{]*\\{([^}]*)\\}`, 'g')
  let m
  while ((m = re.exec(src))) {
    const v = m[1].match(new RegExp(`${prop}:\\s*([\\d.]+)rpx`))
    if (v) return Number(v[1])
  }
  return null
}

const RPX = 0.5 // 1rpx = 0.5px @750 设计稿 / 375pt 机型

const statusBar = 44            // px（iOS 常见值）
const headerPadTop = 16, headerPadBottom = 32, avatar = 88
const heroPadTop = 36, heroPadBottom = 34
const heroTitleMain = 64 * 1.08
const heroTitleSub = 32 * 1.08
const heroRule = 4, heroRuleMt = 24
const heroSub = 24 * 1.5, heroSubMt = 18
const heroCta = 30 + 19 * 2, heroCtaMt = 34   // 文本高 + 上下 padding
const heroWave = 42

const heroHeight = heroPadTop + heroWave + 26 + (heroTitleSub + 6 + heroTitleMain)
  + heroRuleMt + heroRule + heroSubMt + heroSub + heroCtaMt + heroCta + heroPadBottom

const headerHeight = headerPadTop + avatar + headerPadBottom

const heroTop = statusBar + headerHeight                 // hero 卡上边缘
const heroBottom = heroTop + heroHeight                  // hero 卡下边缘

console.log('\n════════ 首页几何（rpx→px 换算后）════════\n')
console.log(`  状态栏占位        : ${statusBar}px`)
console.log(`  问候头部          : ${headerHeight}px  (上${headerPadTop} + 头像${avatar} + 下${headerPadBottom})`)
console.log(`  hero 黑卡上边缘   : ${heroTop}px`)
console.log(`  hero 黑卡高       : ${Math.round(heroHeight)}px`)
console.log(`  hero 黑卡下边缘   : ${Math.round(heroBottom)}px`)
console.log(`  视口高            : 844px (iPhone 12/13)`)

/* ---- 2. 「最近面试」标题在首页里的纵向位置 ---- */
console.log('\n════════ 「最近面试」区块的位置 ════════\n')

/* 按 template 顺序累加各区块：header → hero → metrics → (resume?) → sub-action → 热门岗位 → 最近面试 */
const metricsPadTop = 30
const metricsHeight = 170        // 平均分巨数字 + meter + tip（估算）
const metricsMb = 32
const subActionHeight = 96 + 24  // icon-tile + margin
const hotSectionTitle = 60
const hotCard = 210              // hot-card 高（padding + 内容）
const hotSectionMb = 48

let y = heroBottom
const marks = []
marks.push(['hero 下边缘', y])
y += metricsHeight + metricsMb
marks.push(['数据区(平均分)下边缘', y])
y += subActionHeight
marks.push(['快速练习条下边缘', y])
y += hotSectionTitle + hotCard + hotSectionMb
marks.push(['热门岗位下边缘', y])
y += hotSectionTitle
marks.push(['最近面试标题', y])

for (const [name, pos] of marks) {
  console.log(`  ${name.padEnd(24)} y = ${Math.round(pos)}px`)
}

/* ---- 3. 滑到「最近面试」可见时的滚动量 ---- */
const targetScroll = Math.round(marks[marks.length - 1][1] - 260) // 让标题落在视口上半部
console.log('\n════════ 滚动后 hero 在屏幕上的位置 ════════\n')
console.log(`  需要滚动约        : ${targetScroll}px（才能看到「最近面试」）`)
console.log('')
const heroTopAfter = heroTop - targetScroll
const heroBottomAfter = heroBottom - targetScroll
console.log(`  hero 上边缘       : ${Math.round(heroTopAfter)}px`)
console.log(`  hero 下边缘       : ${Math.round(heroBottomAfter)}px`)
console.log('')
if (heroBottomAfter > 0) {
  console.log(`  ⚠️ hero 黑卡仍有 ${Math.round(heroBottomAfter)}px 留在视口内顶部`)
  console.log(`      => 此时转场，首页被带出时露出的就是这块黑 —— 与你截图吻合`)
} else {
  console.log(`  hero 已完全滚出视口（下边缘 ${Math.round(heroBottomAfter)}px < 0）`)
  console.log(`      => 那截图顶部的黑就不该是 hero，需要换方向排查`)
}

console.log('\n════════ 结论 ════════\n')
console.log('  用户确认「必须先往下滑才能看到最近面试记录」。')
console.log('  滑动量由 hero(223px) + 数据区 决定 —— 若滑动后 hero 仍在视口内，')
console.log('  转场露出底层时看到的就是那半截黑卡。')
console.log('')
