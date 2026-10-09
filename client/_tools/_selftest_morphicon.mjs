/**
 * morph-icon 组件**运行时逻辑**验证
 * ============================================================================
 * 为什么单独测：组件是整条链路里唯一"有状态"的部分（帧推进 / 反向 / 降级 / 颜色层）。
 * 构建通过 ≠ 逻辑正确 —— 小程序真机要等用户走查，先把纯逻辑在 Node 里测干净。
 *
 * 做法：把组件 <script setup> 里的状态机**原样抽出来**跑（不引 Vue 运行时），
 * 用假 timer 精确控制时间推进。这样测的是同一套算法，而不是"另写一份理想实现"。
 *
 * 运行：node _tools/_selftest_morphicon.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MORPH_FRAMES, MORPH_FRAME_MS, getMorphFrames } from '../src/utils/morph-icons.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

let pass = 0, fail = 0
const check = (label, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`)
  cond ? pass++ : fail++
}

/* ---------- 假 timer：可精确推进时间 ---------- */
function makeClock() {
  let now = 0
  const jobs = []
  const setTimeoutFake = (fn, ms) => { const j = { fn, at: now + ms, id: jobs.length }; jobs.push(j); return j.id }
  const clearTimeoutFake = (id) => { const i = jobs.findIndex((j) => j.id === id); if (i >= 0) jobs.splice(i, 1) }
  const tick = (ms) => {
    const target = now + ms
    for (;;) {
      const due = jobs.filter((j) => j.at <= target).sort((a, b) => a.at - b.at)
      if (!due.length) break
      const j = due[0]
      jobs.splice(jobs.indexOf(j), 1)
      now = j.at
      j.fn()
    }
    now = target
  }
  return { setTimeout: setTimeoutFake, clearTimeout: clearTimeoutFake, tick, get now() { return now } }
}

/**
 * 复刻 morph-icon.vue 的状态机（与组件保持同步）。
 * 组件改动时这里必须同步改 —— 下方有"源码一致性"检查兜底。
 */
function makeMorphIcon({ frames, framesAlt = '', active = false, animated = true, fallback = '', fallbackAlt = '', clock }) {
  const seq = getMorphFrames(frames)
  const seqAlt = framesAlt ? getMorphFrames(framesAlt) : []
  const hasFrames = seq.length > 1
  const hasAlt = seqAlt.length > 1
  let idx = 0
  let timer = null

  const clearTimer = () => { if (timer !== null) { clock.clearTimeout(timer); timer = null } }

  const playTo = (toActive) => {
    clearTimer()
    if (!hasFrames) { idx = 0; return }
    const last = seq.length - 1
    if (!animated) { idx = toActive ? last : 0; return }
    const target = toActive ? last : 0
    let cur = idx
    if (cur === target) return
    const step = () => {
      cur += target > cur ? 1 : -1
      idx = cur
      if (cur === target) { timer = null; return }
      timer = clock.setTimeout(step, MORPH_FRAME_MS)
    }
    step()
  }

  playTo(active)
  return {
    get idx() { return idx },
    playTo,
    get srcMain() { return hasFrames ? seq[Math.min(idx, seq.length - 1)] : (fallback || '') },
    get srcAlt() { return hasAlt ? seqAlt[Math.min(idx, seqAlt.length - 1)] : (fallbackAlt || fallback || '') },
    get hasAlt() { return hasAlt },
    get mainOpacity() { return hasAlt ? (active ? 0 : 1) : 1 },
    get altOpacity() { return active ? 1 : 0 },
    seqLen: seq.length
  }
}

/* ---------- ① 帧序列产物自检 ---------- */
console.log('=== ① 帧序列产物 ===')
check('MORPH_FRAME_MS 是正整数', Number.isInteger(MORPH_FRAME_MS) && MORPH_FRAME_MS > 0, `= ${MORPH_FRAME_MS}`)
check('MORPH_FRAMES 非空', Object.keys(MORPH_FRAMES).length > 0, `${Object.keys(MORPH_FRAMES).length} 组`)
check('getMorphFrames 未知键返回 []', Array.isArray(getMorphFrames('__nope__')) && getMorphFrames('__nope__').length === 0)
check('mic-keyboard 有帧', getMorphFrames('mic-keyboard').length > 1, `${getMorphFrames('mic-keyboard').length} 帧`)
check('plus-minus-white 有帧', getMorphFrames('plus-minus-white').length > 1)

/* ---------- ② 正向播放 ---------- */
console.log('\n=== ② 正向播放（false → true）===')
{
  const c = makeClock()
  const m = makeMorphIcon({ frames: 'mic-keyboard', clock: c })
  const n = m.seqLen
  check('初始 idx = 0（首帧 = from）', m.idx === 0, `idx=${m.idx}`)
  check('首帧 src 非空', typeof m.srcMain === 'string' && m.srcMain.startsWith('data:image/svg+xml'))
  m.playTo(true)
  check('播放中未立即到末帧', m.idx < n - 1, `idx=${m.idx}`)
  c.tick(MORPH_FRAME_MS * (n + 2))
  check('推进足够时间后停在末帧', m.idx === n - 1, `idx=${m.idx}/${n - 1}`)
}

/* ---------- ③ 反向播放（true → false）---------- */
console.log('\n=== ③ 反向播放（true → false）===')
{
  const c = makeClock()
  const m = makeMorphIcon({ frames: 'mic-keyboard', clock: c, active: true })
  const n = m.seqLen
  c.tick(MORPH_FRAME_MS * (n + 2))
  check('初始化即到末帧', m.idx === n - 1, `idx=${m.idx}`)
  m.playTo(false)
  c.tick(MORPH_FRAME_MS * (n + 2))
  check('反向回到首帧', m.idx === 0, `idx=${m.idx}`)
}

/* ---------- ④ 中途打断（反向）不应跳变 ---------- */
console.log('\n=== ④ 播放中途反向（防跳变）===')
{
  const c = makeClock()
  const m = makeMorphIcon({ frames: 'mic-keyboard', clock: c })
  m.playTo(true)
  c.tick(MORPH_FRAME_MS * 2)
  const mid = m.idx
  check('已推进到中间帧', mid > 0 && mid < m.seqLen - 1, `idx=${mid}`)
  m.playTo(false)
  /* step() 是同步执行的（与组件一致）：调用 playTo 的当下就会退一帧，
   * 所以这里期望 mid-1 —— 关键是"没有跳到 0"，而不是"下标完全不变"。
   * （初版期望 afterReverse === mid，是把同步首步漏算了；实现是对的。） */
  const afterReverse = m.idx
  check('反向只退一帧、不跳到 0', afterReverse === mid - 1, `idx=${afterReverse}, mid=${mid}`)
  c.tick(MORPH_FRAME_MS * (m.seqLen + 2))
  check('最终回到首帧', m.idx === 0, `idx=${m.idx}`)
}

/* ---------- ⑤ 同状态重复调用不应产生定时器泄漏 ---------- */
console.log('\n=== ⑤ 幂等 / 无定时器泄漏 ===')
{
  const c = makeClock()
  const m = makeMorphIcon({ frames: 'mic-keyboard', clock: c, active: true })
  c.tick(MORPH_FRAME_MS * (m.seqLen + 2))
  const before = m.idx
  m.playTo(true); m.playTo(true); m.playTo(true)
  check('重复 playTo 同状态不改变 idx', m.idx === before, `idx=${m.idx}`)
  c.tick(10000)
  check('长时间推进后仍稳定', m.idx === before, `idx=${m.idx}`)
}

/* ---------- ⑥ 降级：帧缺失时必须退回静态图标 ---------- */
console.log('\n=== ⑥ 降级（帧缺失 → 静态图标）===')
{
  const c = makeClock()
  const FALLBACK = 'data:image/svg+xml;base64,AAAA'
  const m = makeMorphIcon({ frames: '__missing__', clock: c, fallback: FALLBACK })
  check('帧缺失时 srcMain = fallback', m.srcMain === FALLBACK, m.srcMain.slice(0, 40))
  m.playTo(true)
  c.tick(1000)
  check('帧缺失时播放不报错且仍为 fallback', m.srcMain === FALLBACK)
  // 完全无 fallback 时返回空串（组件不崩，只是不显示）
  const m2 = makeMorphIcon({ frames: '__missing__', clock: c })
  check('无 fallback 时返回空串而非 undefined', m2.srcMain === '', JSON.stringify(m2.srcMain))
}

/* ---------- ⑦ 颜色层：active 时切换透明度 ---------- */
console.log('\n=== ⑦ 颜色层（双序列交叉淡入）===')
{
  const c = makeClock()
  const m = makeMorphIcon({ frames: 'plus-minus', framesAlt: 'plus-minus-white', clock: c })
  check('有备用色序列时 hasAlt = true', m.hasAlt === true)
  check('收起态：主层不透明', m.mainOpacity === 1, `main=${m.mainOpacity}`)
  check('收起态：备层透明', m.altOpacity === 0, `alt=${m.altOpacity}`)
  const m2 = makeMorphIcon({ frames: 'plus-minus', framesAlt: 'plus-minus-white', clock: c, active: true })
  check('展开态：主层透明（黑图标不留在黑底上）', m2.mainOpacity === 0, `main=${m2.mainOpacity}`)
  check('展开态：备层不透明（白图标可见）', m2.altOpacity === 1, `alt=${m2.altOpacity}`)
  // 无备用色时不应有颜色层
  const m3 = makeMorphIcon({ frames: 'mic-keyboard', clock: c })
  check('无备用色序列时 hasAlt = false', m3.hasAlt === false)
}

/* ---------- ⑧ animated=false 时瞬时切换 ---------- */
console.log('\n=== ⑧ animated=false（瞬时，不播中间帧）===')
{
  const c = makeClock()
  const m = makeMorphIcon({ frames: 'mic-keyboard', clock: c, animated: false })
  m.playTo(true)
  check('立即到末帧（无中间过程）', m.idx === m.seqLen - 1, `idx=${m.idx}`)
  m.playTo(false)
  check('立即回首帧', m.idx === 0, `idx=${m.idx}`)
}

/* ---------- ⑨ 组件源码一致性：状态机关键语句必须在组件里 ---------- */
console.log('\n=== ⑨ 组件源码一致性（防止测试与实现脱节）===')
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/components/morph-icon/morph-icon.vue'), 'utf8')
  const musts = [
    ["导入 getMorphFrames", /getMorphFrames/],
    ["导入 MORPH_FRAME_MS", /MORPH_FRAME_MS/],
    ["逐帧 setTimeout 推进", /setTimeout\(step,\s*MORPH_FRAME_MS\)/],
    ["从当前帧出发（反向支持）", /cur\s*\+=\s*target\s*>\s*cur\s*\?\s*1\s*:\s*-1/],
    ["帧缺失退回 fallback", /hasFrames\.value\s*\?\s*frameAt\(seq\.value\)\s*:\s*props\.fallback/],
    ["卸载清理定时器", /onUnmounted\(clearTimer\)/],
    ["颜色层透明度由 active 驱动", /props\.active\s*\?\s*1\s*:\s*0/]
  ]
  for (const [label, re] of musts) {
    check(`组件含「${label}」`, re.test(src))
  }
  // 反向确认：不应使用 requestAnimationFrame（小程序无可靠 rAF）
  // ⚠️ 必须先剥掉注释再检查 —— 组件注释里**写着**"用 setTimeout 而非 requestAnimationFrame"
  // 来解释取舍，直接对整个源码做正则会把说明文字当成真实调用（初版就这么误报了）。
  const codeOnly = src
    .replace(/<!--[\s\S]*?-->/g, '')        // 模板注释
    .replace(/\/\*[\s\S]*?\*\//g, '')       // 块注释
    .replace(/^\s*\/\/.*$/gm, '')           // 行注释
  check('组件未使用 requestAnimationFrame（剥注释后）', !/requestAnimationFrame/.test(codeOnly))
}

console.log(`\n${fail === 0 ? '✅ ALL PASS' : '⚠️ HAS FAILURES'}: ${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
