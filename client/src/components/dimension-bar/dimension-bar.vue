<template>
  <view class="dimension-bar">
    <view class="dim-header">
      <text class="dim-name">{{ label }}</text>
      <text class="dim-score">{{ score }}/10</text>
    </view>
    <view class="dim-track">
      <view class="dim-fill" :style="{ width: percent + '%', background: color }"></view>
    </view>
    <text class="dim-comment" v-if="comment">{{ comment }}</text>
  </view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  label: { type: String, default: '' },
  score: { type: Number, default: 0 },
  comment: { type: String, default: '' },
  color: { type: String, default: '#5B8FF9' }
})

const percent = computed(() => Math.max(0, Math.min(100, (props.score / 10) * 100)))
</script>

<style lang="scss" scoped>
.dimension-bar { margin-bottom: 24rpx; }
.dim-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8rpx; }
.dim-name { font-size: 26rpx; color: #333; font-weight: 500; }
.dim-score { font-size: 24rpx; color: #5B8FF9; font-weight: 600; }
.dim-track { height: 16rpx; background: #f0f0f0; border-radius: 8rpx; overflow: hidden; }
.dim-fill { height: 100%; border-radius: 8rpx; transition: width 0.6s ease; }
.dim-comment { display: block; font-size: 22rpx; color: #999; margin-top: 6rpx; line-height: 1.5; }
</style>
