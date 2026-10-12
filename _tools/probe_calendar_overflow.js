/**
 * 定位「日历右侧溢出/被裁」的真实原因。
 *
 * 背景：v32 改成 `flex:0 0 40rpx` 定值 + gap 5.6rpx 后，
 * 按 CSS 推导 12×40 + 11×5.6 = 541.6rpx，而泳道可用宽实测 564rpx —— 应该留白而非溢出。
 * 但用户截图显示**最后一列被卡片圆角裁掉**。推导与现象矛盾，说明我漏了某个因素。
 *
 * 本脚本不改代码，只做三件事：
 *   ① 从**编译产物**读出日历组件里所有 width / flex-basis / gap 的真实值
 *   ② 从**页面产物**读出容器链 (.page/.section/.card/.heatmap/.hm-wall) 的真实宽度
 *   ③ 用 ①②的真实值做宽度链闭合计算，指出缺口出现在哪一段
 *
 * 用法：node _tools/probe_calendar_overflow.js
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)
const WXSS = read('client/dist/build/mp-weixin/components/calendar-heatmap/calendar-heatmap.wxss') || ''
const PAGE = read('client/dist/build/mp-weixin/pages/stats/index.wxss') || ''
const APP = read('client/dist/build/mp-weixin/app.wxss') || ''

const rpx = (v) => (v === undefined || v === null ? null : Math.round(v * 100) / 100)
const sel = (css, name) => {
  const m = css.match(new RegExp('\\.' + name.replace(/[-]/g, '\\-') + '[^{}]*\\{([^}]*)\\}'))
  return m ? m[1] : ''
}
const pick = (decl, prop) => {
  const m = String(decl).match(new RegExp(prop + ':\\s*([\\d.]+)rpx'))
  return m ? rpx(parseFloat(m[1])) : null
}
const pickPx = (decl, prop) => {
  const m = String(decl).match(new RegExp(prop + ':\\s*([\\d.]+)px'))
  return m ? rpx(parseFloat(m[1])) : null
}

let fail = 0
const ok = (c, m, d = '') => { if (!c) fail++; console.log(`  ${c ? '✔' : '✗'} ${m}${!c && d ? '\n      └─ ' + d : ''}`) }

console.log('\n════ 1) 日历组件自身的宽度链（读编译产物）════\n')
const wdCol = sel(WXSS, 'hm-wd-col')
const row = sel(WXSS, 'hm-row')
const colCls = (WXSS.match(/\.hm-col\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
const slotCls = (WXSS.match(/\.hm-slot\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]

const pageDecl = sel(PAGE, 'page') || sel(APP, 'page') || 'body'
const cardDecl = sel(PAGE, 'card') || sel(APP, 'card')
const scaleSlot = sel(WXSS, 'hm-scale-slots')

const wdW = pick(wdCol, 'width')
const cellBasis = (colCls.match(/flex:0 0 ([\d.]+)rpx/) || [])[1]
const cellH = (slotCls.match(/height:([\d.]+)rpx/) || [])[1]
const gaps = [...new Set([...WXSS.matchAll(/gap:([\d.]+)rpx/g)].map((m) => rpx(parseFloat(m[1]))))]

console.log(`  .hm-wd-col  width          = ${wdW} rpx`)
console.log(`  .hm-col     flex-basis     = ${cellBasis} rpx   （格子宽）`)
console.log(`  .hm-slot    height         = ${cellH} rpx   （格子高）`)
console.log(`  gap 取值集合                = [${gaps.join(', ')}] rpx`)

console.log('\n════ 2) 页面容器链（读编译产物）════\n')
console.log(`  .page    padding = ${(pageDecl.match(/padding:[^;}]+/) || [''])[0] || '(未声明)'}`)
console.log(`  .card    padding = ${(cardDecl.match(/padding:[^;}]+/) || [''])[0] || '(未声明)'}`)
console.log(`  .hm-scale-slots = ${scaleSlot.slice(0, 80) || '(未找到)'}`)

/* ⚠️ 视口换算：设计稿 750rpx = 390px，故 1rpx = 0.52px。
 * 上一版我直接把 px 当 rpx 用，算出"视口 1500rpx"这种荒谬值 —— 教训：
 * **容器宽度优先用沙箱实测值**（下面 A 段），手算只作交叉验证。 */
const PX2RPX = 390 / 750
const pagePad = pick(pageDecl, 'padding-left') ?? 48
const cardPad = pick(cardDecl, 'padding-left') ?? 28

const handCalc = 750 - pagePad * 2 - cardPad * 2 - wdW
console.log(`\n  手算（仅交叉验证）：750 − ${pagePad}×2 − ${cardPad}×2 − ${wdW} = ${rpx(handCalc)} rpx`)

/* A. 沙箱实测泳道宽（权威值） */
let measured = null
{
  const rep = read('_preview/out/stats-page-calendar.layout.txt')
  if (rep) {
    const m = rep.match(/泳道可用宽\s*:\s*([\d.]+)px/)
    if (m) {
      measured = rpx(parseFloat(m[1]) / PX2RPX)
      console.log(`  ★ 沙箱实测泳道可用宽 = ${m[1]}px → ${measured} rpx（权威值）`)
    }
  }
  if (measured === null) {
    console.log('  ⚠ 沙箱实测缺失：请先跑 node _preview/render.mjs --recipe _preview/recipes/03-stats-page.mjs')
  }
}

const wallAvail = measured !== null ? measured : handCalc
const rowGap = gaps.includes(5.6) ? 5.6 : (gaps[0] || 0)
console.log(`\n  采用泳道可用宽 = ${wallAvail} rpx`)
console.log(`  采用缝隙 gap    = ${rowGap} rpx`)

console.log('\n════ 3) 网格占用 vs 可用（闭合校验）════\n')
const grid = 12 * cellBasis + 11 * rowGap
console.log(`  12 列 × ${cellBasis} + 11 缝 × ${rowGap} = ${12 * cellBasis} + ${rpx(11 * rowGap)} = ${rpx(grid)} rpx`)
console.log(`  泳道可用 = ${wallAvail} rpx`)
console.log(`  差值 = ${rpx(wallAvail - grid)} rpx  ${wallAvail - grid < 0 ? '⚠️ 溢出！会被卡片圆角裁掉' : '（留白，不溢出）'}`)

console.log('\n════ 断言 ════\n')
ok(cellBasis !== null && cellH !== null && Math.abs(cellBasis - cellH) < 0.01,
  `格子宽高相等（${cellBasis} vs ${cellH}）—— 正方`)
ok(measured !== null, '沙箱实测可用宽已读取（避免再次手算出错）')
ok(grid <= wallAvail + 0.5,
  `网格不溢出（占 ${rpx(grid)} ≤ 可用 ${wallAvail}）`,
  `溢出 ${rpx(grid - wallAvail)} rpx —— 用户截图里"最后一列被裁"就是这个`)
ok(Math.abs(wallAvail - grid) < 20,
  `留白不过大（${rpx(wallAvail - grid)} rpx < 20）`,
  `留白 ${rpx(wallAvail - grid)} rpx，会让整块日历右偏`)

console.log(`\n[probe-overflow] ${fail === 0 ? '几何闭合，无溢出、无右偏' : `${fail} 项异常 —— 需要按实测值重算 $hm-gap`}\n`)
process.exit(fail === 0 ? 0 : 1)