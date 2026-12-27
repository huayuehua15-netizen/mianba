/**
 * 上线产物守卫（v31 新增，2026-10-11）
 * ============================================================================
 * 为什么需要：这个项目已经在同一个坑里摔过两次，而**两次都不会在开发者工具里暴露**：
 *
 *   ① 上传的是 dev 产物而不是 build 产物。
 *      dev 产物的 api/request.js 把 BASE_URL 编译成 `http://192.168.1.5:3100/api/v1`
 *      （HTTP + 裸 IP）。微信强制要求 request 合法域名 = HTTPS + 已 ICP 备案域名，
 *      HTTP/IP 会被直接拒绝 —— 提审驳回；就算过了，正式版**所有接口请求失败**，
 *      用户看到的是登录不了、首页全空。而工具里开着 urlCheck:false，一切正常。
 *
 *   ② 产物里残留内网 IP / 开发诊断文案。同样只在真机正式版暴露。
 *
 * 本脚本对**将要上传的那个目录**做四项断言，任何一项不过就 exit 1：
 *   A. miniprogramRoot 指向 build 产物（不是 dev）
 *   B. 产物里 BASE_URL 是 HTTPS 且不含裸 IP / localhost
 *   C. 产物不含 dev 专属诊断串（Windows 防火墙 / 局域网 IP / 裸 IP 后端地址）
 *   D. app.json 的关键合规配置齐全（__usePrivacyCheck__ / lazyCodeLoading）
 *   E. 产物新鲜度：产物最新写入时间 >= 源码最新修改时间（防止传旧包）
 *
 * 用法：node scripts/check-release-artifact.js
 *       （建议在 npm run build:mp-weixin 之后、上传之前跑）
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const BUILD_DIR = path.join(ROOT, 'client', 'dist', 'build', 'mp-weixin')
const DEV_DIR = path.join(ROOT, 'client', 'dist', 'dev', 'mp-weixin')

let failed = 0
const ok = (name, cond, detail = '') => {
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? '\n        └─ ' + detail : ''}`)
  if (!cond) failed++
}

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)

/** 递归收集目录下所有文件的绝对路径 */
const walk = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

console.log('\n[release-artifact] 上线产物守卫\n')

/* ---- A. miniprogramRoot 必须指向 build ---- */
console.log('A. 上传目录配置')
{
  const cfgPath = path.join(ROOT, 'project.config.json')
  let cfg = null
  try { cfg = JSON.parse(read(cfgPath)) } catch (e) { /* 下面断言会失败 */ }
  const root = cfg && cfg.miniprogramRoot
  ok('project.config.json 是合法 JSON', !!cfg, '解析失败')
  ok('miniprogramRoot 指向 build 产物',
    typeof root === 'string' && root.includes('dist/build/mp-weixin'),
    `当前值 = ${JSON.stringify(root)}（dev 产物会把 HTTP+IP 打进包，提审必被驳回）`)
  ok('miniprogramRoot 不指向 dev 产物',
    typeof root === 'string' && !root.includes('dist/dev/'),
    `当前值 = ${JSON.stringify(root)}`)
}

/* ---- B/C. 产物内容断言 ---- */
console.log('\nB/C. 产物内容（BASE_URL 与开发残留）')
{
  const reqJs = read(path.join(BUILD_DIR, 'api', 'request.js'))
  ok('build 产物存在（先跑 npm run build:mp-weixin）', !!reqJs, BUILD_DIR)

  if (reqJs) {
    const httpsOk = /https:\/\/[a-z0-9.-]+\/api\/v1/.test(reqJs)
    ok('BASE_URL 为 HTTPS 域名', httpsOk, reqJs.slice(0, 200))

    const badIp = reqJs.match(/https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/)
    ok('BASE_URL 不含裸 IP', !badIp, badIp ? `命中 ${badIp[0]}` : '')

    ok('BASE_URL 不含 localhost/127.0.0.1',
      !/localhost|127\.0\.0\.1/.test(reqJs), '')

    /* 断言 B+：地址必须由构建期环境变量注入，不能是占位示例域名。
       BASE_URL 改为 VITE_API_BASE_URL 注入后，「忘了配 .env 就发版」会变成
       一个 HTTPS 合法、结构校验全过、但**全站请求打到 example.com** 的哑包 ——
       上面三条断言都拦不住它，所以这里单独钉一刀。 */
    ok('BASE_URL 已配置（非占位示例域名）',
      !/your-api\.example\.com/.test(reqJs),
      '未设置 VITE_API_BASE_URL，产物仍指向占位域名（见 client/.env.example）')
  }

  // 全产物扫开发残留（只扫 js，wxml/wxss 不含这些串）
  const jsFiles = walk(BUILD_DIR).filter((f) => f.endsWith('.js'))
  const devMarkers = [
    ['Windows 防火墙', '开发者诊断文案'],
    ['局域网 IP', '开发者诊断文案'],
    ['[request] 当前后端地址', '开发期 console.warn']
  ]
  for (const [marker, why] of devMarkers) {
    const hits = jsFiles.filter((f) => {
      try { return fs.readFileSync(f, 'utf8').includes(marker) } catch (e) { return false }
    })
    ok(`产物无「${marker}」`, hits.length === 0,
      hits.length ? `${hits.length} 个文件命中（${why}）：${hits.slice(0, 3).map((f) => path.relative(BUILD_DIR, f)).join(', ')}` : '')
  }
}

/* ---- D. app.json 合规配置 ---- */
console.log('\nD. app.json 合规与性能配置')
{
  let appJson = null
  try { appJson = JSON.parse(read(path.join(BUILD_DIR, 'app.json'))) } catch (e) { /* 失败由断言报告 */ }
  ok('产物 app.json 是合法 JSON', !!appJson, '解析失败')
  if (appJson) {
    ok('__usePrivacyCheck__ 已开启（隐私接口合规）', appJson.__usePrivacyCheck__ === true, '')
    ok('lazyCodeLoading = requiredComponents（按需注入）',
      appJson.lazyCodeLoading === 'requiredComponents', '')
    /* 页面数从源码 pages.json 推导，不写死数字。
       写死过一次教训：新增 llm-settings 页后守卫报「实际 18 页」红灯，
       而它检查的其实是「产物有没有漏页」，与具体数字无关。 */
    const srcPages = (() => {
      try {
        const raw = read(path.join(ROOT, 'client', 'src', 'pages.json')) || ''
        // pages.json 允许注释（uni-app 约定），按 JSON5 宽松解析前先剥掉 // 行注释
        return JSON.parse(raw.replace(/^\s*\/\/.*$/gm, '')).pages.length
      } catch (e) { return -1 }
    })()
    const distPages = Array.isArray(appJson.pages) ? appJson.pages.length : 0
    ok(`pages 与源码一致（源码 ${srcPages < 0 ? '解析失败' : srcPages + ' 页'}）`,
      srcPages >= 0 && distPages === srcPages,
      `产物 ${distPages} 页`)
    ok('tabBar 4 个入口', !!(appJson.tabBar && appJson.tabBar.list && appJson.tabBar.list.length === 4), '')
  }
}

/* ---- E. 产物新鲜度 ---- */
console.log('\nE. 产物新鲜度（防止传旧包）')
{
  const newest = (dir) => {
    const files = walk(dir)
    if (files.length === 0) return 0
    return Math.max(...files.map((f) => fs.statSync(f).mtimeMs))
  }
  const srcNewest = newest(path.join(ROOT, 'client', 'src'))
  const buildNewest = newest(BUILD_DIR)
  ok('build 产物不早于 client/src 最新改动',
    buildNewest > 0 && buildNewest >= srcNewest,
    `源码 ${new Date(srcNewest).toLocaleString()} > 产物 ${new Date(buildNewest).toLocaleString()} → 需重新构建`)

  // dev 目录存在性提醒（不判失败：它不影响上传，但容易被误开）
  if (fs.existsSync(DEV_DIR)) {
    const devReq = read(path.join(DEV_DIR, 'api', 'request.js')) || ''
    const devHasHttpIp = /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/.test(devReq)
    console.log(`\n  ℹ️  client/dist/dev/ 仍存在${devHasHttpIp ? '，且其 request.js 含 HTTP+IP（这是开发产物，正常）' : ''}`)
    console.log('      调试请用开发者工具**单独打开** client/dist/dev/mp-weixin/，不要改根 project.config.json')
  }
}

console.log(`\n[release-artifact] ${failed === 0 ? '全部通过，可以上传' : `${failed} 项失败 —— 禁止上传`}\n`)
process.exit(failed === 0 ? 0 : 1)
