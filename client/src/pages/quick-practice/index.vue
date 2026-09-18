<template>
  <view class="page">
    <!-- 页头 -->
    <view class="page-head">
      <view class="page-head-main">
        <text class="page-head-title">快速练习</text>
        <text class="page-head-meta" v-if="positionName">目标岗位 · {{ positionName }}</text>
        <text class="page-head-meta" v-else>单题模式 · AI 即时点评</text>
      </view>
    </view>

    <!-- 题目卡 -->
    <view class="question-card" v-if="question">
      <view class="q-head">
        <text class="q-label">{{ questionType || '面试题' }}</text>
        <view class="q-refresh" hover-class="hover-press" @click="loadQuestion">
          <text class="q-refresh-text">{{ questionLoading ? '换题中…' : '换一题' }}</text>
          <image
            v-if="!questionLoading"
            class="q-refresh-icon"
            :src="ICONS['rotate-ccw']"
            mode="aspectFit"
          />
        </view>
      </view>
      <text class="q-content">{{ question }}</text>
    </view>
    <view v-else-if="questionLoading" class="loading">正在出题…</view>

    <!-- 作答区 -->
    <view class="answer-area">
      <textarea
        v-model="answer"
        class="answer-input"
        placeholder="输入你的回答，或点击下方按钮语音作答…"
        placeholder-style="color: #C8C8C8"
        :maxlength="2000"
        auto-height
      />
      <view class="answer-tools">
        <voice-button v-if="voiceAvailable" @result="onVoiceResult" @error="onVoiceError" />
        <text class="char-count">{{ answer.length }} / 2000</text>
      </view>
    </view>

    <view
      v-if="!result"
      class="submit-btn"
      :class="{ disabled: !answer.trim() || loading }"
      hover-class="hover-press"
      @click="submit"
    >{{ loading ? '点评中…' : '获取 AI 点评' }}</view>

    <!-- 点评结果 -->
    <view class="result-card" v-if="result">
      <view class="result-score">
        <text class="score-num">{{ result.score }}</text>
        <text class="score-label">分</text>
      </view>
      <text class="result-comment">{{ result.comment }}</text>

      <view class="result-section" v-if="result.strengths?.length">
        <text class="section-title">优点</text>
        <view class="section-list">
          <text class="section-item" v-for="(s, i) in result.strengths" :key="i">· {{ s }}</text>
        </view>
      </view>
      <view class="result-section" v-if="result.suggestions?.length">
        <text class="section-title">建议</text>
        <view class="section-list">
          <text class="section-item" v-for="(s, i) in result.suggestions" :key="i">· {{ s }}</text>
        </view>
      </view>

      <view class="result-actions">
        <text class="action-link" hover-class="hover-press" @click="retrySame">重新点评</text>
        <text class="action-link" hover-class="hover-press" @click="nextQuestion">继续下一题 →</text>
        <text class="action-link" hover-class="hover-press" @click="goFullInterview">完整面试 →</text>
      </view>
    </view>

    <view class="ai-disclaimer" v-if="result">
      <text>AI 点评由大模型生成，仅供学习参考</text>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ICONS } from '@/utils/svg-icons'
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

const voiceAvailable = ref(false)
const onVoiceError = (e) => {
  uni.showToast({ title: e?.errMsg || '语音识别不可用，请使用文字输入', icon: 'none' })
}

// 语音输入已改为「原生录音 + 服务端 ASR」，不再依赖微信同声传译插件
// （该插件仅对企业主体开放，个人主体添加被拒）
const initVoice = () => {
  // #ifdef MP-WEIXIN
  voiceAvailable.value = true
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

// 同题重评：只清结果保留作答，用户改完答案再点底部按钮
const retrySame = () => { result.value = null }

const nextQuestion = async () => {
  result.value = null
  answer.value = ''
  await loadQuestion()
}

const goFullInterview = () => {
  const q = positionName.value ? `?position_name=${encodeURIComponent(positionName.value)}` : ''
  uni.navigateTo({ url: `/pages/interview-config/index${q}` })
}

onLoad((options = {}) => {
  if (options.question) question.value = decodeURIComponent(options.question)
  if (options.question_type) questionType.value = decodeURIComponent(options.question_type)
  if (options.position_name) positionName.value = decodeURIComponent(options.position_name)

  if (!question.value) loadQuestion()
})

onMounted(initVoice)
</script>

<style lang="scss" scoped>
.page {
  padding: 24rpx 48rpx calc(180rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  background: #FFFFFF;
  box-sizing: border-box;
}
.page::before { display: none; }

/* 页头 */
.page-head { margin-bottom: 32rpx; }
.page-head-title {
  font-size: 56rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1.1;
  letter-spacing: -2rpx;
  display: block;
}
.page-head-meta {
  display: block;
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #888888;
}

/* 题目卡 */
.question-card {
  padding: 32rpx;
  margin-bottom: 24rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
.q-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20rpx;
}
.q-label {
  font-size: 24rpx;
  color: #1A1A1A;
  font-weight: 600;
  background: $bg-fill;
  padding: 6rpx 16rpx;
  border-radius: $radius-pill;
}
.q-refresh {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  padding: 8rpx 16rpx;
  border-radius: $radius-pill;
}
.q-refresh-text {
  font-size: 24rpx;
  color: $ink;
  font-weight: 500;
}
.q-refresh-icon {
  width: 24rpx;
  height: 24rpx;
  flex-shrink: 0;
}
.q-refresh:active { background: $bg-fill; transform: scale(0.975); }
.q-content {
  font-size: 36rpx;
  font-weight: 700;
  color: #1A1A1A;
  line-height: 1.6;
  display: block;
  letter-spacing: -0.5rpx;
}

/* 作答区 */
.answer-area {
  padding: 28rpx;
  margin-bottom: 24rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
.answer-input {
  width: 100%;
  min-height: 200rpx;
  font-size: 30rpx;
  color: #1A1A1A;
  line-height: 1.7;
}
.answer-tools {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 20rpx;
  gap: 24rpx;
}
.char-count {
  font-size: 22rpx;
  color: #888888;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

/* 提交按钮 */
.submit-btn {
  position: fixed;
  left: 48rpx;
  right: 48rpx;
  bottom: calc(32rpx + env(safe-area-inset-bottom));
  height: 96rpx;
  border-radius: $radius-btn;
  /* 黑材质与首页主按钮统一（渐变受光面+内亮边+落影），不再是裸黑平面 */
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  color: #FFFFFF;
  font-size: 32rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0;
  z-index: 20;
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 10rpx 24rpx rgba(26, 26, 26, 0.30);
}
.submit-btn.disabled { opacity: 0.45; }

/* 结果卡 */
.result-card {
  padding: 32rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
.result-score {
  display: flex;
  align-items: baseline;
  justify-content: center;
  margin-bottom: 24rpx;
}
.score-num {
  font-size: 88rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -2rpx;
  font-variant-numeric: tabular-nums;
}
.score-label {
  font-size: 28rpx;
  color: #888888;
  margin-left: 10rpx;
  font-weight: 500;
}
.result-comment {
  font-size: 28rpx;
  color: #1A1A1A;
  line-height: 1.75;
  display: block;
  margin-bottom: 28rpx;
  padding-bottom: 24rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.result-section { margin-bottom: 24rpx; }
.section-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1A1A1A;
  display: block;
  margin-bottom: 14rpx;
}
.section-list { display: flex; flex-direction: column; gap: 10rpx; }
.section-item {
  font-size: 26rpx;
  color: #1A1A1A;
  display: block;
  line-height: 1.7;
}

.result-actions {
  display: flex;
  justify-content: space-between;
  margin-top: 32rpx;
  padding-top: 24rpx;
  border-top: 1rpx solid #EBEBEB;
}
.action-link {
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: 600;
}

.ai-disclaimer {
  margin-top: 20rpx;
  text-align: center;
  padding-bottom: 24rpx;
}
.ai-disclaimer text {
  font-size: 20rpx;
  color: #C8C8C8;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

.loading { text-align: center; padding: 120rpx 0; color: #888888; font-size: 26rpx; }
</style>
