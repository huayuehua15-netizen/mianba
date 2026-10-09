/**
 * 把页面里的**文字字符箭头 ›** 换成真正的 chevron 图标
 * ============================================================================
 * 背景：`chevron-right` / `chevron-down` 早在 v22 就加进了图标库，
 * `_tools/icon_measure.py` 的注释写明用途是"替换列表的 › 文字与选择器的展开箭头"，
 * **但那次替换从未执行** —— 两个图标零引用（死资源），页面上仍是文字字符 ›。
 *
 * 用文字字符当箭头的问题：
 *   · 不同机型/字体下形态与粗细不一致（PingFang vs 系统回退字体差异明显）
 *   · 与全站线性图标语言不同源（字符是字体设计，不是图标设计）
 *   · 无法参与统一的光学尺寸标定
 *
 * 尺寸标定：不能沿用 font-size —— 实测字符 › 的墨迹高只占字号 **36%**
 * （36rpx 字号 → 墨迹仅 12.8rpx）。按"墨迹等高"反推图标容器尺寸：
 *   font-size 28rpx → 13rpx     font-size 32rpx → 15rpx
 *   font-size 30rpx → 14rpx     font-size 36rpx → 17rpx
 * （见 _tools/arrow_size_calibration.py 的标定图）
 *
 * 颜色：各处的灰色不同（菜单 #C8C8C8 / 音色 #888888），故用已生成的
 * 颜色变体 chevron-right-ash（#C8C8C8）、chevron-right-gray（#888888）。
 *
 * 运行：node _tools/replace_text_arrows.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

/**
 * 替换表：文件 → 每个 class 对应的目标图标与尺寸。
 * size 由"字符墨迹等高"标定（见文件头注释），不是拍脑袋。
 */
const TARGETS = [
  {
    file: 'src/pages/profile/index.vue',
    cls: 'list-arrow',
    size: 13,
    icon: 'chevron-right-ash',
    cssFind: /\.list-arrow\s*\{[^}]*\}/,
    cssNew: `.list-arrow {
  width: 13rpx;
  height: 13rpx;
  flex-shrink: 0;
}`
  },
  {
    file: 'src/pages/settings/index.vue',
    cls: 'menu-arrow',
    size: 15,
    icon: 'chevron-right-ash',
    cssFind: /\.menu-arrow\s*\{[^}]*\}/,
    cssNew: `.menu-arrow { width: 15rpx; height: 15rpx; flex-shrink: 0; }`
  },
  {
    file: 'src/pages/help/index.vue',
    cls: 'qa-arrow',
    size: 15,
    icon: 'chevron-right-ash',
    cssFind: /\.qa-arrow\s*\{[^}]*\}/,
    cssNew: `.qa-arrow { width: 15rpx; height: 15rpx; flex-shrink: 0; }`
  },
  {
    file: 'src/pages/index/index.vue',
    cls: 'sub-arrow',
    size: 17,
    icon: 'chevron-right-ash',
    cssFind: /\.sub-arrow\s*\{[^}]*\}/,
    cssNew: `.sub-arrow { width: 17rpx; height: 17rpx; flex-shrink: 0; }`
  }
]

let totalReplaced = 0
const problems = []

for (const t of TARGETS) {
  const full = path.join(ROOT, t.file)
  let src = fs.readFileSync(full, 'utf8')

  // 1) 模板：<text class="X">›</text> → <image class="X" :src="ICONS['...']" mode="aspectFit" />
  //    允许 class 上挂其它属性（如 :class），但只替换以 › 为**唯一内容**的 text
  const re = new RegExp(`<text\\s+class="${t.cls}"([^>]*)>›</text>`, 'g')
  const before = src
  let count = 0
  src = src.replace(re, (_m, attrs) => {
    count++
    return `<image class="${t.cls}"${attrs} :src="ICONS['${t.icon}']" mode="aspectFit" />`
  })

  if (count === 0) {
    problems.push(`${t.file}: 未匹配到 class="${t.cls}" 的文字箭头（正则与源码不同步？）`)
    continue
  }

  // 2) CSS：把 font-size 版规则换成 width/height 版
  if (!t.cssFind.test(src)) {
    problems.push(`${t.file}: 未找到 .${t.cls} 的 CSS 规则`)
    continue
  }
  src = src.replace(t.cssFind, t.cssNew)

  fs.writeFileSync(full, src, 'utf8')
  totalReplaced += count
  console.log(`PASS  ${t.file.padEnd(32)} ${t.cls.padEnd(14)} 替换 ${count} 处 → ${t.icon} @ ${t.size}rpx`)
}

console.log(`\n共替换 ${totalReplaced} 处文字箭头`)
if (problems.length) {
  console.log('\n⚠️ 问题:')
  problems.forEach((p) => console.log('  - ' + p))
  process.exitCode = 1
}
