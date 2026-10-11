/**
 * 顶部几何初始化时机审查 v2（v30）。
 *
 * v1 的误判：正则只认「ref(measureXxx())」或「const x = measureXxx()」两种写法，
 *  漏掉了 stats 页那种「ref(44) 之后紧跟模块级 try { statusBar.value = 实测 }」
 *  ——它其实是**正确的**（首帧即真值），却被我标成危险。
 *   教训同 §0.49：审查脚本自身的匹配规则也要用真实代码验证，不能想当然。
 *
 * v2 判据（按可靠性排序）：
 *   A. ref 初值直接调用实测函数            → 安全
 *   B. ref 声明后**在同一模块作用域**出现 `.value = ...getWindowInfo...` → 安全
 *   C. 只在 onMounted/onShow 里调用初始化   → 危险（首帧用兜底值）
 *
 * 用法：node _tools/audit_firstframe_geometry.mjs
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

const safe = []
const risky = []

for (const f of walk(PAGES)) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const src = fs.readFileSync(f, 'utf8')
  const script = (src.match(/<script[^>]*>([\s\S]*?)<\/script>/) || [, ''])[1]
  if (!script) continue

  /* 是否涉及顶部几何 */
  const geomRefs = [...script.matchAll(/const\s+(\w+)\s*=\s*ref\(\s*([^)]*)\)/g)]
    .filter((m) => /statusBar|capsule|navMetrics|insetTop|safeTop/i.test(m[1]))
  if (!geomRefs.length) continue

  const names = geomRefs.map((m) => m[1])

  /* A. 初值里直接实测 */
  const initMeasured = geomRefs.some((m) => /measure\w*\(|getWindowInfo|getSystemInfoSync/.test(m[2]))

  /* B. 声明之后、模块作用域里出现 `name.value = ...实测...` */
  let moduleLevelAssign = false
  for (const n of names) {
    const re = new RegExp(`${n}\\.value\\s*=\\s*[^\\n]*(?:statusBarHeight|windowWidth|getWindowInfo|getSystemInfoSync|measure)`, 'g')
    if (re.test(script)) moduleLevelAssign = true
  }

  /* C. 只在生命周期钩子里初始化 */
  const lifecycleOnly = /on(?:Mounted|Show|Load)\s*\(\s*(?:\([^)]*\)\s*=>\s*\{[^}]*(?:init|measure)\w*(?:Metrics|StatusBar|Nav)\w*\(|\w*(?:init|measure)\w*(?:Metrics|StatusBar|Nav)\w*\s*\))/s.test(script)

  const info = `${names.join('/')}=ref(...)`

  if (initMeasured) {
    safe.push({ rel, info, how: 'A 初值直接实测' })
  } else if (moduleLevelAssign) {
    safe.push({ rel, info, how: 'B 模块级同步赋值' })
  } else if (lifecycleOnly) {
    risky.push({ rel, info, how: 'C 只在生命周期里初始化 —— 首帧用兜底值' })
  }
}

console.log(`\n[firstframe-geometry v2] 顶部几何初始化审查\n`)
console.log(`  ✅ 首帧即真值（${safe.length}）`)
for (const s of safe) console.log(`     ${s.rel.replace('client/src/pages/', '').padEnd(30)} ${s.how}`)
console.log('')
if (risky.length) {
  console.log(`  ⚠️ 首帧用兜底值（${risky.length}）—— 转场/进入时会"跳一下"`)
  for (const r of risky) console.log(`     ${r.rel.replace('client/src/pages/', '').padEnd(30)} ${r.how}`)
  console.log('')
} else {
  console.log('  ✅ 未发现「只在生命周期里初始化」的页面\n')
}
process.exit(0)
