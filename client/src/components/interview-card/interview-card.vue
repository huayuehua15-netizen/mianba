<template>
  <view class="interview-card" @click="$emit('click')">
    <view class="card-header">
      <text class="position">{{ data.position_name }}</text>
      <text class="type">{{ data.interview_type }}</text>
    </view>
    <view class="card-meta">
      <text>{{ data.completed_rounds }}/{{ data.total_rounds }}轮</text>
      <text>{{ formatTime(data.started_at) }}</text>
    </view>
    <view class="card-status" :class="data.status">{{ statusText }}</view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ data: { type: Object, required: true } })
defineEmits(['click'])
const statusText = computed(() => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[props.data.status] || props.data.status))
const formatTime = (d) => d ? new Date(d).toLocaleDateString() : ''
</script>

<style lang="scss" scoped>
.interview-card { background: #fff; border-radius: 12rpx; padding: 20rpx; margin-bottom: 12rpx; }
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8rpx; }
.position { font-size: 28rpx; font-weight: 600; color: #1a1a1a; }
.type { font-size: 20rpx; color: #5B8FF9; background: #f0f5ff; padding: 4rpx 12rpx; border-radius: 12rpx; }
.card-meta { display: flex; justify-content: space-between; font-size: 22rpx; color: #999; }
.card-status { margin-top: 8rpx; font-size: 22rpx; }
.card-status.completed { color: #4caf50; }
.card-status.in_progress { color: #ff9800; }
.card-status.interrupted { color: #999; }
</style>
