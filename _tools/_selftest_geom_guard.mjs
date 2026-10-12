/**
 * 守卫自测：把「修复前」的代码喂给 check_first_frame_geometry，
 * 确认它真的能抓到 —— 抓不到的守卫等于没有守卫（本项目已踩过这类坑多次）。
 *
 * 做法：在**系统临时目录**里搭一个假的仓库根（含 client/src/pages/…），
 * 把「修复前」的文件写进去，再以那个临时根为 cwd 跑守卫（守卫按 process.cwd() 定位）。
 * 断言它报出 violation。
 *
 * ⚠️ 为什么不在 `client/src/pages/_geom_selftest/` 里写探针（旧做法，已废弃）：
 *   ① 探针留在**真实源码树**里，一旦本脚本异常退出/被中断没清干净，
 *      就会把 check_first_frame_geometry 与 check-release-artifact 一起弄红
 *      （实测踩到：探针残留 → 守卫报 2 处、产物新鲜度判定也受影响）。
 *      让一个"测试工具"能污染被测对象，是设计错误。
 *   ② 本项目工作区里 fs.rmSync 在部分环境下会**静默不删除**（不抛错、目录仍在），
 *      更不能指望它兜底清理。
 *   现在探针只存在于临时目录，用完即弃，源码树永远干净。
 *
 * 用法：node _tools/_selftest_geom_guard.mjs
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const GUARD = path.join(REPO, '_tools', 'check_first_frame_geometry.mjs')

/* 在临时目录搭一个最小仓库骨架，守卫会在 <tmp>/client/src/pages 下找 .vue */
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), 'geom-guard-selftest-'))
const SANDBOX_PAGES = path.join(SANDBOX, 'client', 'src', 'pages')

/* 修复前的真实代码。
 *
 * ⚠️ 原本从 `git HEAD` 现取 —— 但修复**已经提交**，HEAD 就是修复后的版本，
 * 于是守卫永远"抓不到"，自测恒红。一个恒红的自测等于没有自测
 * （与本项目 docs/HANDOFF.md 反复强调的"守卫必须能抓到"原则正好相反）。
 *
 * 现在改为**内联修复前的代码片段**：不依赖 git 历史、不会随提交而失效。
 * 片段取自本次修复前真实存在过的写法（onMounted 里初始化几何）。 */
const cases = [
  ['pages/index/index.vue', '首页（原为 onMounted 初始化）', `<template><view class="page" /></template>
<script setup>
import { ref, onMounted } from 'vue'
const statusBar = ref(44)
const initStatusBar = () => {
  const win = uni.getWindowInfo()
  statusBar.value = win.statusBarHeight || 44
}
onMounted(() => { initStatusBar() })
</script>
`],
  ['pages/about/index.vue', '关于（原为 onMounted(initNavMetrics)）', `<template><view class="page" /></template>
<script setup>
import { ref, onMounted } from 'vue'
const navMetrics = ref({ statusBar: 44, capsuleGap: 96 })
const initNavMetrics = () => {
  const win = uni.getWindowInfo()
  navMetrics.value = { statusBar: win.statusBarHeight || 44, capsuleGap: 96 }
}
onMounted(initNavMetrics)
</script>
`],
]

let failed = 0

for (const [srcPath, label, content] of cases) {
  /* 每个用例独占一个沙箱子目录，避免同名 index.vue 互相覆盖 */
  const caseDir = path.join(SANDBOX, 'case-' + Math.random().toString(36).slice(2))
  const dstDir = path.join(caseDir, 'client', 'src', 'pages', path.dirname(srcPath).split('/').pop())
  fs.mkdirSync(dstDir, { recursive: true })
  fs.writeFileSync(path.join(dstDir, path.basename(srcPath)), content, 'utf8')

  /* 以该用例的沙箱根为 cwd 跑守卫 */
  let out = ''
  let code = 0
  try {
    out = execFileSync(process.execPath, [GUARD], { encoding: 'utf8', cwd: caseDir })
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
}

/* 收尾：删除整个沙箱（临时目录下 rmSync 正常；失败也不影响源码树） */
try { fs.rmSync(SANDBOX, { recursive: true, force: true }) } catch (e) { /* 忽略 */ }
console.log(`\n  ℹ️  探针沙箱已清理（${SANDBOX}），源码树未被写入`)

console.log('')
console.log(failed === 0 ? '  ✅ 守卫自测通过（能抓到修复前的代码）' : `  ❌ ${failed} 个用例未被抓到`)
console.log('')
process.exit(failed === 0 ? 0 : 1)
