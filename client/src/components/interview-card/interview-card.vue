<template>
  <view class="interview-card" hover-class="hover-press" @click="$emit('click')">
    <view class="card-top">
      <view class="position-wrap">
        <text class="position">{{ data.position_name }}</text>
        <text class="type-tag">{{ data.interview_type }}</text>
      </view>
      <text class="status-dot" :class="data.status">{{ statusText }}</text>
    </view>
    <view class="card-meta">
      <text class="meta-item">已完成 {{ data.completed_rounds }}/{{ data.total_rounds }} 轮</text>
      <text class="meta-item">{{ formatTime(data.started_at) }}</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ data: { type: Object, required: true } })
defineEmits(['click'])
const statusText = computed(() => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[props.data.status] || props.data.status))
const formatTime = (d) => d ? new Date(d).toLocaleDateString('zh-CN') : ''
</script>

<style lang="scss" scoped>
.interview-card {
  position: relative;
  // 极浅马卡龙玻璃感（透明度极低，避免在白底上叠成实白块；让背景色块透出来）
  background: rgba(200, 182, 255, 0.04);
  padding: 28rpx 24rpx;
  margin-bottom: 12rpx;
  border-radius: $radius-md;
  border: 1rpx solid $border-glass;
  transition: all $motion-fast $ease-smooth;
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12rpx;
  gap: 12rpx;
}

.position-wrap {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex: 1;
  min-width: 0;
}

.position {
  font-family: $font-serif;
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: $ink;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  letter-spacing: -0.5rpx;
}

.type-tag {
  flex-shrink: 0;
  font-size: 20rpx;
  font-weight: $weight-medium;
  color: $text-3;
  background: transparent;
  padding: 4rpx 0;
}

.status-dot {
  font-size: 22rpx;
  font-weight: $weight-medium;
  flex-shrink: 0;
  margin-left: 12rpx;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}

.status-dot::before {
  content: '';
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
}

.status-dot.completed { color: $text-2; }
.status-dot.completed::before { background: $accent; }
.status-dot.in_progress { color: $accent; }
.status-dot.in_progress::before { background: $accent; }
.status-dot.interrupted { color: $text-3; }
.status-dot.interrupted::before { background: $text-4; }

.card-meta {
  display: flex;
  justify-content: space-between;
  font-size: 24rpx;
  color: $text-3;
  font-variant-numeric: tabular-nums;
}
</style>