/**
 * 变形帧保真验证（权威版）
 * ============================================================================
 * 【验证策略的两次修正 —— 值得记下来】
 *
 * 第一次：用"帧 vs 静态图标逐点比"。错。morphicons 的对应关系会重排子路径、
 *   对闭合路径循环重索引、对子路径数不等做复制，两组点**不是一一对应**的。
 *
 * 第二次：改用 Hausdorff 点集距离。仍然错 —— 因为**这个度量本身有噪声地板**：
 *   把同一条曲线用不同密度采样（16 点/段 vs 12 点/段），距离就有 0.36~0.71
 *   （实测 Mic 0.46 / Keyboard 0.67 / X 0.71）。阈值定 0.35 是定在噪声以下，
 *   于是 12 项全部"失败"——全是假警报。
 *
 * 第三次（当前）：首/末帧既然是 canonicalD() 的**精确曲线**，那就该用
 *   **字符串相等**来验证，而不是任何几何近似度量。精确性质用精确方法验，
 *   这才是真正的判据。几何度量只保留给"中间帧是否真的在动"这种定性判断。
 *
 * 验证项：
 *   ① 首帧 d === canonicalD(from)，末帧 d === canonicalD(to)（字符串精确相等）
 *   ② 中间帧真的在动（相邻帧的 `d` 互不相同，且位移可观）
 *   ③ 弹簧 t 首尾精确 0/1、中间单调不减
 *   ④ 帧数/键名与 PAIRS 定义一致；坐标全部有限、落在合理网格范围
 *
 * 运行：node _tools/verify-morphs.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cubicsToPathD, iconToCubics } from 'morphicons'
import * as L from 'lucide'
import { PAIRS, N_FRAMES, springProgress, frameKey, canonicalD, endpointsOf, normalizeIconD, OPTICAL_TARGET } from './_morph-lib.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const MORPH_FILE = path.join(ROOT, 'src/utils/morph-icons.js')

/* ---------- 解析产物 ---------- */
function parseFrames(src) {
  const out = {}
  const re = /'([a-z0-9\-]+)':\s*\[([\s\S]*?)\n  \]/g
  let mm
  while ((mm = re.exec(src))) {
    const uris = [...mm[2].matchAll(/"data:image\/svg\+xml;charset=utf-8,([^"]+)"/g)].map((x) => decodeURIComponent(x[1]))
    out[mm[1]] = uris
  }
  return out
}

const svgD = (uri) => (uri.match(/<path d="([^"]*)"/) || [, ''])[1]

/** 解析折线的点（中间帧是 M/l 折线；首末帧是 M/C 精确曲线） */
function dToPoints(d) {
  const toks = d.match(/[MmLlCcZz]|-?\d*\.?\d+/g) || []
  const pts = []
  let x = 0, y = 0, cmd = null, i = 0
  while (i < toks.length) {
    const t = toks[i]
    if (/[A-Za-z]/.test(t)) {
      cmd = t; i++
      if (cmd === 'Z' || cmd === 'z') continue
      continue
    }
    const rel = cmd === cmd.toLowerCase()
    if (cmd === 'M' || cmd === 'm') {
      let nx = Number(toks[i]), ny = Number(toks[i + 1]); i += 2
      if (rel) { nx += x; ny += y }
      x = nx; y = ny; pts.push([x, y])
      cmd = rel ? 'l' : 'L'
    } else if (cmd === 'L' || cmd === 'l') {
      let nx = Number(toks[i]), ny = Number(toks[i + 1]); i += 2
      if (rel) { nx += x; ny += y }
      x = nx; y = ny; pts.push([x, y])
    } else if (cmd === 'C' || cmd === 'c') {
      let [c1x, c1y, c2x, c2y, ex, ey] = toks.slice(i, i + 6).map(Number)
      i += 6
      if (rel) { c1x += x; c1y += y; c2x += x; c2y += y; ex += x; ey += y }
      for (let k = 1; k <= 10; k++) {
        const tt = k / 10, u = 1 - tt
        pts.push([
          u * u * u * x + 3 * u * u * tt * c1x + 3 * u * tt * tt * c2x + tt * tt * tt * ex,
          u * u * u * y + 3 * u * u * tt * c1y + 3 * u * tt * tt * c2y + tt * tt * tt * ey
        ])
      }
      x = ex; y = ey
    } else { i++ }
  }
  return pts
}

/** 两组点的平均最近邻距离（用于"是否在动"的定性判断，不用作精确判据） */
function meanNearest(a, b) {
  if (!a.length || !b.length) return Infinity
  let sum = 0
  for (const p of a) {
    let best = Infinity
    for (const q of b) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < best) best = d }
    sum += Math.sqrt(best)
  }
  return sum / a.length
}

/* ---------- 主流程 ---------- */
const src = fs.readFileSync(MORPH_FILE, 'utf8')
const frames = parseFrames(src)

let fail = 0
const bad = (msg) => { console.log('  ⚠️ ' + msg); fail++ }

console.log('pair'.padEnd(21) + '帧数   首帧=from  末帧=to   中间帧在动   坐标有效')
console.log('-'.repeat(84))

for (const pair of PAIRS) {
  let canonFrom, canonTo
  try {
    const { from, to } = endpointsOf(pair, L)
    /* ⚠️ 必须用**归一化后**的端点做期望值。
     * v29 起生成器先对端点做光学归一化（墨迹长边统一 OPTICAL_TARGET）再烘帧，
     * 这里若仍用 canonicalD() 的原始几何，会全量误报"首帧≠from"。
     * 实现与验证必须用同一套变换 —— 本轮已因此踩过一次。 */
    canonFrom = normalizeIconD(from, 2, OPTICAL_TARGET)
    canonTo = normalizeIconD(to, 2, OPTICAL_TARGET)
  } catch (e) {
    bad(e.message)
    continue
  }

  for (const color of pair.colors) {
    const key = frameKey(pair, color)
    const uris = frames[key]
    if (!uris) { bad(`${key}: 缺帧序列`); continue }
    if (uris.length !== N_FRAMES + 1) { bad(`${key}: 帧数 ${uris.length} ≠ ${N_FRAMES + 1}`); continue }

    const ds = uris.map(svgD)

    // ① 首末帧必须与规范曲线**字符串完全相等**
    const okFrom = ds[0] === canonFrom
    const okTo = ds[ds.length - 1] === canonTo

    // ② 中间帧必须真的在动：每对相邻帧的 `d` 不同，且平均位移可观
    const mids = ds.slice(1, -1)
    let allDistinct = true
    for (let i = 1; i < ds.length; i++) if (ds[i] === ds[i - 1]) allDistinct = false
    const moves = []
    for (let i = 1; i < ds.length; i++) moves.push(meanNearest(dToPoints(ds[i]), dToPoints(ds[i - 1])))
    const minMove = Math.min(...moves)
    const okMove = allDistinct && minMove > 0.05

    // ④ 坐标必须有限且落在合理范围（网格 24，允许轻微过冲）
    let coordsOk = true
    for (const d of ds) {
      for (const n of d.match(/-?\d*\.?\d+/g) || []) {
        const v = Number(n)
        if (!Number.isFinite(v) || Math.abs(v) > 40) { coordsOk = false; break }
      }
      if (!coordsOk) break
    }

    const ok = okFrom && okTo && okMove && coordsOk
    if (!ok) fail++

    console.log(
      key.padEnd(21) + String(uris.length).padEnd(7) +
      (okFrom ? 'OK        ' : '⚠️        ') +
      (okTo ? 'OK         ' : '⚠️         ') +
      (okMove ? 'OK           ' : '⚠️           ') +
      (coordsOk ? 'OK' : '⚠️')
    )
  }
}

/* ---------- 弹簧进度 ---------- */
console.log('\n=== 弹簧进度 t ===')
for (const name of ['snappy', 'smooth']) {
  const ts = springProgress(N_FRAMES, name)
  const tEnds = ts[0] === 0 && ts[ts.length - 1] === 1
  let mono = true
  for (let i = 1; i < ts.length; i++) if (ts[i] < ts[i - 1] - 1e-9) mono = false
  console.log(`  ${name.padEnd(7)} 首尾0/1=${tEnds ? 'OK' : '⚠️'} 单调=${mono ? 'OK' : '⚠️'}  ${ts.map((v) => v.toFixed(3)).join(', ')}`)
  if (!tEnds || !mono) fail++
}

/* ---------- 覆盖性：PAIRS 全部有帧 ---------- */
const expectedKeys = PAIRS.flatMap((p) => p.colors.map((c) => frameKey(p, c)))
const missingKeys = expectedKeys.filter((k) => !frames[k])
const extraKeys = Object.keys(frames).filter((k) => !expectedKeys.includes(k))
console.log(`\n=== 覆盖性 ===\n  期望 ${expectedKeys.length} 组，实际 ${Object.keys(frames).length} 组`)
if (missingKeys.length) bad('缺少: ' + missingKeys.join(', '))
if (extraKeys.length) bad('多出: ' + extraKeys.join(', '))
if (!missingKeys.length && !extraKeys.length) console.log('  ✅ 完全一致')

/* ---------- 接入性：页面里用到的 frames 必须已烘焙；烘焙的必须有人用 ---------- */
console.log('\n=== 接入性（页面 ↔ 帧序列 双向核对）===')
const SRC_DIR = path.join(ROOT, 'src')
function walk(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(p))
    else if (e.name.endsWith('.vue')) out.push(p)
  }
  return out
}
const usedKeys = new Set()
for (const f of walk(SRC_DIR)) {
  const t = fs.readFileSync(f, 'utf8')
  // 只统计模板里的实际使用（<morph-icon ... frames="x" frames-alt="y">）
  for (const m of t.matchAll(/<morph-icon[\s\S]*?\/>/g)) {
    for (const a of m[0].matchAll(/frames(?:-alt)?="([a-z0-9\-]+)"/g)) usedKeys.add(a[1])
  }
}
const usedList = [...usedKeys].sort()
const bakedList = Object.keys(frames).sort()
const usedNotBaked = usedList.filter((k) => !bakedList.includes(k))
const bakedNotUsed = bakedList.filter((k) => !usedList.includes(k))
console.log('  页面使用:', usedList.join(', ') || '(无)')
console.log('  已烘焙  :', bakedList.join(', ') || '(无)')
if (usedNotBaked.length) bad('页面用了但没烘焙（会静默降级成静态图）: ' + usedNotBaked.join(', '))
if (bakedNotUsed.length) bad('烘焙了但没人用（白占小程序包体）: ' + bakedNotUsed.join(', '))
if (!usedNotBaked.length && !bakedNotUsed.length) console.log('  ✅ 双向一致：烘焙的都在用，用的都已烘焙')

/* ---------- 备用池提示（不算失败） ---------- */
const { PAIRS_RESERVE } = await import('./_morph-lib.mjs')
if (PAIRS_RESERVE.length) {
  console.log(`\n  备用池 ${PAIRS_RESERVE.length} 对（未烘焙、按需启用）: ${PAIRS_RESERVE.map((p) => p.id).join(', ')}`)
}

console.log(`\n${fail === 0 ? '✅ 全部通过' : `⚠️ ${fail} 项未通过`}`)
if (fail) process.exitCode = 1
