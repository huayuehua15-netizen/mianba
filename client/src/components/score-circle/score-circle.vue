<template>
  <view class="score-circle">
    <!-- 进度环：用内联 SVG（stroke-dasharray 描边偏移）绘制。
         原实现用 CSS conic-gradient 画环——安卓微信的 X5/低版本 WebView 内核不支持该属性，
         在大量安卓机上整圈进度会直接消失，只剩一个空底环。
         SVG 1.1 的 stroke-dasharray / stroke-dashoffset 在所有 WebView 上都可用。 -->
    <image class="ring-img" :src="ringSvg" mode="aspectFit" />
    <view class="inner">
      <text class="score">{{ safeScore }}</text>
      <text class="grade" :style="{ color: gradeColor }">{{ grade }} 级</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  score: { type: Number, default: 0 },
  grade: { type: String, default: '' }
})

/* v9 等级色：白底马卡龙（及格以上浅紫，未及格浅粉） */
const gradeColor = computed(() => (props.score >= 60 ? '#C8B6FF' : '#FFB5C5'))

// 分数可能是 undefined / NaN / 超出 0-100，先夹取再渲染，避免出现 NaN 或环画满一圈
const safeScore = computed(() => {
  const n = Number(props.score)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, Math.round(n)))
})

const ringSvg = computed(() => {
  const pct = safeScore.value / 100
  const r = 42          // 半径（viewBox 100x100，留出描边宽度）
  const sw = 8          // 描边宽度
  const c = 2 * Math.PI * r
  const offset = c * (1 - pct)
  const color = gradeColor.value
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<circle cx="50" cy="50" r="${r}" fill="none" stroke="rgba(180,170,210,0.18)" stroke-width="${sw}"/>` +
    `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}"` +
    ` stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"` +
    ` transform="rotate(-90 50 50)"/>` +
    `</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
})
</script>

<style lang="scss" scoped>
.score-circle {
  position: relative;
  width: 200rpx;
  height: 200rpx;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-shrink: 0;

  .ring-img {
    position: absolute;
    left: 0;
    top: 0;
    width: 200rpx;
    height: 200rpx;
  }

  .inner {
    position: relative;
    z-index: 1;
    width: 150rpx;
    height: 150rpx;
    border-radius: 50%;
    background: #FFFFFF;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border: 1rpx solid $border-glass;
  }

  .score {
    font-family: $font-serif;
    font-size: 62rpx;
    font-weight: $weight-heavy;
    color: $ink;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    letter-spacing: -2rpx;
  }

  .grade {
    font-size: 22rpx;
    font-weight: $weight-semibold;
    margin-top: 8rpx;
    line-height: 1.2;
  }
}
</style>
