/**
 * 小程序产物完整性校验：确保每个页面引用的组件在产物里真实存在。
 *
 * 为什么需要：微信开发者工具的报错「Component is not found in path」只在运行时抛出，
 * 构建成功并不代表产物自洽（页面 json 声明了组件、但产物里没有对应文件时，
 * 构建依然「成功」）。此脚本把这类问题在构建后立刻查出来。
 *
 * 检查项：
 *   1. app.json 里声明的每个页面，产物目录与四件套（js/json/wxml/wxss）是否齐全
 *   2. 每个页面/组件 json 的 usingComponents 路径能否解析到真实组件
 *   3. 被引用的组件是否含 "component": true
 *   4. tabBar 图标文件是否存在
 */
const fs = require('fs')
const path = require('path')

const DIST = process.argv[2] || path.join(__dirname, '..', 'client', 'dist', 'build', 'mp-weixin')

let problems = []
let checked = 0

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const exists = (p) => fs.existsSync(p)

if (!exists(DIST)) {
  console.log(`✗ 产物目录不存在: ${DIST}`)
  process.exit(1)
}

const appJsonPath = path.join(DIST, 'app.json')
if (!exists(appJsonPath)) {
  console.log('✗ 缺少 app.json')
  process.exit(1)
}
const appJson = readJson(appJsonPath)

// ===== 1. 页面齐全性 =====
console.log('检查页面:')
for (const page of appJson.pages || []) {
  const base = path.join(DIST, page)
  const missing = ['js', 'json', 'wxml', 'wxss'].filter(ext => !exists(`${base}.${ext}`))
  checked++
  if (missing.length) {
    problems.push(`页面 ${page} 缺少: ${missing.join(', ')}`)
    console.log(`  ✗ ${page} 缺少 ${missing.join(', ')}`)
  } else {
    console.log(`  ✓ ${page}`)
  }
}

// ===== 2. usingComponents 解析 =====
// 组件引用可能出现在页面 json，也可能出现在组件 json（组件内嵌组件）
const jsonFiles = []
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'miniprogram_npm') continue
      walk(full)
    } else if (entry.name.endsWith('.json') && entry.name !== 'app.json'
               && entry.name !== 'project.config.json' && entry.name !== 'project.private.config.json'
               && entry.name !== 'sitemap.json') {
      jsonFiles.push(full)
    }
  }
}
walk(DIST)

console.log('\n检查组件引用:')
let refCount = 0
for (const jsonFile of jsonFiles) {
  let conf
  try { conf = readJson(jsonFile) } catch (e) {
    problems.push(`${path.relative(DIST, jsonFile)} JSON 解析失败: ${e.message}`)
    continue
  }
  const using = conf.usingComponents || {}
  for (const [tag, ref] of Object.entries(using)) {
    refCount++
    // 相对路径引用（uni-app 默认输出相对路径）
    let target
    if (ref.startsWith('/')) target = path.join(DIST, ref)
    else if (ref.startsWith('.')) target = path.resolve(path.dirname(jsonFile), ref)
    else target = path.join(DIST, ref) // 绝对式（无前导斜杠）

    const from = path.relative(DIST, jsonFile)
    const missing = ['js', 'json', 'wxml'].filter(ext => !exists(`${target}.${ext}`))
    if (missing.length) {
      problems.push(`${from} 引用 <${tag}> → ${ref} 缺少: ${missing.join(', ')}`)
      console.log(`  ✗ ${from} <${tag}> → ${ref} 缺少 ${missing.join(', ')}`)
      continue
    }
    // 组件必须声明 component: true，否则微信不认它是自定义组件
    try {
      const cj = readJson(`${target}.json`)
      if (cj.component !== true) {
        problems.push(`${from} 引用的 ${ref} 未声明 "component": true`)
        console.log(`  ✗ ${ref} 未声明 component: true`)
        continue
      }
    } catch (e) {
      problems.push(`${ref}.json 解析失败: ${e.message}`)
      continue
    }
    console.log(`  ✓ ${from} <${tag}>`)
  }
}

// ===== 3. tabBar 图标 =====
console.log('\n检查 tabBar 图标:')
for (const item of (appJson.tabBar && appJson.tabBar.list) || []) {
  for (const key of ['iconPath', 'selectedIconPath']) {
    if (!item[key]) continue
    const p = path.join(DIST, item[key])
    if (exists(p)) console.log(`  ✓ ${item[key]}`)
    else { problems.push(`tabBar 图标缺失: ${item[key]}`); console.log(`  ✗ ${item[key]} 缺失`) }
  }
}

// ===== 4. 关键入口文件 =====
for (const f of ['app.js', 'app.wxss']) {
  if (!exists(path.join(DIST, f))) problems.push(`缺少 ${f}`)
}

console.log('\n' + '='.repeat(50))
console.log(`检查了 ${checked} 个页面、${refCount} 处组件引用`)
if (problems.length) {
  console.log(`\n发现 ${problems.length} 个问题:`)
  problems.forEach(p => console.log('  ✗ ' + p))
  process.exit(1)
}
console.log('产物完整：页面齐全、组件引用全部可解析、tabBar 图标存在')
