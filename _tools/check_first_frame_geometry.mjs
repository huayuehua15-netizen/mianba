/**
 * 首帧几何守卫（v30）—— 防「几何初始化放晚了一帧」这个 bug 类。
 *
 * 背景（用户实锤的真实 bug）：
 *   首页把 `initStatusBar()` 放在 `onMounted` 里 → 首帧 `.status-bar` 占位高度是
 *   兜底 44px 而非真值 → 整页相对真值偏移 → **从首页进详情页再点继续时，
 *   转场瞬间顶部露出一块错位内容**（首页的「平均分 / D / 场次」）。
 *   而历史页在模块级同步调用，所以从历史页走同一条路径完全正常 ——
 *   这正是用户问「为什么从历史页进就不会」的答案。
 *
 * 面试页的注释早就写明这条规则：
 *   「几何必须在首帧就是真实值：初始化在模块级同步执行，而不是丢到 onMounted。
 *     否则首帧用假几何渲染、onMounted 后再跳到真几何，整页内容会跟着跳一下」
 * 但首页 / 关于 / 帮助 / 隐私 / 协议 五页都犯了同一个错（本次一并修掉）。
 *
 * 判据：自定义导航页里，凡是持有 statusBar/capsuleGap 类几何状态的，
 *   **不得**只在 onMounted/onShow 里初始化 —— 那必然首帧用兜底值。
 *
 * 用法：node _tools/check_first_frame_geometry.mjs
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

/** 去掉注释，避免"注释里提到 onMounted"被当成真实调用 */
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, (b) => b.replace(/[^\n]/g, ' '))
   .replace(/(^|[^:])\/\/.*$/gm, (m, p) => p + ' '.repeat(Math.max(0, m.length - p.length)))

const violations = []
let checked = 0

for (const f of walk(PAGES)) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const raw = fs.readFileSync(f, 'utf8')
  const script = (raw.match(/<script[^>]*>([\s\S]*?)<\/script>/) || [, ''])[1]
  if (!script) continue
  const code = stripComments(script)

  /* 只关心持有顶部几何状态的页面 */
  const geomRefs = [...code.matchAll(/const\s+(\w+)\s*=\s*ref\(/g)]
    .map((m) => m[1])
    .filter((n) => /statusBar|capsule|navMetrics|insetTop|safeTop/i.test(n))
  if (!geomRefs.length) continue
  checked++

  /* 危险形态的**精确**判据（第二版返工）：
   *
   * 只看「初始化函数在哪调用」是不够的 —— 会造成两类误报：
   *   · 面试页 / profile-edit / settings：它们的 ref **初值已经是实测值**，
   *     生命周期里的那次调用只是「切回页面时重测」（旋转屏/分屏），完全正当。
   *   · 首页修复后：初值是实测值，但残留了一句 `onMounted(() => initStatusBar())`，
   *     无害（只是重测一次）但形态可疑。
   *
   * 真正的问题只有一个：**ref 初值是兜底常量，且只在生命周期里才被改成真值**。
   * 所以判据必须是「初值形态」+「调用位置」两个条件同时成立：
   *
   *   ❌ 危险：ref(44) / ref({statusBar:44,...})  +  仅生命周期内 initXxx()
   *   ✅ 安全：ref(measureXxx()) / ref(initMetrics.statusBar)  +  随便在哪重测
   *   ✅ 安全：ref(44) 但模块级立即 initXxx()（stats/history 的写法）
   */
  const initFns = [...code.matchAll(/const\s+((?:init|measure)\w*(?:Metrics|StatusBar|Nav)\w*)\s*=/g)].map((m) => m[1])

  /* 先判断初值是不是"兜底常量"：数字字面量、或含 statusBar: 数字 的对象 */
  const isFallbackInit = geomRefs.some((name) => {
    const m = code.match(new RegExp(`const\\s+${name}\\s*=\\s*ref\\(\\s*([^)]*)\\)`))
    if (!m) return false
    const v = m[1].trim()
    /* 直接实测 → 安全 */
    if (/measure\w*\(|getWindowInfo|getSystemInfoSync|initMetrics|\.statusBar|\.capsuleGap/.test(v)) return false
    /* 其余（数字 / 对象字面量）都算兜底常量 */
    return true
  })
  if (!isFallbackInit) continue

  for (const fn of initFns) {
    /* 匹配**两种**调用形态（这是本守卫第三次返工才发现的分支）：
     *   ① `initNavMetrics()`            —— 显式调用（about/settings/profile-edit 现在的写法）
     *   ② `onMounted(initNavMetrics)`   —— 裸函数引用（**修复前的写法**，自测用例就是这个）
     * 第一版只匹配 ①，导致自测对 about 修复前版本**报"漏掉"** ——
     * 一个抓不到已知 bug 的守卫等于没有守卫，故必须两种都认。 */
    const callRe = new RegExp(`\\b${fn}\\s*\\(\\s*\\)|\\bon(?:Mounted|Show|Load)\\s*\\(\\s*${fn}\\s*\\)`, 'g')
    const calls = [...code.matchAll(callRe)]
    if (!calls.length) continue

    const insideLifecycle = (idx) => {
      const before = code.slice(0, idx)
      /* ② 形态本身就是生命周期调用，直接判为"在生命周期内" */
      const seg = code.slice(idx, idx + 60)
      if (new RegExp(`^on(?:Mounted|Show|Load)\\s*\\(\\s*${fn}`).test(seg)) return true

      const lastHook = Math.max(
        before.lastIndexOf('onMounted('),
        before.lastIndexOf('onShow('),
        before.lastIndexOf('onLoad(')
      )
      if (lastHook < 0) return false
      const between = before.slice(lastHook)
      return !/\n\}/.test(between)
    }

    const anyOutside = calls.some((c) => !insideLifecycle(c.index))
    if (!anyOutside) {
      violations.push({ rel, fn, refs: geomRefs.join(',') })
    }
  }
}

console.log(`\n[first-frame-geometry] 检查 ${checked} 个自定义导航页\n`)
if (!violations.length) {
  console.log('  ✅ 全部在模块级同步初始化（首帧即真实几何）\n')
  process.exit(0)
}
console.log(`  ❌ ${violations.length} 处几何初始化放晚了一帧：\n`)
for (const v of violations) {
  console.log(`     ${v.rel}`)
  console.log(`        ${v.fn}() 只在 onMounted/onShow 里调用 —— 首帧会用兜底值`)
  console.log(`        ↳ 修法：把调用提到模块级（见 about/index.vue 的注释）`)
}
console.log('')
process.exit(1)
