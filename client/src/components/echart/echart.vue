<template>
  <canvas
    type="2d"
    :id="canvasId"
    class="echart-canvas"
    :style="{ width: widthPx + 'px', height: height + 'px' }"
  ></canvas>
</template>

<script setup>
import { ref, onMounted, onUnmounted, nextTick, watch, getCurrentInstance } from 'vue'
// 模块化引入，控制小程序包体体积（仅雷达/折线 + Canvas 渲染器）
import * as echarts from 'echarts/core'
import { RadarChart, LineChart } from 'echarts/charts'
import {
  TooltipComponent,
  GridComponent,
  RadarComponent,
  LegendComponent
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([
  RadarChart,
  LineChart,
  TooltipComponent,
  GridComponent,
  RadarComponent,
  LegendComponent,
  CanvasRenderer
])

const props = defineProps({
  // ECharts option 配置对象
  option: { type: Object, required: true },
  // 画布高度（px）
  height: { type: Number, default: 240 },
  // 是否自动占满父容器宽度（扣除边距）
  autoWidth: { type: Boolean, default: true }
})

let chart = null
// 每个实例独立 canvasId，避免同页多图冲突
const canvasId = 'ec-' + Math.random().toString(36).slice(2, 8)
const widthPx = ref(300)
const instance = getCurrentInstance()

const computeWidth = () => {
  try {
    const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
    // 父卡片左右内边距(28rpx*2) + 页面内边距(24rpx*2) 约 104rpx → px 粗扣 56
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

// 微信小程序：通过 selectorQuery 获取 canvas 2d 节点后初始化
const initMp = () => {
  const proxy = instance && instance.proxy ? instance.proxy : undefined
  const query = proxy ? uni.createSelectorQuery().in(proxy) : uni.createSelectorQuery()
  query
    .select('#' + canvasId)
    .fields({ node: true, size: true })
    .exec((res) => {
      if (!res || !res[0] || !res[0].node) {
        // 节点尚未渲染，稍后重试一次
        setTimeout(initMp, 120)
        return
      }
      const canvas = res[0].node
      const dpr = getDpr()
      chart = echarts.init(canvas, null, {
        width: res[0].width,
        height: res[0].height,
        devicePixelRatio: dpr
      })
      chart.setOption(props.option)
    })
}

// H5：直接拿 DOM canvas 初始化
const initH5 = () => {
  nextTick(() => {
    const el = document.getElementById(canvasId)
    if (!el) {
      setTimeout(initH5, 120)
      return
    }
    chart = echarts.init(el)
    chart.setOption(props.option)
  })
}

const initChart = () => {
  // #ifdef MP-WEIXIN
  initMp()
  // #endif
  // #ifdef H5
  initH5()
  // #endif
}

onMounted(() => {
  computeWidth()
  nextTick(() => setTimeout(initChart, 60))
})

watch(
  () => props.option,
  (val) => {
    if (chart && val) {
      chart.setOption(val, true)
    } else if (!chart && val) {
      initChart()
    }
  },
  { deep: true }
)

onUnmounted(() => {
  if (chart) {
    chart.dispose()
    chart = null
  }
})
</script>

<style scoped>
.echart-canvas {
  display: block;
}
</style>
