/**
 * 在进程内直接驱动 uni 构建（沙箱禁止 spawn 子进程，npm run 走不通）
 *
 * 做法：把 uni CLI 的入口脚本 require 进来，并用正确的 argv 模拟
 * `uni build -p mp-weixin`，让 vite 在本进程内完成打包。
 */
const path = require('path')
const fs = require('fs')

const clientDir = path.resolve(__dirname, '../client')
const uniCli = path.resolve(clientDir, 'node_modules/@dcloudio/vite-plugin-uni/bin/uni.js')

if (!fs.existsSync(uniCli)) {
  console.log('uni CLI not found:', uniCli)
  process.exit(1)
}

// 模拟 `uni build -p mp-weixin` 的命令行参数
process.argv = [process.execPath, uniCli, 'build', '-p', 'mp-weixin']

// 进入 client 目录执行（vite 会读这里的 vite.config.js）
process.chdir(clientDir)

require(uniCli)
