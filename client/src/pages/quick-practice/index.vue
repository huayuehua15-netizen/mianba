<template>
  <view class="page">
    <!-- 题目卡 -->
    <view class="question-card glass-panel" v-if="question">
      <view class="q-head">
        <text class="q-label">{{ questionType || '面试题' }}</text>
        <text class="q-refresh" hover-class="hover-press" @click="loadQuestion">
          {{ questionLoading ? '换题中...' : '换一题' }}
        </text>
      </view>
      <text class="q-content">{{ question }}</text>
      <text class="q-position" v-if="positionName">目标岗位：{{ positionName }}</text>
    </view>
    <view v-else-if="questionLoading" class="loading">正在出题...</view>

    <!-- 作答区 -->
    <view class="answer-area glass-panel">
      <textarea
        v-model="answer"
        class="answer-input"
        placeholder="输入你的回答，或点击下方按钮语音作答..."
        placeholder-style="color: #B8B4CA"
        :maxlength="2000"
        auto-height
      />
      <view class="answer-tools">
        <voice-button v-if="voiceAvailable" @result="onVoiceResult" @error="onVoiceError" />
        <text class="char-count">{{ answer.length }}/2000</text>
      </view>
    </view>

    <view
      class="submit-btn"
      :class="{ disabled: !answer.trim() || loading }"
      hover-class="hover-press"
      @click="submit"
    >{{ loading ? '点评中...' : '获取 AI 点评' }}</view>

    <!-- 点评结果 -->
    <view class="result-card glass-panel" v-if="result">
      <view class="result-score">
        <text class="score-num">{{ result.score }}</text>
        <text class="score-label">分</text>
      </view>
      <text class="result-comment">{{ result.comment }}</text>
      <view class="result-section" v-if="result.strengths?.length">
        <text class="section-title">优点</text>
        <text class="section-item" v-for="(s, i) in result.strengths" :key="i">· {{ s }}</text>
      </view>
      <view class="result-section" v-if="result.suggestions?.length">
        <text class="section-title">建议</text>
        <text class="section-item" v-for="(s, i) in result.suggestions" :key="i">· {{ s }}</text>
      </view>
      <view class="result-actions">
        <text class="action-link" @click="nextQuestion">继续下一题</text>
        <text class="action-link" @click="goFullInterview">开始完整模拟面试</text>
      </view>
    </view>

    <!-- AI 免责声明 -->
    <view class="ai-disclaimer" v-if="result">
      <text>AI 点评由大模型生成，仅供学习参考</text>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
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

// 语音可用性：仅在微信端且同声传译插件确实能加载时才显示语音按钮。
// 旧实现无条件显示，用户在未开通插件的环境点下去必然失败，体验很差。
const voiceAvailable = ref(false)
const onVoiceError = () => {
  voiceAvailable.value = false
  uni.showToast({ title: '语音识别不可用，请使用文字输入', icon: 'none' })
}

const initVoice = () => {
  // #ifdef MP-WEIXIN
  try {
    const plugin = requirePlugin('WechatSI')
    voiceAvailable.value = !!plugin
  } catch (e) {
    voiceAvailable.value = false
  }
  // #endif
}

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
    } else {
      uni.showToast({ title: '暂无可用题目', icon: 'none' })
    }
  } catch (e) {
    uni.showToast({ title: '获取题目失败，请重试', icon: 'none' })
  } finally {
    questionLoading.value = false
  }
}

// voice-button 派发的是 emit('result', { text }) —— 参数是对象不是字符串。
// 旧实现把它当字符串拼接，界面上会直接显示 [object Object]。
const onVoiceResult = (res) => {
  const text = typeof res === 'string' ? res : (res?.text || '')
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

// 支持从微信 AI Skill / 其他页面带参进入
onLoad((options = {}) => {
  if (options.question) question.value = decodeURIComponent(options.question)
  if (options.question_type) questionType.value = decodeURIComponent(options.question_type)
  if (options.position_name) positionName.value = decodeURIComponent(options.position_name)

  if (!question.value) loadQuestion()
})

onMounted(initVoice)
</script>

<style lang="scss" scoped>
/* 本页使用微信原生导航栏，不再叠加 status-bar 高度 */
.page {
  padding: 24rpx 32rpx calc(180rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  box-sizing: border-box;
}

.question-card { padding: 32rpx; margin-bottom: 24rpx; }
.q-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16rpx; }
.q-label { font-size: 24rpx; color: $accent; font-weight: $weight-semibold; }
.q-refresh {
  font-size: 24rpx;
  color: $text-3;
  padding: 8rpx 20rpx;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
}
.q-content { font-size: 32rpx; color: $ink; line-height: 1.75; display: block; }
.q-position { display: block; margin-top: 16rpx; font-size: 22rpx; color: $text-3; }

.answer-area { padding: 28rpx; margin-bottom: 24rpx; }
.answer-input { width: 100%; min-height: 200rpx; font-size: 29rpx; color: $ink; line-height: 1.7; }
.answer-tools { display: flex; justify-content: space-between; align-items: center; margin-top: 16rpx; gap: 24rpx; }
.char-count { font-size: 22rpx; color: $text-4; flex-shrink: 0; }

.submit-btn {
  position: fixed;
  left: 32rpx;
  right: 32rpx;
  bottom: calc(32rpx + env(safe-area-inset-bottom));
  height: 92rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: $radius-pill;
  font-size: 30rpx;
  font-weight: $weight-semibold;
  color: #fff;
  background: $accent;
  box-shadow: $shadow-pop;
  z-index: 20;
}
.submit-btn.disabled { opacity: 0.45; box-shadow: none; }

.result-card { padding: 32rpx; }
.result-score { display: flex; align-items: baseline; justify-content: center; margin-bottom: 20rpx; }
.score-num { font-size: 72rpx; font-weight: $weight-black; color: $accent; font-family: $font-serif; line-height: 1; }
.score-label { font-size: 26rpx; color: $text-3; margin-left: 8rpx; }
.result-comment { font-size: 27rpx; color: $text-2; line-height: 1.75; display: block; margin-bottom: 24rpx; }
.result-section { margin-bottom: 20rpx; }
.section-title { font-size: 26rpx; font-weight: $weight-bold; color: $ink; display: block; margin-bottom: 10rpx; }
.section-item { font-size: 25rpx; color: $text-2; display: block; line-height: 1.8; }
.result-actions {
  display: flex;
  justify-content: space-between;
  margin-top: 28rpx;
  padding-top: 24rpx;
  border-top: 1rpx solid $border-glass;
}
.action-link { font-size: 27rpx; color: $accent; font-weight: $weight-medium; }

/* AI 免责声明：灰字置底 */
.ai-disclaimer {
  margin-top: 20rpx;
  text-align: center;
  padding-bottom: 24rpx;
}
.ai-disclaimer text {
  font-size: 20rpx;
  color: #B8B4CA;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

.loading { text-align: center; padding: 120rpx 0; color: $text-3; font-size: 26rpx; }
.hover-press { opacity: 0.7; }
</style>
