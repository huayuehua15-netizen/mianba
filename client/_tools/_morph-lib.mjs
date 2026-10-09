/**
 * 动态图标共用库（生成器与验证器**共用同一份逻辑**）
 * ============================================================================
 * 为什么抽出来：第一版把弹簧采样逻辑在 gen-morphs.mjs 和 verify-morphs.mjs 里
 * 各写了一遍，结果改了生成器、验证器还在跑旧逻辑 —— 验证器"验证"的是过期代码，
 * 报了 8 个假警报。**验证逻辑与实现逻辑必须是同一份代码**，否则验证毫无意义。
 *
 * 导出：PAIRS（变形对定义）/ springProgress / serializeRel / frameUri / canonicalD
 */
import { Spring, SPRING_PRESETS, iconToCubics, cubicsToPathD } from 'morphicons'

/* ---------- 参数（生成与验证共用） ---------- */
export const N_SAMPLES = 16     // 每条子路径的采样点数（实测性价比拐点）
export const N_FRAMES = 8       // 中间帧数（总帧数 = N_FRAMES + 1）
export const DECIMALS = 1       // 坐标小数位（0.1px @24 网格）
export const FRAME_MS = 30      // 播放帧间隔

/**
 * 变形对定义：只做**语义上有意义**的切换（用户点一下，图标从 A 变成 B），
 * 每个 pair 都对应 UI 里真实存在的状态切换，不为炫技而变形。
 *
 * ⚠️ 只烘焙**已经接入页面**的 pair。小程序主包限额 2MB，帧序列是纯静态资源，
 * 每对约 5~12KB；烘焙了却没人用的 pair 是纯浪费（曾一次烘了 8 对 78KB，
 * 实际只接入 3 对）。新增 pair 时必须同时有页面在用，否则不要加进来。
 *
 * 当前接入点（grep `frames="` 可核对）：
 *   mic-keyboard    → pages/interview/index.vue        文字/语音模式切换
 *   play-pause      → pages/interview/index.vue        TTS 播报/暂停（含 -white 变体）
 *   plus-minus      → pages/help/index.vue             FAQ 展开/收起（含 -white 变体）
 *   chevron-right-down → pages/interview-config/index.vue 岗位选择器 / 音色选择器展开
 *
 * 可选字段：
 *   fromD / toD —— 直接用**裸 d 字符串**代替 Lucide 图标。
 *   用途：项目对个别图标做过手工光学调尺寸（见 gen-icons.mjs 的 KEEP 名单），
 *   Lucide 版本尺寸不同。若变形帧用 Lucide 几何，而页面其余地方用项目几何，
 *   同一屏上会出现"静态 19px / 动画 16px"的跳档 —— 正是 KEEP 要避免的回归。
 *   例：FAQ 的 plus 项目手工调成 19×19（Lucide 为 16×16），故这里直接用项目几何。
 *   已实测 morphicons 的 resampleIcon 可直接消费裸 d 字符串。
 */
export const PAIRS = [
  // 面试页：文字/语音模式切换
  { id: 'mic-keyboard', from: 'Mic', to: 'Keyboard', spring: 'snappy', colors: ['#1A1A1A'] },
  // 面试页 TTS：播放/暂停
  { id: 'play-pause', from: 'Play', to: 'Pause', spring: 'snappy', colors: ['#FFFFFF', '#1A1A1A'] },
  // FAQ 展开/收起 —— 用 **Lucide 的 Plus/Minus**（v29 起全库单一血统）
  //
  // ⚠️ 这里曾用项目手调的几何（`fromD: 'M12 3.5v17M3.5 12h17'`，19 宽），
  // 理由是"与页面静态 plus 同尺寸、切换不跳宽"。
  // 但 v29 清空 KEEP 后，静态 plus 也换成了 Lucide 并经光学归一化，
  // 两者不再一致 —— 一致性检查立刻报"静态 plus≠帧首帧"。
  // 现在统一走 Lucide：静态与动画同源，且归一化保证十字宽度一致。
  { id: 'plus-minus', from: 'Plus', to: 'Minus', spring: 'snappy', colors: ['#1A1A1A', '#FFFFFF'] },
  /* 展开箭头（面试配置页的两个选择器）—— 用 **Lucide 的 ChevronRight/Down/Up**。
   *
   * ⚠️ 原先用项目手调的 chevron 几何（`M6.5 3.8 17.5 12l-11 8.2`），理由是
   * "项目把弯折角度放钝过，Lucide 版更窄会看不清"。v29 清空 KEEP 后统一走 Lucide，
   * 配合光学归一化（墨迹长边统一 20），"变细看不清"的顾虑已由归一化解决。
   *
   * ⚠️ 两个选择器的**语义不同**，必须拆成两对，不能共用：
   *   岗位选择器 .arrow        ：收起 = ›（右）  展开 = ⌄（下）  → right → down
   *   音色选择器 .voice-arrow  ：收起 = ⌄（下）  展开 = ⌃（上）  → down  → up
   *   （原实现是靠 CSS rotate(90deg)/(-90deg) 转文字字符得到的，这里照实还原。）
   *
   * 两对的端点都互为 90°/180° 旋转，morphicons 的 Procrustes 会识别出 residual≈0
   * → 走**纯旋转**分支，是最自然的一类变形（不是硬掰形状）。 */
  {
    id: 'chevron-right-down',
    from: 'ChevronRight', to: 'ChevronDown',
    spring: 'snappy', colors: ['#C8C8C8', '#1A1A1A']   // -ash（收起）/ 无后缀（展开）
  },
  {
    id: 'chevron-down-up',
    from: 'ChevronDown', to: 'ChevronUp',
    spring: 'snappy', colors: ['#888888']              // -gray
  }
]

/**
 * 备用（未接入）的变形对 —— 保留定义以便按需启用，但**不参与烘焙**。
 * 启用方式：把对应项移到上面的 PAIRS，并在页面里用 <morph-icon frames="...">。
 */
export const PAIRS_RESERVE = [
  { id: 'volume-pause', from: 'Volume2', to: 'Pause', spring: 'snappy', colors: ['#1A1A1A'] },
  { id: 'arrow-up-down', from: 'ArrowUp', to: 'ArrowDown', spring: 'snappy', colors: ['#FFFFFF', '#1A1A1A'] },
  { id: 'arrow-left-right', from: 'ArrowLeft', to: 'ArrowRight', spring: 'snappy', colors: ['#1A1A1A'] },
  { id: 'check-x', from: 'Check', to: 'X', spring: 'snappy', colors: ['#1A1A1A', '#FFFFFF'] },
  { id: 'search-settings', from: 'Search', to: 'Settings', spring: 'smooth', colors: ['#1A1A1A'] }
]

/** 解析 pair 的端点输入：优先裸 d，其次 Lucide 导出 */
export function endpointsOf(pair, lucide) {
  const from = pair.fromD != null ? pair.fromD : lucide[pair.from]
  const to = pair.toD != null ? pair.toD : lucide[pair.to]
  if (!from) throw new Error(`${pair.id}: 无法解析 from 端点（${pair.fromD || pair.from}）`)
  if (!to) throw new Error(`${pair.id}: 无法解析 to 端点（${pair.toD || pair.to}）`)
  return { from, to }
}

/**
 * 颜色 → 键名后缀。
 *
 * ⚠️ 第一版只处理了 #FFFFFF（写死 `color === '#FFFFFF' ? '-white' : ''`），
 * 其余颜色**一律落到同一个键**上 —— 同一 pair 若声明两个非白颜色，
 * 后一个会静默覆盖前一个，产物里只剩一种颜色，页面却以为两种都有。
 * 现在改为显式映射，并且**遇到未登记的颜色直接抛错**（宁可构建失败，也不要静默串色）。
 */
const COLOR_SUFFIX = {
  '#1A1A1A': '',          // 墨黑（默认）
  '#FFFFFF': '-white',    // 白（深色底）
  '#8C8C8C': '-muted',    // 禁用态浅灰
  '#888888': '-gray',     // 辅助文字灰
  '#C8C8C8': '-ash',      // 占位/更浅灰
  '#B4453F': '-danger'    // 危险红
}

/** 该 pair 在指定颜色下的帧序列键名 */
export function frameKey(pair, color) {
  const suffix = COLOR_SUFFIX[color]
  if (suffix === undefined) {
    throw new Error(
      `${pair.id}: 未登记的颜色 ${color}。请先在 _morph-lib.mjs 的 COLOR_SUFFIX 里加后缀，` +
      `否则会与其他颜色共用同一个键并静默互相覆盖。`
    )
  }
  return pair.id + suffix
}

/* ============================================================================
 * 光学尺寸归一化 —— 与 gen-icons.mjs **必须用同一套参数**
 * ============================================================================
 * 【为什么变形帧也要归一化】
 * 静态图标（svg-icons.js）在 v29 起统一把墨迹长边缩放到 OPTICAL_TARGET=20。
 * 如果变形帧仍用 Lucide 原始几何，就会出现：
 *   静止时是"归一化后的大图标"，一播放动画就跳成"原始尺寸的小图标"，
 *   动画结束再跳回来 —— 切换瞬间的跳变。
 * 这个回归**已被 _check_consistency.mjs 抓到**（报"静态 mic≠帧首帧"）。
 *
 * 所以端点几何必须与静态图标逐字节一致：两边都调 normalizeGeometry。
 * ⚠️ 改这里的 OPTICAL_TARGET 必须同步改 gen-icons.mjs，否则一致性检查会失败。
 */
export const OPTICAL_TARGET = 20
const GRID = 24

function geomBBox(cubics) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const sub of cubics) {
    const p = sub.pts
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i]
      if (p[i] > x1) x1 = p[i]
      if (p[i + 1] < y0) y0 = p[i + 1]
      if (p[i + 1] > y1) y1 = p[i + 1]
    }
  }
  if (!Number.isFinite(x0)) return null
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }
}

/**
 * 把图标几何归一化到统一光学尺寸并居中（与 gen-icons.mjs 的实现保持等价）。
 * @returns {{ d: string }} 归一化后的规范 `d`
 */
export function normalizeIconD(input, sw = 2, target = OPTICAL_TARGET) {
  const cubics = iconToCubics(input)
  const b = geomBBox(cubics)

  /* ⚠️ 判据是**长边为 0**，不能要求 w>0 且 h>0：
   * `Minus` 是水平线，h=0 但完全合法。写成 `w<=0 || h<=0` 会静默跳过它，
   * 导致 minus 的墨迹停在 16 而其他图标是 20（归一化漏一个，且不报错）。
   * 这个 bug 在本轮真的发生过，靠 audit_icon_provenance.mjs 的离散度检查才抓到。 */
  const longSide = b ? Math.max(b.w, b.h) : 0
  if (!b || longSide <= 0) return cubicsToPathD(cubics)

  const targetGeom = Math.max(1, target - sw)
  const k = targetGeom / longSide
  const cx = (b.x0 + b.x1) / 2
  const cy = (b.y0 + b.y1) / 2
  const gridC = GRID / 2

  for (const sub of cubics) {
    const p = sub.pts
    for (let i = 0; i < p.length; i += 2) {
      p[i] = (p[i] - cx) * k + gridC
      p[i + 1] = (p[i + 1] - cy) * k + gridC
    }
  }
  return cubicsToPathD(cubics)
}

/**
 * 弹簧进度采样：线性帧号 → 带阻尼的 t ∈ [0,1]
 *
 * ⚠️ 两个必须避免的坑（第一版全踩了，靠 verify-morphs.mjs 抓出来）：
 *
 *  ① 窗口不能拍脑袋定长。第一版固定 0.55s，但 snappy 在 ~0.24s 时 x 已达 0.998，
 *     0.55s 里有 0.3s 全在 1.0 附近微调。而帧是**按时间均分**的，于是
 *     n=6 采出来是 0.000, 0.540, 0.917, 1.017, 1.014, 1.004 —— 前 3 帧吃掉 92% 位移，
 *     后 3 帧几乎静止（验证器报 "min 位移 0.000 静止"）。
 *     修法：窗口取弹簧**真实收敛时间**（|x−1| < 0.005 的首个时刻）。
 *
 *  ② t 必须单调不减。弹簧天然过冲（x 冲到 1.02 再回落），直接采样会让帧序列
 *     "冲过目标又退回"。24-48px 的微交互里，8 帧的过冲只会读成"抖了一下"。
 *     修法：对 x 取前缀最大值（running max），保留"快→慢"的阻尼手感，去掉回弹。
 */
export function springProgress(n, presetName) {
  const p = SPRING_PRESETS[presetName] || SPRING_PRESETS.snappy
  const s = new Spring()
  /* ⚠️ Spring **没有 constructor**，参数是被静默忽略的：
   *   class Spring { x = 1; v = 0; k = 250; c = 24; config(k, c) {...} }
   * 所以 `new Spring(p.k, p.c)` 并不会设置刚度/阻尼 —— 三个预设（smooth 170/26、
   * snappy 420/30、bouncy 300/14）实测跑出**完全相同**的曲线，全部是默认 250/24。
   * 必须显式调用 config(k, c)。（这个坑很隐蔽：曲线本身看起来"正常"，只是预设失效。）
   */
  s.config(p.k, p.c)
  s.start()

  const dt = 1 / 240
  const curve = [{ t: 0, x: 0 }]
  let acc = 0
  let settleT = null
  while (acc < 2) {                       // 上限 2s，防病态参数死循环
    s.step(dt)
    acc += dt
    curve.push({ t: acc, x: s.x })
    if (settleT === null && Math.abs(1 - s.x) < 0.005) { settleT = acc; break }
  }
  const total = settleT || acc

  const raw = []
  for (let i = 0; i <= n; i++) {
    const targetT = (i / n) * total
    let best = curve[curve.length - 1].x
    for (const c of curve) { if (c.t >= targetT) { best = c.x; break } }
    raw.push(best)
  }
  let run = 0
  const mono = raw.map((v) => { run = Math.max(run, v); return run })

  // 归一化到 [0,1]，首尾强制精确（端点必须落在 from / to 图标上）
  const lo = mono[0], hi = mono[n]
  const span = hi - lo || 1
  return mono.map((v, i) => (i === 0 ? 0 : i === n ? 1 : (v - lo) / span))
}

/** 相对编码序列化：比绝对编码省约 7% 体积 */
export function serializeRel(out, closed, dec = DECIMALS) {
  const f = Math.pow(10, dec)
  const r = (v) => Math.round(v * f) / f
  const parts = []
  for (let i = 0; i < out.length; i++) {
    const p = out[i]
    let s = 'M' + r(p[0]) + ' ' + r(p[1])
    let px = p[0], py = p[1]
    for (let j = 2; j < p.length; j += 2) {
      s += 'l' + r(p[j] - px) + ' ' + r(p[j + 1] - py)
      px = p[j]; py = p[j + 1]
    }
    if (closed[i]) s += 'Z'
    parts.push(s)
  }
  return parts.join('')
}

/** 帧的 `d` → data URI（色值必须烘焙：小程序 <image> 是独立文档，currentColor 穿不透） */
export function frameUri(d, color, sw = 2) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">` +
    `<g fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${d}"/></g></svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

/**
 * 图标的**规范（canonical）`d`** —— 精确曲线，不是折线。
 *
 * ⚠️ 这是端点保真的关键。morphicons 的插值在 t=1 时给出的是**16 点折线**，
 * 它只是目标的近似（弦差）：实测 mic→keyboard 的 t=1 折线，
 * "帧→图标"最大偏差 0.286（尚可），但"图标→帧"达 2.096 —— 说明目标图标的
 * 某些部位**没有被折线覆盖**，静止态会看出缺笔。
 *
 * morphicons 自己的 DOM 驱动正是为此在收敛时做 **canonical snap**：
 * "On settle, the driver snaps to the canonical d of the target icon: exact
 *  fidelity at rest (real curves, not polylines)"。
 * 所以烘焙帧也必须照做：首帧与末帧直接用规范 d，中间帧才用插值折线。
 */
export function canonicalD(iconNode) {
  return cubicsToPathD(iconToCubics(iconNode))
}
