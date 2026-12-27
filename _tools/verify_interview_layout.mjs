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
  /* v35 基线（第十四批更新）：面试页整页重做后根节点改名 .exam-page，
     材质从纯白换成 $paper 暖米白（#F9F6F1）+ 纸张纹理。守的事实不变：
     非 fixed、100vh、纵向 flex、不透明底、overflow:hidden。 */
  const r = ruleOf('exam-page')
  t('根节点不再是 position:fixed（v35 类名 .exam-page）', r && !/position:fixed/.test(r),
    r ? r.slice(0, 80) : '未找到 .exam-page')
  t('根节点用 height:100vh 撑满视口', /height:100vh/.test(r), r.slice(0, 80))
  t('根节点仍是纵向 flex 容器', /display:flex/.test(r) && /flex-direction:column/.test(r), '')
  /* 断言的是「根节点有不透明底色」这件事，不是某个具体 hex。
     旧写法把 #f9f6f1 钉死在正则里，而 $paper 令牌在 v35 之后被微调过
     （#f9f6f1 → #f7f6f3），于是页面完全正确、守卫却长红。
     现在从 uni.scss 取 $paper 的实际值来比，令牌再调也不用改这里；
     仍然能拦住真正的回归（根节点透明 / rgba / 未设底色）。 */
  const PAPER_HEX = (() => {
    try {
      const scss = fs.readFileSync(new URL('../client/src/uni.scss', import.meta.url), 'utf8')
      const m = scss.match(/\$paper:\s*(#[0-9a-fA-F]{6})/)
      return m ? m[1].toLowerCase() : ''
    } catch (e) { return '' }
  })()
  const opaqueOk = new RegExp(`background:${PAPER_HEX}`, 'i').test(r) ||
    /background:#(fff|ffffff)\b/i.test(r)
  t(`根节点有不透明底（$paper = ${PAPER_HEX || '未知'}）`, opaqueOk, r.slice(0, 120))
  t('根节点 overflow:hidden', /overflow:hidden/.test(r), '')
}

/* 2. 顶栏：不压缩 */
{
  /* v35 基线：顶栏改名 .exam-bar（考试仪表条） */
  const r = ruleOf('exam-bar')
  t('顶栏 flex-shrink:0（不被压缩；v35 类名 .exam-bar）',
    /flex-shrink:0/.test(r), r.slice(0, 80) || '未找到 .exam-bar')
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
