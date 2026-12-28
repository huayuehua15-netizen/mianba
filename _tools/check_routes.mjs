// 路由一致性检查：代码里 navigateTo/switchTab/redirectTo/reLaunch 的 url 是否都在 pages.json 中注册
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 仓库根从脚本自身位置推导（从 client/ 下执行时 cwd 不是仓库根）
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'client', 'src')
/* pages.json 允许注释（uni-app 条件编译约定，如 `// #ifdef H5`），
   先剥掉 // 行注释与 /* *\/ 块注释再按 JSON 解析（同 scripts/check-release-artifact.js 口径）。 */
const pagesJson = JSON.parse(
  fs.readFileSync(path.join(SRC, 'pages.json'), 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
)
const registered = new Set(pagesJson.pages.map((p) => '/' + p.path))
const tabBarPages = new Set((pagesJson.tabBar?.list || []).map((t) => '/' + t.pagePath))

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(vue|js)$/.test(e.name)) out.push(p)
  }
  return out
}

/* 只取路径部分：模板串（如 `/pages/interview-config/index${q}`）要在 ${ 处截断，
   否则 `${q}` 会被当成路径的一部分 → 误报「未注册页面」。 */
const NAV_RE = /(?:uni\.)?(navigateTo|redirectTo|switchTab|reLaunch|navigateBack)\s*\(\s*\{[^}]*url\s*:\s*[`'"]([^`'"]+)[`'"]/g
const problems = []
const seen = new Map()

for (const f of walk(SRC)) {
  const src = fs.readFileSync(f, 'utf8')
  const rel = path.relative(ROOT, f)
  let m
  while ((m = NAV_RE.exec(src)) !== null) {
    const [, api, rawUrl] = m
    // 模板串截断：`/pages/x/index${q}` -> `/pages/x/index`
    const url = rawUrl.split('?')[0].split('${')[0]
    if (!url.startsWith('/')) continue
    seen.set(url, (seen.get(url) || 0) + 1)
    if (!registered.has(url)) {
      problems.push(`未注册页面: ${rel} -> ${api}('${url}')`)
    }
    if (api === 'switchTab' && !tabBarPages.has(url)) {
      problems.push(`switchTab 到非 tabBar 页: ${rel} -> ${url}`)
    }
    if (api === 'navigateTo' && tabBarPages.has(url)) {
      problems.push(`navigateTo 到 tabBar 页（会失败，应用 switchTab）: ${rel} -> ${url}`)
    }
  }
}

console.log(`[route-audit] pages.json 注册 ${registered.size} 页，tabBar ${tabBarPages.size} 页`)
console.log(`[route-audit] 代码中出现的跳转目标 ${seen.size} 个`)
if (problems.length === 0) {
  console.log('  ✅ 所有跳转目标均已注册，navigateTo/switchTab 用法正确')
} else {
  for (const p of problems) console.log('  ✗ ' + p)
}
console.log('')
console.log('跳转目标使用频次:')
for (const [u, n] of [...seen.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(n).padStart(3)}x  ${u}${tabBarPages.has(u) ? '   [tabBar]' : ''}`)
}
process.exit(problems.length === 0 ? 0 : 1)
