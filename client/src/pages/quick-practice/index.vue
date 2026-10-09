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

    <!-- 题目卡：深色材质。题目是本页唯一的主角，黑卡承载，
         和统计页/个人页的深色锚点同一语言 -->
    <view class="question-card" v-if="question">
      <view class="q-head">
        <text class="q-label">{{ questionType || '面试题' }}</text>
        <view class="q-refresh" hover-class="hover-press" @click="loadQuestion">
          <text class="q-refresh-text">{{ questionLoading ? '换题中…' : '换一题' }}</text>
          <image
            v-if="!questionLoading"
            class="q-refresh-icon"
            :src="ICONS['rotate-ccw-white']"
            mode="aspectFit"
          />
        </view>
      </view>
      <text class="q-content">{{ question }}</text>
    </view>
    <view v-else-if="questionLoading" class="loading">正在出题…</view>

    <!-- 作答区 -->
    <view class="answer-area">
      <view class="answer-head">
        <text class="answer-label">你的回答</text>
        <text class="char-count">{{ answer.length }} / 2000</text>
      </view>
      <textarea
        v-model="answer"
        class="answer-input"
        placeholder="输入你的回答，或点击下方按钮语音作答…"
        placeholder-style="color: #C8C8C8"
        :maxlength="2000"
        auto-height
      />
      <view class="answer-tools" v-if="voiceAvailable">
        <!-- 识别结果直接追加进上面的作答框（本页作答框常驻，不需要额外预览层） -->
        <voice-button @result="onVoiceResult" @error="onVoiceError" />
      </view>
    </view>

    <view
      v-if="!result"
      class="submit-btn"
      :class="{ disabled: !answer.trim() || loading }"
      :hover-class="(!answer.trim() || loading) ? 'none' : 'hover-press'"
      @click="submit"
    >{{ loading ? '点评中…' : '获取 AI 点评' }}</view>

    <!-- 点评结果 -->
    <view class="result-card anim-in" v-if="result">
      <view class="result-score">
        <text class="score-num">{{ result.score }}</text>
        <text class="score-label">分</text>
      </view>
      <text class="result-comment">{{ result.comment }}</text>

      <view class="result-section" v-if="result.strengths?.length">
        <view class="section-head">
          <text class="section-index">01</text>
          <text class="section-title">优点</text>
          <view class="section-line"></view>
        </view>
        <view class="section-list">
          <view class="section-item" v-for="(s, i) in result.strengths" :key="i">
            <text class="section-bar"></text>
            <text class="section-item-text">{{ s }}</text>
          </view>
        </view>
      </view>
      <view class="result-section" v-if="result.suggestions?.length">
        <view class="section-head">
          <text class="section-index">02</text>
          <text class="section-title">建议</text>
          <view class="section-line"></view>
        </view>
        <view class="section-list">
          <view class="section-item" v-for="(s, i) in result.suggestions" :key="i">
            <text class="section-bar"></text>
            <text class="section-item-text">{{ s }}</text>
          </view>
        </view>
      </view>

      <view class="result-actions">
        <text class="action-link" hover-class="hover-press" @click="retrySame">重新点评</text>
        <!-- v28：尾部文字箭头 → 换成 chevron 图标（与全站同源，尺寸按墨迹等高标定） -->
        <view class="action-link primary" hover-class="hover-press" @click="nextQuestion">
          <text class="action-link-text">继续下一题</text>
          <image class="action-link-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
        </view>
        <view class="action-link" hover-class="hover-press" @click="goFullInterview">
          <text class="action-link-text">完整面试</text>
          <image class="action-link-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
        </view>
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

// 语音识别结果：追加进作答框（本页作答框常驻，识别完直接可改可发）
const onVoiceResult = (res) => {
  const text = (res && res.text) || ''
  if (!text.trim()) return
  answer.value = answer.value ? `${answer.value} ${text}` : text
}

const submit = async () => {
  /* 必须同时校验 question（P2 修复，2026-10-08）：
     loadQuestion 失败时只弹 toast、question 保持空串（见上方 catch），
     而旧守卫只看 answer —— 用户可以在「暂无可用题目」之后照样写答案并点「获取 AI 点评」，
     发一个 question: '' 的请求出去，换回一段无意义的点评（或服务端 400）。
     题目是点评的前提，没题目就不该让请求发出去。 */
  if (!question.value.trim()) {
    uni.showToast({ title: '暂无题目，请先获取题目', icon: 'none' })
    return
  }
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

/* 题目卡：深色材质——题目是本页主角，整页唯一的深色块 */
.question-card {
  position: relative;
  overflow: hidden;
  padding: 36rpx 40rpx 34rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-xl;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 16rpx 40rpx rgba(26, 26, 26, 0.26);
}
.q-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24rpx;
}
/* 题型标签：深卡上的半透明白底 */
.q-label {
  font-size: 22rpx;
  color: #FFFFFF;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.16);
  padding: 6rpx 18rpx;
  border-radius: $radius-pill;
}
.q-refresh {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  padding: 8rpx 18rpx;
  border-radius: $radius-pill;
}
.q-refresh-text {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.75);
  font-weight: 500;
}
.q-refresh-icon {
  width: 24rpx;
  height: 24rpx;
  flex-shrink: 0;
}
.q-refresh:active { background: rgba(255, 255, 255, 0.10); transform: scale(0.975); }
.q-content {
  font-size: 38rpx;
  font-weight: 800;
  color: #FFFFFF;
  line-height: 1.62;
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
.answer-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 16rpx;
}
.answer-label {
  font-size: 22rpx;
  font-weight: 700;
  color: #1A1A1A;
  letter-spacing: 1rpx;
}
.char-count {
  font-size: 22rpx;
  color: #888888;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  font-family: $font-mono;
}
.answer-input {
  width: 100%;
  min-height: 180rpx;
  font-size: 30rpx;
  color: #1A1A1A;
  line-height: 1.7;
}
.answer-tools {
  margin-top: 20rpx;
}

/* 提交按钮 */
.submit-btn {
  position: fixed;
  left: 48rpx;
  right: 48rpx;
  bottom: calc(32rpx + env(safe-area-inset-bottom));
  /* 高度对齐基座按钮刻度（96→104） */
  height: 104rpx;
  border-radius: $radius-btn;
  /* 黑材质与首页主按钮统一（渐变受光面+内亮边+落影），不再是裸黑平面 */
  background-image: $ink-gradient;
  color: #FFFFFF;
  font-size: 32rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0;
  z-index: 20;
  box-shadow: $ink-edge, 0 10rpx 24rpx rgba(26, 26, 26, 0.30);
}
/* 禁用态：降透明会透出底部内容发脏，换"浅填充底+灰字"语言 */
.submit-btn.disabled {
  background-image: none;
  background: $bg-fill-strong;
  color: $text-4;
  box-shadow: none;
}

/* 结果卡 */
.result-card {
  padding: 36rpx 32rpx 32rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
/* 分数：巨号 mono 数字，本页第二视觉焦点（第一是题目卡） */
.result-score {
  display: flex;
  align-items: baseline;
  justify-content: center;
  margin-bottom: 24rpx;
}
.score-num {
  font-size: 96rpx;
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
.result-section { margin-bottom: 28rpx; }
/* 分区标题：mono 编号 + 延伸线，与设置页/帮助页/关于页同语言 */
.section-head {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-bottom: 16rpx;
}
.section-index {
  font-family: $font-mono;
  font-size: 20rpx;
  font-weight: 700;
  color: #C8C8C8;
  letter-spacing: 1rpx;
  flex-shrink: 0;
}
.section-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1A1A1A;
  letter-spacing: 1rpx;
  flex-shrink: 0;
}
.section-line {
  flex: 1;
  height: 1rpx;
  background: #EBEBEB;
}
.section-list { display: flex; flex-direction: column; gap: 14rpx; }
/* 每条左侧一条竖线：把「· 项目符号」升级为编辑式引文条 */
.section-item {
  display: flex;
  align-items: flex-start;
  padding-left: 4rpx;
}
.section-bar {
  width: 3rpx;
  height: 32rpx;
  border-radius: 2rpx;
  background: rgba(26, 26, 26, 0.14);
  flex-shrink: 0;
  margin-right: 18rpx;
  margin-top: 6rpx;
}
.section-item-text {
  flex: 1;
  font-size: 26rpx;
  color: #1A1A1A;
  line-height: 1.7;
}

.result-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 32rpx;
  padding-top: 24rpx;
  border-top: 1rpx solid #EBEBEB;
}
/* v28：带箭头的两个入口由 <text> 改为 <view>+<text>+图标，
   故字号/颜色下沉到 .action-link-text，容器负责 flex 对齐。
   箭头 13rpx 按"字符墨迹等高"标定（28rpx 字号下字符墨迹约 10rpx）。 */
.action-link {
  display: flex;
  align-items: center;
  gap: 6rpx;
}
.action-link-text {
  font-size: 28rpx;
  color: #888888;
  font-weight: 600;
}
.action-link-arrow { width: 13rpx; height: 13rpx; flex-shrink: 0; }
/* 主操作「继续下一题」近黑，引导用户进入下一轮练习循环 */
.action-link.primary .action-link-text { color: #1A1A1A; }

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
