/**
 * 图标生成器：Lucide 数据 → client/src/utils/svg-icons.js
 * ============================================================================
 * 【为什么这样做】
 * 用户指定的 https://github.com/guillermolg00/morphicons **本身不是图标库**，
 * 而是一个「描边图标变形引擎」：它消费 Lucide / Tabler / Heroicons 的**图标数据**
 * （IconNode 或裸 d 字符串），把任意图标变形为任意另一个图标——它自带 0 个图标。
 *
 * 所以「用这个链接项目的图标替换我们的图标」的正确落地方式是：
 *   ① 图标源换成它消费的 **Lucide**（Feather 的官方维护分支）。本项目原有图标
 *      即 Feather 风格（24×24 网格 / 描边 2 / round cap+join），两者同族同网格。
 *      实测 44 对图标的**光学尺寸中位数比值 = 1.000**（旧 20.0×20.0 vs Lucide 20.0×20.0），
 *      是全站替换中光学重量最接近的一次家族升级。
 *   ② 变形（动态）能力由 morphicons 的纯核心驱动，见 gen-morphs.mjs。
 *
 * 【为什么是"哪些可以替换"而不是全量替换】
 * 用 _tools/measure-icons.mjs 逐个量过光学尺寸（几何 bbox + 描边外扩，解析法），
 * 有 6 个图标 Lucide 版本与项目**刻意手工调过**的几何差异过大，替换会造成观感回归，
 * 因此列入 KEEP 白名单，逐字保留原样。理由逐个写在下方的 KEEP 注释里。
 *
 * 【产出的兼容性】
 * 与旧 svg-icons.js **完全同名、同格式、同导出**，因此 60+ 处调用点一行都不用改。
 * 颜色与描边宽度**逐个沿用旧值**（白底 #FFFFFF、禁用态 #8C8C8C、危险 #B4453F、
 * arrow-up 的 2.5 描边），保证观感不回归。
 *
 * 运行：node _tools/gen-icons.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as L from 'lucide'
import { iconToCubics, cubicsToPathD } from 'morphicons'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const TARGET = path.join(ROOT, 'src/utils/svg-icons.js')

/**
 * 项目图标名 → Lucide 导出名
 * HelpCircle 在 Lucide 已改名 CircleHelp（旧名保留为别名），此处用新名。
 */
const MAP = {
  'edit-pen': 'PenLine',
  'order': 'List',
  'setting-grid': 'Settings',
  'setting': 'Settings',
  'calendar': 'Calendar',
  'volume': 'Volume2',
  'volume-deep': 'Volume2',
  'bell': 'Bell',
  'trash': 'Trash2',
  'man-delete': 'UserX',
  'info-circle': 'Info',
  'mic': 'Mic',
  'keyboard': 'Keyboard',
  'arrow-left': 'ArrowLeft',
  'arrow-up': 'ArrowUp',
  'zap': 'Zap',
  'file-text': 'FileText',
  'briefcase': 'Briefcase',
  'flag': 'Flag',
  'flame': 'Flame',
  'star': 'Star',
  'sword': 'Sword',
  'trophy': 'Trophy',
  'shield': 'Shield',
  'user': 'User',
  'type': 'Type',
  'rotate-ccw': 'RotateCcw',
  'smartphone': 'Smartphone',
  'database': 'Database',
  'help-circle': 'CircleHelp',
  'log-out': 'LogOut',
  'eye': 'Eye',
  'plus': 'Plus',
  'minus': 'Minus',
  'check': 'Check',
  'camera': 'Camera',
  'graduation-cap': 'GraduationCap',
  'target': 'Target',
  'chevron-right': 'ChevronRight',
  'chevron-down': 'ChevronDown',
  'pause': 'Pause',
  'play': 'Play',
  'search': 'Search',
  'clock': 'Clock'
}

/**
 * KEEP 白名单 —— **已清空**（v29：全库统一为 Lucide 单一血统）。
 *
 * 【为什么删掉它】原先这里保留 6 个图标（chevron-right/down、plus、minus、
 * setting、setting-grid）的项目手工几何，理由是"Lucide 版本尺寸差 >15%，
 * 换了会缩水"。但那个取舍的**优先级搞反了**：
 *
 *   · 图标库一致性 > 与旧版尺寸一致。
 *     混两套血统，用户一眼就能看出"有些不是同一套"（这正是用户的原话）。
 *   · 尺寸差异**不该靠保留旧几何来回避**，而应该用显示尺寸去补偿 ——
 *     现在有了 OPTICAL_TARGET 归一化，所有图标无论来自哪套几何，
 *     墨迹长边都被统一到 20 单位，"大小不一"从根上消失。
 *
 * 保留此空对象是为了让"新增例外"这件事有明确的落点：
 * 将来若真遇到某个 Lucide 图标不可用，在这里登记并**写明理由**，
 * 且必须同步跑 _tools/audit_icon_provenance.mjs 确认混血数量是有意为之。
 */
const KEEP = {}

/**
 * 冗余名清理 —— **同形不同名的死条目直接删掉**
 *
 * 审计（audit_icon_provenance.mjs）查出 3 组"几何完全相同"的冗余：
 *   file-text  ==  file-text-2   （都映射 Lucide FileText）
 *   setting    ==  setting-grid  （都映射 Lucide Settings）
 *   volume     ==  volume-deep   （都映射 Lucide Volume2）
 * 来源：项目历史上给同一个图标起过两个名字（setting-grid 是"设置页网格"时期的叫法，
 * volume-deep 是"深色版喇叭"时期的叫法），后来页面都改用其中一个，另一个成了死条目。
 *
 * 处理原则：**保留页面实际引用的那个，删掉零引用的那个**。
 * 实测引用数（⚠️ 必须同时查两种记法：`ICONS['x']` 和 `ICONS.x`，
 * 只查方括号会漏掉点记法 —— 本轮 `volume` 就因此误删，导致设置页「自动播报」
 * 图标渲染成空白块，已修正：volume 保留，只退役 file-text 和 setting-grid）：
 *   file-text 0 处 / file-text-2 1 处  → 删 file-text
 *   setting 1 处 / setting-grid 0 处   → 删 setting-grid
 *
 * ⚠️ 删条目会让"完备性自检"报"丢失图标"，所以这些名字要登记在 RETIRED 里，
 * 明确表示"有意移除"，而不是意外丢失。
 */
const RETIRED = new Set(['file-text', 'setting-grid'])

/**
 * 颜色变体：这些名字**不是独立图标**，只是同一几何换色。
 *
 * 两种用法：
 *   字符串形式 —— 只换色，沿用旧注册表里该名字已记录的颜色
 *                （如 arrow-up-muted 是 arrow-up 的禁用态灰）
 *   对象形式   —— 显式指定颜色（新变体，旧注册表里没有这个键）
 *
 * 为什么需要显式颜色：小程序 <image src="data:..."> 是独立文档，currentColor 穿不透，
 * 色值必须烘焙。页面上同一形状在不同位置用不同灰度（菜单箭头 #C8C8C8、
 * 音色选择器 #888888），就得各烘一份。
 */
const VARIANT_OF = {
  'arrow-up-muted': 'arrow-up',
  // 列表/菜单里的引导箭头（原为文字字符 ›，色 #C8C8C8）
  'chevron-right-ash': { base: 'chevron-right', color: '#C8C8C8' },
  // 音色选择器的箭头（色 #888888）
  'chevron-right-gray': { base: 'chevron-right', color: '#888888' },
  'chevron-down-gray': { base: 'chevron-down', color: '#888888' },
  // 深色卡上的引导箭头（历史详情「继续这场面试」黑材质卡，原文字字符 → 为白 70%）
  'chevron-right-white': { base: 'chevron-right', color: '#FFFFFF' },
  /* trash-danger —— 破坏性操作的垃圾桶（色 #B4453F）。
   *
   * 为什么新增：历史详情页原先**手搓**了一个 data-URI 版垃圾桶
   * （简化形、stroke-width 1.8、红色）。问题有三层：
   *   1. 形制不是 Lucide Trash2（缺桶身竖槽），和全站图标不是同一套；
   *   2. 描边 1.8 ≠ 注册表统一的 2.0，破坏光学等重；
   *   3. 绕过了生成器 —— 改图标库时它不会跟着更新，是「图标不同源」的典型。
   * 现在落到生成器，与 man-delete 同为「唯一允许的红色图标」，
   * 页面只做引用，颜色改版时随全库一起重烘。 */
  'trash-danger': { base: 'trash', color: '#B4453F' }
}

/**
 * 新增图标（旧注册表里**完全没有**的键）。
 *
 * 为什么需要：审计发现同一页面里图标被重复使用到"一眼看出是凑数"的程度 ——
 * 设置页 `info-circle` ⓘ 出现 **3 次**（用户协议 / 登录方式 / 检查更新），
 * `log-out` 出现 2 次（注销账号 / 退出登录）。同一屏里三行一模一样的图标，
 * 会让整页显得没有设计。修法是给每行一个**语义对得上**的图标，而不是共用 ⓘ。
 *
 * 选型依据（逐个说明为什么是这个图标）：
 *   file-text  —— 用户协议：它就是一份文档，用"文件"比用"信息"准确
 *   log-in     —— 登录方式：与"退出登录"的 log-out 构成进出对，语义闭环
 *   refresh-cw —— 检查更新：刷新/同步语义，且与"恢复默认设置"的 rotate-ccw
 *                 形成"双向刷新"与"回退"的区分（rotate-ccw 是逆时针回退）
 *   bookmark   —— 保留面试进度：书签=存档续读，比列表图标贴切
 *   square-pen —— 自定义题目：书写/编辑语义，与"岗位库"的 briefcase 明确区分
 */
const NEW_ICONS = {
  'file-text-2': { lucide: 'FileText', color: '#1A1A1A' },
  'log-in': { lucide: 'LogIn', color: '#1A1A1A' },
  'refresh-cw': { lucide: 'RefreshCw', color: '#1A1A1A' },
  'bookmark': { lucide: 'Bookmark', color: '#1A1A1A' },
  'square-pen': { lucide: 'SquarePen', color: '#1A1A1A' },
  /* close —— 真正的关闭叉。
   *
   * 为什么必须新增：全项目有 **3 处**把 `plus`（加号）用 CSS `rotate(45deg)`
   * 转成 ✕ 来当关闭钮（profile-edit 的两个 chip/抽屉关闭、positions 的清除搜索）。
   * 这是典型的"用现有素材凑"：
   *   · 加号的四臂等长，转 45° 后确实是叉，但**描边端点位置**是按加号调的，
   *     旋转后视觉重心与真正的 ✕ 不同（叉的臂应比加号略长才够"锐"）；
   *   · 更关键的是**语义错位** —— 代码里写的是 plus，读代码的人得先看到
   *     `rotate(45deg)` 才知道这是关闭，维护时极易误改成"加号"。
   * 现在直接用真正的 X 图标，删掉所有 rotate hack。 */
  'close': { lucide: 'X', color: '#1A1A1A' },
  'close-white': { lucide: 'X', color: '#FFFFFF' },
  'close-ash': { lucide: 'X', color: '#C8C8C8' }
}

/* ---------- 1. 解析旧注册表（取颜色 / 描边宽度 / 原始几何） ---------- */
function parseOld(src) {
  const out = {}
  const re = /'([A-Za-z0-9\-]+)':\s*"data:image\/svg\+xml;(?:base64,([A-Za-z0-9+/=]+)|charset=utf-8,([^"]+))"/g
  let m
  while ((m = re.exec(src))) {
    const [, name, b64, plain] = m
    const svg = b64 ? Buffer.from(b64, 'base64').toString('utf8') : decodeURIComponent(plain)
    const color = (svg.match(/stroke="(#[0-9A-Fa-f]{6})"/) || [])[1] || '#1A1A1A'
    const sw = Number((svg.match(/stroke-width="([\d.]+)"/) || [])[1] || 2)
    const gi = svg.indexOf('>', svg.indexOf('<g '))
    const gj = svg.lastIndexOf('</g>')
    out[name] = { color: color.toUpperCase(), sw, inner: svg.slice(gi + 1, gj) }
  }
  return out
}

/* ---------- 2. Lucide IconNode → SVG 内部标记 ---------- */
// morphicons 只接受这七种描边原语；出现别的标签必须在生成期就报错，
// 否则会拖到运行期才炸（变形帧生成时才失败，排查成本高得多）。
const TAG_ALLOWED = new Set(['path', 'line', 'circle', 'ellipse', 'rect', 'polyline', 'polygon'])
const ATTR_ORDER = ['d', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points']

function nodeToMarkup(node, name) {
  const parts = []
  for (const [tag, attrs] of node) {
    if (!TAG_ALLOWED.has(tag)) throw new Error(`${name}: 不支持的标签 <${tag}>`)
    const keys = ATTR_ORDER.filter((k) => attrs[k] !== undefined)
    const rest = Object.keys(attrs).filter((k) => !ATTR_ORDER.includes(k) && k !== 'key')
    const all = [...keys, ...rest]
    parts.push(`<${tag} ${all.map((k) => `${k}="${attrs[k]}"`).join(' ')}/>`)
  }
  return parts.join('')
}

/* SVG 内部标记 → IconNode（供 iconToCubics 消费）。
 * ⚠️ 属性名必须允许数字：x1/x2/y1/y2 含数字，用 [a-zA-Z-]+ 会把坐标整条丢掉。 */
function toIconNodeFromMarkup(inner) {
  const nodes = []
  for (const m of inner.matchAll(/<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const a of m[2].matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    nodes.push([m[1], attrs])
  }
  return nodes
}

/* ============================================================================
 * 光学尺寸归一化 —— 本文件最核心的一步
 * ============================================================================
 * 【为什么必须做】
 * 页面用 `<image mode="aspectFit">` 渲染图标：**渲染尺寸由 CSS 盒子决定，
 * 但图标实际占多大，取决于它的墨迹在 24 网格里占多少比例**。
 * 实测项目图标墨迹长边从 18.0 到 24.0（离散度 19%）——
 * 同样塞进 80rpx 的图标块里，有的看起来撑满、有的明显缩水。
 * 这就是用户说的"设置页图标有点怪、不好看"的**主因**。
 * （不是图标库的问题：实测 Lucide 与 Tabler 的墨迹量中位数只差 1.5%，
 *   换库解决不了这个观感问题。）
 *
 * 【做法】
 * 把每个图标的墨迹包围盒（**含描边外扩**）等比缩放并居中，
 * 使长边恰好等于 OPTICAL_TARGET —— 所有图标在 24 网格里占据同样的视觉份量。
 *
 * ⚠️ 两个必须注意的点：
 *   ① 缩放的是**路径坐标**，stroke-width 是独立属性、不随坐标缩放。
 *      故 k = (target − strokeWidth) / 几何长边，而不是 target / 墨迹长边。
 *   ② 必须**等比**缩放（等价于 preserveAspectRatio 语义），否则图标会变形。
 *      `minus` 这种 19×2 的极端长宽比，等比缩放后仍是一条线 —— 这是正确的。
 */
const OPTICAL_TARGET = 20   // 目标墨迹长边（24 网格内，含描边外扩）
const GRID = 24

/** 取图标的几何 bbox（不含描边） */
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
 * 把图标几何归一化到统一光学尺寸，并居中于 24 网格。
 * @returns {{ d: string, k: number, before: object|null, after: object|null }}
 */
function normalizeGeometry(input, sw, target = OPTICAL_TARGET) {
  const cubics = iconToCubics(input)
  const b = geomBBox(cubics)

  /* ⚠️ 早退条件必须用**长边为 0** 判断，不能要求 w>0 且 h>0。
   * `minus` 是一条水平线：w=14、h=**0** —— 它是完全合法的图标，
   * 但初版写成 `if (b.w <= 0 || b.h <= 0) skip`，直接把它跳过，
   * 于是 minus 的墨迹停在 16 而其他图标都是 20（归一化漏掉一个，
   * 且因为"跳过"不报错，静默通过了生成器自检 —— 靠血统审计才发现）。
   * 正确判据：只要**任一边** > 0 就能算出等比缩放系数。 */
  const longSide = b ? Math.max(b.w, b.h) : 0
  if (!b || longSide <= 0) {
    return { d: cubicsToPathD(cubics), k: 1, before: null, after: null, skipped: true }
  }

  const inkLong = longSide + sw                  // 含描边的墨迹长边
  const targetGeom = Math.max(1, target - sw)    // 目标几何长边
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

  const after = geomBBox(cubics)
  return {
    d: cubicsToPathD(cubics),
    k,
    before: { w: b.w + sw, h: b.h + sw, long: inkLong },
    after: after ? { w: after.w + sw, h: after.h + sw, long: Math.max(after.w, after.h) + sw } : null,
    // 纯几何 bbox（不含描边）—— 等比性检查必须用它，含描边会因加常数而失真
    rawBefore: { w: b.w, h: b.h },
    rawAfter: after ? { w: after.w, h: after.h } : null
  }
}

/* ---------- 3. 组包 → base64 data URI（色值烘焙） ---------- */
// 为什么 base64：色值里的 `#` 必须转义，base64 天然规避，且是本项目既有约定。
// 小程序 <image src="data:..."> 是独立文档，currentColor 无法穿透，色值必须烘焙。
function toUri(inner, color, sw) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">` +
    `<g stroke="${color}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `${inner}</g></svg>`
  return 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64')
}

/* ---------- 4. 主流程 ----------
 * ⚠️ 输入必须是**固定的旧版快照**（_tools/_legacy-icons.fixture.js），
 * 绝不能读 TARGET 自己 —— 那样第二次运行就会把"上一轮已替换成 Lucide 的结果"
 * 当成"旧几何"，KEEP 名单与颜色基准全部失真（实测第二次运行直接丢了 1 个图标）。
 * 快照 = git HEAD 版本的 svg-icons.js，作为颜色/描边/保留几何的唯一事实来源。
 */
const LEGACY = path.join(__dirname, '_legacy-icons.fixture.js')
const oldSrc = fs.readFileSync(LEGACY, 'utf8')
const old = parseOld(oldSrc)

/**
 * 新增的颜色变体（旧注册表里没有这些键）。
 * 它们不参与"完备性自检"的旧集合比对，但必须被生成，否则页面引用会拿到 undefined。
 * 描边宽度沿用其基座（通常 2）。
 */
for (const [name, spec] of Object.entries(VARIANT_OF)) {
  if (old[name]) continue
  const baseName = typeof spec === 'string' ? spec : spec.base
  const baseMeta = old[baseName]
  if (!baseMeta) { console.log(`⚠️ 新增变体 ${name} 的基座 ${baseName} 不存在，跳过`); continue }
  old[name] = { color: typeof spec === 'string' ? baseMeta.color : spec.color, sw: baseMeta.sw, inner: baseMeta.inner }
}

const names = Object.keys(old).sort()
const baseOf = (n) => n.replace(/-white$/, '')

const entries = {}
const report = []
const problems = []

/* ---------- 4a. 先生成"全新图标"（旧注册表里没有的键） ---------- */
for (const [name, spec] of Object.entries(NEW_ICONS)) {
  const node = L[spec.lucide]
  if (!node) { problems.push(`${name}: Lucide 无导出 ${spec.lucide}`); continue }
  const norm = normalizeGeometry(node, 2)
  entries[name] = toUri(`<path d="${norm.d}"/>`, spec.color, 2)
  report.push({
    name, src: `新增/Lucide/${spec.lucide}`, color: spec.color, sw: 2,
    k: norm.k, before: norm.before, after: norm.after,
    rawBefore: norm.rawBefore, rawAfter: norm.rawAfter
  })
}

/* ---------- 4b. 再处理旧注册表的每个键 ---------- */
for (const name of names) {
  const base = baseOf(name)
  const meta = old[name]

  // 已退役的死条目：跳过（同形不同名，页面零引用）
  if (RETIRED.has(name)) continue

  // 颜色变体：复用基础图标几何，只换色（如 arrow-up-muted = arrow-up 的灰版）
  const variantSpec = VARIANT_OF[name]
  if (variantSpec) {
    // 兼容两种写法：字符串（沿用旧注册表该键的颜色）/ 对象（显式指定颜色）
    const variantBase = typeof variantSpec === 'string' ? variantSpec : variantSpec.base
    const variantColor = typeof variantSpec === 'string' ? meta.color : variantSpec.color
    const src = entries[variantBase]
    if (!src) { problems.push(`${name}: 变体基座 ${variantBase} 尚未生成`); continue }
    const baseSvg = Buffer.from(src.split('base64,')[1], 'base64').toString('utf8')
    const gi = baseSvg.indexOf('>', baseSvg.indexOf('<g '))
    const gj = baseSvg.lastIndexOf('</g>')
    entries[name] = toUri(baseSvg.slice(gi + 1, gj), variantColor, meta.sw)
    report.push({ name, src: `变体(${variantBase})`, color: variantColor, sw: meta.sw })
    continue
  }

  // 一律走 Lucide + 光学归一化。KEEP 已清空（见文件上方注释）。
  const lucideName = KEEP[base] ? null : MAP[base]
  if (!lucideName) {
    if (KEEP[base]) {
      const norm = normalizeGeometry(toIconNodeFromMarkup(meta.inner), meta.sw)
      entries[name] = toUri(`<path d="${norm.d}"/>`, meta.color, meta.sw)
      report.push({ name, src: 'KEEP(旧几何)', color: meta.color, sw: meta.sw, k: norm.k, before: norm.before, after: norm.after })
      continue
    }
    problems.push(`${name}: 无 Lucide 映射且不在 KEEP 名单`)
    continue
  }
  const node = L[lucideName]
  if (!node) { problems.push(`${name}: Lucide 无导出 ${lucideName}`); continue }

  const norm = normalizeGeometry(node, meta.sw)
  entries[name] = toUri(`<path d="${norm.d}"/>`, meta.color, meta.sw)
  report.push({
    name, src: `Lucide/${lucideName}`, color: meta.color, sw: meta.sw,
    k: norm.k, before: norm.before, after: norm.after,
    rawBefore: norm.rawBefore, rawAfter: norm.rawAfter
  })
}

/* ---------- 5. 写出 ---------- */
const HEADER = `// SVG icon data URIs with explicit colors (WeChat <image> tag compatible)
// Each color variant is baked into the SVG
// ============================================================================
// 【本文件由 client/_tools/gen-icons.mjs 生成，请勿手工编辑】
//
// 图标源：Lucide（https://lucide.dev，ISC 许可）—— Feather 的官方维护分支。
//   **全库单一血统**：所有图标均来自 Lucide，不再混入项目旧的手工几何
//   （v29 已清空 KEEP 名单 —— 混血会让用户一眼看出"有些不是同一套"）。
//
// 【光学尺寸归一化】
//   所有图标的墨迹长边（含描边外扩）统一缩放到 20/24 网格。
//   原因：页面用 <image mode="aspectFit"> 渲染，图标实际占多大取决于它在
//   24 网格里占多少比例。归一化前实测离散度 19%（18.0~24.0），
//   同一排图标块里"大小/轻重不一"，是"看着有点怪"的主因。
//
// 【为什么是 Lucide 而不是 Tabler】
//   两库同为 24 网格 / 描边 2 / round cap+join，实测墨迹量中位数只差 1.5%
//   （Lucide 64.4 vs Tabler 63.4），真机 38rpx 下肉眼差异很小。
//   选 Lucide 的决定性理由：它同时是 morphicons 的图标数据源
//   （见 utils/morph-icons.js），静态图标与变形动画同源，不会打架。
//   选型过程与实测数据见 _tools/compare_libraries.mjs。
//
// 配色规则（逐个沿用旧值，未做任何改动）：
//   默认线性图标 = #1A1A1A（近纯黑），与 uni.scss 的 $ink 一致。
//   深色底上必须使用 *-white 变体（#FFFFFF）；不要用 CSS filter 反白——
//   微信小程序对 filter 支持不稳定，容易整块变黑。
//   例外：arrow-up-muted = #8C8C8C（禁用态浅灰）；man-delete = #B4453F（低饱和红）。
//   注意：颜色为 base64 烘焙，改色需重新生成，无法靠 CSS color 覆盖。
// ============================================================================
export const ICONS = {
`
const lines = report.map((r) => `  '${r.name}': "${entries[r.name]}",`).join('\n')
fs.writeFileSync(TARGET, HEADER + lines + '\n}\n', 'utf8')

/* ---------- 6. 自检输出 ---------- */
const kept = report.filter((r) => r.src.startsWith('KEEP'))
const replaced = report.filter((r) => !r.src.startsWith('KEEP'))
console.log(`生成 ${report.length} 个图标 → ${path.relative(ROOT, TARGET)}`)
console.log(`  替换为 Lucide: ${replaced.length}`)
console.log(`  保留旧几何  : ${kept.length}  → ${kept.map((k) => k.name).join(', ')}`)
console.log(`文件大小: ${(fs.statSync(TARGET).size / 1024).toFixed(1)} KB（旧文件 30.5 KB）`)

if (problems.length) {
  console.log('\n⚠️ 问题:')
  problems.forEach((p) => console.log('  - ' + p))
  process.exitCode = 1
}

const sws = {}
for (const r of report) sws[r.sw] = (sws[r.sw] || 0) + 1
console.log('描边宽度分布:', JSON.stringify(sws))
const colors = {}
for (const r of report) colors[r.color] = (colors[r.color] || 0) + 1
console.log('颜色分布:', JSON.stringify(colors))

/* ---------- 7. 完备性自检：不得丢图标 ----------
 * ⚠️ 基线用**旧快照的原始键**（fixture 里真实存在的），而不是上面被 VARIANT_OF
 * 扩充过的 old —— 否则"新增的颜色变体"会被当成基线的一部分，自检形同虚设。
 */
const legacyNames = Object.keys(parseOld(oldSrc)).sort()
const gotNames = report.map((r) => r.name).sort()
// 退役的死条目不算"丢失"（它们是同形冗余，已明确登记在 RETIRED 里）
const missing = legacyNames.filter((n) => !gotNames.includes(n) && !RETIRED.has(n))
// 新增的颜色变体与全新图标都是**有意添加**的，不算"多出"
const intentional = new Set([...Object.keys(VARIANT_OF), ...Object.keys(NEW_ICONS)])
const extra = gotNames.filter((n) => !legacyNames.includes(n) && !intentional.has(n))
if (missing.length) { console.log('\n⚠️ 丢失图标:', missing.join(', ')); process.exitCode = 1 }
if (extra.length) { console.log('\n⚠️ 多出图标:', extra.join(', ')); process.exitCode = 1 }
const added = gotNames.filter((n) => !legacyNames.includes(n))
if (added.length) console.log(`\n新增 ${added.length} 个: ${added.join(', ')}`)
if (RETIRED.size) console.log(`退役（同形冗余、零引用）${RETIRED.size} 个: ${[...RETIRED].join(', ')}`)
if (!missing.length && !extra.length) console.log(`\n✅ 完备性: 保留 ${gotNames.length} 个，旧集合 ${legacyNames.length} 个中 ${RETIRED.size} 个按计划退役`)

/* ---------- 8. 光学归一化自检：墨迹长边必须全部等于目标值 ----------
 * 这是本轮改动的**核心验收项**：归一化若没生效，"同一排大小不一"就还在。
 */
const norms = report.filter((r) => r.after && r.before)
const beforeLongs = norms.map((r) => Math.max(r.before.w, r.before.h))
const afterLongs = norms.map((r) => Math.max(r.after.w, r.after.h))
const stats = (a) => {
  const min = Math.min(...a), max = Math.max(...a)
  const mean = a.reduce((s, v) => s + v, 0) / a.length
  return { min, max, mean, spread: (max - min) / mean }
}
const b = stats(beforeLongs), af = stats(afterLongs)
console.log('\n=== 光学尺寸归一化 ===')
console.log(`  归一化前 墨迹长边: ${b.min.toFixed(1)} ~ ${b.max.toFixed(1)}  离散度 ${(b.spread * 100).toFixed(1)}%`)
console.log(`  归一化后 墨迹长边: ${af.min.toFixed(1)} ~ ${af.max.toFixed(1)}  离散度 ${(af.spread * 100).toFixed(1)}%`)
console.log(`  目标值 ${OPTICAL_TARGET}（含描边外扩，24 网格）`)

const offTarget = norms.filter((r) => Math.abs(Math.max(r.after.w, r.after.h) - OPTICAL_TARGET) > 0.15)
if (offTarget.length) {
  console.log(`\n⚠️ ${offTarget.length} 个图标归一化后偏离目标 >0.15:`)
  for (const r of offTarget.slice(0, 10)) {
    console.log(`  ${r.name}: ${Math.max(r.after.w, r.after.h).toFixed(2)}（k=${r.k.toFixed(3)}）`)
  }
  process.exitCode = 1
} else {
  console.log(`  ✅ 全部 ${norms.length} 个图标墨迹长边 = ${OPTICAL_TARGET}（离散度归零）`)
}

// 等比性检查：**几何**长宽比必须保持不变（否则图标被拉变形）
//
// ⚠️ 必须比**几何**比例而不是"含描边"比例。
// 含描边的墨迹比例 = (w+sw)/(h+sw)，对 chevron 这种小几何会失真：
// ChevronDown 几何 12×6（比 2.000），含 2px 描边后变 14×8（比 1.750）——
// 缩放后再加描边又变成 20×12（比 1.667），看着像"被拉伸"，其实几何比例
// 始终是 2.000。第一版就是拿含描边的比例比，误报了两个 chevron。
let distorted = 0
for (const r of norms) {
  if (!r.rawBefore || !r.rawAfter) continue
  const rb = r.rawBefore.w / r.rawBefore.h
  const ra = r.rawAfter.w / r.rawAfter.h
  if (Math.abs(rb - ra) > 0.01) {
    distorted++
    console.log(`  ⚠️ ${r.name} 几何长宽比变化 ${rb.toFixed(4)} → ${ra.toFixed(4)}（被拉伸）`)
  }
}
if (distorted) process.exitCode = 1
else console.log('  ✅ 几何长宽比全部保持（等比缩放，未变形）')
