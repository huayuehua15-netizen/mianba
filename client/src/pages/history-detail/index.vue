<template>
  <view class="page">
    <view v-if="detail" class="header-card">
      <text class="position">{{ detail.position_name }}</text>
      <text class="meta">{{ detail.interview_type }} · {{ detail.completed_rounds }}轮 · {{ detail.duration_seconds }}秒</text>
    </view>
    <view class="round-card" v-for="round in rounds" :key="round.round_number">
      <view class="round-header">
        <text class="round-num">第{{ round.round_number }}轮</text>
        <text class="round-type">{{ round.question_type }}</text>
      </view>
      <view class="question">{{ round.question }}</view>
      <view class="answer" v-if="round.user_answer">{{ round.user_answer }}</view>
      <view class="feedback" v-if="round.ai_feedback">{{ round.ai_feedback }}</view>
      <view class="follow-up" v-for="(fu, idx) in round.follow_ups" :key="idx">
        <text class="fu-q">追问{{ idx + 1 }}：{{ fu.question }}</text>
        <text class="fu-a" v-if="fu.user_answer">{{ fu.user_answer }}</text>
      </view>
    </view>
    <view v-if="!detail" class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { getInterviewDetail } from '@/api/interview'

const detail = ref(null)
const rounds = ref([])
const interviewId = ref('')

const loadData = async () => {
  try {
    const res = await getInterviewDetail(interviewId.value)
    detail.value = res
    rounds.value = res.rounds || []
  } catch (e) { console.error(e) }
}

onLoad((options) => { interviewId.value = options.id; loadData() })
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; }
.header-card { background: #fff; border-radius: 16rpx; padding: 24rpx; margin-bottom: 16rpx; }
.position { font-size: 32rpx; font-weight: 600; display: block; margin-bottom: 8rpx; }
.meta { font-size: 24rpx; color: #999; }
.round-card { background: #fff; border-radius: 16rpx; padding: 24rpx; margin-bottom: 16rpx; }
.round-header { display: flex; justify-content: space-between; margin-bottom: 12rpx; }
.round-num { font-size: 28rpx; font-weight: 600; color: #5B8FF9; }
.round-type { font-size: 22rpx; color: #999; }
.question { font-size: 28rpx; color: #1a1a1a; margin-bottom: 12rpx; }
.answer { font-size: 26rpx; color: #666; background: #f5f6fa; padding: 16rpx; border-radius: 8rpx; margin-bottom: 12rpx; }
.feedback { font-size: 24rpx; color: #4caf50; }
.follow-up { margin-top: 12rpx; padding-left: 16rpx; border-left: 4rpx solid #5B8FF9; }
.fu-q { font-size: 26rpx; color: #5B8FF9; display: block; }
.fu-a { font-size: 24rpx; color: #666; display: block; margin-top: 6rpx; }
.loading { text-align: center; padding: 100rpx; color: #999; }
</style>
