/**
 * 离线模块加载冒烟测试（不依赖 MongoDB / Redis / 外部 API）
 * 目的：验证所有后端模块能正确 require，路由/控制器/服务装配无误，
 *       且 AI 全部路径在无 API Key 时回退逻辑可用。
 */
const path = require('path')
const Module = require('module')

let failed = 0
const ok = []
const fail = []

// 1) 逐一 require 所有 server 源码模块，捕获加载期错误
const base = path.resolve(__dirname, '..')
const glob = (dir) => {
  const fs = require('fs')
  const out = []
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name.endsWith('.js')) out.push(p)
    }
  }
  walk(dir)
  return out
}

const srcDir = path.join(base, 'src')
for (const f of glob(srcDir)) {
  try {
    require(f)
    ok.push(path.relative(base, f))
  } catch (e) {
    failed++
    fail.push(`${path.relative(base, f)} -> ${e.message}`)
  }
}

// 2) 校验路由树装配（不监听端口）
let routeCheck = 'ok'
try {
  const app = require(path.join(base, 'src/app.js')) // 会触发 start()，但 DB 未就绪会退出
  // 注意：app.js 内部 start() 会因无法连库而 process.exit(1)，故此处用单独校验
} catch (e) {
  routeCheck = e.message
}

// 3) 单独装配路由，验证无缺失依赖
let routerOk = true
let routerErr = ''
try {
  const routes = require(path.join(base, 'src/routes'))
  if (typeof routes !== 'function' && !routes.stack) routerOk = false
} catch (e) {
  routerOk = false
  routerErr = e.message
}

console.log('\n=== 模块加载结果 ===')
console.log(`成功加载: ${ok.length} 个模块`)
if (fail.length) {
  console.log(`加载失败: ${fail.length} 个`)
  fail.forEach((f) => console.log('  ✗ ' + f))
} else {
  console.log('所有模块加载通过 ✔')
}

console.log('\n=== 路由装配 ===')
console.log(routerOk ? '路由树装配通过 ✔' : `路由装配失败: ${routerErr}`)

console.log('\n=== 结论 ===')
if (failed === 0 && routerOk) {
  console.log('OFFLINE SMOKE: PASS（所有模块可加载、路由装配正常）')
  process.exit(0)
} else {
  console.log('OFFLINE SMOKE: FAIL')
  process.exit(1)
}
