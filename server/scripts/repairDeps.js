/**
 * 依赖树修复器（仅用于本地沙箱 npm safe-delete 护栏导致部分嵌套包 dist/lib 缺失的应急修复）
 * 逻辑：
 *   1) 在指定根目录子树内扫描所有 package.json
 *   2) 解析 main 入口文件，若缺失则判定为损坏（跳过 @types 等纯类型包）
 *   3) 从 registry 拉取对应 name@version 的 tarball，解压并把 package/ 内容合并进该包目录
 * 不删除任何已有文件，仅补齐缺失文件。
 */
const fs = require('fs')
const path = require('path')
const https = require('https')
const { execSync } = require('child_process')
const zlib = require('zlib')

const ROOT = process.argv[2] || 'node_modules/mongodb-memory-server-core'
const REGISTRY = 'https://registry.npmjs.org'

const walkDirs = (dir, out = []) => {
  let ents = []
  try { ents = fs.readdirSync(dir, { withFileTypes: true }) } catch (_) { return out }
  for (const e of ents) {
    if (!e.isDirectory()) continue
    const full = path.join(dir, e.name)
    if (e.name === 'node_modules') {
      for (const c of (() => { try { return fs.readdirSync(full) } catch (_) { return [] } })()) {
        walkDirs(path.join(full, c), out)
      }
    } else {
      out.push(full)
    }
  }
  return out
}

const resolveMain = (pkgDir) => {
  const pj = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  const main = pj.main || 'index.js'
  return path.resolve(pkgDir, main)
}

const fetchTarball = (name, version) => new Promise((resolve, reject) => {
  const encoded = name.replace('/', '%2f') // 处理 @scope/name
  const url = `${REGISTRY}/${encoded}/-/${name.split('/').pop()}-${version}.tgz`
  https.get(url, (res) => {
    if (res.statusCode !== 200) { reject(new Error(`HTTP ${res.statusCode} for ${url}`)); return }
    const chunks = []
    res.on('data', (c) => chunks.push(c))
    res.on('end', () => resolve(Buffer.concat(chunks)))
  }).on('error', reject)
})

const extractTarball = (buf, dest) => {
  // 简单 tar 解析（仅处理普通文件与目录，忽略 pax/gnu 扩展）
  const { spawnSync } = require('child_process')
  const tmp = path.join(dest, '.repair-tmp.tgz')
  fs.writeFileSync(tmp, buf)
  try {
    spawnSync('tar', ['-xf', tmp, '-C', dest], { stdio: 'ignore' })
  } finally {
    fs.unlinkSync(tmp)
  }
}

const mergePackage = (pkgDir, extractDest) => {
  const src = path.join(extractDest, 'package')
  if (!fs.existsSync(src)) return
  const copy = (from, to) => {
    const st = fs.statSync(from)
    if (st.isDirectory()) {
      if (!fs.existsSync(to)) fs.mkdirSync(to, { recursive: true })
      for (const c of fs.readdirSync(from)) copy(path.join(from, c), path.join(to, c))
    } else if (!fs.existsSync(to)) {
      fs.copyFileSync(from, to)
    }
  }
  copy(src, pkgDir)
}

const main = async () => {
  console.log(`[repair] 扫描子树: ${ROOT}`)
  const dirs = walkDirs(ROOT)
  const broken = []
  for (const d of dirs) {
    const pjPath = path.join(d, 'package.json')
    if (!fs.existsSync(pjPath)) continue
    let pj
    try { pj = JSON.parse(fs.readFileSync(pjPath, 'utf8')) } catch (_) { continue }
    const name = pj.name || ''
    if (name.startsWith('@types/')) continue // 纯类型包，运行时不需要
    const mainFile = resolveMain(d)
    if (!fs.existsSync(mainFile)) broken.push({ dir: d, name: pj.name, version: pj.version })
  }
  console.log(`[repair] 发现损坏包: ${broken.length} 个`)
  let ok = 0, fail = 0
  for (const b of broken) {
    try {
      process.stdout.write(`  · 修复 ${b.name}@${b.version} ... `)
      const buf = await fetchTarball(b.name, b.version)
      const tmpDir = path.join(b.dir, '.repair-extract')
      if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true })
      fs.mkdirSync(tmpDir, { recursive: true })
      extractTarball(buf, tmpDir)
      mergePackage(b.dir, tmpDir)
      fs.rmSync(tmpDir, { recursive: true, force: true })
      // 校验
      if (fs.existsSync(resolveMain(b.dir))) { console.log('OK'); ok++ } else { console.log('仍缺失入口'); fail++ }
    } catch (e) {
      console.log('FAIL:', e.message); fail++
    }
  }
  console.log(`[repair] 完成: 成功 ${ok}, 失败 ${fail}`)
  process.exit(fail > 0 ? 1 : 0)
}

main().catch((e) => { console.error('repair FATAL:', e.message); process.exit(2) })
