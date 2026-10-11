/**
 * 排查：面试页用 position:fixed 根节点，是否是转场错位的元凶。
 *
 * 假说：
 *   `position: fixed` 元素的包含块是**视口**，不随页面容器的转场动画平移。
 *   面试页推入时，fixed 根节点会**立刻出现在最终位置**，而页面容器仍在动画中
 *   —— 两者错位，表现为顶部露出/重叠。
 *
 * 验证方式：找全站所有「根节点用 fixed」的页面，看是否只有面试页有此现象。
 *   若面试页是**唯一**一个，且用户报的问题也只在面试页出现 → 假说成立。
 *
 * 用法：node _tools/audit_fixed_root.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const PAGES = path.join(ROOT, 'client', 'src', 'pages')

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

console.log('\n════════ 各页面根节点定位方式 ════════\n')

const fixedRoots = []

for (const f of walk(PAGES)) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/').replace('client/src/pages/', '')
  const src = fs.readFileSync(f, 'utf8')
  const styles = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')

  /* 找出模板根节点的 class */
  const tpl = (src.match(/<template>([\s\S]*?)<\/template>/) || [, ''])[1]
  /* 跳过 page-meta，取第一个 view 作为根容器 */
  const rootMatch = tpl.match(/<view[^>]*class="([^"]+)"/)
  const rootClasses = rootMatch ? rootMatch[1].split(/\s+/).filter((c) => !/^anim-in|^d\d$/.test(c)) : []

  let pos = 'static'
  for (const c of rootClasses) {
    const re = new RegExp(`\\.${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])[^{]*\\{([^}]*)\\}`, 'g')
    let m
    while ((m = re.exec(styles))) {
      const p = (m[1].match(/position:\s*(\w+)/) || [])[1]
      if (p) pos = p
    }
  }

  const flag = pos === 'fixed' ? '⚠️  fixed' : '   ' + pos
  console.log(`  ${rel.padEnd(34)} 根节点=.${rootClasses[0] || '?'}  ${flag}`)
  if (pos === 'fixed') fixedRoots.push(rel)
}

console.log('\n════════ 结论 ════════\n')
if (fixedRoots.length === 1) {
  console.log(`  只有 1 个页面用 fixed 根节点：${fixedRoots[0]}`)
  console.log('  => 若用户报的错位只在该页出现，则「fixed 根节点不随转场平移」的假说成立。')
} else if (fixedRoots.length === 0) {
  console.log('  没有页面用 fixed 根节点 —— 假说不成立。')
} else {
  console.log(`  ${fixedRoots.length} 个页面用 fixed 根节点：`)
  fixedRoots.forEach((r) => console.log(`     ${r}`))
  console.log('  => 需要进一步区分是哪个页面出问题。')
}
console.log('')
