/**
 * 复现「首页内容在转场瞬间露在顶部」—— 静态几何分析。
 *
 * 为什么写这个而不是继续读代码：
 *   我已经从源码里查过首页的 position/z-index/onHide，**都正常**。
 *   所以问题要么在转场渲染时序（微信行为），要么在我漏掉的某个结构差异。
 *   这个脚本把三层页面的**根节点几何**并排列出来，让差异自己显形，
 *   而不是靠我继续猜。
 *
 * 用法：node _tools/audit_transition_layers.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')

const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8')

/* 1. 三层页面的根节点配置对照 */
const PAGES = [
  ['首页', 'pages/index/index.vue', 'pages/index/index'],
  ['详情页', 'pages/history-detail/index.vue', 'pages/history-detail/index'],
  ['面试页', 'pages/interview/index.vue', 'pages/interview/index'],
]

const pj = JSON.parse(read('pages.json').replace(/\/\*[\s\S]*?\*\//g, ''))
const styleOf = (p) => (pj.pages.find((x) => x.path === p) || {}).style || {}

console.log('\n════════ 一、页面配置对照（pages.json）════════\n')
for (const [name, , route] of PAGES) {
  const s = styleOf(route)
  console.log(`  ${name.padEnd(6)} custom导航=${s.navigationStyle === 'custom' ? '是' : '否 '}  下拉刷新=${s.enablePullDownRefresh ? '是' : '否'}`)
}

/* 2. 根节点定位与 z-index */
console.log('\n════════ 二、根节点定位（决定转场时谁盖谁）════════\n')
for (const [name, file] of PAGES) {
  const src = read(file)
  const styles = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
  /* 找根容器的定位声明 */
  const roots = ['page', 'interview-page']
  const found = []
  for (const r of roots) {
    const re = new RegExp(`\\.${r}(?![\\w-])\\s*\\{([^}]*)\\}`, 'g')
    let m
    while ((m = re.exec(styles))) {
      const blk = m[1]
      const pos = (blk.match(/position:\s*(\w+)/) || [])[1] || 'static'
      const z = (blk.match(/z-index:\s*(-?\d+)/) || [])[1] || '-'
      const h = (blk.match(/min-height:\s*([^;]+)/) || [])[1] || '-'
      found.push(`.${r} position=${pos} z=${z} min-height=${h}`)
    }
  }
  console.log(`  ${name.padEnd(6)} ${found.join(' | ') || '(未找到根容器规则)'}`)

  /* 该页有没有 fixed 元素 */
  const fixed = [...styles.matchAll(/\.([\w-]+)(?![^{]*\{[^}]*position:\s*fixed)[^{]*\{[^}]*position:\s*fixed/g)]
    .map((m) => m[1])
  const fixed2 = [...styles.matchAll(/\.([\w-]+)\s*\{([^}]*position:\s*fixed[^}]*)\}/g)].map((m) => m[1])
  const allFixed = [...new Set([...fixed, ...fixed2])]
  console.log(`         页内 fixed 元素: ${allFixed.length ? allFixed.join(', ') : '无'}`)
}

/* 3. 首页 status-bar 占位的行为 */
console.log('\n════════ 三、首页 status-bar 占位（顶部几何来源）════════\n')
{
  const src = read('pages/index/index.vue')
  const tpl = (src.match(/class="status-bar"[^>]*/) || [''])[0]
  console.log(`  模板: ${tpl.trim()}`)
  const hasCssHeight = /\.status-bar\s*\{[^}]*height\s*:/.test(src)
  console.log(`  CSS 里是否写死 height: ${hasCssHeight ? '是' : '否（完全靠 JS 注入）'}`)
  const initInMounted = /onMounted\(\(\)\s*=>\s*\{[^}]*initStatusBar/.test(src.replace(/\s+/g, ' '))
  console.log(`  initStatusBar 在 onMounted 里: ${initInMounted ? '是' : '否'}`)
  const initVal = (src.match(/const statusBar = ref\((\d+)\)/) || [])[1]
  console.log(`  ref 初值: ${initVal}px（首帧用它，onMounted 后才换成真实值）`)
}

/* 4. 面试页的对应处理（对照） */
console.log('\n════════ 四、对照：面试页怎么处理顶部几何 ════════\n')
{
  const src = read('pages/interview/index.vue')
  const modLevel = /const navMetrics = ref\(measureNavMetrics\(\)\)/.test(src)
  console.log(`  navMetrics 在模块级同步求值: ${modLevel ? '是（首帧即真实值）' : '否'}`)
  const comment = src.match(/几何必须在首帧[\s\S]{0,120}/)
  if (comment) console.log(`  源码注释: ${comment[0].replace(/\s+/g, ' ').slice(0, 110)}...`)
}

console.log('\n════════ 结论指引 ════════\n')
console.log('  若首页 status-bar 靠 JS 注入而面试页是模块级同步求值，')
console.log('  两者在"首帧几何"上行为不同 —— 这可能是转场瞬间顶部错位的来源。')
console.log('')
