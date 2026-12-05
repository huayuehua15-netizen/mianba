/**
 * 在进程内直接驱动 uni 构建 App 平台资源（沙箱禁止 spawn 子进程，npm run 走不通）
 *
 * 与 build-mp.js 同构，只换平台参数。注意 vue3 的平台名是 `app`（不是 vue2 的 `app-plus`）。
 *
 * 关键陷阱：若 @dcloudio/uni-app-plus 未安装或版本与其它 @dcloudio/* 不一致，
 * `uni build -p app` **不会报错**，会静默按 H5 编译，产物是一份 index.html + assets/*.js。
 * 所以这里构建完必须校验产物真伪（见 assertAppArtifact）。
 */
const path = require('path')
const fs = require('fs')

const clientDir = path.resolve(__dirname, '../client')
const uniCli = path.resolve(clientDir, 'node_modules/@dcloudio/vite-plugin-uni/bin/uni.js')
const outDir = path.resolve(clientDir, 'dist/build/app')

if (!fs.existsSync(uniCli)) {
  console.log('uni CLI not found:', uniCli)
  process.exit(1)
}

// App 平台编译依赖必须存在，否则会静默降级成 H5
const appPlusDir = path.resolve(clientDir, 'node_modules/@dcloudio/uni-app-plus')
if (!fs.existsSync(appPlusDir)) {
  console.log('@dcloudio/uni-app-plus not installed — 会静默降级为 H5 编译，已中止')
  process.exit(1)
}

// 版本一致性校验：不一致同样会导致降级
const readVer = (p) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8')).version
  } catch (e) {
    return null
  }
}
const appPlusVer = readVer(appPlusDir)
const coreVer = readVer(path.resolve(clientDir, 'node_modules/@dcloudio/uni-app'))
if (appPlusVer !== coreVer) {
  console.log(`版本不一致：uni-app=${coreVer} / uni-app-plus=${appPlusVer}，已中止`)
  process.exit(1)
}

console.log(`@dcloudio 基线版本: ${coreVer}`)

// 模拟 `uni build -p app` 的命令行参数
process.argv = [process.execPath, uniCli, 'build', '-p', 'app']

// 进入 client 目录执行（vite 会读这里的 vite.config.js）
process.chdir(clientDir)

require(uniCli)

// uni CLI 是异步的，产物校验放到进程退出前
process.on('exit', (code) => {
  if (code !== 0) return
  assertAppArtifact()
})

function assertAppArtifact() {
  const required = ['app-service.js', 'manifest.json', 'app-config-service.js']
  const missing = required.filter((f) => !fs.existsSync(path.join(outDir, f)))
  const hasIndexHtml = fs.existsSync(path.join(outDir, 'index.html'))

  console.log('\n=== App 产物校验 ===')
  for (const f of required) {
    console.log(`  ${missing.includes(f) ? '✗' : '✓'} ${f}`)
  }
  if (missing.length || hasIndexHtml) {
    console.log('\n⚠️ 产物不像 App 资源包：')
    if (hasIndexHtml) console.log('   出现了 index.html —— 这是 H5 产物的特征，说明平台参数没生效')
    if (missing.length) console.log(`   缺少 ${missing.join(' / ')}`)
    process.exitCode = 1
    return
  }
  console.log('产物看起来是真的 App 资源包（wgt 内容）')
}
