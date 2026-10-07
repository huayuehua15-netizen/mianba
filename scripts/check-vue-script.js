/**
 * 用 @vue/compiler-sfc 在进程内真实编译 .vue 单文件组件。
 *
 * 为什么不用 node --check：沙箱禁止 spawn 子进程（EPERM），
 * 而 @vue/compiler-sfc 本就在 client/node_modules 里，进程内即可完成
 * script 语法解析 + 模板编译（比数括号严格得多）。
 *
 * 用法: node scripts/check-vue-script.js [pages/xxx/index.vue ...]
 */
const fs = require('fs')
const path = require('path')

const SRC = path.join(__dirname, '..', 'client', 'src')
const clientModules = path.join(__dirname, '..', 'client', 'node_modules')

let sfc
try {
  sfc = require(path.join(clientModules, '@vue', 'compiler-sfc'))
} catch (e) {
  console.log('无法加载 @vue/compiler-sfc:', e.message)
  process.exit(1)
}

const targets = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['pages/interview/index.vue', 'pages/interview-config/index.vue', 'pages/positions/index.vue']

let failed = 0

for (const rel of targets) {
  const file = path.join(SRC, rel)
  if (!fs.existsSync(file)) { console.log(`✗ 文件不存在: ${rel}`); failed++; continue }

  const raw = fs.readFileSync(file, 'utf8')
  const id = rel.replace(/[\\/]/g, '_')

  // 1) SFC 解析（结构、块划分）
  const { descriptor, errors } = sfc.parse(raw, { filename: file })
  if (errors && errors.length) {
    failed++
    console.log(`✗ ${rel} SFC 解析失败:`)
    errors.slice(0, 5).forEach(e => console.log('   ', e.message))
    continue
  }

  // 2) script 编译（语法 + <script setup> 宏）
  try {
    sfc.compileScript(descriptor, { id })
  } catch (e) {
    failed++
    console.log(`✗ ${rel} script 编译失败: ${e.message}`)
    continue
  }

  // 3) 模板编译（指令/表达式语法）
  if (descriptor.template) {
    const r = sfc.compileTemplate({
      source: descriptor.template.content,
      filename: file,
      id,
      compilerOptions: { mode: 'module' }
    })
    if (r.errors && r.errors.length) {
      failed++
      console.log(`✗ ${rel} 模板编译失败:`)
      r.errors.slice(0, 5).forEach(e => console.log('   ', e.message || e))
      continue
    }
  }

  const lines = (descriptor.scriptSetup?.content || '').split('\n').length
  console.log(`✓ ${rel} (script ${lines} 行，模板 ${descriptor.template ? '已编译' : '无'})`)
}

console.log(failed === 0 ? '\n全部通过（SFC 解析 + script 编译 + 模板编译）' : `\n${failed} 个文件失败`)
process.exit(failed === 0 ? 0 : 1)
