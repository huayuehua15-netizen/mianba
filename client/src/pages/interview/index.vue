<template>
  <!-- 布局：根节点 fixed 撑满视口 + flex 三段（顶栏/对话/输入托盘），
       高度全自动分配，顶栏或输入托盘高度变化时对话区自适应，互不遮挡。
       进度条宽度沿用预定义类 w1~w8；状态栏高度与胶囊避让由 JS 实测后经 :style 注入。 -->
  <view class="interview-page">
    <!-- 顶部栏：nav + progress -->
    <view class="top-bar" :style="topBarStyle">
      <view class="nav-bar" :style="navBarStyle">
        <view class="nav-side nav-left" hover-class="hover-press" @click="handleBack">
          <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
        </view>
        <view class="nav-center">
          <view class="nav-title">{{ interviewStore.config?.position_name || '面试中' }}</view>
          <view class="nav-sub">第 {{ interviewStore.currentRound }} / {{ interviewStore.config?.total_rounds || 8 }} 轮</view>
        </view>
        <view class="nav-side nav-right">
          <view
            class="nav-end-btn"
            hover-class="nav-end-btn-press"
            hover-stay-time="120"
            @click="handleEndInterview"
          >
            结束
          </view>
        </view>
      </view>
      <view class="progress-row">
        <view class="progress-bar">
          <view class="progress-fill" :class="'w' + clampRound"></view>
        </view>
        <view class="status-pill" :class="statusClass">{{ statusText }}</view>
      </view>
    </view>

    <!-- 对话区域 -->
    <scroll-view
      scroll-y
      class="chat-area"
      :scroll-into-view="scrollToId"
      scroll-with-animation
      :throttle="false"
    >
      <view v-if="interviewStore.rounds.length === 0 && !interviewStore.isLoading" class="empty-state">
        <image class="empty-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
        <text class="empty-title">准备开始</text>
        <text class="empty-tip">面霸君正在准备开场白...</text>
      </view>

      <!-- AI 免责声明：置顶常驻，回答由大模型实时生成，仅供模拟练习参考 -->
      <view class="ai-disclaimer">
        <text>AI 模拟面试 · 以上回复与评分由 AI 生成，仅供学习参考，不构成任何官方录用依据</text>
      </view>

      <view
        v-for="(round, idx) in interviewStore.rounds"
        :key="idx"
        :id="'round-' + idx"
        class="round-block"
      >
        <!-- AI提问 -->
        <view class="q-bubble">
          <view class="q-avatar">
            <image class="q-avatar-img" src="/static/ip_mianba_smile.png" mode="aspectFit" />
          </view>
          <view class="q-body">
            <view class="q-meta">
              <text class="q-name">面霸君</text>
              <text class="q-type" v-if="round.questionType && round.questionType !== '专业知识'">{{ round.questionType }}</text>
              <text class="q-follow-up" v-if="round.isFollowUp">追问 {{ round.followUpIndex }}/2</text>
            </view>
            <view class="q-content" :class="'fs-' + fontSize">
              <text>{{ round.question }}</text>
            </view>
            <view class="q-actions" v-if="showAudio">
              <view class="q-action" hover-class="hover-press" @click="playQuestion(round.question, idx)">
                <image class="q-action-icon" :src="ICONS['volume-deep']" mode="aspectFit" />
                <text class="q-action-text">{{ playingRound === idx ? '播放中' : '播报' }}</text>
              </view>
            </view>
          </view>
        </view>

        <!-- 用户回答 -->
        <view class="a-bubble" v-if="round.userAnswer">
          <view class="a-content" :class="'fs-' + fontSize">
            <text>{{ round.userAnswer }}</text>
          </view>
          <view class="a-meta" v-if="round.answerDuration">
            <text>用时 {{ round.answerDuration }}秒</text>
          </view>
        </view>

        <!-- 追问列表 -->
        <template v-for="(fu, fIdx) in round.followUps" :key="'fu-' + fIdx">
          <view class="q-bubble">
            <view class="q-avatar">
              <image class="q-avatar-img" src="/static/ip_mianba_smile.png" mode="aspectFit" />
            </view>
            <view class="q-body">
              <view class="q-meta">
                <text class="q-name">面霸君</text>
                <text class="q-follow-up">追问 {{ fIdx + 1 }}/2</text>
              </view>
              <view class="q-content" :class="'fs-' + fontSize">
                <text>{{ fu.question }}</text>
              </view>
              <view class="q-actions" v-if="showAudio">
                <view class="q-action" hover-class="hover-press" @click="playQuestion(fu.question, -1)">
                  <image class="q-action-icon" :src="ICONS['volume-deep']" mode="aspectFit" />
                  <text class="q-action-text">播报</text>
                </view>
              </view>
            </view>
          </view>
          <view class="a-bubble" v-if="fu.userAnswer">
            <view class="a-content" :class="'fs-' + fontSize">
              <text>{{ fu.userAnswer }}</text>
            </view>
          </view>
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

      <view id="chat-bottom" style="height: 1rpx;"></view>
    </scroll-view>

    <!-- 输入区域 -->
    <view class="input-area">
      <!-- 计时器（顶部居中） -->
      <view v-if="interviewStore.config?.timer_enabled && timer > 0" class="timer-chip">
        <text class="timer-dot"></text>
        <text class="timer-text">{{ formatTime(timer) }}</text>
      </view>

      <!-- 统一输入条：一个圆角胶囊内排 模式钮 + 输入/语音 + 发送键（AI 对话产品标准构图）。
           关键：input 必须用 <view> 包一层，否则微信小程序原生 input 在 flex 容器里会换行独占一行 -->
      <view class="composer" :class="{ focused: inputFocused }">
        <!-- 模式切换：文字模式显示话筒（点击转语音），语音模式显示键盘（点击转文字）；AI 处理期间禁用防误触 -->
        <view
          class="mode-btn"
          :class="{ disabled: interviewStore.isLoading }"
          hover-class="hover-press"
          @click="!interviewStore.isLoading && setMode(interviewStore.answerMode === 'text' ? 'voice' : 'text')"
        >
          <image
            class="mode-icon"
            :src="interviewStore.answerMode === 'text' ? ICONS.mic : ICONS.keyboard"
            mode="aspectFit"
          />
        </view>

        <!-- 输入/语音主体（用 view 包 input，确保作为 flex 子元素排在一行） -->
        <view v-if="interviewStore.answerMode === 'text'" class="input-wrapper">
          <input
            v-model="inputText"
            class="text-input"
            placeholder="输入你的回答..."
            placeholder-style="color: #B8B4CA"
            confirm-type="send"
            :adjust-position="true"
            @focus="inputFocused = true"
            @blur="inputFocused = false"
            @confirm="sendAnswer"
          />
        </view>
        <view v-else class="voice-area">
          <voice-button :disabled="interviewStore.isLoading" @result="onVoiceResult" @error="onVoiceError" />
        </view>

        <!-- 发送键：胶囊内整圆，无输入时浅灰底灰箭头，有输入时紫实底白箭头（激活态才提亮） -->
        <view
          v-if="interviewStore.answerMode === 'text'"
          class="send-btn"
          :class="{ active: inputText.trim() && !interviewStore.isLoading, loading: interviewStore.isLoading }"
          hover-class="hover-press"
          @click="sendAnswer"
        >
          <image class="send-icon" :src="inputText.trim() && !interviewStore.isLoading ? ICONS['arrow-up'] : ICONS['arrow-up-muted']" mode="aspectFit" />
        </view>
      </view>

      <!-- 语音识别结果预览 -->
      <view v-if="recognizedText" class="recognized-preview">
        <text class="recognized-text">{{ recognizedText }}</text>
        <view class="recognized-actions">
          <text class="recognized-btn" hover-class="hover-press" @click="recognizedText = ''">重录</text>
          <text class="recognized-btn primary" hover-class="hover-press" @click="confirmVoiceAnswer">发送</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { onShow, onHide, onLoad } from '@dcloudio/uni-app'
import { useInterviewStore } from '@/store/modules/interview'
import { getInterviewDetail } from '@/api/interview'
import { ICONS } from '@/utils/svg-icons'

const interviewStore = useInterviewStore()

const inputText = ref('')
const recognizedText = ref('')
const inputFocused = ref(false)
const timer = ref(0)
let timerInterval = null
const playingRound = ref(-1)

/* 对话字号：与设置页的「对话字号」联动。
   设置页只写 storage、本页在 onShow 时重新读取并应用，切完字号回来立即可见。 */
const fontSize = ref('medium')
const loadFontSize = () => {
  const v = uni.getStorageSync('fontSize')
  fontSize.value = (v === 'small' || v === 'large') ? v : 'medium'
}

/* 语音播报：由「设置页开关」×「语音插件可用性」共同决定。
   旧实现只看插件是否可用，设置页的开关写了 storage 却没人读 = 假开关。
   pluginOk：插件/平台能力；voiceEnabled：用户偏好（设置页实时写 storage） */
const pluginOk = ref(true)
const voiceEnabled = ref(true)
const showAudio = computed(() => pluginOk.value && voiceEnabled.value)
// #ifndef MP-WEIXIN
pluginOk.value = false
// #endif
const loadVoiceEnabled = () => {
  const v = uni.getStorageSync('voiceBroadcast')
  voiceEnabled.value = (v === '' || v === null || v === undefined) ? true : !!v
}

/* ===== 自定义导航栏几何：真实状态栏高度 + 微信胶囊避让 =====
   全局 CSS 变量 --status-bar-height 是写死的 44px 兜底值，旧版把它乘 2 导致：
   1) 「结束」按钮钻到微信胶囊按钮下面
   2) 顶栏 padding 双倍、对话区顶边算错（消息钻进顶栏底下）
   这里用 getMenuButtonBoundingClientRect 实测，异常时回退安全默认值 */
const navMetrics = ref({ statusBar: 44, capsuleGap: 96 })
const initNavMetrics = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    const statusBar = win.statusBarHeight || 44
    let capsuleGap = 96
    // #ifdef MP-WEIXIN
    try {
      const rect = uni.getMenuButtonBoundingClientRect()
      if (rect && rect.width > 0) capsuleGap = win.windowWidth - rect.left + 14
    } catch (e) { /* 部分环境无胶囊 API，保留兜底值 */ }
    // #endif
    navMetrics.value = { statusBar, capsuleGap }
  } catch (e) { /* 系统信息获取失败，保留兜底值 */ }
}
const topBarStyle = computed(() => ({ paddingTop: navMetrics.value.statusBar + 'px' }))
const navBarStyle = computed(() => ({ paddingRight: navMetrics.value.capsuleGap + 'px' }))

/* 自动滚动到底部：scroll-into-view 只在值变化时触发，
   必须「清空 → 下一帧再赋值」才能在每条新消息后重新生效（旧实现是常量，只滚一次） */
const scrollToId = ref('chat-bottom')
let scrollTimer = null
const scrollToBottom = async () => {
  scrollToId.value = ''
  await nextTick()
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => { scrollToId.value = 'chat-bottom' }, 60)
}
watch(() => interviewStore.rounds.length, scrollToBottom)
watch(() => {
  const last = interviewStore.rounds[interviewStore.rounds.length - 1]
  return last ? last.followUps.length : 0
}, scrollToBottom)
watch(() => interviewStore.isLoading, (v) => { if (v) scrollToBottom() })

/* 进度条：仍用预定义宽度类（避免 :style 动态绑定在 mp-weixin 上的编译器坑），
   但档位从 8 档扩到 20 档（每档 5%），并按「当前轮次 / 总轮次」换算。
   旧实现直接用 currentRound 当档位编号，导致选 5 轮面试时最后一题只显示 62.5%，
   选 20 轮时第 9 轮起进度条就满了。 */
const clampRound = computed(() => {
  const total = interviewStore.config?.total_rounds || 8
  const safeTotal = total > 0 ? total : 8
  const cur = Math.max(1, Math.min(interviewStore.currentRound, safeTotal))
  return Math.max(1, Math.ceil((cur / safeTotal) * 20))
})

const statusText = computed(() => {
  if (interviewStore.isLoading) return '思考中'
  if (interviewStore.interviewEnded) return '已完成'
  return '进行中'
})

const statusClass = computed(() => {
  if (interviewStore.isLoading) return 'status-thinking'
  if (interviewStore.interviewEnded) return 'status-done'
  return 'status-active'
})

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
  // 防连点：AI 处理中不允许重复提交（否则轮次状态机会错乱）
  if (interviewStore.isLoading) {
    uni.showToast({ title: '面试官正在思考，请稍候', icon: 'none' })
    return
  }
  const duration = timer.value
  resetTimer()
  try {
    await interviewStore.submitAnswer(answer, duration)
    inputText.value = ''
    recognizedText.value = ''
    // 成功后清除本地进度：面试已推进到新状态，旧进度再恢复会造成轮次错乱
    try { uni.removeStorageSync('interview_progress') } catch (e) { /* 清理异常忽略 */ }
    // 流程结束（AI 给出了结束语）→ 进入报告页
    if (interviewStore.interviewEnded) {
      const id = interviewStore.currentInterview?.interview_id
      interviewStore.resetInterview()
      uni.redirectTo({ url: `/pages/report/index?id=${id}` })
    }
  } catch (e) {
    // 失败时把输入内容还给用户，并恢复计时，避免「打了一半的字」随失败一起消失
    inputText.value = answer
    uni.showToast({ title: e.message || '网络错误，请重试', icon: 'none' })
    if (interviewStore.config?.timer_enabled) startTimer()
  }
}

const setMode = (mode) => {
  if (interviewStore.answerMode !== mode) interviewStore.answerMode = mode
}

const startTimer = () => {
  // 必须先清掉旧的 interval：本函数每道新题（含追问）都会调用一次，
  // 旧实现直接覆盖 timerInterval 变量，旧定时器再也无人引用、永远关不掉，
  // 结果是计时越走越快 + 定时器泄漏（面试全程累积十几个 interval）。
  stopTimer()
  timer.value = 0
  timerInterval = setInterval(() => { timer.value++ }, 1000)
}
const stopTimer = () => {
  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }
}
const resetTimer = () => { stopTimer(); timer.value = 0 }
const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/* 计时器接线：每道新问题（含追问）出现时重新计时。
   旧实现 startTimer 从未被调用，回答时长永远是 0 */
const questionKey = computed(() => {
  const last = interviewStore.rounds[interviewStore.rounds.length - 1]
  return interviewStore.rounds.length + '-' + (last ? last.followUps.length : 0)
})
watch(questionKey, () => {
  if (interviewStore.config?.timer_enabled) startTimer()
})

const handleBack = () => {
  uni.showModal({
    title: '确认退出',
    content: '面试进度将自动保存，下次可继续',
    success: (res) => {
      if (res.confirm) {
        saveProgress()
        // 页面栈只有本页时（如直接重进会话），navigateBack 会无处可退，改回首页
        const pages = getCurrentPages()
        if (pages.length > 1) uni.navigateBack()
        else uni.reLaunch({ url: '/pages/index/index' })
      }
    }
  })
}

const isEnding = ref(false)
const handleEndInterview = () => {
  // 防重复点击：生成报告较慢，连点「结束」会触发两次 finishInterview，
  // 导致重复生成报告、跳转错乱
  if (isEnding.value) return
  uni.showModal({
    title: '结束面试',
    content: '确定要结束当前面试并生成报告吗？',
    success: async (res) => {
      if (res.confirm) {
        isEnding.value = true
        try {
          uni.showLoading({ title: '生成报告中...', mask: true })
          const result = await interviewStore.finishInterview()
          uni.hideLoading()
          // 后端异常时 result 可能为空，直接读 .interview_id 会抛错，
          // 用户只会看到「生成中」卡住 —— 必须先校验再跳转
          const id = result?.interview_id || interviewStore.currentInterview?.interview_id
          if (!id) throw new Error('结束面试失败，请重试')
          interviewStore.resetInterview()
          try { uni.removeStorageSync('interview_progress') } catch (e) { /* 清理异常忽略 */ }
          uni.redirectTo({ url: `/pages/report/index?id=${id}` })
        } catch (e) {
          uni.hideLoading()
          uni.showToast({ title: e?.message || '结束面试失败，请重试', icon: 'none' })
        } finally {
          isEnding.value = false
        }
      }
    }
  })
}

// 语音播报（内联，动态 import 避免静态分析触发编译器 bug）
const playQuestion = async (text, idx) => {
  // #ifdef MP-WEIXIN
  try {
    playingRound.value = idx
    const audioMod = await import('@/utils/audio')
    audioMod.stopAudio()
    const filename = await audioMod.textToSpeech(text)
    audioMod.playAudio(filename)
    setTimeout(() => { playingRound.value = -1 }, 1500)
  } catch (e) {
    uni.showToast({ title: '语音播报暂不可用', icon: 'none' })
    playingRound.value = -1
  }
  // #endif
}

/* 保留面试进度：设置页开关真接线。关闭后不再落盘，并清掉已存的进度，
   否则下次进来又会被恢复，开关形同虚设 */
const keepProgress = ref(true)
const loadKeepProgress = () => {
  const v = uni.getStorageSync('keepProgress')
  const keep = (v === '' || v === null || v === undefined) ? true : !!v
  keepProgress.value = keep
  if (!keep) {
    try { uni.removeStorageSync('interview_progress') } catch (e) { /* 忽略清理异常 */ }
  }
}

const saveProgress = () => {
  if (!keepProgress.value) return
  if (interviewStore.currentInterview) {
    uni.setStorageSync('interview_progress', {
      interview: interviewStore.currentInterview,
      rounds: interviewStore.rounds,
      currentRound: interviewStore.currentRound,
      config: interviewStore.config,
      // 追问归属状态也一并持久化，否则恢复后回答会挂错位置
      awaitingFollowUp: interviewStore.awaitingFollowUp,
      followUpIndex: interviewStore.followUpIndex,
      interviewEnded: interviewStore.interviewEnded
    })
  }
}

/* 从服务端按 id 重建会话（AI Skill 入口 / 历史详情「继续这场面试」）：
   本地无对应进度时靠这条通路恢复，否则会落在空白会话页无法继续 */
const resumeFromServer = async (id) => {
  try {
    const detail = await getInterviewDetail(id)
    if (!detail) throw new Error('面试不存在')
    if (detail.status !== 'in_progress') {
      // 已结束的面试不进会话页，直接带去看报告
      uni.redirectTo({ url: `/pages/report/index?id=${id}` })
      return
    }
    const serverRounds = (detail.rounds || []).map((r) => ({
      roundNumber: r.round_number,
      question: r.question,
      questionType: r.question_type,
      userAnswer: r.user_answer || '',
      answerDuration: r.answer_duration_seconds || 0,
      followUps: (r.follow_ups || []).map((f) => ({ question: f.question, userAnswer: f.user_answer || '', answerDuration: 0 }))
    }))
    if (serverRounds.length === 0) throw new Error('会话数据异常，请重新开始一场面试')
    interviewStore.currentInterview = { interview_id: detail._id, first_question: serverRounds[0].question }
    interviewStore.rounds = serverRounds
    interviewStore.currentRound = serverRounds.length
    interviewStore.config = {
      position_name: detail.position_name,
      interview_type: detail.interview_type,
      difficulty: detail.difficulty,
      total_rounds: detail.total_rounds,
      timer_enabled: !!detail.timer_enabled
    }
    // 追问定位：最后一轮存在未回答的追问时，继续等追问作答；
    // 否则视为等待主问题回答（新轮次或首轮尚未作答）
    const last = serverRounds[serverRounds.length - 1]
    const lastFu = last.followUps[last.followUps.length - 1]
    if (lastFu && !lastFu.userAnswer) {
      interviewStore.awaitingFollowUp = true
      interviewStore.followUpIndex = last.followUps.length - 1
    } else {
      interviewStore.awaitingFollowUp = false
      interviewStore.followUpIndex = -1
    }
    interviewStore.interviewEnded = false
  } catch (e) {
    uni.showToast({ title: e?.message || '恢复面试失败，请重试', icon: 'none' })
  }
}

onLoad(async (options = {}) => {
  // 必须在恢复进度之前执行：关闭「保留进度」时先清掉旧数据
  loadKeepProgress()

  // 恢复本地进度（首次进入/杀进程重进），并补齐旧数据可能缺失的字段
  const saved = uni.getStorageSync('interview_progress')
  if (saved && !interviewStore.currentInterview) {
    interviewStore.currentInterview = saved.interview
    interviewStore.rounds = (saved.rounds || []).map((r) => ({ ...r, followUps: r.followUps || [] }))
    interviewStore.currentRound = saved.currentRound || interviewStore.rounds.length
    interviewStore.config = saved.config
    interviewStore.awaitingFollowUp = !!saved.awaitingFollowUp
    interviewStore.followUpIndex = typeof saved.followUpIndex === 'number' ? saved.followUpIndex : -1
    interviewStore.interviewEnded = !!saved.interviewEnded
  }

  // 带 id 进入（AI Skill 入口 / 历史详情）：本地进度不属于该场时，从服务端重建会话
  const routeId = options.id || ''
  if (routeId && interviewStore.currentInterview?.interview_id !== routeId) {
    await resumeFromServer(routeId)
  }
})

onMounted(() => {
  initNavMetrics()
  loadFontSize()
  loadVoiceEnabled()

  // 语音插件（WechatSI）未声明/未授权时：隐藏「播报」按钮，语音输入会在按下时给出引导提示
  // #ifdef MP-WEIXIN
  try {
    requirePlugin('WechatSI')
  } catch (e) {
    pluginOk.value = false
  }
  // #endif
  loadVoiceEnabled()

  // 首次进入：当前问题已在展示（onLoad 已完成本地/服务端恢复），
  // 直接开表计时，否则第一道题的回答时长永远为 0
  if (interviewStore.config?.timer_enabled) startTimer()

  uni.setKeepScreenOn({ keepScreenOn: true })
  scrollToBottom()
})

/* 从设置页返回时重新读取偏好：字号 + 语音播报（避免切了设置却不生效） */
onShow(() => {
  loadFontSize()
  loadVoiceEnabled()
  loadKeepProgress()
})
onHide(saveProgress)
onUnmounted(() => {
  saveProgress()
  stopTimer()
  clearTimeout(scrollTimer)
  uni.setKeepScreenOn({ keepScreenOn: false })
})
</script>

<style lang="scss" scoped>
.interview-page {
  /* 根节点撑满视口：flex 三段布局，顶栏/托盘高度变化时对话区自动伸缩 */
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  /* 透出 page 层的马卡龙背景色块，玻璃顶栏/托盘才有彩光 */
  background: transparent;
}

.top-bar {
  position: relative;
  z-index: 10;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.62);
  border-bottom: 1rpx solid rgba(200, 182, 255, 0.2);
  /* 兜底 44px；onMounted 后由 JS 用真实状态栏高度覆盖（topBarStyle） */
  padding-top: 44px;
  box-sizing: border-box;
}
.nav-bar {
  display: flex;
  align-items: center;
  padding-bottom: 12rpx;
  /* 兜底 96px（胶囊宽 + 边距）；onMounted 后由 JS 用胶囊实测位置覆盖（navBarStyle），
     保证「结束」按钮永不钻到微信胶囊下面 */
  padding-right: 96px;
  box-sizing: border-box;
}
.nav-side {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  height: 64rpx;
}
.nav-left { justify-content: flex-start; }
.nav-right { justify-content: flex-end; padding-right: 8rpx; }
.nav-end-btn {
  font-size: 24rpx;
  color: #6E5FB8;
  font-weight: $weight-semibold;
  background: rgba(200, 182, 255, 0.22);
  border: 1rpx solid rgba(200, 182, 255, 0.4);
  border-radius: 999rpx;
  padding: 8rpx 22rpx;
  margin-right: 8rpx;
  line-height: 1.2;
  letter-spacing: 1rpx;
  transition: background 0.2s ease, color 0.2s ease, transform 0.15s ease;
}
.nav-end-btn-press {
  background: $accent !important;
  color: #FFFFFF !important;
  transform: scale(0.96);
}
.nav-back-icon {
  width: 44rpx;
  height: 44rpx;
  display: block;
}
/* 标题绝对定位屏幕正中（不受两侧让位宽度影响），pointer-events 放行两侧点击 */
.nav-center {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  min-width: 0;
}
.nav-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #3A3A52;
  letter-spacing: -0.5rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* 两侧留足空间：左返回箭头 + 右（结束按钮 + 胶囊让位） */
  max-width: calc(100% - 480rpx);
  text-align: center;
  line-height: 1.2;
}
.nav-sub {
  font-size: 22rpx;
  color: #8E8AA3;
  margin-top: 4rpx;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  max-width: calc(100% - 480rpx);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.progress-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 8rpx 24rpx 16rpx;
  background: transparent;
  box-sizing: border-box;
}
.progress-bar {
  flex: 1;
  height: 6rpx;
  background: rgba(180, 170, 210, 0.25);
  border-radius: 6rpx;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: #C8B6FF;
  border-radius: 6rpx;
  transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
/* 预定义宽度类：w1~w20 对应 5%~100%（每档 5%），覆盖配置页 3~20 轮的全部取值 */
.w1 { width: 5%; }
.w2 { width: 10%; }
.w3 { width: 15%; }
.w4 { width: 20%; }
.w5 { width: 25%; }
.w6 { width: 30%; }
.w7 { width: 35%; }
.w8 { width: 40%; }
.w9 { width: 45%; }
.w10 { width: 50%; }
.w11 { width: 55%; }
.w12 { width: 60%; }
.w13 { width: 65%; }
.w14 { width: 70%; }
.w15 { width: 75%; }
.w16 { width: 80%; }
.w17 { width: 85%; }
.w18 { width: 90%; }
.w19 { width: 95%; }
.w20 { width: 100%; }
.status-pill {
  font-size: 22rpx;
  padding: 4rpx 16rpx;
  border-radius: 20rpx;
  border: 1rpx solid transparent;
  flex-shrink: 0;
  line-height: 1.4;
  font-weight: $weight-semibold;
  letter-spacing: 0.5rpx;
  transition: all 0.25s ease;
}
.status-active {
  color: #0F6E56;
  background: rgba(184, 232, 208, 0.45);
  border-color: rgba(184, 232, 208, 0.6);
}
.status-thinking {
  color: #B8581A;
  background: rgba(255, 203, 164, 0.4);
  border-color: rgba(255, 203, 164, 0.6);
}
.status-done {
  color: #3F4FB0;
  background: rgba(168, 216, 255, 0.4);
  border-color: rgba(168, 216, 255, 0.6);
}

.chat-area {
  /* flex 撑满顶栏与输入托盘之间的全部空间，托盘高度变化（如语音识别预览弹出）自动适应 */
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  height: 0;
  box-sizing: border-box;
  padding: 32rpx 24rpx 24rpx;
  overflow: hidden;
}
.round-block { margin-bottom: 48rpx; }

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 0;
}
.empty-mascot { width: 220rpx; height: 220rpx; margin-bottom: 36rpx; }
.empty-title { font-size: 34rpx; font-weight: 600; color: #3A3A52; margin-bottom: 14rpx; }
.empty-tip { font-size: 26rpx; color: #8E8AA3; }

/* 提问气泡（左对齐、左下小尾巴、玻璃白底、更柔的阴影） */
.q-bubble {
  display: flex;
  align-items: flex-start;
  margin-bottom: 24rpx;
  animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.q-avatar {
  width: 72rpx;
  height: 72rpx;
  flex-shrink: 0;
  margin-right: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(200, 182, 255, 0.28);
  border-radius: 50%;
  border: 2rpx solid #FFFFFF;
  overflow: hidden;
}
.q-avatar-img { width: 100%; height: 100%; border-radius: 50%; }
.q-body { flex: 1; min-width: 0; max-width: 90%; }
.q-meta {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex-wrap: wrap;
  margin-bottom: 14rpx;
  padding-left: 6rpx;
}
.q-name { font-size: 26rpx; font-weight: 700; color: $ink; letter-spacing: 0.3rpx; }
.q-type {
  font-size: 20rpx;
  color: $text-3;
  background: rgba(0, 0, 0, 0.04);
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  line-height: 1.3;
}
.q-follow-up {
  font-size: 20rpx;
  color: #6E5FB8;
  font-weight: $weight-semibold;
  background: rgba(200, 182, 255, 0.22);
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  line-height: 1.3;
}
/* 左下小尾巴：呼应头像朝向 */
.q-content {
  position: relative;
  font-size: 30rpx;
  color: $ink;
  line-height: 1.85;
  font-weight: 500;
  background: rgba(255, 255, 255, 0.8);
  border: 1rpx solid rgba(180, 170, 210, 0.22);
  border-radius: 28rpx 28rpx 28rpx 6rpx;
  padding: 30rpx 32rpx;
  word-break: break-word;
  white-space: pre-wrap;
  display: block;
  overflow: visible;
  box-shadow: 0 2rpx 12rpx rgba(150, 140, 180, 0.08);
  letter-spacing: 0.2rpx;
}

/* 对话字号档位（受设置页「对话字号」控制，用预定义类避免 :style 绑定） */
.q-content.fs-small { font-size: 27rpx; line-height: 1.75; }
.q-content.fs-medium { font-size: 30rpx; line-height: 1.85; }
.q-content.fs-large { font-size: 35rpx; line-height: 1.9; }
.a-content.fs-small { font-size: 27rpx; line-height: 1.75; }
.a-content.fs-medium { font-size: 30rpx; line-height: 1.85; }
.a-content.fs-large { font-size: 35rpx; line-height: 1.9; }
.q-actions { margin-top: 18rpx; display: flex; gap: 16rpx; flex-wrap: wrap; padding-left: 6rpx; }
.q-action {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 22rpx;
  background: rgba(255, 255, 255, 0.7);
  border-radius: 999rpx;
  border: 1rpx solid $border-glass;
  transition: all 0.2s ease;
}
.q-action-icon { width: 26rpx; height: 26rpx; flex-shrink: 0; }
.q-action-text { font-size: 24rpx; color: $text-2; line-height: 1.3; }
.q-action:active {
  background: rgba(200, 182, 255, 0.22);
  border-color: rgba(200, 182, 255, 0.5);
  transform: scale(0.96);
}
.q-action:active .q-action-text { color: #6E5FB8; }

/* 回答气泡（右对齐、右下小尾巴、淡紫液态玻璃，纯色无渐变） */
.a-bubble {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-bottom: 28rpx;
  animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.a-content {
  background: rgba(200, 182, 255, 0.4);
  color: #3A3A52;
  border: 1rpx solid rgba(200, 182, 255, 0.5);
  border-radius: 28rpx 28rpx 6rpx 28rpx;
  padding: 26rpx 32rpx;
  max-width: 82%;
  font-size: 30rpx;
  line-height: 1.85;
  font-weight: 500;
  box-sizing: border-box;
  box-shadow: 0 2rpx 12rpx rgba(200, 182, 255, 0.14);
  word-break: break-word;
  white-space: pre-wrap;
  letter-spacing: 0.2rpx;
}
.a-meta { margin-top: 10rpx; font-size: 20rpx; color: #8E8AA3; margin-right: 12rpx; }

@keyframes slideUpFade {
  0%   { opacity: 0; transform: translateY(20rpx); }
  100% { opacity: 1; transform: translateY(0); }
}

.thinking-bubble {
  display: flex;
  align-items: center;
  background: rgba(200, 182, 255, 0.22);
  border: 1rpx solid rgba(200, 182, 255, 0.4);
  border-radius: 24rpx;
  padding: 22rpx 28rpx;
  margin: 0 0 32rpx 92rpx;
  width: fit-content;
  max-width: calc(100% - 92rpx);
  box-sizing: border-box;
}
.thinking-dots { display: flex; gap: 8rpx; margin-right: 16rpx; }
.dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #C8B6FF;
  animation: bounce 1.4s infinite ease-in-out both;
}
.dot:nth-child(1) { animation-delay: -0.32s; }
.dot:nth-child(2) { animation-delay: -0.16s; }
@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); opacity: 0.5; }
  40% { transform: scale(1); opacity: 1; }
}
.thinking-text { font-size: 26rpx; color: #8E8AA3; }

/* AI 免责声明：灰色小字常驻对话流顶部，不抢视觉 */
.ai-disclaimer {
  display: flex;
  justify-content: center;
  padding: 20rpx 40rpx 4rpx;
  text-align: center;
}
.ai-disclaimer text {
  font-size: 20rpx;
  color: #B8B4CA;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

.input-area {
  position: relative;
  z-index: 10;
  flex-shrink: 0;
  box-sizing: border-box;
  background: rgba(255, 255, 255, 0.62);
  border-top: 1rpx solid rgba(200, 182, 255, 0.22);
  padding: 16rpx 24rpx 0;
  padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

/* 计时器：顶部居中胶囊，淡紫玻璃 */
.timer-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 6rpx 18rpx;
  background: rgba(200, 182, 255, 0.22);
  border: 1rpx solid rgba(200, 182, 255, 0.4);
  border-radius: 999rpx;
  align-self: center;
  margin: 0 auto 14rpx;
}
.timer-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: $accent;
  display: inline-block;
}
.timer-text {
  font-size: 24rpx;
  color: #6E5FB8;
  font-weight: $weight-semibold;
  font-variant-numeric: tabular-nums;
}

/* 统一输入条：单一圆角胶囊（96rpx 高），内部收纳 模式钮/输入区/发送键，
   聚焦时胶囊提亮描边 + 柔光，整体不再三块分离 */
.composer {
  display: flex;
  align-items: center;
  gap: 8rpx;
  height: 96rpx;
  padding: 0 10rpx 0 12rpx;
  background: rgba(255, 255, 255, 0.86);
  border: 1.5rpx solid rgba(180, 170, 210, 0.28);
  border-radius: 48rpx;
  box-sizing: border-box;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.composer.focused {
  border-color: rgba(200, 182, 255, 0.85);
  box-shadow: 0 0 0 6rpx rgba(200, 182, 255, 0.14);
}

/* 模式切换：胶囊内小圆钮，浅紫涟漪底 */
.mode-btn {
  width: 64rpx;
  height: 64rpx;
  background: rgba(200, 182, 255, 0.16);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-sizing: border-box;
  transition: background 0.2s ease, transform 0.15s ease;
}
.mode-btn:active {
  background: rgba(200, 182, 255, 0.32);
  transform: scale(0.94);
}
.mode-btn.disabled {
  opacity: 0.45;
  pointer-events: none;
}
.mode-icon {
  width: 34rpx;
  height: 34rpx;
  display: block;
}

/* 输入区容器：胶囊内主体横排，不设独立描边（描边属于胶囊） */
.input-wrapper {
  flex: 1;
  min-width: 0;
  height: 96rpx;
  display: flex;
  align-items: center;
  padding: 0 8rpx;
  box-sizing: border-box;
}
.text-input {
  flex: 1;
  width: 100%;
  height: 56rpx;
  background: transparent;
  border: none;
  padding: 0;
  font-size: 29rpx;
  color: $ink;
  font-weight: $weight-medium;
  min-width: 0;
  box-sizing: border-box;
}
/* 语音模式区域 */
.voice-area {
  flex: 1;
  min-width: 0;
  height: 96rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

/* 发送键：胶囊内整圆，未激活浅灰底 + 灰箭头；激活浅紫实底 + 白箭头 + 轻浮起 */
.send-btn {
  width: 76rpx;
  height: 76rpx;
  background: #EDEAF4;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.25s ease, transform 0.15s ease, box-shadow 0.25s ease;
  box-sizing: border-box;
}
.send-icon {
  width: 36rpx;
  height: 36rpx;
  display: block;
}
.send-btn.active {
  background: $accent;
  box-shadow: $shadow-pop;
}
.send-btn.active:active {
  transform: scale(0.92);
}
.send-btn.loading {
  opacity: 0.55;
}

.recognized-preview {
  background: rgba(200, 182, 255, 0.2);
  border: 1rpx solid rgba(200, 182, 255, 0.4);
  border-radius: 28rpx;
  padding: 22rpx 26rpx;
  margin-top: 14rpx;
}
.recognized-text {
  font-size: 28rpx;
  color: #3A3A52;
  display: block;
  margin-bottom: 14rpx;
  line-height: 1.6;
}
.recognized-actions { display: flex; justify-content: flex-end; gap: 24rpx; }
.recognized-btn {
  font-size: 26rpx;
  color: #8E8AA3;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  transition: all 0.2s ease;
}
.recognized-btn.primary { color: #6E5FB8; font-weight: 600; background: rgba(200, 182, 255, 0.22); border-radius: 999rpx; }

/* hover 反馈（小程序 hover-class） */
.hover-press { opacity: 0.65; }
</style>
