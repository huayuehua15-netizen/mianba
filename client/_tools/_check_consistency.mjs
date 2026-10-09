/**
 * 一致性核对：变形帧的端点几何 必须与「页面上同一位置的静态图标」一致
 * ============================================================================
 * 为什么关键：同一个图标在两处出现 —— 静态 <image> 用 utils/svg-icons.js，
 * 动画 <morph-icon> 用 utils/morph-icons.js 的帧。两者若几何不同源，
 * 切换瞬间图标会"跳一下"（尺寸/形状突变），这正是本次改造最容易踩的坑。
 *
 * 判据：对每个已接入的 pair，比较
 *   ① 帧首帧 d === 静态 from 图标的规范 d
 *   ② 帧末帧 d === 静态 to 图标的规范 d
 *
 * 运行：node _tools/_check_consistency.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconToCubics, cubicsToPathD } from 'morphicons'
import * as L from 'lucide'
import { PAIRS, frameKey, normalizeIconD, OPTICAL_TARGET } from './_morph-lib.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

/* ---------- 从 svg-icons.js 取每个静态图标的规范 d ---------- */
function staticCanonicalD(name) {
  const src = fs.readFileSync(path.join(ROOT, 'src/utils/svg-icons.js'), 'utf8')
  const re = new RegExp(`'${name}':\\s*"data:image/svg\\+xml;base64,([A-Za-z0-9+/=]+)"`)
  const m = src.match(re)
  if (!m) return null
  const svg = Buffer.from(m[1], 'base64').toString('utf8')
  const gi = svg.indexOf('>', svg.indexOf('<g '))
  const gj = svg.lastIndexOf('</g>')
  const inner = svg.slice(gi + 1, gj)
  const nodes = []
  for (const t of inner.matchAll(/<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const a of t[2].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    nodes.push([t[1], attrs])
  }
  return cubicsToPathD(iconToCubics(nodes))
}

/* ---------- 从 morph-icons.js 取帧 d ---------- */
const morphSrc = fs.readFileSync(path.join(ROOT, 'src/utils/morph-icons.js'), 'utf8')
function framesOf(key) {
  const m = morphSrc.match(new RegExp(`'${key}':\\s*\\[([\\s\\S]*?)\\n  \\]`))
  if (!m) return null
  return [...m[1].matchAll(/"data:image\/svg\+xml;charset=utf-8,([^"]+)"/g)]
    .map((x) => decodeURIComponent(x[1]))
    .map((svg) => (svg.match(/<path d="([^"]*)"/) || [, ''])[1])
}

/* ---------- 静态图标名映射（与 gen-icons.mjs 的 MAP 保持一致） ---------- */
const ICON_FOR_LUCIDE = {
  Mic: 'mic', Keyboard: 'keyboard', Play: 'play', Pause: 'pause',
  Volume2: 'volume-deep', ArrowUp: 'arrow-up', ArrowDown: null,
  ArrowLeft: 'arrow-left', ArrowRight: null, Check: 'check', X: null,
  Search: 'search', Settings: 'setting'
}

let fail = 0
console.log('pair'.padEnd(18) + '颜色        首帧↔静态from   末帧↔静态to')
console.log('-'.repeat(74))

for (const pair of PAIRS) {
  for (const color of pair.colors) {
    const key = frameKey(pair, color)
    const ds = framesOf(key)
    if (!ds) { console.log(`${key.padEnd(18)} ⚠️ 无帧`); fail++; continue }

    /* 端点期望值：必须经过**与生成器相同的光学归一化**。
     * ⚠️ v29 起静态图标做了光学尺寸归一化（墨迹长边统一到 OPTICAL_TARGET），
     * 变形帧的端点也同步归一化。若这里仍拿 Lucide 原始几何比对，
     * 会因为"归一化后 ≠ 原始"而全量误报 —— 实现与验证必须用同一套变换。 */
    const fromD = normalizeIconD(pair.fromD != null ? pair.fromD : L[pair.from], 2, OPTICAL_TARGET)
    const toD = normalizeIconD(pair.toD != null ? pair.toD : L[pair.to], 2, OPTICAL_TARGET)

    const okFrom = ds[0] === fromD
    const okTo = ds[ds.length - 1] === toD

    /* 额外核对：若该端点有对应的静态图标，静态图标的规范 d 也必须相同。
     * 这才真正证明"页面上静止时看到的图标"与"动画首/末帧"是同一形状。 */
    let staticNote = ''
    const sFromName = ICON_FOR_LUCIDE[pair.from]
    const sToName = ICON_FOR_LUCIDE[pair.to]
    if (sFromName) {
      const sd = staticCanonicalD(sFromName)
      if (sd !== null && sd !== fromD) { staticNote += ` ⚠️静态${sFromName}≠帧首帧`; fail++ }
    }
    if (sToName) {
      const sd = staticCanonicalD(sToName)
      if (sd !== null && sd !== toD) { staticNote += ` ⚠️静态${sToName}≠帧末帧`; fail++ }
    }
    // plus-minus 用项目几何：核对与静态 plus/minus 是否一致
    if (pair.id === 'plus-minus') {
      const sp = staticCanonicalD('plus')
      const sm = staticCanonicalD('minus')
      const white = color === '#FFFFFF'
      const spName = white ? 'plus' : 'plus'   // plus 只有墨色版；白色版是 minus-white 的底
      if (!white && sp !== null && sp !== fromD) { staticNote += ' ⚠️静态plus≠帧首帧'; fail++ }
      if (white && sm !== null && sm !== toD) { staticNote += ' ⚠️静态minus≠帧末帧'; fail++ }
    }

    if (!okFrom || !okTo) fail++
    console.log(
      key.padEnd(18) + color.padEnd(12) +
      (okFrom ? 'OK' : '⚠️ 不符').padEnd(16) +
      (okTo ? 'OK' : '⚠️ 不符') + staticNote
    )
  }
}

console.log(`\n${fail === 0
  ? '✅ 全部一致：动画端点与页面静态图标同源，切换时不会跳变'
  : `⚠️ ${fail} 项不一致（切换瞬间会跳变）`}`)
if (fail) process.exitCode = 1
