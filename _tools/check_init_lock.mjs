/**
 * 「初值互锁」守卫（v30）
 * ------------------------------------------------------------------
 * 抓一类特定的、**必然 100% 复现**的缺陷：
 *   某个 ref 的初值让一个「提前 return」的守卫条件恒真，
 *   导致该函数体永不执行 —— 典型表现是页面永远停在 loading 态、用户零出路。
 *
 * 真实事故（2026-10-10，quick-practice 页 P0）：
 *   const questionLoading = ref(true)          // 为了让首帧不闪错误态
 *   const loadQuestion = async () => {
 *     if (questionLoading.value) return        // ← 恒真，直接 return
 *     ...
 *     finally { questionLoading.value = false } // ← 永不执行
 *   }
 *   onLoad(() => { if (!question.value) loadQuestion() })   // 首次必然调用
 *   → 页面永远显示「正在出题…」，唯一的两个出口按钮分属另外两个 v-else 分支，
 *     整块不渲染。三个入口都是无参跳转 → 必现。
 *
 * 为什么值得单独写守卫：这类 bug
 *   · 编译通过、lint 通过、类型检查也过（ref 类型完全正确）
 *   · 只在运行时、且只在"第一次进入"时表现
 *   · 静态看代码很容易读成"防重入，很合理"
 * 所以要靠机器按「同函数内：初值 true 的 ref 出现在守卫条件里」这个模式来抓。
 *
 * 用法：node _tools/check_init_lock.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'client', 'src')

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|js)$/.test(e.name)) out.push(p)
  }
  return out
}

const findings = []

/* 剥掉注释再扫描 —— 否则「在注释里解释这个 bug」会被自己的守卫抓成 bug
   （v30 首次运行就踩到：修复说明引用了原代码片段，反而触发告警）。 */
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (b) => b.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, (m, p) => p + ' '.repeat(Math.max(0, m.length - p.length)))
}

for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const src = stripComments(fs.readFileSync(file, 'utf8'))
  const lines = src.split(/\r?\n/)

  /* 1) 收集「初值为 true 的 ref」 */
  const trueRefs = new Map()
  lines.forEach((l, i) => {
    const m = l.match(/(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*ref\s*\(\s*true\s*\)/)
    if (m) trueRefs.set(m[1], i + 1)
  })
  if (!trueRefs.size) continue

  /* 2) 找「守卫里直接读该 ref 就 return」的函数，且该 ref 在同一函数内被置 false */
  for (const [name, declLine] of trueRefs) {
    // 该 ref 在哪些行被赋值为 false（说明它本该是"加载中"开关）
    const setFalse = lines
      .map((l, i) => (new RegExp(`${name}\\.value\\s*=\\s*false`).test(l) ? i + 1 : null))
      .filter(Boolean)
    if (!setFalse.length) continue

    // 找守卫：`if (name.value) return` / `if (name.value) { return }`
    lines.forEach((l, i) => {
      const guard = new RegExp(`if\\s*\\(\\s*${name}\\.value\\s*\\)\\s*(\\{\\s*)?return`)
      if (!guard.test(l)) return

      // 守卫行必须「早于」把它置 false 的行（否则不是互锁）
      const firstSetFalse = Math.min(...setFalse)
      if (i + 1 < firstSetFalse || firstSetFalse < i + 1) {
        // 只要是同一个变量的"早退守卫 + 同函数置false"，就报出来让人复核
        findings.push({
          rel,
          line: i + 1,
          declLine,
          name,
          setFalseLine: firstSetFalse,
          text: l.trim(),
        })
      }
    })
  }
}

console.log(`\n[init-lock] 初值互锁扫描：${findings.length} 处可疑\n`)
if (!findings.length) {
  console.log('  ✅ 未发现「初值 true + 早退守卫」互锁\n')
  process.exit(0)
}
for (const f of findings) {
  console.log(`  ${f.rel}`)
  console.log(`     声明 :${f.declLine}  ${f.name} = ref(true)`)
  console.log(`     守卫 :${f.line}  ${f.text}`)
  console.log(`     复位 :${f.setFalseLine}  ${f.name}.value = false`)
  console.log('     ↳ 复核：首次调用时守卫是否恒真、导致 try/finally 永不执行\n')
}
process.exit(1)
