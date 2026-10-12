/**
 * 日历格子几何守卫（v33，2026-10-12 最终回退版）
 * ============================================================================
 * ⚠️ 先读这段历史 —— 这个组件被改了三次，三次都更糟，本守卫是最后防线：
 *
 *   v30（7fe1da5，用户验证过正常）：
 *       .hm-col{flex:1}  .hm-slot{height:40rpx}  .hm-wd-cell{height:40rpx}
 *       .hm-wd-cell + .hm-wd-cell{margin-top:$hm-gap}   $hm-gap:8rpx
 *       渲染 ≈39.7rpx 宽 × 40rpx 高 —— 接近正方，星期列/图例全部对齐。
 *
 *   v31（padding-top:100%）：
 *       百分比 padding 相对**包含块宽度**解析，格子的包含块是整行（≈542rpx），
 *       不是它自己 → 每格被撑到 542rpx，整图纵向拉长十几倍（用户截图实锤）。
 *       且当时的 AI 把两个守卫改成接受这个写法 = 给 bug 盖章。
 *
 *   v32（$hm-cell 定值 + 反推 gap）：
 *       仍是长方形；而且 AI 把容器宽度算错两次（把卡片 padding 40 当 28），
 *       得出"填满"的假结论 —— 实测有 22.4rpx 空白。
 *
 *   v33（本轮）：**原样恢复 7fe1da5 的参数**，不再发明任何新布局。
 *
 * 本守卫断言的就是 7fe1da5 那套朴素参数。将来任何人再想"优化"这里，
 * 请先真机对比，别靠读代码。
 *
 * 用法：node _tools/check_calendar_geometry.js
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

console.log('\n[calendar-geometry] 日历格子几何守卫（v33 · 7fe1da5 口径）\n')

const vue = read('client/src/components/calendar-heatmap/calendar-heatmap.vue') || ''
if (!vue) { console.log('  ✗ 组件文件不存在'); process.exit(1) }

/* 剥掉 <style> 里的注释 —— 组件里有大段"为什么不能用 padding-top:100%"的
   历史说明，不剥掉会把说明文字当成违规代码（已实际踩过）。 */
const styleRaw = (vue.match(/<style[^>]*>([\s\S]*?)<\/style>/) || [, ''])[1]
const css = styleRaw
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, (m, p) => p + ' '.repeat(Math.max(0, m.length - p.length)))

console.log('A. 源码必须保持 7fe1da5 的写法（用户验证过正常）')
{
  t('$hm-gap = 8rpx', /hm-gap:\s*8rpx/.test(vue), '被改过 → 星期列/图例/网格节奏全变')
  t('.hm-col 宽度由 flex:1 均分（不要定宽！）', /\.hm-col\s*\{[^}]*flex:\s*1;[^}]*min-width:\s*0/.test(css),
    '若出现 flex:0 0 定宽，就是又走回 v32 的错路')
  t('.hm-slot 高度 40rpx', /\.hm-slot\s*\{[^}]*height:\s*40rpx/.test(css), '')
  t('.hm-wd-cell 高度 40rpx（与格行同心）',
    /\.hm-wd-cell\s*\{[^}]*height:\s*40rpx/.test(css), '')
  /* 7fe1da5 用 margin-top 而非 gap 撑星期格的间距：
     星期列是纵向 flex，若用 gap，格行(用 margin-top)与星期列(用 gap)的节奏会对不上 */
  t('星期格间距用 margin-top（不用 gap）',
    /\.hm-wd-cell\s*\+\s*\.hm-wd-cell\s*\{\s*margin-top/.test(css), '')
}

console.log('\nB. 禁止历史上出过事的写法')
{
  t('禁止 padding-top:100%（v31：格高=整行宽，整图拉长）', !/padding-top:\s*100%/.test(css))
  t('禁止 height:0 + padding-top 组合', !/height:\s*0;[^}]*padding-top/.test(css))
  t('禁止 .hm-slot 定宽（v32：flex:0 0 定值会让宽度失去弹性）',
    !/\.hm-col[^{]*\{[^}]*flex:\s*0 0/.test(css), '')
}

console.log('\nC. 编译产物必须与源码一致（真编译，不是猜）')
{
  const wxss = read('client/dist/build/mp-weixin/components/calendar-heatmap/calendar-heatmap.wxss')
  if (!wxss) {
    t('产物 wxss 存在', false, '请先 npm run build:mp-weixin')
  } else {
    const slot = (wxss.match(/\.hm-slot\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
    const col = (wxss.match(/\.hm-col\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
    const wd = (wxss.match(/\.hm-wd-cell[^{]*\{[^}]*\}/) || [''])[0]

    t('产物 .hm-slot height:40rpx', /height:40rpx/.test(slot), slot.slice(0, 90))
    t('产物 .hm-col flex:1（均分）', /flex:1/.test(col), col.slice(0, 90))
    t('产物 .hm-wd-cell height:40rpx', /height:40rpx/.test(wd), wd.slice(0, 90))
    t('产物中禁止 padding-top:100%', !/padding-top:100%/.test(wxss))
  }
}

console.log(`\n[calendar-geometry] ${fail === 0 ? '全部通过 ✅（7fe1da5 口径）' : `${fail} 项失败`}\n`)
process.exit(fail === 0 ? 0 : 1)
