<template>
  <view class="page">
    <view class="question-card" v-if="question">
      <view class="q-head">
        <text class="q-label">{{ questionType || '面试题' }}</text>
        <text class="q-refresh" @click="loadQuestion">{{ questionLoading ? '换题中...' : '换一题' }}</text>
      </view>
      <text class="q-content">{{ question }}</text>
      <text class="q-position" v-if="positionName">目标岗位：{{ positionName }}</text>
    </view>

    <view class="answer-area">
      <textarea
        v-model="answer"
        class="answer-input"
        placeholder="输入你的回答，或点击下方按钮语音作答..."
        :maxlength="2000"
        auto-height
      />
      <view class="answer-tools">
        <voice-button v-if="showVoice" @result="onVoiceResult" />
        <text class="char-count">{{ answer.length }}/2000</text>
      </view>
    </view>

    <view class="btn-primary submit-btn" :class="{ disabled: !answer.trim() || loading }" @click="submit">
      {{ loading ? '点评中...' : '获取AI点评' }}
    </view>

    <view class="result-card" v-if="result">
      <view class="result-score">
        <text class="score-num">{{ result.score }}</text>
        <text class="score-label">分</text>
      </view>
      <text class="result-comment">{{ result.comment }}</text>
      <view class="result-section" v-if="result.strengths?.length">
        <text class="section-title">优点</text>
        <text class="section-item" v-for="(s, i) in result.strengths" :key="i">• {{ s }}</text>
      </view>
      <view class="result-section" v-if="result.suggestions?.length">
        <text class="section-title">建议</text>
        <text class="section-item" v-for="(s, i) in result.suggestions" :key="i">• {{ s }}</text>
      </view>
      <view class="result-actions">
        <text class="action-link" @click="nextQuestion">继续下一题</text>
        <text class="action-link" @click="goFullInterview">开始完整模拟面试</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import VoiceButton from '@/components/voice-button/voice-button.vue'
import { quickAnswer, getPracticeQuestion } from '@/api/interview'

const question = ref('')
const questionType = ref('')
const positionName = ref('')
const answer = ref('')
const result = ref(null)
const loading = ref(false)
const questionLoading = ref(false)

// 语音输入仅在微信小程序端可用（依赖同声传译插件）
const showVoice = ref(true)
// #ifndef MP-WEIXIN
showVoice.value = false
// #endif

/**
 * 拉取一道练习题（优先命中岗位题库，否则由 AI 生成）
 */
const loadQuestion = async () => {
  if (questionLoading.value) return
  try {
    questionLoading.value = true
    const res = await getPracticeQuestion({
      position_name: positionName.value,
      question_type: questionType.value === '面试题' ? '' : questionType.value
    })
    if (res?.question) {
      question.value = res.question
      questionType.value = res.question_type || ''
    }
  } catch (e) {
    uni.showToast({ title: '获取题目失败，请重试', icon: 'none' })
  } finally {
    questionLoading.value = false
  }
}

const onVoiceResult = (text) => {
  if (!text) return
  answer.value = answer.value ? `${answer.value} ${text}` : text
}

const submit = async () => {
  if (!answer.value.trim() || loading.value) return
  try {
    loading.value = true
    result.value = await quickAnswer({
      question: question.value,
      answer: answer.value,
      position_name: positionName.value
    })
  } catch (e) {
    uni.showToast({ title: e?.message || '点评失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

const nextQuestion = async () => {
  result.value = null
  answer.value = ''
  await loadQuestion()
}

const goFullInterview = () => {
  const q = positionName.value ? `?position_name=${encodeURIComponent(positionName.value)}` : ''
  uni.navigateTo({ url: `/pages/interview-config/index${q}` })
}

// 支持从微信AI Skill / 其他页面带参进入
onLoad((options = {}) => {
  if (options.question) question.value = decodeURIComponent(options.question)
  if (options.question_type) questionType.value = decodeURIComponent(options.question_type)
  if (options.position_name) positionName.value = decodeURIComponent(options.position_name)
  if (options.token) uni.setStorageSync('token', options.token)

  if (!question.value) loadQuestion()
})
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; padding-bottom: 180rpx; }
.question-card { background: #fff; border-radius: 16rpx; padding: 28rpx; margin-bottom: 20rpx; }
.q-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12rpx; }
.q-label { font-size: 24rpx; color: #5B8FF9; font-weight: 600; }
.q-refresh { font-size: 24rpx; color: #999; padding: 4rpx 16rpx; border: 1rpx solid #e5e5e5; border-radius: 20rpx; }
.q-content { font-size: 32rpx; color: #1a1a1a; line-height: 1.6; }
.q-position { display: block; margin-top: 12rpx; font-size: 22rpx; color: #999; }
.answer-area { background: #fff; border-radius: 16rpx; padding: 24rpx; margin-bottom: 20rpx; }
.answer-input { width: 100%; min-height: 200rpx; font-size: 28rpx; }
.answer-tools { display: flex; justify-content: space-between; align-items: center; margin-top: 12rpx; }
.char-count { text-align: right; font-size: 22rpx; color: #ccc; }
.submit-btn { position: fixed; bottom: 40rpx; left: 24rpx; right: 24rpx; height: 88rpx; display: flex; align-items: center; justify-content: center; border-radius: 44rpx; font-size: 30rpx; color: #fff; background: linear-gradient(135deg, #5B8FF9, #7B61FF); }
.submit-btn.disabled { opacity: 0.5; }
.result-card { background: #fff; border-radius: 16rpx; padding: 28rpx; }
.result-score { display: flex; align-items: baseline; justify-content: center; margin-bottom: 16rpx; }
.score-num { font-size: 64rpx; font-weight: 700; color: #5B8FF9; }
.score-label { font-size: 28rpx; color: #999; margin-left: 8rpx; }
.result-comment { font-size: 26rpx; color: #333; line-height: 1.6; margin-bottom: 20rpx; }
.result-section { margin-bottom: 16rpx; }
.section-title { font-size: 26rpx; font-weight: 600; color: #1a1a1a; display: block; margin-bottom: 8rpx; }
.section-item { font-size: 24rpx; color: #666; display: block; line-height: 1.8; }
.result-actions { display: flex; justify-content: space-between; margin-top: 24rpx; padding-top: 20rpx; border-top: 1rpx solid #f0f0f0; }
.action-link { font-size: 26rpx; color: #5B8FF9; }
</style>
