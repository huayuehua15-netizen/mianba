/**
 * 守卫自测：把「修复前」的代码喂给 check_first_frame_geometry，
 * 确认它真的能抓到 —— 抓不到的守卫等于没有守卫（本项目已踩过这类坑多次）。
 *
 * 做法：从 git HEAD 取修复前的文件内容，写到临时目录，
 * 让守卫扫那个目录，断言它报出 violation。
 *
 * 用法：node _tools/_selftest_geom_guard.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = process.cwd()
const PROBE = path.join(ROOT, 'client', 'src', 'pages', '_geom_selftest')
const GUARD = path.join(ROOT, '_tools', 'check_first_frame_geometry.mjs')

/* 修复前的真实代码（git HEAD） */
const cases = [
  ['pages/index/index.vue', '首页（原为 onMounted 初始化）'],
  ['pages/about/index.vue', '关于（原为 onMounted(initNavMetrics)）'],
]

let failed = 0

for (const [gitPath, label] of cases) {
  let content
  try {
    content = execFileSync('git', ['show', `HEAD:client/src/${gitPath}`], { encoding: 'utf8' })
  } catch (e) {
    console.log(`  [跳过] 取不到 HEAD 版本: ${gitPath}`)
    continue
  }

  /* 清掉探针目录，写入修复前版本 */
  fs.rmSync(PROBE, { recursive: true, force: true })
  const dst = path.join(PROBE, gitPath.split('/').pop())
  fs.mkdirSync(PROBE, { recursive: true })
  fs.writeFileSync(dst, content, 'utf8')

  /* 跑守卫（它会扫 client/src/pages，包含我们的探针） */
  let out = ''
  let code = 0
  try {
    out = execFileSync(process.execPath, [GUARD], { encoding: 'utf8', cwd: ROOT })
  } catch (e) {
    out = (e.stdout || '') + (e.stderr || '')
    code = e.status
  }

  const caught = code !== 0 && /只在 onMounted\/onShow 里调用/.test(out)
  console.log(`  ${caught ? 'PASS' : 'FAIL'}  守卫${caught ? '抓到' : '漏掉'}了：${label}`)
  if (!caught) {
    failed++
    console.log('       输出片段：')
    console.log(out.split('\n').slice(0, 8).map((l) => '         ' + l).join('\n'))
  }
  fs.rmSync(PROBE, { recursive: true, force: true })
}

console.log('')
console.log(failed === 0 ? '  ✅ 守卫自测通过（能抓到修复前的代码）' : `  ❌ ${failed} 个用例未被抓到`)
console.log('')
process.exit(failed === 0 ? 0 : 1)
