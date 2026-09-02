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
 * v9 设计：白底 + 马卡龙色（主黑 #3A3A52 描边/字，浅紫 #C8B6FF 主色，浅紫灰 rgba(200,182,255,.15) 网格）。
 */
import { ref, onMounted, watch, getCurrentInstance } from 'vue'

const INK = '#3A3A52'
const ACCENT = '#C8B6FF'
const GRID = 'rgba(200,182,255,0.18)'
const TEXT_3 = 'rgba(142,138,163,0.95)'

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
  const radius = Math.min(w, h) / 2 - 44
  const split = 5
  const angleOf = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n
  const pointAt = (i, r) => ({
    x: cx + Math.cos(angleOf(i)) * r,
    y: cy + Math.sin(angleOf(i)) * r
  })

  // 分层网格多边形（极浅灰描边）
  for (let k = split; k >= 1; k--) {
    const r = (radius * k) / split
    stroke(ctx, (c) => {
      indicator.forEach((_, i) => {
        const p = pointAt(i, r)
        i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)
      })
      c.closePath()
    }, k === split ? GRID : 'rgba(200,182,255,0.08)', 1)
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
    ctx.fillStyle = 'rgba(200,182,255,0.28)'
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

  // 维度标签
  ctx.fillStyle = INK
  ctx.font = '12px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  indicator.forEach((ind, i) => {
    const name = ind.name || ''
    const p = pointAt(i, radius + 16)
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
  ctx.fillStyle = 'rgba(200,182,255,0.18)'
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