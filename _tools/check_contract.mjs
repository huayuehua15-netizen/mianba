// 契约检查：前端 api/*.js 调用的路径 vs 后端 routes/*.js 注册的路由
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/* 仓库根目录从**脚本自身位置**推导，不用 process.cwd()：
   否则从 client/ 下（npm run check:contract）执行会拼成 client/client/src/api 而 ENOENT。 */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CLIENT_API = path.join(ROOT, 'client', 'src', 'api')
const SERVER_ROUTES = path.join(ROOT, 'server', 'src', 'routes')

// ---- 1. 收集前端调用 ----
/* ⚠️ 不能用 `\{([^}]*)\}` 取 options 对象：`url: \`/interviews/${id}/report\`` 里的
   `${id}` 自带一个 `}`，会在它处截断 → 整条调用被静默漏掉（本脚本第一版漏了 8/21 条，
   而"漏掉"表现为全绿，比报错更危险）。改为从 `http.request(` 起截取定长窗口再解析。 */
const calls = []
for (const f of fs.readdirSync(CLIENT_API)) {
  if (!f.endsWith('.js')) continue
  const src = fs.readFileSync(path.join(CLIENT_API, f), 'utf8')
  const re = /http\.(request|streamRequest)\(/g
  let m
  const allStarts = []
  let s
  while ((s = re.exec(src)) !== null) allStarts.push(s.index)
  re.lastIndex = 0
  while ((m = re.exec(src)) !== null) {
    /* 窗口必须**止于下一次调用**：否则 `getUserStats()`（无 method，应默认 GET）
       会把紧接着的 `updateProfile(..., method:'PUT')` 的 method 读成自己的 →
       误报 `MISS PUT /user/stats`。 */
    const nextStart = allStarts.find((i) => i > m.index) ?? src.length
    const body = src.slice(m.index, Math.min(m.index + 300, nextStart))
    const urlM = body.match(/url\s*:\s*[`'"]([^`'"]+)[`'"]/)
    const methM = body.match(/method\s*:\s*['"](\w+)['"]/)
    if (!urlM) continue
    // 去掉 ${...} 模板占位，统一成 :id 形式便于比对
    const url = urlM[1].replace(/\$\{[^}]*\}/g, ':id')
    calls.push({ file: f, method: (methM ? methM[1] : 'GET').toUpperCase(), url })
  }
}

// ---- 2. 收集后端路由（含挂载前缀） ----
const indexSrc = fs.readFileSync(path.join(SERVER_ROUTES, 'index.js'), 'utf8')
const mounts = []
const mountRe = /router\.use\(\s*'([^']+)'\s*,\s*(\w+)/g
let mm
while ((mm = mountRe.exec(indexSrc)) !== null) mounts.push({ prefix: mm[1], varName: mm[2] })

const varToFile = {}
for (const f of fs.readdirSync(SERVER_ROUTES)) {
  if (!f.endsWith('.js') || f === 'index.js') continue
  const src = fs.readFileSync(path.join(SERVER_ROUTES, f), 'utf8')
  const vm = src.match(/const\s+(\w+)\s*=\s*require\('\.\/'?\+?'?([\w-]+)'?\)?/) ||
             src.match(/const\s+(\w+)\s*=\s*require\('\.\/([\w-]+)'\)/)
  if (vm) varToFile[vm[1]] = f
}
// 更稳的映射：按 index.js 的 require 语句
const reqRe = /const\s+(\w+)\s*=\s*require\('\.\/([\w-]+)'\)/g
let rm
while ((rm = reqRe.exec(indexSrc)) !== null) varToFile[rm[1]] = rm[2] + '.js'

const backend = []
for (const { prefix, varName } of mounts) {
  const file = varToFile[varName]
  if (!file) continue
  const src = fs.readFileSync(path.join(SERVER_ROUTES, file), 'utf8')
  const rRe = /router\.(get|post|put|delete|patch)\(\s*'([^']*)'/g
  let r
  while ((r = rRe.exec(src)) !== null) {
    let p = prefix + r[2]
    p = p.replace(/\/+$/, '') || '/'
    backend.push({ method: r[1].toUpperCase(), path: p, file })
  }
}

// ---- 3. 比对 ----
const norm = (s) => s.replace(/:[A-Za-z_]\w*/g, ':id')
// 注意：后端 b.path 不含 '/api/v1' 前缀（那是 app.js 挂载的），比对键必须补上，
// 否则全量误报 MISS（本脚本第一版就踩了这个坑）。
const backendSet = new Set(backend.map((b) => `${b.method} /api/v1${norm(b.path)}`))

console.log(`[contract] 前端调用 ${calls.length} 处，后端注册 ${backend.length} 条路由\n`)
console.log('=== 前端 -> 后端 匹配结果 ===')
let missing = 0
for (const c of calls) {
  const key = `${c.method} /api/v1${norm(c.url)}`
  const ok = backendSet.has(key)
  if (!ok) missing++
  console.log(`  ${ok ? 'OK  ' : 'MISS'} ${c.method.padEnd(6)} ${c.url.padEnd(34)} (${c.file})`)
}
console.log(`\n前端调用中未匹配到后端路由: ${missing} 条`)

console.log('\n=== 后端路由全量（供人工核对）===')
for (const b of backend.sort((a, c) => a.path.localeCompare(c.path))) {
  console.log(`  ${b.method.padEnd(6)} /api/v1${b.path}   [${b.file}]`)
}
process.exit(missing === 0 ? 0 : 1)
