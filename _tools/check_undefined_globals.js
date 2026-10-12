/**
 * 全局标识符漏 require 检查（审核前自检发现的真实事故）
 * ============================================================================
 * 事故：`practiceController.js` 在**内容安全兜底分支**调用了 `logger.warn`，
 *       但文件顶部漏了 `require('../utils/logger')`。
 *       后果：AI 出题真的命中内容风险时（正是要走兜底的那一刻），
 *       先抛 `ReferenceError: logger is not defined` → 被 catch → 返回 500。
 *       兜底逻辑本身是坏的，且**只在触发时才暴露**，平时测试完全测不出来。
 *
 * 本脚本用 Node 的模块包装机制做静态检查：把每个源文件解析一遍，
 * 找出「用了某个全局名，但既没 require 也没声明」的情况。
 * 这里只检查项目内高频使用的几个工具（logger/config/...），
 * 避免误报（真正的全局如 console/setTimeout 属语言内置，不查）。
 *
 * 用法：node _tools/check_undefined_globals.js
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SRC = path.join(ROOT, 'server', 'src')

/** 需要检查的「必须显式 require 才能用」的标识符
 *  —— 都是本项目 utils/ 或 config/ 下的模块，不是语言内置全局 */
const MUST_REQUIRE = [
  'logger',
  'contentSecurity',
  'aiService',
  'success',
  'error',
  'CODES',
  'config'
]

const walk = (dir, out = []) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    if (f.isDirectory()) walk(p, out)
    else if (f.name.endsWith('.js')) out.push(p)
  }
  return out
}

let fail = 0
const files = walk(SRC)
console.log(`\n[undefined-globals] 检查 ${files.length} 个后端源文件\n`)

const hits = []
for (const file of files) {
  const code = fs.readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')

  // 先剥掉注释与字符串（粗粒度：去掉 // 行注释与 /* */ 块注释），
  // 避免把注释里提到的名字算成"使用"
  const stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1 ')

  for (const name of MUST_REQUIRE) {
    // 是否"使用了"这个名字（后面跟 . 或 ( 或作为参数）
    const used = new RegExp(`(^|[^\\w.$'"\`])${name}\\s*[.(]`, 'm').test(stripped)
    if (!used) continue

    // 是否声明了：require 解构 / const name = / function name / let|var name
    const declared =
      new RegExp(`require\\([^)]*\\)\\s*\\.\\s*${name}\\b`).test(stripped) ||
      new RegExp(`\\{[^}]*\\b${name}\\b[^}]*\\}\\s*=\\s*require`).test(stripped) ||
      new RegExp(`(const|let|var)\\s+${name}\\b`).test(stripped) ||
      new RegExp(`(const|let|var)\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`).test(stripped) ||
      new RegExp(`function\\s+${name}\\b`).test(stripped) ||
      new RegExp(`(const|let|var)\\s+\\{[^}]*\\b${name}\\b`).test(stripped)

    if (!declared) {
      hits.push({ rel, name })
    }
  }
}

if (hits.length === 0) {
  console.log('  PASS  所有使用到的工具标识符都已正确声明/require\n')
} else {
  for (const h of hits) {
    console.log(`  FAIL  ${h.rel} 使用了 \`${h.name}\` 但没有 require/声明`)
    fail++
  }
  console.log('')
}

console.log(`[undefined-globals] ${fail === 0 ? '全部通过 ✅' : `${fail} 处漏 require`}\n`)
process.exit(fail === 0 ? 0 : 1)
