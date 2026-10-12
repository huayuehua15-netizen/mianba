/**
 * 转场设计守卫
 * ============================================================================
 * ⚠️ 先读这段：这里记录的是一次**空转事故**，也是本守卫存在的理由。
 *
 *   用户报告"点立即开始跳转时屏幕底部闪一下"（在**开发者工具**里看到）。
 *   我先后试了 5 种方案都没解决：
 *     ① 目标页加 fixed 全屏白底            → 无效
 *     ② 把 slide-in-bottom 换成 slide-in-right → 无效
 *     ③ 全部去掉 animationType             → 无效
 *     ④ 禁用首页勋章组件                   → 无效
 *     ⑤ 配置页底栏加 z-index               → 无效
 *   最后用户**真机实测：不闪** —— 那是开发者工具的渲染差异。
 *   我在错误前提下把 v31 的转场预设全删了，后来又整段恢复。
 *
 *   **更关键的事实（查官方文档后确认）**：
 *   uni-app 文档「窗口动画」原文「本API仅App支持。小程序自身不支持自定义动画。」
 *   → 微信小程序**根本不支持 animationType**，这些配置会被静默忽略，
 *     永远走微信默认转场。也就是说那套设计**从未在小程序端生效过**，
 *     我"删掉又恢复"整轮排查其实是空转。
 *
 * 本守卫的职责因此变成两条：
 *   A. 确保配置**保留**（对未来 App 端有效、且保留调用点的语义意图）
 *   B. 确保 merge 不写 `animationType: undefined`
 *      （该缺陷真实存在：微信收到这个键仍按自定义动画处理）
 *
 * 用法：node _tools/check_nav_transitions.js
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
let fail = 0
const t = (name, cond, detail = '') => {
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? '\n        └─ ' + detail : ''}`)
  if (!cond) fail++
}
const read = (rel) => {
  const p = path.join(ROOT, rel)
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null
}

console.log('\n[nav-transitions] 转场设计守卫\n')

const src = read('client/src/utils/nav.js') || ''
if (!src) { console.log('  ✗ nav.js 不存在'); process.exit(1) }

console.log('A. 源码：五个语义预设必须都有 animationType')
{
  /* 期望值取自 v31 的原始设计（git ec788db~1）。
     语义分工：浮起=进入对话，淡入=揭幕，推入=常规/轻推。 */
  const EXPECT = [
    ['push', 'slide-in-right', 280, '常规推入（详情页、设置页）'],
    ['enter', 'slide-in-bottom', 300, '进入面试：自下浮起，暗示"进入一段对话"'],
    ['reveal', 'fade-in', 320, '揭晓报告：淡入，配合报告页 fadeUp（揭幕而非翻页）'],
    ['cover', 'slide-in-bottom', 300, '覆盖：底部抽屉式（配置页→面试页的沉浸感）'],
    ['quick', 'slide-in-right', 240, '轻推：次级跳转，快进快出']
  ]
  for (const [key, anim, dur, why] of EXPECT) {
    const re = new RegExp(`${key}:\\s*\\{\\s*animationType:\\s*'${anim}'\\s*,\\s*animationDuration:\\s*${dur}\\s*\\}`)
    t(`${key} = ${anim} ${dur}ms（${why}）`, re.test(src))
  }
}

console.log('\nB. 源码：merge 必须条件展开（不能无条件写 undefined）')
{
  /* 这是与设计无关的**独立修复**，必须保留：
     早期 merge 无条件写 `animationType: (opt||NAV.push).animationType`，
     值为 undefined 时微信收到该键仍按"自定义动画"处理。
     条件展开让这个键在无值时**根本不出现**。 */
  const mergeFn = (src.match(/const merge = \(opt, extra\) => \(\{[\s\S]*?\}\)/) || [''])[0]
  t('merge 使用条件展开写法', /opt && opt\.animationType \?/.test(mergeFn),
    '若无条件写入 animationType:undefined，微信仍走自定义动画路径')
  t('merge 里没有裸写 animationType:', !/^\s*animationType:\s*\(opt/m.test(mergeFn))
}

console.log('\nC. 产物：设计真的编译进去了（不看源码文本）')
{
  const out = read('client/dist/build/mp-weixin/utils/nav.js')
  if (!out) {
    t('产物 nav.js 存在', false, '请先 npm run build:mp-weixin')
  } else {
    for (const anim of ['slide-in-right', 'slide-in-bottom', 'fade-in']) {
      t(`产物含 ${anim}`, out.includes(anim))
    }
    /* 五个预设一个都不能是空对象 */
    const emptyCount = (out.match(/(push|enter|reveal|cover|quick):\{\}/g) || []).length
    t('产物里没有空预设（{}）—— 空预设 = 设计被删', emptyCount === 0,
      `发现 ${emptyCount} 个空预设`)
  }
}

console.log(`\n[nav-transitions] ${fail === 0 ? '全部通过 ✅' : `${fail} 项失败`}\n`)
process.exit(fail === 0 ? 0 : 1)
