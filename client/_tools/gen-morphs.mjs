/**
 * 动态图标（变形帧）生成器：morphicons 纯核心 → client/src/utils/morph-icons.js
 * ============================================================================
 * 【原理】
 * morphicons 是一个"任意描边图标可变形为任意另一个"的引擎。它不依赖 DOM 的
 * 纯核心（resample → buildPlan → interpPolar → serialize）在本机 Node 里验证可跑，
 * 产出的是**每一帧的 SVG path `d` 字符串**。
 *
 * 小程序没有 DOM，canvas 又因同层渲染问题被项目明令禁用（见 echart.vue 的 v27.8 注释），
 * 所以唯一稳妥的渲染路线 = 项目已验证的 **<image src="data:image/svg+xml,...">**。
 * 于是本脚本在**构建期**把变形过程烘焙成 N 帧 data URI，运行期只需换 src。
 *
 * 【为什么烘焙而不是运行期算】
 *   运行期算要把 morphicons 核心（约 29.6 KB）打进小程序包，且每帧拼字符串；
 *   烘焙后运行期只有"换 src"的循环，包体增量可控、真机零计算风险。
 *   两者都可行，这里选风险最低的。
 *
 * 【端点保真：必须做 canonical snap】
 *   t=1 的插值结果是 16 点**折线**，只是目标的近似（弦差）。实测 mic→keyboard：
 *   "帧→图标"0.286 尚可，但"图标→帧"2.096 —— 目标有部位没被折线覆盖，静止态会缺笔。
 *   morphicons 的 DOM 驱动正是为此在收敛时 snap 到规范 `d`（精确曲线）。
 *   所以这里照做：首帧/末帧用 canonicalD()，中间帧才用插值折线。
 *
 * 参数与弹簧逻辑全部来自 _tools/_morph-lib.mjs（与验证器共用同一份代码）。
 * 运行：node _tools/gen-morphs.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPlan, resampleIcon, interpPolar, allocOutputs } from 'morphicons'
import * as L from 'lucide'
import {
  PAIRS, N_SAMPLES, N_FRAMES, DECIMALS, FRAME_MS,
  springProgress, serializeRel, frameUri, canonicalD, frameKey, endpointsOf,
  normalizeIconD, OPTICAL_TARGET
} from './_morph-lib.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const TARGET = path.join(ROOT, 'src/utils/morph-icons.js')

/* ---------- 主流程 ---------- */
const out = {}
const stats = []
const problems = []

for (const pair of PAIRS) {
  let A, B
  try {
    ({ from: A, to: B } = endpointsOf(pair, L))
  } catch (e) {
    problems.push(e.message)
    continue
  }

  /* 端点必须与静态图标（svg-icons.js）**逐字节同几何**：
   * 静态图标在 gen-icons.mjs 里做了光学归一化（墨迹长边 = OPTICAL_TARGET），
   * 变形帧若用原始几何，静止态与动画态会跳变（已被 _check_consistency.mjs 抓到）。
   * 所以这里先把端点归一化成规范 `d` 字符串，再交给 morphicons 采样。
   * normalizeIconD 返回裸 d 字符串，而 resampleIcon 两种输入都接受。 */
  const An = normalizeIconD(A, 2, OPTICAL_TARGET)
  const Bn = normalizeIconD(B, 2, OPTICAL_TARGET)

  const plan = buildPlan(resampleIcon(An, N_SAMPLES), resampleIcon(Bn, N_SAMPLES))
  const buf = allocOutputs(plan)
  const closed = plan.items.map((it) => it.closed)
  const ts = springProgress(N_FRAMES, pair.spring)

  // 中间帧用插值折线；首末帧用**归一化后**的精确曲线（与静态图标一致）
  const ds = ts.map((t, i) => {
    if (i === 0) return An                       // 首帧 = from 的归一化精确曲线
    if (i === ts.length - 1) return Bn           // 末帧 = to 的归一化精确曲线
    interpPolar(plan, t, buf)
    return serializeRel(buf, closed, DECIMALS)
  })

  // 每个颜色变体各烘焙一份（色值必须烘焙，小程序无法用 CSS 覆盖 data URI 内的色）
  for (const color of pair.colors) {
    out[frameKey(pair, color)] = ds.map((d) => frameUri(d, color))
  }

  const bytes = ds.map((d) => frameUri(d, pair.colors[0]).length).reduce((s, v) => s + v, 0)
  stats.push({ id: pair.id, frames: ds.length, bytes, colors: pair.colors.length, subpaths: plan.items.length })
}

/* ---------- 写出 ---------- */
const HEADER = `// 动态（可变形）图标帧序列 —— 由 client/_tools/gen-morphs.mjs 生成，请勿手工编辑
// ============================================================================
// 来源：https://github.com/guillermolg00/morphicons 的**纯核心**
//   （resampleIcon → buildPlan → interpPolar → serialize，不依赖 DOM）
// 图标几何：Lucide（与 utils/svg-icons.js 同源，静态图标与动画不会打架）
//
// 【为什么是"烘焙帧"而不是运行期算】
//   微信小程序没有 DOM；canvas 因同层渲染问题被项目明令禁用
//   （见 components/echart/echart.vue 的 v27.8 注释）。
//   唯一稳妥的渲染路线是项目已验证的 <image src="data:image/svg+xml,...">，
//   因此把变形过程在**构建期**烘焙成帧，运行期只换 src —— 真机零计算风险。
//
// 【端点保真】
//   首帧与末帧直接用目标的**规范曲线**（canonicalD），不是插值折线 ——
//   这是 morphicons DOM 驱动在收敛时的 "canonical snap" 做法，保证静止态
//   与静态图标逐笔一致（折线会有弦差，实测最大 2.1 网格单位）。
//
// 【参数】
//   采样点 N=${N_SAMPLES} / 每对 ${N_FRAMES + 1} 帧 / 坐标 ${DECIMALS} 位小数（0.1px @24 网格）
//   进度 t 走 morphicons 的 Spring 曲线（按真实收敛时间采样 + 去回弹），自带阻尼节奏。
//
// 【用法】配合 components/morph-icon/morph-icon.vue：
//   <morph-icon frames="mic-keyboard" :active="isVoice" />
//
// 键名规则：pairId + （白色变体加 '-white'）
// ============================================================================
export const MORPH_FRAMES = {
`

const body = Object.keys(out).sort().map((k) => {
  const frames = out[k].map((u) => `    "${u}",`).join('\n')
  return `  '${k}': [\n${frames}\n  ],`
}).join('\n')

const FOOTER = `}

/** 播放帧间隔（ms）。${N_FRAMES + 1} 帧 × ${FRAME_MS}ms ≈ ${(N_FRAMES + 1) * FRAME_MS}ms 走完一次变形，
 *  与弹簧的"快进慢收"节奏匹配：前段帧间位移大、后段收细，读起来是有阻尼的，不是匀速。 */
export const MORPH_FRAME_MS = ${FRAME_MS}

/** 取某组帧序列；不存在时返回空数组（组件据此静默降级为静态图标） */
export const getMorphFrames = (key) => MORPH_FRAMES[key] || []
`

fs.writeFileSync(TARGET, HEADER + body + '\n' + FOOTER, 'utf8')

/* ---------- 自检输出 ---------- */
console.log(`生成 ${Object.keys(out).length} 组帧序列 → ${path.relative(ROOT, TARGET)}`)
console.log(`文件大小: ${(fs.statSync(TARGET).size / 1024).toFixed(1)} KB\n`)
console.log('id'.padEnd(24) + 'frames  颜色  子路径  单色KB')
for (const s of stats) {
  console.log(
    s.id.padEnd(24) + String(s.frames).padEnd(8) + String(s.colors).padEnd(6) +
    String(s.subpaths).padEnd(8) + (s.bytes / 1024).toFixed(1)
  )
}

if (problems.length) {
  console.log('\n⚠️ 问题:')
  problems.forEach((p) => console.log('  - ' + p))
  process.exitCode = 1
}

console.log('\n弹簧进度 t（snappy, ' + (N_FRAMES + 1) + ' 帧）:')
console.log('  ' + springProgress(N_FRAMES, 'snappy').map((v) => v.toFixed(3)).join(', '))
console.log('  （首尾精确 0/1，中间单调递增 = 有阻尼且不回弹）')
