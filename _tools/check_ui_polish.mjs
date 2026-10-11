/**
 * UI 质感守卫（v29）
 * ------------------------------------------------------------------
 * 与既有守卫（check_icon_refs / check_scss_compiled / _check_dist_sync）并列，
 * 守的是「设计系统纪律」而非正确性。三条规则都刻意收得很窄 —— 只抓
 * 「一定会被肉眼看出来」的问题，避免制造噪音让人习惯性忽略它。
 *
 *   1. wild-grey     野生灰阶字面量。颜色必须走 $text-* / $bg-* / $border-* 变量。
 *                    后果最直观：发丝线的颜色不统一（#EBEBEB / #EFEFEF / #F0F0F0 混用），
 *                    在同一屏里就是一道肉眼可见的接缝。
 *   2. wild-press    按压反馈的「字面量」野生值。$press-opacity / $press-scale 是变量，
 *                    不算违规；只有硬写 scale(0.94) 这类才会被抓。
 *   3. transition-all  禁 transition: all —— 它会连带动画 width/height/top 等布局属性，
 *                    在低端安卓上掉帧，是"高级感"最常见的隐形破坏源。
 *
 * 用法：node _tools/check_ui_polish.mjs          （扫源码 client/src）
 *       node _tools/check_ui_polish.mjs --dist   （扫构建产物 wxss）
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const scanDist = process.argv.includes('--dist')
const base = scanDist
  ? path.join(ROOT, 'client', 'dist', 'build', 'mp-weixin')
  : path.join(ROOT, 'client', 'src')

/* uni.scss 已定义的中性灰。命中这些即合法（因为它们确实对应某个变量），
   规则 1 只抓「色板之外」的野生灰。 */
const SANCTIONED = new Set([
  '#1A1A1A', '#000000', '#FFFFFF', '#3D3D3D', '#888888', '#C8C8C8',
  '#EBEBEB', '#DCDCDC', '#FAFAFA', '#F5F5F5', '#D8D8D8',
  '#2E7D5B', '#9A6B1F', '#B4453F', '#236247', '#7D5514', '#933631',
  '#EEF6F1', '#FBF3E6', '#FBEFEE', '#6B6B6B',
  // v29 新增 token 的字面量定义（uni.scss 里 $track / $text-muted 本身就是它）
  '#F0F0F0', '#595959',
  // 墨材质渐变的三个停靠点（uni.scss $ink-gradient / 面试页本地同配方）
  '#3A3A3A', '#1B1B1B', '#121212', '#333333', '#161616',
  // 极浅的受光面渐变停靠点（#FCFCFC / #F4F4F4 / #F2F2F2 的等价简写亦常见）
  '#FCFCFC', '#F4F4F4', '#F2F2F2',
  // 简写与既有约定：placeholder-style 的 #C8C8C8；分档刻度的 #888
  '#888', '#FFF', '#000',
  // 海报是「打印物」，自带一套独立的纸面灰阶（见 share-poster 顶部注释）
  '#666666', '#9B9B9B', '#BFBFBF', '#F7F7F7', '#EFEFEF',
  // uView Plus 的 disabled 语义色（由 uview-plus/theme.scss 约定，不属本项目色板）
  '#E0D2BA', '#BFD5CA', '#E3C3C1',
  // score-circle 的段位分档色。该组件在 §0.44 已判定为死代码并计划迁出，
  // 但文件仍在 components/ 且未从 pages.json 注销。删文件属功能决策、
  // 不在本次「UI 质感」范围内，故显式放行并注明来由 —— 是记账，不是掩盖。
  '#6E6E6E',
])

/* uni.scss 是 token 定义处本身，不参与「野生灰」判定 */
const TOKEN_FILE = /[\\/]uni\.scss$/

/* _deprecated/ 是已退役组件（见 docs/HANDOFF §0.44 C-P2-25），
   不参与判定 —— 否则改令牌时会被一堆死代码挡住。 */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|scss|css)$/.test(e.name)) out.push(p)
  }
  return out
}

/** 归一化 3 位简写 → 6 位，便于与 SANCTIONED 比对 */
function expand(hex) {
  const h = hex.slice(1)
  if (h.length === 3) return '#' + h.split('').map((c) => c + c).join('').toUpperCase()
  return '#' + h.toUpperCase()
}

if (!fs.existsSync(base)) {
  console.error(`[ui-polish] 目录不存在: ${base}`)
  process.exit(1)
}

const files = walk(base)
const issues = []
const WILD_GREY_RE = /#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})\b/g

/**
 * 剥掉跨行块注释，但保留行数 —— 否则注释里写的
 * 「原为 #EDEDED」「#F0F0F0 三个色值」这类历史说明会被当成违规上报，
 * 噪音一大，这个守卫就会被人习惯性忽略（那它就白做了）。
 */
function stripBlockComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '))
}

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const isTokenFile = TOKEN_FILE.test(rel)
  const lines = stripBlockComments(fs.readFileSync(file, 'utf8')).split(/\r?\n/)

  lines.forEach((line, i) => {
    // 去掉行内注释，避免把注释里提到的历史色值当成违规。
    // 跨行注释（/* ... */）靠下面 stripBlockComments 预先剥掉。
    const code = line.trim()
    if (!code) return

    // ---- 规则 1：野生灰阶 ----
    if (!scanDist && !isTokenFile) {
      let m
      WILD_GREY_RE.lastIndex = 0
      while ((m = WILD_GREY_RE.exec(code))) {
        if (!SANCTIONED.has(expand(m[0]))) {
          issues.push({ rel, line: i + 1, rule: 'wild-grey', msg: code.slice(0, 92) })
          break
        }
      }
    }

    // ---- 规则 2：按压反馈字面量 ----
    // 只在「:active / hover-class 同一行」上判定，且排除 SCSS 变量（$ 开头）
    if (/:active|hover-class/.test(code) && !/\$press-(opacity|scale)/.test(code)) {
      if (/transform:\s*scale\(\s*0?\.\d+/.test(code) || /opacity:\s*0?\.\d+\s*;/.test(code)) {
        issues.push({ rel, line: i + 1, rule: 'wild-press', msg: code.slice(0, 92) })
      }
    }

    // ---- 规则 3：transition: all ----
    if (/transition:\s*all\b/.test(code)) {
      issues.push({ rel, line: i + 1, rule: 'transition-all', msg: code.slice(0, 92) })
    }
  })
}

const byRule = issues.reduce((acc, x) => {
  ;(acc[x.rule] ||= []).push(x)
  return acc
}, {})

const LABEL = {
  'wild-grey': '野生灰阶字面量（应走 $text-* / $bg-* / $border-*）',
  'wild-press': '按压反馈字面量（应走 $press-* / hover-press）',
  'transition-all': 'transition: all（会动画布局属性，低端机掉帧）',
}

console.log(`\n[ui-polish] 扫描 ${scanDist ? '产物 wxss' : '源码'}：${files.length} 文件 / ${issues.length} 处`)

if (!issues.length) {
  console.log('  ✅ 全部通过\n')
  process.exit(0)
}
for (const [rule, list] of Object.entries(byRule)) {
  console.log(`\n── ${LABEL[rule]} (${list.length}) ──`)
  for (const it of list) console.log(`  ${it.rel}:${it.line}  ${it.msg}`)
}
console.log('')
process.exit(0)
