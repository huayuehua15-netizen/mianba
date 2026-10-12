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

    <!-- 未登录：给明确的登录引导，而不是让请求去打 401 报错（2026-10-12）
         此前本页**完全没有登录判断**：未登录进来直接请求出题接口 → 401 →
         落到「题目没拿到 / 可能是网络波动」的错误态。用户看到的是"报错"，
         但真实原因只是没登录 —— 文案在说谎，且没给出正确出口。
         现在按全站既有做法（stats/index.vue、index/index.vue 同款）：
         显式登录引导 + 微信一键登录按钮。 -->
    <view v-if="needLogin && !userStore.isLoggedIn" class="login-guide">
      <image class="lg-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
      <text class="lg-title">登录后即可开始练习</text>
      <text class="lg-sub">快速练习需要登录才能出题与保存点评记录</text>
      <view class="lg-btn" hover-class="hover-press" @click="onLogin">微信一键登录</view>
    </view>

    <template v-else>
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
    <!-- 出题失败态（v24 新增）：原先只有「有题目」和「出题中」两个分支，
         而 loadQuestion 失败时只弹 toast、question 保持空串、questionLoading 变 false
         —— 两个分支都不成立，题目区整块消失（连同里面唯一的「换一题」按钮一起消失）。
         用户此时写答案点提交，会被拦下提示「暂无题目，请先获取题目」，
         让他去点一个界面上不存在的按钮。这里补第三个分支给出真实出口。
         用 questionFailed 显式判定，不用「否则即失败」——后者会让首帧闪烁。 -->
    <view v-else-if="questionFailed" class="question-error">
      <text class="qe-title">题目没拿到</text>
      <text class="qe-tip">可能是网络波动，也可能这个岗位暂时没有题</text>
      <view class="qe-btn" hover-class="hover-press" @click="loadQuestion">重新出题</view>
    </view>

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
    </template>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ICONS } from '@/utils/svg-icons'
import { onLoad } from '@dcloudio/uni-app'
import VoiceButton from '@/components/voice-button/voice-button.vue'
import { quickAnswer, getPracticeQuestion } from '@/api/interview'
import { useUserStore } from '@/store/modules/user'

const userStore = useUserStore()

const question = ref('')
const questionType = ref('')
const positionName = ref('')
const answer = ref('')
const result = ref(null)
const loading = ref(false)
/* 出题中：初值 true（v24）。
   本页 onLoad 会立刻调 loadQuestion()，若初值为 false，首帧会命中「题目没拿到」的
   错误态闪一下再切到「正在出题…」——正是本轮在首页/统计页修掉的那类"假状态闪烁"。
   初值 true 让首帧直接是"出题中"，语义也正确：进页面本来就在出题。 */
const questionLoading = ref(true)
/* 出题失败标记：与 questionLoading 分开，避免"没在加载"被误读为"加载失败"。
   失败时展示错误态 + 重新出题出口。 */
const questionFailed = ref(false)
/* 出题请求 in-flight 标记（v30 P0 修复）：防重入必须用它，不能用 questionLoading。
   原因见 loadQuestion 顶部注释 —— questionLoading 初值 true 是 UI 语义，
   拿来当"是否正在请求"会把首次加载直接掐死。
   用普通变量而非 ref：它只控制流程，不参与渲染。 */
let loadInFlight = false

const voiceAvailable = ref(false)
/* 未登录引导（2026-10-12）：本页此前无登录判断，未登录进来直接请求 → 401 →
   显示"题目没拿到 / 可能是网络波动"，文案在说谎且没有正确出口。
   现在先判登录态：未登录就展示登录引导，不发任何需要鉴权的请求。 */
const needLogin = ref(false)

/* 登录：复用全站做法（stats/index.vue:260 同款）。
   登录成功后重新出题，用户无需手动返回再进。 */
const onLogin = () => {
  if (userStore.isLoggedIn) { needLogin.value = false; loadQuestion(); return }
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true)
    .then(() => {
      needLogin.value = false
      loadQuestion()
    })
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => uni.hideLoading())
}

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
  /* ⚠️ 防重入必须用**独立的 in-flight 标记**，不能用 questionLoading（v30 修复 P0）。
     原来的写法 `if (questionLoading.value) return` 与「初值 true」直接互锁：
       · questionLoading 初值是 true（为了让首帧显示"出题中"而非闪错误态，见上方注释）
       · onLoad 唯一调用点 loadQuestion() 一进来就命中 `if (questionLoading.value) return`
       · 于是 try/finally 从未执行，questionLoading 永远是 true
       · 模板三分支 question → questionLoading → questionFailed 卡在中间那个，
         永远显示「正在出题…」，而「换一题」「重新出题」两个出口分属另外两个分支，
         整块不渲染 → 用户零出路，快速练习 100% 不可用
         （三个入口 index.vue:407/478/493 都是无参跳转，question 恒为空，必现）
     现在：in-flight 用独立标记，questionLoading 只负责"界面显示什么"。 */
  if (loadInFlight) return
  loadInFlight = true
  try {
    /* ⚠️ 2026-10-12：未登录时不发请求。
       本页出题接口需要鉴权，未登录请求必然 401，然后落到 catch 显示
       "获取题目失败，请重试" —— 用户看到的是网络错误，真实原因却是没登录。
       先判登录态并展示引导，把"错误的报错"变成"正确的引导"。 */
    if (!userStore.isLoggedIn) {
      needLogin.value = true
      questionFailed.value = false
      return
    }
    needLogin.value = false
    questionLoading.value = true
    questionFailed.value = false
    const res = await getPracticeQuestion({
      position_name: positionName.value,
      question_type: questionType.value === '面试题' ? '' : questionType.value
    })
    if (res?.question) {
      question.value = res.question
      questionType.value = res.question_type || ''
    } else {
      // 服务端返回空题（题库为空且 AI 未生成）：同样进错误态，给出「重新出题」出口
      questionFailed.value = true
      uni.showToast({ title: '暂无可用题目', icon: 'none' })
    }
  } catch (e) {
    questionFailed.value = true
    uni.showToast({ title: '获取题目失败，请重试', icon: 'none' })
  } finally {
    questionLoading.value = false
    loadInFlight = false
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
    uni.showToast({ title: '题目未加载，请点上方「重新出题」', icon: 'none' })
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
    /* 答完刷新一次 stats（v24）：快速练习本身不落库（服务端 practiceController
       只调 AI、不写任何记录，见该文件注释——这是有意的轻量设计，不是缺陷），
       所以它不会改变连击/热力图。但刷新的意义在于：
         · 若本次恰好触发了勋章条件（例如此前已练够场次，本次是同一 onShow 周期的
           最后一击），勋章墙与「我的」页能立刻反映，不必等用户切页；
         · 保持与首页/统计页一致的数据新鲜度。
       失败静默：它只是加分项，任何异常都不能影响「已拿到点评」这个主结果。 */
    userStore.fetchStats().catch(() => {})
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
  /* 底部留位 = 固定提交按钮的实占位 + 呼吸位。
     .submit-btn 是 position:fixed，bottom:32rpx、高 104rpx → 实占 136rpx。
     原本留 180rpx，多出 44rpx（≈23px）死白：答题区滚到底时，
     输入框下方凭空一段空白，浮在上面的按钮却还隔着老远。
     136 + 40 呼吸 = 176rpx。 */
  padding: 24rpx 48rpx calc(176rpx + env(safe-area-inset-bottom));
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
  /* 归位基座黑材质配方（原为手写 180° 双色标，与全站 155° 三色标光向相反） */
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 16rpx 40rpx rgba(26, 26, 26, 0.26);
}
/* 出题失败态：与题目卡同高（min-height 对齐卡片量级），避免布局塌陷成一行字 */
/* ===== 未登录引导（2026-10-12）=====
 * 复用全站语言：IP 吉祥物 + 标题/说明两级文案 + 黑材质主按钮。
 * 卡片容器与 .question-error 同源（同圆角/同边距/同浅底），
 * 让"未登录"和"出题失败"在视觉上属于同一类"需要用户处理"的状态。 */
.login-guide {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 560rpx;
  padding: 60rpx 40rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-xl;
  background: $bg-muted;
  border: 1rpx solid $border-glass;
}
.lg-mascot {
  width: 140rpx;
  height: 140rpx;
  margin-bottom: 28rpx;
  animation: lgFloat 2.4s ease-in-out infinite;
}
@keyframes lgFloat {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-10rpx); }
}
.lg-title {
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: $text-1;
  letter-spacing: 0.2rpx;
}
.lg-sub {
  margin-top: 12rpx;
  font-size: 24rpx;
  line-height: 1.6;
  color: $text-3;
  text-align: center;
}
.lg-btn {
  margin-top: 40rpx;
  height: 88rpx;
  padding: 0 56rpx;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: $radius-btn;
  /* 与首页/提交按钮同源的黑材质（渐变受光面 + 内亮边 + 落影） */
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 10rpx 24rpx rgba(26, 26, 26, 0.30);
  color: #FFFFFF;
  font-size: 30rpx;
  font-weight: $weight-bold;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}

.question-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 260rpx;
  padding: 40rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-xl;
  background: $bg-muted;
  border: 1rpx solid $border-glass;
}
.qe-title { font-size: 30rpx; font-weight: $weight-bold; color: $text-1; }
.qe-tip { font-size: 24rpx; color: $text-3; margin-top: 12rpx; line-height: 1.6; text-align: center; }
.qe-btn {
  margin-top: 28rpx;
  height: 76rpx;
  padding: 0 48rpx;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: $radius-btn;
  background: $ink;
  color: #FFFFFF;
  font-size: 28rpx;
  font-weight: $weight-bold;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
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
  @include mono-index;
}
/* v29：原 30rpx/700/+1rpx 字距。同角色在首页/统计页是 32rpx/800/-0.5rpx，
   本页是唯一的例外档；中文加正字距（+1rpx）还会让标题显松散。
   归到全站多数值（uni.scss 的 @mixin sec-heading）。 */
.section-title {
  @include sec-heading;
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
  /* v29：20rpx/$text-4(#C8C8C8) 在白底上仅 1.67:1 —— 合规标识做成"几乎看不见"
     属于形式合规、实质规避。面试页与报告页的同一句声明已在 v24 改成
     24rpx/$text-3(3.54:1)，本页是当时唯一漏网的一处，对齐它们。 */
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

.loading { text-align: center; padding: 120rpx 0; color: #888888; font-size: 26rpx; }
</style>
