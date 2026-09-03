<template>
  <view class="page">
    <template v-if="detail">
      <view class="header-card glass-panel">
        <text class="position">{{ detail.position_name }}</text>
        <text class="meta">
          {{ detail.interview_type }} · 完成 {{ detail.completed_rounds }} 轮 · 用时 {{ formatDuration(detail.duration_seconds) }}
        </text>
        <!-- 进行中的面试可以直接回到会话，避免用户只能看不能继续 -->
        <view v-if="detail.status === 'in_progress'" class="resume-btn" hover-class="hover-press" @click="goResume">
          继续这场面试
        </view>
      </view>

      <view class="round-card glass-panel" v-for="round in rounds" :key="round.round_number">
        <view class="round-header">
          <text class="round-num">第 {{ round.round_number }} 轮</text>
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

      <!-- 已完成但没有轮次数据（如被清理过）时给个说明，别让用户对着空白发呆 -->
      <view v-if="rounds.length === 0" class="empty-tip">这场面试暂无轮次记录</view>
    </template>

    <!-- 失败态必须有出口：原实现加载失败后永远停在「加载中...」 -->
    <view v-else-if="loadError" class="state-block">
      <text class="state-title">加载失败</text>
      <text class="state-tip">请检查网络后重试</text>
      <view class="retry-btn" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>
    <view v-else class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { getInterviewDetail } from '@/api/interview'
import { formatDuration } from '@/utils/format'

const detail = ref(null)
const rounds = ref([])
const interviewId = ref('')
const loadError = ref(false)

const loadData = async () => {
  if (!interviewId.value) { loadError.value = true; return }
  loadError.value = false
  try {
    const res = await getInterviewDetail(interviewId.value)
    detail.value = res || null
    rounds.value = res?.rounds || []
    if (!res) loadError.value = true
  } catch (e) {
    detail.value = null
    loadError.value = true
  }
}

const goResume = () => {
  // 必须带上本场 id：本地进度丢失（换设备/清缓存）时，
  // 面试页仍可按 id 从服务端 Redis/DB 重建会话，而不是落在空白会话页
  uni.navigateTo({ url: `/pages/interview/index?id=${interviewId.value}` })
}

onLoad((options = {}) => {
  interviewId.value = options.id || ''
  loadData()
})
</script>

<style lang="scss" scoped>
/* 本页使用微信原生导航栏，不再叠加 status-bar 高度 */
.page {
  padding: 24rpx 32rpx calc(48rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  box-sizing: border-box;
}

.header-card { padding: 32rpx; margin-bottom: 20rpx; }
.position { font-size: 36rpx; font-weight: $weight-bold; color: $ink; display: block; margin-bottom: 12rpx; }
.meta { font-size: 24rpx; color: $text-3; }
.resume-btn {
  margin-top: 20rpx;
  padding: 20rpx 0;
  text-align: center;
  border-radius: $radius-lg;
  background: $accent;
  color: #fff;
  font-size: 28rpx;
  font-weight: $weight-semibold;
  box-shadow: $shadow-pop;
}

.round-card { padding: 28rpx; margin-bottom: 20rpx; }
.round-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16rpx; }
.round-num { font-size: 26rpx; font-weight: $weight-bold; color: $accent; }
.round-type { font-size: 22rpx; color: $text-3; background: rgba(0,0,0,0.04); padding: 4rpx 14rpx; border-radius: $radius-sm; }
.question { font-size: 30rpx; color: $ink; line-height: 1.7; margin-bottom: 16rpx; }
.answer {
  font-size: 27rpx;
  color: $text-2;
  background: $accent-soft;
  padding: 20rpx 24rpx;
  border-radius: $radius-sm;
  margin-bottom: 16rpx;
  line-height: 1.7;
  word-break: break-word;
}
.feedback { font-size: 25rpx; color: #3F9466; line-height: 1.7; }
.follow-up {
  margin-top: 16rpx;
  padding: 16rpx 20rpx;
  background: rgba(200, 182, 255, 0.12);
  border-radius: $radius-sm;
}
.fu-q { font-size: 26rpx; color: $accent; display: block; line-height: 1.6; }
.fu-a { font-size: 25rpx; color: $text-2; display: block; margin-top: 8rpx; line-height: 1.6; word-break: break-word; }

.empty-tip { text-align: center; padding: 80rpx 0; font-size: 26rpx; color: $text-3; }
.state-block { display: flex; flex-direction: column; align-items: center; padding: 160rpx 0; }
.state-title { font-size: 30rpx; color: $ink; font-weight: $weight-semibold; }
.state-tip { font-size: 24rpx; color: $text-3; margin-top: 10rpx; }
.retry-btn {
  margin-top: 32rpx;
  padding: 18rpx 48rpx;
  border-radius: $radius-pill;
  background: $accent;
  color: #fff;
  font-size: 28rpx;
}
.loading { text-align: center; padding: 160rpx 0; color: $text-3; font-size: 26rpx; }
.hover-press { opacity: 0.7; }
</style>
