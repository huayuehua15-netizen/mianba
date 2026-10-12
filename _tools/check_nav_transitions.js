/**
 * 转场设计守卫
 * ============================================================================
 * 为什么需要这个文件（一段真实事故）：
 *
 *   用户报告"点立即开始跳转时屏幕底部闪一下"。当时他在**开发者工具**里看到，
 *   而我先后试了 5 种方案都没解决：
 *     ① 目标页加 fixed 全屏白底       → 无效
 *     ② 把 slide-in-bottom 换成 slide-in-right → 无效
 *     ③ 全部去掉 animationType        → 无效
 *     ④ 禁用首页勋章组件              → 无效
 *     ⑤ 配置页底栏加 z-index          → 无效
 *   最后用户**真机实测：不闪**。
 *
 *   真相：那是**开发者工具的渲染差异**，不是设计的问题 ——
 *   工具用 Chromium 模拟层 + CSS 补转场，真机是原生渲染层 + 微信合成器；
 *   canvas/video/input 等原生组件在工具里被降级成普通 DOM、真机是独立原生视图。
 *   我在错误前提下把 v31 精心做的转场设计**全删了**（NAV 五个预设清空）。
 *
 * 这个守卫的作用：**确保那套设计在产物里真实存在**。
 * 谁再想"为了修某个视觉问题"删掉它，会先看到这个红。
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
