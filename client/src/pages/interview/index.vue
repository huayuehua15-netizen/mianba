<template>
  <view class="interview-page">
    <!-- 自定义导航栏 -->
    <view class="nav-bar">
      <view class="nav-back" @click="handleBack">‹</view>
      <view class="nav-title">{{ interviewStore.config?.position_name || '面试中' }}</view>
      <view class="nav-round">第 {{ interviewStore.currentRound }}/{{ interviewStore.config?.total_rounds }} 轮</view>
    </view>

    <!-- 进度条 -->
    <view class="progress-bar">
      <view class="progress-fill" :style="{ width: progressPercent + '%' }"></view>
    </view>

    <!-- 对话区域 -->
    <scroll-view
      scroll-y
      class="chat-area"
      :scroll-into-view="scrollToId"
      scroll-with-animation
    >
      <view
        v-for="(round, idx) in interviewStore.rounds"
        :key="idx"
        :id="'round-' + idx"
        class="round-block"
      >
        <!-- AI提问 -->
        <question-bubble
          :question="round.question"
          :question-type="round.questionType"
          :is-follow-up="round.isFollowUp"
          :follow-up-index="round.followUpIndex"
          :auto-speak="idx === interviewStore.rounds.length - 1"
        />

        <!-- 用户回答 -->
        <answer-bubble
          v-if="round.userAnswer"
          :answer="round.userAnswer"
          :duration="round.answerDuration"
        />

        <!-- 追问列表 -->
        <template v-for="(fu, fIdx) in round.followUps" :key="'fu-' + fIdx">
          <question-bubble
            :question="fu.question"
            question-type="追问"
            :is-follow-up="true"
            :follow-up-index="fIdx + 1"
          />
          <answer-bubble v-if="fu.userAnswer" :answer="fu.userAnswer" />
        </template>
      </view>

      <!-- AI思考中 -->
      <view v-if="interviewStore.isLoading" class="thinking-bubble">
        <view class="thinking-dots">
          <view class="dot"></view>
          <view class="dot"></view>
          <view class="dot"></view>
        </view>
        <text class="thinking-text">面试官思考中...</text>
      </view>

      <view id="chat-bottom"></view>
    </scroll-view>

    <!-- 输入区域 -->
    <view class="input-area">
      <!-- 计时器 -->
      <view v-if="interviewStore.config?.timer_enabled && timer > 0" class="timer">
        ⏱ {{ formatTime(timer) }}
      </view>

      <!-- 语音模式 -->
      <view v-if="interviewStore.answerMode === 'voice'" class="voice-mode">
        <voice-button @result="onVoiceResult" @error="onVoiceError" />
        <text class="switch-mode" @click="switchMode">文字</text>
      </view>

      <!-- 文字模式 -->
      <view v-else class="text-mode">
        <input
          v-model="inputText"
          class="text-input"
          placeholder="输入你的回答..."
          confirm-type="send"
          @confirm="sendAnswer"
        />
        <view class="send-btn" :class="{ active: inputText.trim() }" @click="sendAnswer">发送</view>
        <text class="switch-mode" @click="switchMode">语音</text>
      </view>

      <!-- 语音识别结果预览 -->
      <view v-if="recognizedText" class="recognized-preview">
        <text class="recognized-text">{{ recognizedText }}</text>
        <view class="recognized-actions">
          <text class="recognized-btn" @click="recognizedText = ''">重录</text>
          <text class="recognized-btn primary" @click="confirmVoiceAnswer">发送</text>
        </view>
      </view>

      <!-- 结束面试按钮 -->
      <view class="end-interview" @click="handleEndInterview">结束面试</view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import { useInterviewStore } from '@/store/modules/interview'
import QuestionBubble from '@/components/question-bubble/question-bubble.vue'
import AnswerBubble from '@/components/answer-bubble/answer-bubble.vue'
import VoiceButton from '@/components/voice-button/voice-button.vue'

const interviewStore = useInterviewStore()

const inputText = ref('')
const recognizedText = ref('')
const timer = ref(0)
let timerInterval = null

const scrollToId = computed(() => 'chat-bottom')
const progressPercent = computed(() => {
  const total = interviewStore.config?.total_rounds || 8
  return Math.min((interviewStore.currentRound / total) * 100, 100)
})

// 语音按钮回调
const onVoiceResult = (res) => {
  recognizedText.value = res.text || ''
}
const onVoiceError = () => {
  uni.showToast({ title: '语音识别不可用，请使用文字输入', icon: 'none' })
}

const confirmVoiceAnswer = () => {
  if (recognizedText.value.trim()) {
    submitAnswer(recognizedText.value)
    recognizedText.value = ''
  }
}

const sendAnswer = () => {
  if (inputText.value.trim()) {
    submitAnswer(inputText.value)
    inputText.value = ''
  }
}

const submitAnswer = async (answer) => {
  if (!answer || !answer.trim()) return
  try {
    const duration = timer.value
    resetTimer()
    await interviewStore.submitAnswer(answer, duration)
    inputText.value = ''
    recognizedText.value = ''
    // AI 给出结束语，面试结束，跳转报告页（后端已异步生成报告）
    if (interviewStore.interviewEnded) {
      const id = interviewStore.currentInterview?.interview_id
      interviewStore.resetInterview()
      uni.redirectTo({ url: `/pages/report/index?id=${id}` })
    }
  } catch (e) {
    uni.showToast({ title: e.message || '网络错误，请重试', icon: 'none' })
  }
}

const switchMode = () => {
  interviewStore.answerMode = interviewStore.answerMode === 'voice' ? 'text' : 'voice'
}

// 计时器
const startTimer = () => {
  timer.value = 0
  timerInterval = setInterval(() => timer.value++, 1000)
}
const stopTimer = () => { if (timerInterval) clearInterval(timerInterval) }
const resetTimer = () => { stopTimer(); timer.value = 0 }
const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

const handleBack = () => {
  uni.showModal({
    title: '确认退出',
    content: '面试进度将自动保存，下次可继续',
    success: (res) => { if (res.confirm) uni.navigateBack() }
  })
}

const handleEndInterview = () => {
  uni.showModal({
    title: '结束面试',
    content: '确定要结束当前面试并生成报告吗？',
    success: async (res) => {
      if (res.confirm) {
        try {
          uni.showLoading({ title: '生成报告中...' })
          const result = await interviewStore.finishInterview()
          uni.hideLoading()
          interviewStore.resetInterview()
          uni.redirectTo({ url: `/pages/report/index?id=${result.interview_id}` })
        } catch (e) {
          uni.hideLoading()
          console.error('结束面试失败', e)
        }
      }
    }
  })
}

// 保存进度
const saveProgress = () => {
  if (interviewStore.currentInterview) {
    uni.setStorageSync('interview_progress', {
      interview: interviewStore.currentInterview,
      rounds: interviewStore.rounds,
      currentRound: interviewStore.currentRound,
      config: interviewStore.config
    })
  }
}

onMounted(() => {
  // 检查是否有恢复的进度
  const saved = uni.getStorageSync('interview_progress')
  if (saved && !interviewStore.currentInterview) {
    interviewStore.currentInterview = saved.interview
    interviewStore.rounds = saved.rounds
    interviewStore.currentRound = saved.currentRound
    interviewStore.config = saved.config
  }
  // 屏幕常亮
  uni.setKeepScreenOn({ keepScreenOn: true })
})

onShow(() => { /* 恢复面试状态 */ })
onHide(saveProgress)
onUnmounted(() => {
  saveProgress()
  stopTimer()
  uni.setKeepScreenOn({ keepScreenOn: false })
})
</script>

<style lang="scss" scoped>
.interview-page { display: flex; flex-direction: column; height: 100vh; background: #f5f6fa; }
.nav-bar { display: flex; align-items: center; justify-content: space-between; padding: 60rpx 24rpx 20rpx; background: #fff; }
.nav-back { font-size: 48rpx; color: #333; width: 60rpx; }
.nav-title { font-size: 30rpx; font-weight: 600; }
.nav-round { font-size: 24rpx; color: #999; }
.progress-bar { height: 6rpx; background: #eee; }
.progress-fill { height: 100%; background: linear-gradient(90deg, #5B8FF9, #7B61FF); transition: width 0.3s; }
.chat-area { flex: 1; padding: 24rpx; overflow: hidden; }
.round-block { margin-bottom: 24rpx; }
.thinking-bubble { display: flex; align-items: center; background: #fff; border-radius: 16rpx; padding: 20rpx 24rpx; align-self: flex-start; max-width: 70%; margin-bottom: 24rpx; }
.thinking-dots { display: flex; gap: 8rpx; margin-right: 16rpx; }
.dot { width: 12rpx; height: 12rpx; border-radius: 50%; background: #5B8FF9; animation: bounce 1.4s infinite ease-in-out both; }
.dot:nth-child(1) { animation-delay: -0.32s; }
.dot:nth-child(2) { animation-delay: -0.16s; }
@keyframes bounce { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1); } }
.thinking-text { font-size: 26rpx; color: #999; }
.input-area { background: #fff; padding: 20rpx 24rpx 40rpx; border-top: 1rpx solid #eee; }
.timer { text-align: center; font-size: 28rpx; color: #5B8FF9; font-weight: 600; margin-bottom: 12rpx; }
.voice-mode { display: flex; align-items: center; gap: 16rpx; }
.voice-btn { flex: 1; height: 80rpx; background: #f5f6fa; border-radius: 40rpx; display: flex; align-items: center; justify-content: center; gap: 10rpx; }
.voice-btn.recording { background: #ffebee; }
.voice-icon { font-size: 32rpx; }
.voice-text { font-size: 28rpx; color: #666; }
.switch-mode { font-size: 26rpx; color: #5B8FF9; padding: 0 16rpx; }
.text-mode { display: flex; align-items: center; gap: 12rpx; }
.text-input { flex: 1; height: 72rpx; background: #f5f6fa; border-radius: 36rpx; padding: 0 24rpx; font-size: 28rpx; }
.send-btn { padding: 16rpx 28rpx; background: #ddd; border-radius: 32rpx; font-size: 26rpx; color: #fff; }
.send-btn.active { background: #5B8FF9; }
.recognized-preview { background: #f0f5ff; border-radius: 12rpx; padding: 16rpx; margin-top: 12rpx; }
.recognized-text { font-size: 26rpx; color: #333; display: block; margin-bottom: 12rpx; }
.recognized-actions { display: flex; justify-content: flex-end; gap: 24rpx; }
.recognized-btn { font-size: 26rpx; color: #999; }
.recognized-btn.primary { color: #5B8FF9; font-weight: 600; }
.end-interview { text-align: center; font-size: 24rpx; color: #999; margin-top: 16rpx; padding: 12rpx; }
</style>
