/**
 * 空态出口守卫（v30）
 * ------------------------------------------------------------------
 * 抓「页面可能停在某个状态但用户没有出路」的结构性问题。
 *
 * 检查内容：每个页面模板里出现"加载中/出题中/生成中"这类
 * **过渡态文案**时，同一模板内是否也存在：
 *   · 一个失败/错误分支（含"重试/重新/返回"之类的出口按钮）
 * 过渡态本身不是问题；问题是**过渡态可以永久停留**（请求失败、被守卫掐死）
 * 而界面上没有任何出口 —— quick-practice 的 P0 就是这个形态。
 *
 * 这是一个"提示性"守卫：它不判 FAIL，只把可疑页面列出来让人复核，
 * 因为"是否存在出口"最终要靠人读模板判断（机器分不清 v-if 分支的互斥关系）。
 *
 * 用法：node _tools/check_dead_end.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const PAGES = path.join(ROOT, 'client', 'src', 'pages')

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_decorated') continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

/* 过渡态文案（用户会看到"在忙"，但什么都没发生） */
const BUSY = /(正在|加载中|出题中|生成中|提交中|上传中|处理中|思考中|准备)/g
/* 出口文案（真正的可点出口） */
const EXIT = /(重试|重新|返回|再试|退出|换一题|取消|刷新|重新加载|重发|稍后)/

const report = []

for (const f of walk(PAGES)) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const src = fs.readFileSync(f, 'utf8')
  const tpl = src.match(/<template>([\s\S]*?)<\/template>/)
  if (!tpl) continue
  const t = tpl[1]

  const busyHits = [...new Set((t.match(BUSY) || []))]
  if (!busyHits.length) continue

  /* 模板里是否存在失败/错误态 + 出口动作 */
  const hasErrorBranch = /(error|failed|Fail|失败|没拿到|未能)/.test(t)
  const hasExit = EXIT.test(t)
  /* 出口按钮是否带点击（文字里出现"重试"但没绑事件 = 假出口） */
  const exitBound = /@click[^>]*>[^<]*(重试|重新|返回|再试|换一题)/.test(t) ||
                    /(重试|重新|返回|再试|换一题)[^<]*<\/view>/.test(t)

  report.push({
    rel,
    busy: busyHits.join('/'),
    hasErrorBranch,
    hasExit,
    issue: !hasErrorBranch ? '⚠️ 有过渡态但无失败分支' : (!hasExit ? '⚠️ 有失败分支但无出口文案' : 'ok'),
  })
}

console.log(`\n[dead-end] 含过渡态文案的页面：${report.length}\n`)
const risky = report.filter((r) => r.issue !== 'ok')
for (const r of report) {
  const flag = r.issue === 'ok' ? '✅' : '⚠️ '
  console.log(`  ${flag} ${r.rel.padEnd(42)} 过渡态:${r.busy.padEnd(22)} 失败分支:${r.hasErrorBranch ? '有' : '无 '} 出口:${r.hasExit ? '有' : '无 '}`)
}
console.log('')
if (risky.length) {
  console.log('  ↳ 需人工复核以下页面：过渡态是否能永久停留、用户是否有出路')
  risky.forEach((r) => console.log(`     ${r.rel}  (${r.issue})`))
  console.log('')
}
console.log(`  合计 ${report.length} 页，需复核 ${risky.length} 页\n`)
