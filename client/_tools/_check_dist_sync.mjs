// 产物 vs 源码 数据一致性核对
// 构建会剥注释（所以文件大小必然不同），必须比对**实际数据载荷**而不是字节数。
//
// ⚠️ 踩过的坑：正则写成 /data:image\/svg\+xml[^"']*/ 会同时匹配 **base64** 形式的
// data URI（svg-icons.js 就是 base64）。而 base64 里含 `+` `/` `=`，一旦被
// 引号/换行切断，src 与 dist 的切分方式不同 → 报出"src 独有 1 条"的假差异。
// 本文件只关心 morph 帧（charset=utf-8 形式），故必须把前缀写全。
import fs from 'node:fs'

const URIS = (f) => [...fs.readFileSync(f, 'utf8').matchAll(/data:image\/svg\+xml;charset=utf-8,[^"'\s]+/g)].map((m) => m[0]).sort()

let fail = 0
for (const [label, src, dist] of [
  ['svg-icons (base64)', 'src/utils/svg-icons.js', 'dist/build/mp-weixin/utils/svg-icons.js'],
  ['morph-icons (utf8)', 'src/utils/morph-icons.js', 'dist/build/mp-weixin/utils/morph-icons.js']
]) {
  // svg-icons 是 base64，morph-icons 是 charset=utf-8；按各自形式取，避免互相污染
  const pick = label.includes('base64')
    ? (f) => [...fs.readFileSync(f, 'utf8').matchAll(/data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+/g)].map((m) => m[0]).sort()
    : URIS
  const a = pick(src)
  const b = pick(dist)
  const same = a.length === b.length && a.every((v, i) => v === b[i])
  console.log(`${label.padEnd(20)}: src 条目=${a.length}  dist 条目=${b.length}  ${same ? '✅ 数据逐条一致' : '❌ 数据不一致'}`)
  if (!same) {
    fail++
    console.log('   src 独有:', a.filter((x) => !b.includes(x)).length, ' dist 独有:', b.filter((x) => !a.includes(x)).length)
  }
}

console.log('\n=== 时间戳：产物必须不比源码旧 ===')
const ts = [
  ['svg-icons.js', 'src/utils/svg-icons.js', 'dist/build/mp-weixin/utils/svg-icons.js'],
  ['morph-icons.js', 'src/utils/morph-icons.js', 'dist/build/mp-weixin/utils/morph-icons.js'],
  ['interview/index.vue', 'src/pages/interview/index.vue', 'dist/build/mp-weixin/pages/interview/index.wxml'],
  ['help/index.vue', 'src/pages/help/index.vue', 'dist/build/mp-weixin/pages/help/index.wxml'],
  ['morph-icon.vue', 'src/components/morph-icon/morph-icon.vue', 'dist/build/mp-weixin/components/morph-icon/morph-icon.wxml']
]
for (const [label, s, d] of ts) {
  if (!fs.existsSync(s) || !fs.existsSync(d)) { console.log(`${label}: 缺文件`); fail++; continue }
  const st = fs.statSync(s).mtimeMs, dt = fs.statSync(d).mtimeMs
  const ok = dt >= st
  if (!ok) fail++
  console.log(`${label.padEnd(22)} src=${new Date(st).toLocaleString('zh-CN')}  dist=${new Date(dt).toLocaleString('zh-CN')}  ${ok ? 'OK' : '⚠️ STALE'}`)
}

console.log(`\n${fail === 0 ? '✅ 产物与源码一致' : `⚠️ ${fail} 项不一致`}`)
if (fail) process.exitCode = 1
