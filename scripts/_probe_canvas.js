// 临时探查脚本：检查 App 视图层是否支持 selectorQuery.node 与 canvas 2d 节点
const fs = require('fs')
const path = require('path')
const file = path.join(
  __dirname,
  '..',
  'client',
  'node_modules',
  '@dcloudio',
  'uni-app-plus',
  'dist',
  'uni-app-view.umd.js'
)
const t = fs.readFileSync(file, 'utf8')
console.log('len', t.length)

const kws = ['requestComponentInfo', 'toTempFilePath', 'canvas2d', 'node: true', 'getNodeInfo', 'canvasToTemp']
for (const kw of kws) {
  let i = 0
  let n = 0
  console.log('##### ' + kw)
  while ((i = t.indexOf(kw, i)) >= 0 && n < 3) {
    console.log('  @' + i + ' :: ' + t.slice(Math.max(0, i - 220), i + 300).replace(/\n/g, ' '))
    i += kw.length
    n++
  }
  if (n === 0) console.log('  (none)')
}
