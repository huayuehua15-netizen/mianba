/**
 * 验证「面试页根节点 fixed → 100vh」改造后，三段布局仍然完好。
 *
 * 需要确认的（这是本次改动的唯一风险面）：
 *   1. .top-bar     仍 flex-shrink:0（不参与压缩）
 *   2. .chat-area   仍 flex:1 + min-height:0 + 可滚动（对话区自适应）
 *   3. .input-area  仍 flex-shrink:0 且贴底（键盘弹起时对话区收缩）
 *   4. 根节点不是 fixed（本次修复目标）
 *
 * 用法：node _tools/verify_interview_layout.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const WXSS = path.join(ROOT, 'client', 'dist', 'build', 'mp-weixin', 'pages', 'interview', 'index.wxss')

if (!fs.existsSync(WXSS)) {
  console.log(`\n[verify-interview] 产物不存在: ${WXSS}\n`)
  process.exit(1)
}
const css = fs.readFileSync(WXSS, 'utf8').replace(/\s+/g, ' ')

const ruleOf = (sel) => {
  const m = css.match(new RegExp(`\\.${sel}\\.data-v-[a-z0-9]+\\{([^}]*)\\}`))
  return m ? m[1] : ''
}

const results = []
const t = (name, ok, detail = '') => results.push({ name, ok, detail })

/* 1. 根节点：不再是 fixed */
{
  const r = ruleOf('interview-page')
  t('根节点不再是 position:fixed（本次修复目标）', r && !/position:fixed/.test(r),
    r ? r.slice(0, 80) : '未找到 .interview-page')
  t('根节点用 height:100vh 撑满视口', /height:100vh/.test(r), r.slice(0, 80))
  t('根节点仍是纵向 flex 容器', /display:flex/.test(r) && /flex-direction:column/.test(r), '')
  t('根节点有白底（防转场透明）', /background:#fff|background:#FFF/i.test(r), '')
  t('根节点 overflow:hidden', /overflow:hidden/.test(r), '')
}

/* 2. 顶栏：不压缩 */
{
  const r = ruleOf('top-bar')
  t('顶栏 flex-shrink:0（不被压缩）', /flex-shrink:0/.test(r), r.slice(0, 80) || '未找到 .top-bar')
}

/* 3. 对话区：自适应 + 可滚动 */
{
  const r = ruleOf('chat-area')
  const ok = /flex:1/.test(r) && /min-height:0/.test(r)
  t('对话区 flex:1 + min-height:0（自适应且可压缩）', ok, r.slice(0, 140) || '未找到 .chat-area')
  t('对话区有 overflow 处理（可滚动）', /overflow:hidden|overflow:auto|overflow:scroll/.test(r), r.slice(0, 140))
}

/* 4. 输入托盘：贴底不压缩 */
{
  const r = ruleOf('input-area')
  t('输入托盘 flex-shrink:0（键盘弹起时不被压扁）', /flex-shrink:0/.test(r), r.slice(0, 100) || '未找到 .input-area')
  t('输入托盘含安全区适配', /safe-area-inset-bottom/.test(r), r.slice(0, 140))
}

const pass = results.filter((r) => r.ok).length
console.log(`\n[verify-interview] ${pass} / ${results.length} 通过\n`)
for (const r of results) {
  console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${!r.ok && r.detail ? '   <- ' + r.detail : ''}`)
}
console.log('')
process.exit(pass === results.length ? 0 : 1)
