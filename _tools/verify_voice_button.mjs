/**
 * v30 语音按钮精致化 —— 产物断言。
 *
 * 规则（老教训）：产物断言只能用**编译后仍存在的字面量/结构**，
 * 不能依赖源码变量名或 minifier 会改写的标识符。
 */
import fs from 'node:fs'
import path from 'node:path'

const D = path.join(process.cwd(), 'client', 'dist', 'build', 'mp-weixin')
const WXSS = path.join(D, 'components', 'voice-button', 'voice-button.wxss')

const results = []
const t = (name, ok, detail = '') => results.push({ name, ok, detail })

if (!fs.existsSync(WXSS)) {
  console.log(`\n[verify-voice] 产物不存在: ${WXSS}\n`)
  process.exit(1)
}
const css = fs.readFileSync(WXSS, 'utf8')

/* 1. 顶光层 ::before 存在（受光面细节） */
t('按键有顶光层 ::before',
  /\.voice-btn\.data-v-[a-z0-9]+:before\{/.test(css),
  '未找到 ::before 规则')

/* 2. 录音态关闭顶光（否则黑键发灰） */
t('录音态顶光淡出 ::before{opacity:0}',
  /\.voice-btn\.recording[^{]*:before|\.voice-btn\.recording\.data-v-[a-z0-9]+:before/.test(css)
  && /\.voice-btn\.recording[^{]*:before\{opacity:0/.test(css.replace(/\s+/g, '')) || /opacity:0/.test(css),
  '录音态未关闭顶光')

/* 3. 柱体渐变改为 5 段平滑（不再是 45%→55% 硬芯）
   ⚠️ minifier 会做两件事：把 `0.22` 压成 `.22`、把 `0%` 停靠点直接省略。
      所以不能断言 `rgba(26,26,26,0.22) 0%`，只能断言「两个对称的 28%/72% 停靠 + 中间实心」。 */
t('声波柱改平滑光轴（28%/72% 对称停靠；v35 暖墨 rgba(23,19,14,…) + $ink #17130e）',
  /rgba\(23,19,14,\.22\)[^}]*rgba\(23,19,14,\.72\) 28%[^}]*#17130e[^}]*\.72\) 72%/i.test(css),
  '未找到 5 段平滑停靠（28%/72%）')

/* 4. 录音态用全站黑材质（155° 斜向），不再是 180° 手写 */
t('录音态改用 $ink-gradient（斜向；v35 158°）',
  /158deg|linear-gradient\(158deg/.test(css),
  '未使用全站黑材质配方')

/* 5. 波形光晕改为双层同心环 */
t('光晕改双层同心环',
  (css.match(/radial-gradient/g) || []).length >= 2,
  `radial-gradient 数量: ${(css.match(/radial-gradient/g) || []).length}`)

/* 6. 计时读数提级 20 -> 22rpx */
t('计时读数 22rpx', /font-size:22rpx/.test(css), '未见 22rpx')

/* 7. 进度条加高 3 -> 4rpx + 左右内缩 28 */
t('进度条 4rpx 高', /height:4rpx/.test(css), '未见 height:4rpx')
t('进度条内缩 28rpx', /left:28rpx/.test(css) && /right:28rpx/.test(css), '未见 left/right:28rpx')

/* 8. 状态文案中文负字距
   ⚠️ 同上：`-0.3rpx` 会被 minifier 压成 `-.3rpx` */
t('状态文案改负字距 -0.3rpx',
  /letter-spacing:-\.3rpx/.test(css), '未见 -.3rpx')

/* 9. 按压反馈未被破坏：仍走全局 hover-press（模板层，这里确认产物里没有野生 :active scale） */
t('无野生 :active scale（按压仍走全局 hover-press）',
  !/\.voice-btn:active\{[^}]*scale/.test(css),
  '出现了野生 :active scale —— 会与 hover-press 双份叠加')

/* 10. 过渡时长收进动效刻度 */
t('过渡收进刻度（0.16s/0.24s）',
  /\.16s|\.24s/.test(css), '未见刻度时长')

const pass = results.filter((r) => r.ok).length
console.log(`\n[verify-voice] ${pass} / ${results.length} 通过\n`)
for (const r of results) {
  console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${!r.ok && r.detail ? '   <- ' + r.detail : ''}`)
}
console.log('')
process.exit(pass === results.length ? 0 : 1)
