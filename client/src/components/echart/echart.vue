<template>
  <view :id="uid" class="echart-svg" :style="{ height: height + 'px' }">
    <!-- 图形层：SVG data-URL 经 image 渲染（同 score-circle 的已验证路线）。
         纯网页内容、无原生层——弹窗/遮罩可以正常盖住它，不存在 canvas
         同层渲染退化后的原生组件穿透问题（§0.34 / v27.3-v27.6 整段抗争的根治）。 -->
    <image v-if="render.url" class="echart-img" :src="render.url" :style="{ height: height + 'px' }" />
    <!-- 文字层：SVG-as-image 的 <text> 在部分安卓图片解码器不可靠（score-circle 同款取舍），
         标签用真实 WXML 文字按计算好的坐标绝对定位，字体渲染与页内文字完全一致 -->
    <text
      v-for="(l, i) in render.labels"
      :key="i"
      class="echart-label"
      :class="'is-' + l.kind"
      :style="{ left: l.x + 'px', top: l.y + 'px', transform: labelTransform(l) }"
    >{{ l.text }}</text>
  </view>
</template>

<script setup>
/**
 * 轻量图表组件（SVG 渲染）
 * 支持：雷达图（series[0].type === 'radar'）、折线图（series[0].type === 'line'）
 * 不依赖 echarts，避免小程序端 DOM API 缺失导致的运行时错误。
 * option 结构与 utils/charts.js 中 getRadarOption / getLineOption 的返回值对齐。
 *
 * v27.8 渲染层重写：canvas 2d → SVG。
 *   为什么：canvas 2d 同层渲染一旦退化（用户环境实锤）就变成原生组件——层级最高、
 *   遮罩盖不住、hidden 无视，弹窗穿透只能靠「移屏 + 重遮罩」硬扛，观感代价极大。
 *   SVG 经 image 渲染是纯网页内容，与弹窗/遮罩同一图层，整类问题连根消失。
 *   手法沿用 score-circle 的已验证路线（SVG 字符串 → data URL → image），
 *   文字不进 SVG（部分安卓图片解码器对 SVG text 不可靠），用 WXML 文字绝对定位。
 * 视觉与 v23 canvas 版逐项对齐：Catmull-Rom 平滑曲线、面积纵向渐变、
 * 同色多层描边光晕、白心黑环节点、雷达虚线内网格 + 径向渐变填充 + 标签外推。
 * Canvas 无法读取 SCSS 变量，色值与 uni.scss 单色板手工保持一致。
 */
import { ref, computed, onMounted, getCurrentInstance } from 'vue'

/* 与 uni.scss 单色板对齐：改动此处须同步 uni.scss 的 $ink / $border-glass / $mauve */
const INK = '#1A1A1A'
const GRID = '#EBEBEB'
const GRID_SOFT = 'rgba(0,0,0,0.04)'
const AREA_FILL_TOP = 'rgba(26,26,26,0.16)'
const AREA_FILL_BOTTOM = 'rgba(26,26,26,0)'
const RADIAL_FILL_IN = 'rgba(26,26,26,0.17)'
const RADIAL_FILL_OUT = 'rgba(26,26,26,0.04)'
const TEXT_3 = '#888888'

const props = defineProps({
  option: { type: Object, required: true },
  height: { type: Number, default: 240 }
})

const uid = 'ec-' + Math.random().toString(36).slice(2, 8)
const widthPx = ref(300)
const instance = getCurrentInstance()

/* 画布宽度不靠「窗口宽度 - 常量」估算——不同页面的卡片内边距不同，
 * 估算偏宽时图表会溢出卡片右缘，末端数据点/标签被裁（统计页趋势图曾因此翻车）。
 * 真实宽度在 mounted 后用选择器测量实际渲染尺寸，这里只给兜底值。 */
const computeWidth = () => {
  try {
    const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
    widthPx.value = Math.max(200, Math.round((info.windowWidth || 320) - 56))
  } catch (e) {
    widthPx.value = 300
  }
}

const getDpr = () => {
  try {
    const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
    return info.pixelRatio || 2
  } catch (e) {
    return 2
  }
}

/* ---------- 几何工具（坐标全部是 CSS px，与旧 canvas 版逐字对应） ---------- */
const fx = (n) => String(Math.round(n * 100) / 100)

/** SVG 文字宽度估算：CJK ≈ 字号、ASCII ≈ 0.55 字号（代替 ctx.measureText，
 * 精度足够标签外推与避让使用） */
const estimateTextWidth = (text, fontSize) => {
  let w = 0
  const s = String(text || '')
  for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 255 ? fontSize : fontSize * 0.55
  return w
}

/** Catmull-Rom → 三次贝塞尔路径串：把折线变成顺滑曲线。
 * 端点处用相邻点镜像延伸，避免曲线在首末数据点处“塌陷”。 */
const smoothPathD = (pts) => {
  if (pts.length < 2) return ''
  let d = `M${fx(pts[0].x)} ${fx(pts[0].y)}`
  if (pts.length === 2) {
    d += `L${fx(pts[1].x)} ${fx(pts[1].y)}`
    return d
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += `C${fx(cp1x)} ${fx(cp1y)} ${fx(cp2x)} ${fx(cp2y)} ${fx(p2.x)} ${fx(p2.y)}`
  }
  return d
}

const polyPathD = (pts) => 'M' + pts.map((p) => `${fx(p.x)} ${fx(p.y)}`).join('L') + 'Z'

const dotEls = (p) =>
  `<circle cx="${fx(p.x)}" cy="${fx(p.y)}" r="4.5" fill="${INK}"/>` +
  `<circle cx="${fx(p.x)}" cy="${fx(p.y)}" r="1.8" fill="#FFFFFF"/>`

// ---------- 雷达图 ----------
const buildRadar = (w, h, option) => {
  const radar = option.radar || {}
  const indicator = radar.indicator || []
  const series = option.series || []
  const data = series[0]?.data?.[0]?.value || []
  // 雷达标签下是否附分值（仅统计页开启；报告页不传 → 行为完全不变）
  const showValue = !!radar.showValue
  const labels = []
  const els = []
  if (!indicator.length) return { els, labels }

  const n = indicator.length
  const cx = w / 2
  const cy = h / 2 + 6
  const split = 5
  const angleOf = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n
  const pointAt = (i, r) => ({
    x: cx + Math.cos(angleOf(i)) * r,
    y: cy + Math.sin(angleOf(i)) * r
  })

  /* 标签宽度各不相同（「结构完整性」5 字 vs「流畅度」3 字），先估出来才好留位置 */
  const halfW = indicator.map((ind) => Math.max(6, estimateTextWidth(ind.name, 12) / 2))
  // 附分值时标签是两行，半高要算上行高，否则上下两个标签会顶出画布
  const hh = showValue ? 17 : 8
  const gap = 10      // 标签与最外圈网格之间要求的净空

  /* 标签沿轴外推，直到「文字矩形离圆心」≥ radius + gap，返回最终径向距离。
   * 固定半径居中会让宽标签的近心角戳进多边形顶点里（上方两个顶点近水平，最明显）。 */
  const labelDist = (i, radius) => {
    const ang = angleOf(i)
    const cos = Math.cos(ang), sin = Math.sin(ang)
    const hw = halfW[i]
    const need = radius + gap
    let L = need + hh
    for (let step = 0; step < 80; step++) {
      const nx = Math.max(0, Math.abs(L * cos) - hw)
      const ny = Math.max(0, Math.abs(L * sin) - hh)
      if (Math.hypot(nx, ny) >= need) break
      L += 2
    }
    return L
  }

  /* 自适应半径：窄屏遇上长标签时，标签既要不压图、又不能出画布，只能缩小图。
   * 从大往小试，直到所有标签都放得下——这是唯一两全的几何解。 */
  let radius = Math.min(w, h) / 2 - 40
  for (let trial = 0; trial < 24; trial++) {
    let allFit = true
    for (let i = 0; i < n; i++) {
      const ang = angleOf(i)
      const L = labelDist(i, radius)
      const x = cx + Math.cos(ang) * L
      const y = cy + Math.sin(ang) * L
      if (x - halfW[i] < 4 || x + halfW[i] > w - 4 || y - hh < 4 || y + hh > h - 4) {
        allFit = false
        break
      }
    }
    if (allFit) break
    radius -= 4
    if (radius < 32) break
  }

  // 分层网格：内层虚线（更轻）+ 最外层实线（界定图形边界），精密仪表的刻度感
  for (let k = split; k >= 1; k--) {
    const r = (radius * k) / split
    const d = polyPathD(indicator.map((_, i) => pointAt(i, r)))
    const dash = k === split ? '' : ' stroke-dasharray="3 4"'
    const strokeColor = k === split ? GRID : GRID_SOFT
    els.push(`<path d="${d}" fill="none" stroke="${strokeColor}" stroke-width="1"${dash}/>`)
  }

  // 轴线
  indicator.forEach((_, i) => {
    const p = pointAt(i, radius)
    els.push(`<line x1="${fx(cx)}" y1="${fx(cy)}" x2="${fx(p.x)}" y2="${fx(p.y)}" stroke="${GRID}" stroke-width="1"/>`)
  })

  // 数据多边形
  const maxVal = Math.max(...indicator.map((ind) => Number(ind.max) || 10), 0.001)
  const hasData = data.length === n && data.some((v) => Number(v) > 0)
  if (hasData) {
    const polyPts = indicator.map((_, i) => pointAt(i, (radius * Number(data[i] || 0)) / maxVal))
    const d = polyPathD(polyPts)

    // 径向渐变填充：中心略浓、边缘收淡，比平铺一层固定透明度更有空间感
    els.push(
      `<defs><radialGradient id="rg-${uid}" gradientUnits="userSpaceOnUse"` +
      ` cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(radius)}">` +
      `<stop offset="0" stop-color="${RADIAL_FILL_IN}"/>` +
      `<stop offset="1" stop-color="${RADIAL_FILL_OUT}"/>` +
      `</radialGradient></defs>`
    )
    els.push(`<path d="${d}" fill="url(#rg-${uid})"/>`)

    // 同色多层描边 = 柔和光晕（宽度递减 / 透明度递增，纯黑叠加仍是黑白）
    els.push(`<path d="${d}" fill="none" stroke="rgba(26,26,26,0.06)" stroke-width="6" stroke-linejoin="round"/>`)
    els.push(`<path d="${d}" fill="none" stroke="rgba(26,26,26,0.12)" stroke-width="3.5" stroke-linejoin="round"/>`)
    els.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`)

    // 顶点：白心黑环，像精密仪表上的节点
    polyPts.forEach((p) => { els.push(dotEls(p)) })
  }

  // 维度标签（WXML 文字：center + middle 对齐，与旧 canvas textAlign/baseline 等价）
  indicator.forEach((ind, i) => {
    const name = ind.name || ''
    const p = pointAt(i, labelDist(i, radius))
    if (showValue) {
      const v = Number(data[i])
      const val = Number.isFinite(v) ? v.toFixed(1) : '—'
      labels.push({ x: p.x, y: p.y - 8, text: name, kind: 'name', anchor: 'center', vt: 'middle' })
      labels.push({ x: p.x, y: p.y + 9, text: val, kind: 'value', anchor: 'center', vt: 'middle' })
    } else {
      labels.push({ x: p.x, y: p.y, text: name, kind: 'name', anchor: 'center', vt: 'middle' })
    }
  })

  return { els, labels }
}

// ---------- 折线图 ----------
const buildLine = (w, h, option) => {
  const xAxis = option.xAxis || {}
  const series = option.series || []
  const xData = xAxis.data || []
  const yData = series[0]?.data || []
  const labels = []
  const els = []
  if (!xData.length || !yData.length) return { els, labels }

  const pad = { left: 42, right: 22, top: 18, bottom: 30 }
  const plotW = w - pad.left - pad.right
  const plotH = h - pad.top - pad.bottom

  const yMax = 100
  const yTicks = 4
  for (let i = 0; i <= yTicks; i++) {
    const v = (yMax / yTicks) * i
    const y = pad.top + plotH - (plotH * v) / yMax
    // 基线（0 刻度）用实线兜住图，其余网格更轻，层次才分明
    els.push(
      `<line x1="${fx(pad.left)}" y1="${fx(y)}" x2="${fx(w - pad.right)}" y2="${fx(y)}"` +
      ` stroke="${i === 0 ? GRID : GRID_SOFT}" stroke-width="1"/>`
    )
    labels.push({ x: pad.left - 8, y, text: String(v), kind: 'tick', anchor: 'end', vt: 'middle' })
  }

  const n = xData.length
  const step = plotW / Math.max(n - 1, 1)
  const yOf = (v) => pad.top + plotH - (Math.min(Math.max(Number(v) || 0, 0), yMax) * plotH) / yMax
  const pts = xData.map((_, i) => ({ x: pad.left + step * i, y: yOf(yData[i]) }))
  const lineD = smoothPathD(pts)

  // 面积填充：顺滑曲线闭合到底，纵向渐变（墨色 → 透明），是「高级感」的核心
  if (n >= 2) {
    const areaD = lineD + `L${fx(pts[n - 1].x)} ${fx(pad.top + plotH)}L${fx(pts[0].x)} ${fx(pad.top + plotH)}Z`
    els.push(
      `<defs><linearGradient id="lg-${uid}" gradientUnits="userSpaceOnUse"` +
      ` x1="0" y1="${fx(pad.top)}" x2="0" y2="${fx(pad.top + plotH)}">` +
      `<stop offset="0" stop-color="${AREA_FILL_TOP}"/>` +
      `<stop offset="1" stop-color="${AREA_FILL_BOTTOM}"/>` +
      `</linearGradient></defs>`
    )
    els.push(`<path d="${areaD}" fill="url(#lg-${uid})"/>`)
  }

  // 同色多层描边 = 柔和光晕：宽度 7/4/2，透明度 0.05/0.10/1，三层叠完仍是纯黑
  if (n >= 2) {
    els.push(`<path d="${lineD}" fill="none" stroke="rgba(26,26,26,0.05)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`)
    els.push(`<path d="${lineD}" fill="none" stroke="rgba(26,26,26,0.10)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`)
  }
  els.push(`<path d="${lineD}" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`)

  // 数据节点：白心黑环（外黑内白），替代实心黑点，精密节点质感
  if (n <= 15) {
    pts.forEach((p) => { els.push(dotEls(p)) })
  }

  // x 轴标签：每 n/6 一个 + 末位必出；首末标签边缘对齐防裁切
  const labelStep = Math.max(1, Math.ceil(n / 6))
  xData.forEach((_, i) => {
    if (i % labelStep !== 0 && i !== n - 1) return
    const raw = String(xData[i] || '')
    const label = raw.length > 10 ? raw.slice(5) : raw
    const x = pad.left + step * i
    const y = pad.top + plotH + 10
    if (i === n - 1 && n > 1) {
      labels.push({ x: w - 2, y, text: label, kind: 'xlabel', anchor: 'end', vt: 'top' })
    } else if (i === 0) {
      labels.push({ x: pad.left, y, text: label, kind: 'xlabel', anchor: 'start', vt: 'top' })
    } else {
      labels.push({ x, y, text: label, kind: 'xlabel', anchor: 'center', vt: 'top' })
    }
  })

  return { els, labels }
}

/* ---------- 渲染出口：option / 宽度变化即重出 SVG（纯 computed，无命令式重绘） ---------- */
const render = computed(() => {
  const w = widthPx.value
  const h = props.height
  const option = props.option
  const labels = []
  let els = []
  if (option && w > 0) {
    const type = option.series?.[0]?.type || ''
    const out = type === 'radar' ? buildRadar(w, h, option) : buildLine(w, h, option)
    els = out.els
    labels.push(...out.labels)
  }
  if (!els.length) return { url: '', labels }
  const dpr = getDpr()
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * dpr)}"` +
    ` height="${Math.round(h * dpr)}" viewBox="0 0 ${fx(w)} ${fx(h)}">` +
    els.join('') +
    `</svg>`
  // viewBox 用 CSS px、位图尺寸放大 dpr：image 按容器尺寸显示时笔画在物理像素上锐利
  return { url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), labels }
})

const labelTransform = (l) => {
  const tx = l.anchor === 'center' ? '-50%' : l.anchor === 'end' ? '-100%' : '0'
  const ty = l.vt === 'middle' ? '-50%' : '0'
  return `translate(${tx}, ${ty})`
}

const measure = () => {
  const query = uni.createSelectorQuery().in(instance && instance.proxy ? instance.proxy : null)
  query
    .select('#' + uid)
    .fields({ size: true })
    .exec((res) => {
      const w = res && res[0] && res[0].width
      if (w && w > 0) widthPx.value = Math.round(w)
    })
}

onMounted(() => {
  computeWidth()
  // 先用估算宽度出图（首帧就有内容），60ms 后按真实渲染宽度重出（与旧 canvas 节拍一致）
  setTimeout(measure, 60)
})
</script>

<style scoped>
.echart-svg {
  position: relative;
  width: 100%;
  overflow: hidden;
}
.echart-img {
  display: block;
  width: 100%;
}
/* 文字层：真实 WXML 文字，字体渲染与页内一致 */
.echart-label {
  position: absolute;
  z-index: 1;
  line-height: 1;
  white-space: nowrap;
}
.echart-label.is-tick {
  font-size: 10px;
  color: $text-3;
}
.echart-label.is-xlabel {
  font-size: 9px;
  color: $text-3;
}
.echart-label.is-name {
  font-size: 12px;
  font-weight: 500;
  color: $ink;
}
.echart-label.is-value {
  font-family: $font-mono;
  font-size: 10px;
  color: $text-3;
}
</style>
