<template>
  <canvas
    type="2d"
    :id="canvasId"
    class="echart-canvas"
    :style="{ width: widthPx + 'px', height: height + 'px' }"
  ></canvas>
</template>

<script setup>
/**
 * 轻量图表组件（微信小程序 Canvas 2D 原生绘制）
 * 支持：雷达图（series[0].type === 'radar'）、折线图（series[0].type === 'line'）
 * 不依赖 echarts，避免小程序端 DOM API 缺失导致的运行时错误。
 * option 结构与 utils/charts.js 中 getRadarOption / getLineOption 的返回值对齐。
 *
 * v22 设计：单色极简（Canvas 无法读取 SCSS 变量，色值必须与 uni.scss 手工保持一致）。
 * 主色/轴线 = #1A1A1A，网格 = #EBEBEB（hairline），次要文字 = #888888。
 * 填充一律用黑色低透明度，禁止彩色与渐变。
 */
import { ref, onMounted, watch, getCurrentInstance } from 'vue'

/* 与 uni.scss 单色板对齐：改动此处须同步 uni.scss 的 $ink / $border-glass / $mauve */
const INK = '#1A1A1A'
const ACCENT = '#1A1A1A'
const GRID = '#EBEBEB'
const GRID_SOFT = 'rgba(0,0,0,0.04)'
const AREA_FILL = 'rgba(26,26,26,0.06)'
const POLY_FILL = 'rgba(26,26,26,0.08)'
const TEXT_3 = '#888888'

const props = defineProps({
  option: { type: Object, required: true },
  height: { type: Number, default: 240 }
})

const canvasId = 'ec-' + Math.random().toString(36).slice(2, 8)
const widthPx = ref(300)
const instance = getCurrentInstance()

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

const stroke = (ctx, path, color, width) => {
  ctx.beginPath()
  path(ctx)
  ctx.strokeStyle = color
  ctx.lineWidth = width || 1
  ctx.stroke()
}

// ---------- 雷达图 ----------
const drawRadar = (ctx, w, h, option) => {
  const radar = option.radar || {}
  const indicator = radar.indicator || []
  const series = option.series || []
  const data = series[0]?.data?.[0]?.value || []
  if (!indicator.length) return

  const n = indicator.length
  const cx = w / 2
  const cy = h / 2 + 6
  const split = 5
  const angleOf = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n
  const pointAt = (i, r) => ({
    x: cx + Math.cos(angleOf(i)) * r,
    y: cy + Math.sin(angleOf(i)) * r
  })

  /* 标签宽度各不相同（「结构完整性」5 字 vs「流畅度」3 字），先量出来才好留位置 */
  const FONT = '500 12px sans-serif'
  ctx.font = FONT
  const halfW = indicator.map((ind) => Math.max(6, (ctx.measureText(ind.name || '').width || 12) / 2))
  const hh = 8        // 12px 字号半高（含一点余量）
  const gap = 10      // 标签与最外圈网格之间要求的净空

  /* 标签沿轴外推，直到「文字矩形离圆心」≥ radius + gap，返回最终径向距离。
   * 旧实现固定 radius+16 居中：宽标签横向铺开后，朝圆心的那一角反而比顶点
   * 更靠近圆心，于是多边形顶点戳进了文字里（上方两个顶点近水平，最明显）。 */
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

  // 分层网格多边形（极浅灰描边）
  for (let k = split; k >= 1; k--) {
    const r = (radius * k) / split
    stroke(ctx, (c) => {
      indicator.forEach((_, i) => {
        const p = pointAt(i, r)
        i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)
      })
      c.closePath()
    }, k === split ? GRID : GRID_SOFT, 1)
  }

  // 轴线
  indicator.forEach((_, i) => {
    const p = pointAt(i, radius)
    stroke(ctx, (c) => {
      c.moveTo(cx, cy)
      c.lineTo(p.x, p.y)
    }, GRID, 1)
  })

  // 数据多边形（纯黑描边 + 浅黑填充）
  const maxVal = Math.max(...indicator.map((ind) => Number(ind.max) || 10), 0.001)
  const hasData = data.length === n && data.some((v) => Number(v) > 0)
  if (hasData) {
    ctx.beginPath()
    indicator.forEach((_, i) => {
      const r = (radius * Number(data[i] || 0)) / maxVal
      const p = pointAt(i, r)
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
    })
    ctx.closePath()
    ctx.fillStyle = POLY_FILL
    ctx.fill()
    ctx.strokeStyle = INK
    ctx.lineWidth = 2
    ctx.stroke()

    // 顶点圆点
    indicator.forEach((_, i) => {
      const r = (radius * Number(data[i] || 0)) / maxVal
      const p = pointAt(i, r)
      ctx.beginPath()
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2)
      ctx.fillStyle = INK
      ctx.fill()
    })
  }

  // 维度标签（按各自字宽外推，保证不压最外圈顶点）
  ctx.fillStyle = INK
  ctx.font = FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  indicator.forEach((ind, i) => {
    const name = ind.name || ''
    const p = pointAt(i, labelDist(i, radius))
    ctx.fillText(name, p.x, p.y)
  })
}

// ---------- 折线图 ----------
const drawLine = (ctx, w, h, option) => {
  const xAxis = option.xAxis || {}
  const series = option.series || []
  const xData = xAxis.data || []
  const yData = series[0]?.data || []
  if (!xData.length || !yData.length) return

  const pad = { left: 42, right: 14, top: 16, bottom: 30 }
  const plotW = w - pad.left - pad.right
  const plotH = h - pad.top - pad.bottom

  const yMax = 100
  const yTicks = 4
  for (let i = 0; i <= yTicks; i++) {
    const v = (yMax / yTicks) * i
    const y = pad.top + plotH - (plotH * v) / yMax
    stroke(ctx, (c) => {
      c.moveTo(pad.left, y)
      c.lineTo(w - pad.right, y)
    }, GRID, 1)
    ctx.fillStyle = TEXT_3
    ctx.font = '10px sans-serif'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(v), pad.left - 6, y)
  }

  const n = xData.length
  const step = plotW / Math.max(n - 1, 1)
  const yOf = (v) => pad.top + plotH - (Math.min(Math.max(Number(v) || 0, 0), yMax) * plotH) / yMax

  // 折线主体（纯黑）
  ctx.beginPath()
  xData.forEach((_, i) => {
    const x = pad.left + step * i
    const y = yOf(yData[i])
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
  })
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.stroke()

  // 面积填充（浅灰，无渐变）
  ctx.lineTo(pad.left + step * (n - 1), pad.top + plotH)
  ctx.lineTo(pad.left, pad.top + plotH)
  ctx.closePath()
  ctx.fillStyle = AREA_FILL
  ctx.fill()

  if (n <= 15) {
    xData.forEach((_, i) => {
      const x = pad.left + step * i
      const y = yOf(yData[i])
      ctx.beginPath()
      ctx.arc(x, y, 2.5, 0, Math.PI * 2)
      ctx.fillStyle = INK
      ctx.fill()
    })
  }

  ctx.fillStyle = TEXT_3
  ctx.font = '9px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const labelStep = Math.max(1, Math.ceil(n / 6))
  xData.forEach((_, i) => {
    if (i % labelStep !== 0 && i !== n - 1) return
    const x = pad.left + step * i
    const raw = String(xData[i] || '')
    const label = raw.length > 10 ? raw.slice(5) : raw
    ctx.fillText(label, x, pad.top + plotH + 8)
  })
}

const draw = (canvas, w, h, option) => {
  const dpr = getDpr()
  canvas.width = w * dpr
  canvas.height = h * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, w, h)

  const type = option.series?.[0]?.type || ''
  if (type === 'radar') {
    drawRadar(ctx, w, h, option)
  } else {
    drawLine(ctx, w, h, option)
  }
}

let canvasNode = null

const init = () => {
  const query = uni.createSelectorQuery().in(instance && instance.proxy ? instance.proxy : null)
  query
    .select('#' + canvasId)
    .fields({ node: true, size: true })
    .exec((res) => {
      if (!res || !res[0] || !res[0].node) {
        setTimeout(init, 120)
        return
      }
      canvasNode = res[0].node
      draw(canvasNode, res[0].width, res[0].height, props.option)
    })
}

onMounted(() => {
  computeWidth()
  setTimeout(init, 60)
})

watch(
  () => props.option,
  (val) => {
    if (val && canvasNode) {
      draw(canvasNode, widthPx.value, props.height, val)
    }
  },
  { deep: true }
)
</script>

<style scoped>
.echart-canvas {
  display: block;
}
</style>