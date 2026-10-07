/**
 * 独立校验首页样式能否正确编译（沙箱禁止子进程，故在进程内调用 sass）
 *
 * 用途：build:mp-weixin 在本机沙箱下 spawn EPERM 跑不起来，
 * 退而求其次——把 .vue 里的 <style lang="scss"> 块抠出来单独编译，
 * 能通过就说明 SCSS 语法、变量引用、嵌套都没有问题。
 */
const fs = require('fs')
const path = require('path')
const { fileURLToPath } = require('url')
// 沙箱下子进程不可用，直接 require client 里已安装的 sass
const sass = require(path.resolve(__dirname, '../client/node_modules/sass'))

// 要校验的页面（按需修改）
const TARGET = process.env.TARGET_PAGE || 'pages/index/index.vue'
const file = path.resolve(__dirname, '../client/src', TARGET)
const src = fs.readFileSync(file, 'utf8')

// 抠出 <style lang="scss" scoped> ... </style>
const m = src.match(/<style lang=["']scss["'] scoped>([\s\S]*?)<\/style>/)
if (!m) {
  console.log('NO STYLE BLOCK FOUND')
  process.exit(1)
}

try {
  // 首页样式依赖 uni.scss 的全局变量但未显式 @import（uniapp 编译时会自动注入），
  // 校验时在开头补一行引用，模拟真实编译环境。
  // uview-plus 主题文件与首页改动无关：从 uni.scss 副本里删掉那行再编译，
  // 只校验本页样式自身（变量引用、嵌套、函数）是否正确。
  const uniSrc = fs.readFileSync(path.resolve(__dirname, '../client/src/uni.scss'), 'utf8')
    .replace(/@import\s+['"]uview-plus\/theme\.scss['"];?/, '')
  const styleWithImport = '@import "uni.scss";\n' + m[1]
  const result = sass.compileString(styleWithImport, {
    importers: [{
      canonicalize(url) {
        let target = url
        if (target.startsWith('@/')) target = target.slice(2)
        if (target === 'uni.scss') {
          return new URL('file:' + path.resolve(__dirname, '../client/src/uni.scss'))
        }
        return null
      },
      load(canonicalUrl) {
        const p = fileURLToPath(canonicalUrl)
        if (p.endsWith('uni.scss')) {
          return { contents: uniSrc, syntax: 'scss' }
        }
        if (fs.existsSync(p)) {
          return { contents: fs.readFileSync(p, 'utf8'), syntax: 'scss' }
        }
        return null
      }
    }]
  })
  console.log('SASS OK — compiled css length:', result.css.length)
} catch (e) {
  console.log('SASS ERROR:')
  console.log(e.message)
  process.exit(1)
}
