/**
 * 「页面卸载后异步续体劫持页面」守卫（v31 新增，2026-10-11）
 * ============================================================================
 * 防的 bug 类（真实发生过，用户可感知）：
 *   面试页提交回答后，SSE（AI 最长 60s）与「结束语 + 1.2s 停留」两个串行
 *   setTimeout 都在**页面卸载之后**才触发。它们不检查页面是否还在，于是：
 *     · interviewStore.resetInterview() 把会话状态清掉
 *     · replace('/pages/report/index') 把**用户已经回到的首页**强行改成报告页
 *   表现为「我都退出来了，几秒后它自己跳走了」。同类问题在
 *   interview-config（等待首题生成后 redirectTo）、profile-edit
 *   （保存成功后延迟 navigateBack）上各有一处。
 *
 * ===== 判据（第二版收紧，避免误报）=====
 * 真正要抓的形态是：**导航调用出现在 await / 延迟回调之后，且没有存活守卫**。
 * 只写响应式状态（stats.value = ...）在 Vue3 里卸载后是无害的 ——
 * 第一版把所有 "await + 有卸载钩子" 的页面都判风险，于是 stats 页被误报。
 * 一个会误报的守卫会训练人忽略红灯（本项目 check-seed 就吃过这个亏），所以必须收紧：
 *
 *   命中条件（同时成立）：
 *     ① 文件里有卸载钩子（onUnmounted / onUnload）
 *     ② 存在「await 之后 N 行内出现导航 API」或「setTimeout 回调里出现导航 API」
 *     ③ 该文件没有 destroyed/isDestroyed/unmounted 存活标记
 *
 * 用法：node _tools/check_async_lifecycle.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PAGES = path.join(ROOT, 'client', 'src', 'pages')
// await 之后多少行内出现导航才算「续体劫持」
const LOOKAHEAD_LINES = 25
const NAV_RE = /uni\.(redirectTo|navigateTo|reLaunch|switchTab|navigateBack)\s*\(|\breplace\s*\(|\brelaunch\s*\(/

const walk = (d, out = []) => {
  if (!fs.existsSync(d)) return out
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '_deprecated') continue
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}

const findings = []
let scanned = 0

for (const f of walk(PAGES)) {
  const raw = fs.readFileSync(f, 'utf8')
  const script = (raw.match(/<script[^>]*>([\s\S]*?)<\/script>/) || [, ''])[1]
  if (!script) continue
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')

  const hasUnmountHook = /onUnmounted\s*\(|onUnload\s*\(/.test(script)
  if (!hasUnmountHook) continue

  // 存活标记：let destroyed = false / let isDestroyed = false / let unmounted = false
  const hasAliveFlag = /\b(let|var)\s+(destroyed|isDestroyed|unmounted|pageDestroyed)\s*=\s*(false|!1)/.test(script)
  // 标记在卸载钩子里被置位
  const flagSetOnUnmount = /(destroyed|isDestroyed|unmounted|pageDestroyed)\s*=\s*true/.test(script)
  // await 续体 / 延迟回调里的守卫
  const hasGuard = /if\s*\(\s*(destroyed|isDestroyed|unmounted|pageDestroyed)\s*\)\s*(return|\{)|\bif\s*\(\s*!(destroyed|isDestroyed|unmounted|pageDestroyed)\s*\)/.test(script)

  const lines = script.split('\n')

  /** 返回命中的证据行（await 后的导航 / setTimeout 内的导航） */
  const hits = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const isAwait = /\bawait\b/.test(line)
    const isTimer = /setTimeout\s*\(/.test(line)
    if (!isAwait && !isTimer) continue
    // await：往后看 LOOKAHEAD_LINES 行；setTimeout：往后看 12 行（回调体通常很短）
    const span = isAwait ? LOOKAHEAD_LINES : 12
    for (let j = i; j < Math.min(i + span, lines.length); j++) {
      if (NAV_RE.test(lines[j])) {
        hits.push({ awaitLine: i + 1, navLine: j + 1, navText: lines[j].trim().slice(0, 90) })
        break
      }
    }
  }
  if (hits.length === 0) continue

  scanned++
  const ok = hasAliveFlag && flagSetOnUnmount && hasGuard
  if (!ok) {
    const missing = []
    if (!hasAliveFlag) missing.push('未声明存活标记')
    if (!flagSetOnUnmount) missing.push('卸载钩子未置位')
    if (!hasGuard) missing.push('续体无存活守卫')
    findings.push({ rel, missing, hits })
  }
}

console.log(`\n[async-lifecycle] 扫描「await/延迟回调后导航」的页面 ${scanned} 个\n`)
if (findings.length === 0) {
  console.log('  ✅ 全部具备存活守卫（或无需守卫）\n')
  process.exit(0)
}
for (const f of findings) {
  console.log(`  ❌ ${f.rel}`)
  console.log(`       缺失：${f.missing.join('；')}`)
  for (const h of f.hits.slice(0, 3)) {
    console.log(`       第 ${h.awaitLine} 行的 await/setTimeout → 第 ${h.navLine} 行导航: ${h.navText}`)
  }
}
console.log(`\n[async-lifecycle] ${findings.length} 个页面存在「卸载后劫持」风险\n`)
process.exit(1)
