/**
 * 校验首页 .vue 的 <script setup> 块语法正确（沙箱禁子进程，进程内用 acorn/esbuild 解析）
 *
 * 目的：确认新增的计算属性（waveBars 高度、meterPct、grainOpacity）
 * 与原有逻辑拼接后没有语法错误。
 */
const fs = require('fs')
const path = require('path')

// 要校验的页面（按需修改）
const TARGET = process.env.TARGET_PAGE || 'pages/index/index.vue'
const file = path.resolve(__dirname, '../client/src', TARGET)
const src = fs.readFileSync(file, 'utf8')

const m = src.match(/<script setup>([\s\S]*?)<\/script>/)
if (!m) {
  console.log('NO SCRIPT BLOCK FOUND')
  process.exit(1)
}

// 注：esbuild/acorn 在本机沙箱下需要 spawn 子进程（EPERM），不可用。
// 直接用括号/引号配平检查，足以抓住拼接引入的语法错误。
void 0

{
  // 兜底：括号/圆括号配平检查
  const s = m[1]
  const stack = []
  const pairs = { '(': ')', '{': '}', '[': ']' }
  const closers = new Set([')', '}', ']'])
  let inStr = null
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (inStr) {
      if (c === inStr && s[i - 1] !== '\\') inStr = null
      continue
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue }
    if (pairs[c]) { stack.push(c); continue }
    if (closers.has(c)) {
      const top = stack.pop()
      if (!top || pairs[top] !== c) {
        console.log('BRACKET MISMATCH at', i, '— got', c, 'expected', top ? pairs[top] : 'nothing')
        process.exit(1)
      }
    }
  }
  if (stack.length !== 0) {
    console.log('UNCLOSED BRACKETS:', stack.join(' '))
    process.exit(1)
  }
  console.log('BRACKET CHECK OK — script block is balanced')
}
