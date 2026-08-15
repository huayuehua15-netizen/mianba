<template>
  <view class="heatmap">
    <view class="heatmap-grid">
      <view
        v-for="(cell, i) in cells"
        :key="i"
        class="heat-cell"
        :style="{ background: colorFor(cell.count) }"
      ></view>
    </view>
    <view class="heatmap-legend">
      <text class="legend-text">少</text>
      <view
        v-for="n in 4"
        :key="n"
        class="legend-cell"
        :style="{ background: colors[n] }"
      ></view>
      <text class="legend-text">多</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  // 数据：{ 'YYYY-MM-DD': count }
  data: { type: Object, default: () => ({}) },
  weeks: { type: Number, default: 8 }
})

const colors = ['#ebedf0', '#c6e48b', '#7bc96f', '#239a3b', '#196127']
const pad = (n) => String(n).padStart(2, '0')
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// 生成最近 weeks*7 天的格子（从今天往前）
const cells = computed(() => {
  const list = []
  const today = new Date()
  const total = props.weeks * 7
  for (let i = total - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const key = fmt(d)
    const count = props.data[key] || 0
    list.push({ date: key, count })
  }
  return list
})

const colorFor = (count) => {
  if (!count) return colors[0]
  if (count <= 1) return colors[1]
  if (count <= 2) return colors[2]
  if (count <= 3) return colors[3]
  return colors[4]
}
</script>

<style lang="scss" scoped>
.heatmap { padding: 8rpx 0; }
.heatmap-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6rpx;
}
.heat-cell {
  width: 26rpx;
  height: 26rpx;
  border-radius: 4rpx;
}
.heatmap-legend {
  display: flex;
  align-items: center;
  gap: 6rpx;
  margin-top: 16rpx;
  justify-content: flex-end;
}
.legend-text { font-size: 20rpx; color: #999; }
.legend-cell { width: 26rpx; height: 26rpx; border-radius: 4rpx; }
</style>
