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
  // 白底 + hairline：单色体系的"容器"层次，不再用紫调叠色
  background: $bg-card;
  padding: $sp-4 $sp-3;
  margin-bottom: $sp-3;
  border-radius: $radius-lg;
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
  color: $text-1;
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
.status-dot.completed::before { background: #1A1A1A; }
.status-dot.in_progress { color: #1A1A1A; }
.status-dot.in_progress::before { background: #1A1A1A; }
.status-dot.interrupted { color: #888888; }
.status-dot.interrupted::before { background: #C8C8C8; }

.card-meta {
  display: flex;
  justify-content: space-between;
  font-size: 24rpx;
  color: $text-3;
  font-variant-numeric: tabular-nums;
}
</style>