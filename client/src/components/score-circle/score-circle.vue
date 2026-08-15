<template>
  <view class="score-circle">
    <view class="circle" :style="circleStyle">
      <view class="inner">
        <text class="score">{{ score }}</text>
        <text class="grade">{{ grade }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ score: { type: Number, default: 0 }, grade: { type: String, default: '' } })
const circleStyle = computed(() => {
  const percent = Math.min(props.score, 100) / 100
  const color = props.score >= 80 ? '#4caf50' : props.score >= 60 ? '#ff9800' : '#f44336'
  return { background: `conic-gradient(${color} ${percent * 360}deg, #eee 0deg)` }
})
</script>

<style lang="scss" scoped>
.score-circle { display: flex; justify-content: center; align-items: center; }
.circle { width: 160rpx; height: 160rpx; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
.inner { width: 120rpx; height: 120rpx; border-radius: 50%; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.score { font-size: 40rpx; font-weight: 700; color: #1a1a1a; }
.grade { font-size: 24rpx; color: #999; margin-top: 4rpx; }
</style>
