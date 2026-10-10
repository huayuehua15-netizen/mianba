// 守卫：产物 wxss 里不得残留未编译的 SCSS 变量
// ============================================================================
// 起因（2026-10-10）：echart.vue 的 <style scoped> 漏写了 lang="scss"，
// 而块内用了 $text-3 / $ink / $font-mono。Vue SFC 编译器不报错，构建照样 DONE，
// 但产物 echart.wxss 里原样输出了 `color:$text-3` 这种无效声明 —— 浏览器/小程序
// 直接丢弃该行，于是雷达图 5 个维度名、折线图 4 个 Y 轴刻度、所有 X 轴日期
// 全部回落成 page 的近纯黑，而不是设计意图的 #888。
// 后果是「图表刻度比数据还重」，但源码评审看不出来、构建也不报错 ——
// 只有打开产物才看得见。所以必须有一道自动守卫。
//
// 判据：产物 *.wxss 中出现 `$` + 标识符 即失败（编译正常的 wxss 不应含 `$`）。
// 用法：node _tools/check_scss_compiled.mjs   （构建后运行）
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'

const DIST = 'dist/build/mp-weixin'

if (!fs.existsSync(DIST)) {
  console.error(`❌ 产物目录不存在：${DIST}（请先 npm run build:mp-weixin）`)
  process.exit(1)
}

// 递归收集所有 wxss
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.name.endsWith('.wxss')) out.push(p)
  }
  return out
}

const files = walk(DIST)
const bad = []

for (const f of files) {
  const text = fs.readFileSync(f, 'utf8')
  // $ 后跟字母开头的标识符，且不在字符串/注释里 —— wxss 已无注释，直接扫即可
  const hits = [...text.matchAll(/\$[a-zA-Z][\w-]*/g)].map((m) => m[0])
  if (hits.length) {
    bad.push({ file: path.relative(DIST, f), hits: [...new Set(hits)] })
  }
}

console.log(`扫描 wxss：${files.length} 个文件`)

if (!bad.length) {
  console.log('✅ 无未编译的 SCSS 变量（所有 style 块的 lang="scss" 都写对了）')
  process.exit(0)
}

console.error(`\n❌ ${bad.length} 个产物的 wxss 里残留未编译的 SCSS 变量：\n`)
for (const { file, hits } of bad) {
  console.error(`  ${file}`)
  console.error(`    未编译变量：${hits.join(', ')}`)
}
console.error(`
修法：找到对应的 .vue 文件，给含这些变量的 <style> 块补上 lang="scss"。
典型症状：颜色/字体不生效，元素回落到 page 的默认样式。`)
process.exit(1)
