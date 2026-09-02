<template>
  <view class="heatmap">
    <view class="heatmap-body">
      <view class="weekday-col">
        <text v-for="(w, i) in weekdayLabels" :key="i" class="weekday-label">{{ w }}</text>
      </view>
      <view class="heatmap-grid">
        <view v-for="(row, r) in cells" :key="r" class="heat-row">
          <view
            v-for="(cell, c) in row"
            :key="c"
            class="heat-cell"
            :class="{ today: cell.isToday }"
            :style="{ background: colorFor(cell.isFuture ? -1 : cell.count) }"
          ></view>
        </view>
      </view>
    </view>
    <view class="heatmap-legend">
      <text class="legend-text">少</text>
      <view v-for="n in 4" :key="n" class="legend-cell" :style="{ background: colors[n] }"></view>
      <text class="legend-text">多</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  // 数据：{ 'YYYY-MM-DD': count }
  data: { type: Object, default: () => ({}) },
  weeks: { type: Number, default: 12 }
})

// v9 马卡龙色阶：5 档（无/极浅紫/浅紫/蓝/紫）
const colors = ['rgba(180,170,210,0.12)', 'rgba(200,182,255,0.25)', 'rgba(200,182,255,0.45)', 'rgba(168,216,255,0.55)', '#C8B6FF']
const weekdayLabels = ['', '一', '', '三', '', '五', '', '日']
const pad = (n) => String(n).padStart(2, '0')
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const cells = computed(() => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dow = (today.getDay() + 6) % 7
  const monday = new Date(today)
  monday.setDate(today.getDate() - dow - (props.weeks - 1) * 7)

  const grid = []
  for (let row = 0; row < 7; row++) {
    const rowCells = []
    for (let col = 0; col < props.weeks; col++) {
      const d = new Date(monday)
      d.setDate(monday.getDate() + col * 7 + row)
      const key = fmt(d)
      rowCells.push({
        date: key,
        count: props.data[key] || 0,
        isToday: key === fmt(today),
        isFuture: d.getTime() > today.getTime()
      })
    }
    grid.push(rowCells)
  }
  return grid
})

const colorFor = (count) => {
  if (count < 0) return colors[0]
  if (!count) return colors[0]
  if (count <= 1) return colors[1]
  if (count <= 2) return colors[2]
  if (count <= 3) return colors[3]
  return colors[4]
}
</script>

<style lang="scss" scoped>
.heatmap {
  padding: 8rpx 0;

  .heatmap-body {
    display: flex;
  }

  .weekday-col {
    display: flex;
    flex-direction: column;
    gap: 6rpx;
    margin-right: 8rpx;
    flex-shrink: 0;

    .weekday-label {
      width: 28rpx;
      height: 28rpx;
      line-height: 28rpx;
      font-size: 18rpx;
      color: $text-3;
      text-align: center;
    }
  }

  .heatmap-grid {
    display: flex;
    flex-direction: column;
    gap: 6rpx;
    flex: 1;
    overflow-x: auto;

    .heat-row {
      display: flex;
      gap: 6rpx;
    }
  }

  .heat-cell {
    width: 28rpx;
    height: 28rpx;
    border-radius: 6rpx;
    flex-shrink: 0;

    &.today {
      border: 3rpx solid $accent;
      box-sizing: border-box;
    }
  }

  .heatmap-legend {
    display: flex;
    align-items: center;
    gap: 8rpx;
    margin-top: 20rpx;
    justify-content: flex-end;

    .legend-text {
      font-size: 20rpx;
      color: $text-3;
    }

    .legend-cell {
      width: 28rpx;
      height: 28rpx;
      border-radius: 6rpx;
    }
  }
}
</style>