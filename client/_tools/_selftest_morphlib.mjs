/**
 * _morph-lib.mjs 自检 —— 用**已知答案**验证库函数，再信任它的输出
 * （项目规则：先用已知答案的样本跑一遍，确认工具输出是对的，再看它报了什么）
 *
 * 运行：node _tools/_selftest_morphlib.mjs
 */
import { Spring, SPRING_PRESETS } from 'morphicons'
import { springProgress, serializeRel, canonicalD, frameUri, N_FRAMES } from './_morph-lib.mjs'
import * as L from 'lucide'

let pass = 0, fail = 0
const check = (label, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`)
  cond ? pass++ : fail++
}

/* ---------- ① Spring 参数必须真的生效（回归：new Spring(k,c) 会被静默忽略）---------- */
console.log('=== ① Spring 预设必须产生不同曲线 ===')
const curves = {}
for (const name of ['smooth', 'snappy', 'bouncy']) {
  const p = SPRING_PRESETS[name]
  const s = new Spring()
  s.config(p.k, p.c)
  s.start()
  const row = []
  for (let i = 0; i < 60; i++) { s.step(1 / 240); row.push(s.x) }
  curves[name] = row
}
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
check('smooth ≠ snappy（不同刚度必须不同）', !same(curves.smooth, curves.snappy))
check('snappy ≠ bouncy（不同阻尼必须不同）', !same(curves.snappy, curves.bouncy))

// 反证：不调 config 时三者应当相同（证明这个坑真实存在）
const noConfig = {}
for (const name of ['smooth', 'snappy', 'bouncy']) {
  const s = new Spring()
  s.start()
  const row = []
  for (let i = 0; i < 60; i++) { s.step(1 / 240); row.push(s.x) }
  noConfig[name] = row
}
check('反证：不调 config() 时三者相同（确认坑存在）', same(noConfig.smooth, noConfig.snappy))

/* ---------- ② 进度曲线性质 ---------- */
console.log('\n=== ② springProgress 性质 ===')
for (const name of ['smooth', 'snappy']) {
  const ts = springProgress(N_FRAMES, name)
  check(`${name}: 长度 = N_FRAMES+1`, ts.length === N_FRAMES + 1, `got ${ts.length}`)
  check(`${name}: 首 = 0`, ts[0] === 0, `got ${ts[0]}`)
  check(`${name}: 末 = 1`, ts[ts.length - 1] === 1, `got ${ts[ts.length - 1]}`)
  let mono = true
  for (let i = 1; i < ts.length; i++) if (ts[i] < ts[i - 1] - 1e-9) mono = false
  check(`${name}: 单调不减（无回弹）`, mono, ts.map((v) => v.toFixed(3)).join(','))
  check(`${name}: 全部在 [0,1]`, ts.every((v) => v >= 0 && v <= 1))
  // 阻尼手感：前半段必须比后半段走得快
  const mid = ts[Math.floor(ts.length / 2)]
  check(`${name}: 前半段进度 > 50%（快进慢收）`, mid > 0.5, `mid=${mid.toFixed(3)}`)
}
check('smooth 与 snappy 现在不同了', !same(springProgress(N_FRAMES, 'smooth'), springProgress(N_FRAMES, 'snappy')))

/* ---------- ③ 序列化：已知输入 → 已知输出 ---------- */
console.log('\n=== ③ serializeRel 已知答案 ===')
// 点序列 (1,2) → (4,6) → (7,2)：增量 = (+3,+4) 然后 (+3,−4)
// （第一版期望写成 "l3 0"，是手算错了 dy=2−6=−4；实现是对的，测试是错的）
const fakeOut = [Float64Array.from([1, 2, 4, 6, 7, 2])]
const d1 = serializeRel(fakeOut, [false], 1)
check('相对编码 M1 2l3 4l3 -4', d1 === 'M1 2l3 4l3 -4', `got "${d1}"`)
const d2 = serializeRel(fakeOut, [true], 1)
check('闭合路径追加 Z', d2 === 'M1 2l3 4l3 -4Z', `got "${d2}"`)
// 小数位：(1.234,2.345) → (4.567,6.789)，增量 (3.333,4.444)
const fakeOut2 = [Float64Array.from([1.234, 2.345, 4.567, 6.789])]
check('dec=1 四舍五入', serializeRel(fakeOut2, [false], 1) === 'M1.2 2.3l3.3 4.4', `got "${serializeRel(fakeOut2, [false], 1)}"`)
check('dec=2 四舍五入', serializeRel(fakeOut2, [false], 2) === 'M1.23 2.35l3.33 4.44', `got "${serializeRel(fakeOut2, [false], 2)}"`)

/* ---------- ④ canonicalD：已知图标 → 精确曲线 ---------- */
console.log('\n=== ④ canonicalD 已知答案 ===')
check('水平线 M5 12h14 → M5 12C9.6667 12 14.3333 12 19 12',
  canonicalD([['path', { d: 'M5 12h14' }]]) === 'M5 12C9.6667 12 14.3333 12 19 12',
  `got "${canonicalD([['path', { d: 'M5 12h14' }]])}"`)
const plusD = canonicalD(L.Plus)
check('Plus 含 M/C 且不含折线 l', /^M/.test(plusD) && plusD.includes('C') && !plusD.includes('l'), plusD.slice(0, 50))

/* ---------- ⑤ frameUri：色值必须烘焙进去 ---------- */
console.log('\n=== ⑤ frameUri ===')
const u = frameUri('M5 12h14', '#FFFFFF')
const svg = decodeURIComponent(u.split('charset=utf-8,')[1])
check('白色被烘焙进 SVG', svg.includes('stroke="#FFFFFF"'))
check('viewBox 为 24 网格', svg.includes('viewBox="0 0 24 24"'))
check('data URI 前缀正确', u.startsWith('data:image/svg+xml;charset=utf-8,'))
check('d 被正确写入', svg.includes('<path d="M5 12h14"/>'))

console.log(`\n${fail === 0 ? '✅ ALL PASS' : '⚠️ HAS FAILURES'}: ${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
