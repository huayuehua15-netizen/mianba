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
          <view class="nav-sub">面试进行中</view>
        </view>
        <view class="nav-side nav-right">
          <view
            class="nav-end-btn"
            hover-class="nav-end-press"
            hover-stay-time="120"
            @click="handleEndInterview"
          >
            <text class="nav-end-label">结束</text>
          </view>
        </view>
      </view>
      <view class="progress-row">
        <view class="progress-bar">
          <view class="progress-fill" :class="'w' + clampRound"></view>
        </view>
        <view class="status-mark" :class="statusClass"></view>
        <text class="status-text">{{ statusText }}</text>
        <text class="round-num">{{ interviewStore.currentRound }}<text class="round-num-total"> / {{ interviewStore.config?.total_rounds || 8 }}</text></text>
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
              <text>{{ typedText('r' + (idx + 1), round.question) }}</text>
            </view>
            <view class="q-actions" v-if="showAudio">
              <view class="tts-pill" :class="{ playing: playingTag === 'q' + idx, paused: audioPaused }" hover-class="hover-press" @click="playQuestion(round.question, 'q' + idx)">
                <image class="tts-pill-icon" :src="ttsPillIcon('q' + idx)" mode="aspectFit" />
                <text class="tts-pill-text">{{ ttsPillText('q' + idx) }}</text>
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
                <text>{{ typedText(`r${idx + 1}-fu${fIdx + 1}`, fu.question) }}</text>
              </view>
              <view class="q-actions" v-if="showAudio">
                <view class="tts-pill" :class="{ playing: playingTag === 'q' + idx + '-fu' + fIdx, paused: audioPaused }" hover-class="hover-press" @click="playQuestion(fu.question, 'q' + idx + '-fu' + fIdx)">
                  <image class="tts-pill-icon" :src="ttsPillIcon('q' + idx + '-fu' + fIdx)" mode="aspectFit" />
                  <text class="tts-pill-text">{{ ttsPillText('q' + idx + '-fu' + fIdx) }}</text>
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

        <!-- 面试收尾：AI 的结束语（同款提问气泡样式） -->
        <view class="q-bubble" v-if="round.endingRemark">
          <view class="q-avatar">
            <image class="q-avatar-img" src="/static/ip_mianba_smile.png" mode="aspectFit" />
          </view>
          <view class="q-body">
            <view class="q-meta">
              <text class="q-name">面霸君</text>
            </view>
            <view class="q-content" :class="'fs-' + fontSize">
              <text>{{ typedText(`r${idx + 1}-end`, round.endingRemark) }}</text>
            </view>
          </view>
        </view>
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

        <!-- 输入主体：textarea 自增高，长回答可以完整回看开头（原为单行 input，会横向滚走） -->
        <view v-if="interviewStore.answerMode === 'text'" class="input-wrapper">
          <textarea
            v-model="inputText"
            class="text-input"
            placeholder="输入你的回答..."
            placeholder-style="color: #C8C8C8"
            :maxlength="2000"
            auto-height
            :fixed="true"
            :show-confirm-bar="false"
            :disable-default-padding="true"
            :cursor-spacing="24"
            :adjust-position="true"
            @focus="inputFocused = true"
            @blur="inputFocused = false"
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

    <!-- 生成报告遮罩：盖在跳转与状态清空之上，页面销毁时自动消失 -->
    <loading-overlay
      v-if="isGenerating"
      title="生成报告中"
      sub="AI 正在回顾你的全部作答"
      :stages="reportStages"
    />
  </view>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { onShow, onHide, onLoad } from '@dcloudio/uni-app'
import { useInterviewStore } from '@/store/modules/interview'
import { getInterviewDetail } from '@/api/interview'
import { ICONS } from '@/utils/svg-icons'
import { stopAudio, pauseAudio, resumeAudio, isPaused, hasActiveAudio, playTts } from '@/utils/audio'
import LoadingOverlay from '@/components/loading-overlay/loading-overlay.vue'

const interviewStore = useInterviewStore()

const inputText = ref('')
const recognizedText = ref('')
const inputFocused = ref(false)
const timer = ref(0)
let timerInterval = null

/* 对话字号：与设置页的「对话字号」联动。
   设置页只写 storage、本页在 onShow 时重新读取并应用，切完字号回来立即可见。 */
const fontSize = ref('medium')
const loadFontSize = () => {
  const v = uni.getStorageSync('fontSize')
  fontSize.value = (v === 'small' || v === 'large') ? v : 'medium'
}

/* 语音播报：由「设置页开关」决定（用户偏好，设置页实时写 storage）。
   TTS 已升级为服务端合成（utils/audio.js 内部自动回落微信插件），
   播报按钮不再依赖 WechatSI 插件是否可用——旧门槛 pluginOk 会把
   插件未授权环境下的播报按钮整个藏掉，导致「TTS 通了却没入口」。 */
const isMpWeixin = ref(false)
const voiceEnabled = ref(true)
const showAudio = computed(() => isMpWeixin.value && voiceEnabled.value)
// #ifdef MP-WEIXIN
isMpWeixin.value = true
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

/* ===== 打字机：AI 回复逐字揭示 =====
 * 服务端 AI 返回的是 JSON 信封（content 只是其中一个字段，还要等 feedback_type
 * 路由 + 内容安全检测），无法把生成过程直接流式推给前端（详见 aiService.processAnswer
 * 的非流式调用与 interviewService 的 checkAIOutput）。改在展示层做"假流式"：
 * 拿到完整文本后按节拍逐字渲染，观感与真流式一致，且不触碰后端与合规链路。
 *
 * 关键设计：
 * - 只对「刚生成」的文本打字（store 的 lastTyped 标记），从本地进度/服务端恢复的
 *   历史文本直接完整展示——重进页面不会把旧问题再逐字演一遍
 * - 打字进行中用户发送新回答或结束面试 → 立即 flush 全文，绝不卡着等演完
 * - 同一时刻最多一个气泡在打字：新内容进来时旧的直接跳到全文 */
const typedMap = reactive({})
let typingTimer = null
let typingKey = null
let typingScrollAcc = 0
const TYPE_INTERVAL = 32       // 每 32ms 推进一次：≈31 字/秒，接近真人语速
const TYPE_CHARS_PER_TICK = 1  // 每拍 1 字（中文）；长文本由下面提速因子加速

const clearTypingTimer = () => {
  if (typingTimer) { clearInterval(typingTimer); typingTimer = null }
  typingKey = null
}

// 立即展示全部未完成的打字内容（发回答/结束面试/页面销毁时调用）
const flushTyping = () => {
  if (!typingTimer) return
  clearTypingTimer()
  Object.keys(typedMap).forEach((k) => { delete typedMap[k] })
}

// typedText(key, full)：打字进行中返回已揭示的前缀，否则返回全文
const typedText = (key, full) => {
  if (!full) return full
  return Object.prototype.hasOwnProperty.call(typedMap, key) ? typedMap[key] : full
}

// 预估一段文本的打字总时长（ms）：用于结束语场景，让遮罩等打字演完再盖上
const typingDurationOf = (text) => {
  if (!text) return 0
  const step = Math.max(TYPE_CHARS_PER_TICK, text.length > 60 ? Math.ceil(text.length / 60) : 1)
  return Math.ceil(text.length / step) * TYPE_INTERVAL
}

const startTyping = (key, text) => {
  if (!text) return
  // 上一条没演完又来新的：旧的直接跳到全文，避免两条同时逐字、画面混乱
  flushTyping()
  typingKey = key
  typedMap[key] = ''
  // 长文本提速：超过 60 字按比例加快，否则结束语/长题目要演十几秒
  const speedup = text.length > 60 ? Math.ceil(text.length / 60) : 1
  const step = Math.max(TYPE_CHARS_PER_TICK, speedup)
  let pos = 0
  typingTimer = setInterval(() => {
    pos = Math.min(text.length, pos + step)
    typedMap[key] = text.slice(0, pos)
    // 打字时气泡不断变高，每 4 拍补一次滚动，让新露出的字始终在视口内
    typingScrollAcc++
    if (typingScrollAcc % 4 === 0) scrollToBottom()
    if (pos >= text.length) {
      // 演完：从 map 移除，typedText 回落为全文（数据源单一，不维护两份文本）
      delete typedMap[key]
      clearTypingTimer()
    }
  }, TYPE_INTERVAL)
}

// store 每次新生成 AI 文本（追问/下一题/结束语）就启动一次打字。
// ⚠️ 首题不靠这里：它在配置页 startInterview 时就已入列，本页挂载时 seq 不再
// 变化，watcher 永远赶不上——首题由 onLoad 显式触发（见 onLoad 末尾）。
// 消费后立即清标记：下次重进页面不会把旧消息再演一遍
watch(() => interviewStore.lastTyped?.seq, (seq) => {
  if (!seq) return
  const t = interviewStore.lastTyped
  if (t && t.key && t.text) startTyping(t.key, t.text)
  interviewStore.lastTyped = null
})

/* 思考气泡与打字机的衔接：isLoading=true 时显示「思考中」，
 * AI 返回后 isLoading 变 false、新气泡入列并开始打字。
 * 思考动画与逐字效果此刻无缝交接，用户不会看到「先空一下再出字」。 */

/* 语音播报。
   历史教训：这里曾用动态 import('@/utils/audio')，uni-app mp-weixin 编译器
   把它编成 `await "../../utils/audio.js"`（await 字符串），运行时必抛错
   → 播报永远弹「暂不可用」。改回静态导入（2026-09-16 实测编译产物正常）。

   播放状态机：playingTag 标识当前播的是哪条气泡（主问题 'q{idx}' /
   追问 'q{idx}-fu{fIdx}'）；同一条上再点 = 暂停/继续；换一条 = 自动停旧播新。
   onEnded 真实回调清状态（旧 setTimeout 猜时长在流式长音频下完全不准）。
   ⚠️ 本块必须位于下方「自动接播」watcher 之前：immediate 回调在 setup 期间
   同步执行，定义放在 watcher 之后会触发 TDZ（编译产物报 "H is not a function"）。 */
const playingTag = ref('')
const audioPaused = ref(false)

// 播报按钮三态：空闲（灰喇叭·播报）/ 播放中（黑材质·暂停）/ 暂停（白键·继续）
const ttsPillIcon = (tag) => {
  if (playingTag.value !== tag) return ICONS['volume-deep']
  return audioPaused.value ? ICONS['play'] : ICONS['pause-white']
}
const ttsPillText = (tag) => {
  if (playingTag.value !== tag) return '播报'
  return audioPaused.value ? '继续' : '暂停'
}

const playQuestion = async (text, tag) => {
  // #ifdef MP-WEIXIN
  try {
    // 同一条上再点：暂停 ↔ 继续
    if (playingTag.value === tag && hasActiveAudio()) {
      if (isPaused()) { resumeAudio(); audioPaused.value = false }
      else { pauseAudio(); audioPaused.value = true }
      return
    }
    playingTag.value = tag
    audioPaused.value = false
    // playTts 内部：首段就绪即开口（首段=第一句，最短路径），后续段渐进衔接；
    // 音色取面试配置页的选择（config.tts_voice 随面试参数流转）；
    // isCancelled 让"播报期间点了别条"时能即时中止
    await playTts(text, {
      // 回退链：面试配置所选 → 本页上次所用（resumeFromServer 重建的 config 不含 tts_voice）
      voice: interviewStore.config?.tts_voice || uni.getStorageSync('lastTtsVoice') || '',
      isCancelled: () => playingTag.value !== tag,
      onEnded: () => {
        if (playingTag.value === tag) { playingTag.value = ''; audioPaused.value = false }
      },
      // onError 必须传：playTts 内部失败走这里，不传就等于静默吞错
      // （2026-09-17 实测：漏传导致 TTS 失败时「没声音也没提示」）
      onError: (e) => {
        console.error('[TTS] 播报失败:', e?.message || e)
        uni.showToast({ title: '语音播报失败：' + (e?.message || '未知错误'), icon: 'none' })
        if (playingTag.value === tag) { playingTag.value = ''; audioPaused.value = false }
      }
    })
  } catch (e) {
    console.error('[TTS] 播报异常:', e)
    uni.showToast({ title: '语音播报暂不可用', icon: 'none' })
    if (playingTag.value === tag) playingTag.value = ''
  }
  // #endif
}

/* 自动接播：题目文字出现的瞬间即开始播报（文字 → 声音无缝衔接，实时对话场景）。
   immediate: 首题在页面挂载前就已入列（startInterview 先写 store 再跳转），
   不加 immediate 首题永远赶不上 watcher —— 必须挂载即播。
   由设置页「语音播报」开关统一控制；手动点播报仍可暂停/继续。 */
watch(() => interviewStore.rounds.length, (n) => {
  if (n > 0 && showAudio.value && !interviewStore.interviewEnded) {
    const last = interviewStore.rounds[n - 1]
    if (last && last.question) playQuestion(last.question, 'q' + (n - 1))
  }
}, { immediate: true })
watch(() => {
  const last = interviewStore.rounds[interviewStore.rounds.length - 1]
  return last ? last.followUps.length : 0
}, (cnt) => {
  if (cnt > 0 && showAudio.value) {
    const last = interviewStore.rounds[interviewStore.rounds.length - 1]
    const fu = last && last.followUps[cnt - 1]
    if (fu && fu.question) playQuestion(fu.question, 'q' + (interviewStore.rounds.length - 1) + '-fu' + (cnt - 1))
  }
})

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
  // 用户已开始作答：上一条若还在逐字，立即展示全文——不能让打字机卡着新对话
  flushTyping()
  const duration = timer.value
  resetTimer()
  try {
    const result = await interviewStore.submitAnswer(answer, duration)
    // SSE 正常关闭但既无 complete 也无 error 帧（流被截断/AI 返回异常）：
    // 静默无下文会让用户不知所措——把输入还回去、恢复计时并提示重发
    if (!result && !interviewStore.interviewEnded) {
      inputText.value = answer
      uni.showToast({ title: 'AI 未返回内容，请重试', icon: 'none' })
      if (interviewStore.config?.timer_enabled) startTimer()
      return
    }
    inputText.value = ''
    recognizedText.value = ''
    // 成功后清除本地进度：面试已推进到新状态，旧进度再恢复会造成轮次错乱
    try { uni.removeStorageSync('interview_progress') } catch (e) { /* 清理异常忽略 */ }
    // 流程结束（AI 给出了结束语）→ 进入报告页
    if (interviewStore.interviewEnded) {
      const id = interviewStore.currentInterview?.interview_id
      // 结束语正在逐字：遮罩必须等演完再盖，否则收尾发言被遮罩挡住、
      // 且跳转前 resetInterview 会清空对话——用户只能看到半截结束语
      const last = interviewStore.lastTyped
      const typingMs = last?.text ? typingDurationOf(last.text) : 0
      // 打字时长 + 至少 1.2s 停留：原实现立即清屏跳转，收尾发言永远看不见
      setTimeout(() => {
        isGenerating.value = true
        setTimeout(() => {
          interviewStore.resetInterview()
          uni.redirectTo({ url: `/pages/report/index?id=${id}` })
        }, 1200)
      }, typingMs)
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
    // 文案随「保留面试进度」开关切换：关着时说"会保存"就是在骗人
    content: keepProgress.value
      ? '面试进度将自动保存，下次可继续'
      : '已关闭「保留面试进度」，退出后当前进度不会保存',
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

/* 生成报告遮罩：结束面试时展示。
   ⚠️ 跳转前不关闭——页面随 redirectTo 销毁时遮罩自动消失；
   提前关会露出被 resetInterview 清空的「准备开始」空态，产生闪烁。 */
const isGenerating = ref(false)
const reportStages = [
  [6000, '正在回顾你的作答'],
  [14000, '正在五维评分'],
  [25000, '马上就好，正在撰写报告']
]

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
        isGenerating.value = true
        // 结束面试：结束语可能还在逐字，立即展示全文再走收尾流程
        flushTyping()
        // 立即停止语音播报：用户确认结束时，开场白/题目的 TTS 还在响，
        // 页面跳转后声音仍在继续（onUnmounted 的 stopAudio 来不及——
        // playTts 的分段循环会在页面销毁后继续创建新实例播下一段）。
        // 在这里停掉，音频与「生成报告」遮罩同步消失
        stopAudio()
        playingTag.value = ''
        audioPaused.value = false
        try {
          const result = await interviewStore.finishInterview()
          // 后端异常时 result 可能为空，直接读 .interview_id 会抛错，
          // 用户只会看到「生成中」卡住 —— 必须先校验再跳转
          const id = result?.interview_id || interviewStore.currentInterview?.interview_id
          if (!id) throw new Error('结束面试失败，请重试')
          interviewStore.resetInterview()
          try { uni.removeStorageSync('interview_progress') } catch (e) { /* 清理异常忽略 */ }
          uni.redirectTo({ url: `/pages/report/index?id=${id}` })
          // 成功路径不关遮罩：随页面销毁消失，报告页用同款遮罩接力，视觉无断裂
        } catch (e) {
          isGenerating.value = false
          uni.showToast({ title: e?.message || '结束面试失败，请重试', icon: 'none' })
        } finally {
          isEnding.value = false
        }
      }
    }
  })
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
      // 作答模式一并落盘：否则杀进程恢复后回到默认文字模式，语音作答被悄悄切掉
      answerMode: interviewStore.answerMode,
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
    // 恢复前先清掉旧 store 状态：万一中途抛错或 server 数据不完整，
    // 不会留下「currentInterview 是旧的 / rounds 是新的」这种半初始化态
    interviewStore.resetInterview()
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
    interviewStore.answerMode = saved.answerMode || 'text'
    interviewStore.awaitingFollowUp = !!saved.awaitingFollowUp
    interviewStore.followUpIndex = typeof saved.followUpIndex === 'number' ? saved.followUpIndex : -1
    interviewStore.interviewEnded = !!saved.interviewEnded
  }

  // 带 id 进入（AI Skill 入口 / 历史详情 / 首页「继续」）：本地进度不属于该场时，从服务端重建会话
  const routeId = options.id || ''
  if (routeId) {
    if (interviewStore.currentInterview?.interview_id !== routeId) {
      await resumeFromServer(routeId)
    } else {
      // 本地进度与目标场次一致：仍要校验服务端状态——该场可能已在别端结束，
      // 拿陈旧进度继续作答提交必报错（幽灵会话）。已结束直接带去报告页
      try {
        const detail = await getInterviewDetail(routeId)
        if (detail && detail.status !== 'in_progress') {
          try { uni.removeStorageSync('interview_progress') } catch (e) { /* 忽略 */ }
          uni.redirectTo({ url: `/pages/report/index?id=${routeId}` })
          return
        }
      } catch (e) { /* 弱网校验失败：保留本地进度继续，提交失败自有报错兜底 */ }
    }
  }

  // 首题打字机：startInterview 在配置页就已把首题写入 store 并打好 lastTyped 标记，
  // 但本页 watcher 挂载时 seq 已不再变化、接不到。这里显式消费一次。
  // 只认「新建面试」来源：上面两条恢复路径（本地进度/服务端重建）覆盖的是历史文本，
  // 必须完整展示，不能逐字重演——它们不写 lastTyped，天然被这里跳过
  if (interviewStore.lastTyped?.seq) {
    const t = interviewStore.lastTyped
    if (t.key && t.text) startTyping(t.key, t.text)
    interviewStore.lastTyped = null
  }
})

onMounted(() => {
  initNavMetrics()
  loadFontSize()
  loadVoiceEnabled()

  /* 播报按钮不再依赖 WechatSI 插件（TTS 主通路是服务端合成，插件只在
     audio.js 内部作为兜底）。语音输入仍用插件，不可用时按下会有引导提示。 */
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
onHide(() => {
  // 切后台：播报暂停（回来可点「继续」接上），进度照常保存
  pauseAudio()
  saveProgress()
})
onUnmounted(() => {
  saveProgress()
  stopTimer()
  stopAudio()
  // 页面销毁清掉打字定时器：跳报告页后 setInterval 不能留在内存里继续跑
  clearTypingTimer()
  clearTimeout(scrollTimer)
  uni.setKeepScreenOn({ keepScreenOn: false })
})
</script>

<style lang="scss" scoped>
/* ============================================================
   v12「非对称语法」视觉重做（保留 v11/v10 全部交互逻辑）
   设计原则（参考 ChatGPT iOS + Linear）：
   - 画布：白。Linear 的「画布即留白」，对话区不靠色块分层
   - 非对称：AI 提问无气泡（编辑式排版），用户作答是黑材质实体泡
   - 分层：发丝边 + 表面阶梯（白 → 浅灰 → 黑），不用投影堆叠
   - 头像：56rpx 描边小圆，是发言人标记而非头像卡
   - 数字：mono + tabular-nums，轮次读数是本页唯一需精确读取的信息
   ============================================================ */

.interview-page {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: transparent;
}

/* ===== 顶栏 ===== */
.top-bar {
  position: relative;
  z-index: 10;
  flex-shrink: 0;
  background: #FFFFFF;
  border-bottom: 1rpx solid $border-glass;
  /* paddingTop 由 :style="topBarStyle" 注入（实测状态栏高度），不要写死避免叠加 */
  box-sizing: border-box;
}
.nav-bar {
  display: flex;
  align-items: center;
  padding-bottom: 12rpx;
  /* paddingRight 由 :style="navBarStyle" 注入（实测胶囊让位），不要写死避免叠加 */
  box-sizing: border-box;
  position: relative;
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
.nav-right { justify-content: flex-end; padding-right: 16rpx; }

/* "结束"：描边胶囊副按钮。
 * 刻意不做成黑键主操作：答题才是本页主行动，结束是副操作且带轻度破坏性，
 * 抢了主视觉反而误导用户去结束面试。
 * 白顶栏上用 $border-strong 描边 + 轻投影分离即可（表面阶梯思路）。 */
.nav-end-btn {
  height: 60rpx;
  padding: 0 34rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #FFFFFF;
  border: 1rpx solid $border-strong;
  border-radius: $radius-btn;
  box-shadow: 0 1rpx 4rpx rgba(26, 26, 26, 0.06);
  box-sizing: border-box;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
.nav-end-label {
  font-size: 28rpx;
  color: $ink;
  font-weight: $weight-semibold;
  letter-spacing: 1rpx;
  line-height: 1.2;
}
.nav-end-press {
  opacity: 0.55;
  transform: scale(0.96);
}
.nav-back-icon {
  width: 44rpx;
  height: 44rpx;
  display: block;
}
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
  color: $ink;
  letter-spacing: -0.5rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: calc(100% - 480rpx);
  text-align: center;
  line-height: 1.2;
}
.nav-sub {
  font-size: 22rpx;
  color: $text-3;
  margin-top: 4rpx;
  line-height: 1.2;
  max-width: calc(100% - 480rpx);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===== 进度条 ===== */
.progress-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 4rpx 24rpx 20rpx;
  background: transparent;
  box-sizing: border-box;
}
.progress-bar {
  flex: 1;
  height: 10rpx;
  background: $bg-fill;
  border-radius: $radius-pill;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: $accent;
  border-radius: $radius-pill;
  transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
/* mono 轮次读数：数字是本页唯一需要精确读取的信息，
   tabular-nums 防跳动，total 退一档色做层级 */
.round-num {
  font-family: $font-mono;
  font-size: 22rpx;
  font-weight: $weight-bold;
  color: $ink;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  flex-shrink: 0;
}
.round-num-total { color: $text-4; font-weight: $weight-medium; }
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

/* 状态指示：扁平小方块 + 文字（不再是马卡龙胶囊） */
.status-mark {
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  flex-shrink: 0;
  transition: background 0.25s ease;
}
.status-text {
  font-size: 22rpx;
  color: $text-3;
  font-weight: $weight-medium;
  letter-spacing: 0.5rpx;
  line-height: 1.2;
}
.status-active .status-mark { background: $success; }
.status-thinking .status-mark { background: $warning; animation: pulse 1.2s infinite ease-in-out; }
.status-done .status-mark { background: $blue; }

@keyframes pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.25); opacity: 0.7; }
}

/* ===== 对话区 ===== */
/* ===== 对话区：白画布 + 非对称语法（v12 重做）=====
   参考 ChatGPT iOS：用户消息有气泡，AI 回复没有气泡——「非对称就是语法」。
   上一版的灰画布（#EDEDED）+ 白泡 + 重投影是「对话双方都穿盔甲」，
   既费眼神又让黑底回答泡显得过重。白画布上：
   - AI 提问 = 纯文字 + 小头像，阅读像看一页稿子（Linear 的「画布即留白」）
   - 用户回答 = 黑材质泡，是页面里唯一的深色实体，视觉重心自然落在「我的作答」
   明度阶梯：白画布 → 灰填充控件(#F5F5F5) → 黑泡，三级，无需第四级。 */
.chat-area {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  height: 0;
  box-sizing: border-box;
  padding: 18rpx 24rpx 18rpx;
  overflow: hidden;
  background: #FFFFFF;
}
.round-block { margin-bottom: 32rpx; }

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 0;
}
.empty-mascot { width: 220rpx; height: 220rpx; margin-bottom: 36rpx; }
.empty-title { font-size: 34rpx; font-weight: $weight-semibold; color: $text-1; margin-bottom: 14rpx; }
.empty-tip { font-size: 26rpx; color: $text-3; }

/* ===== 提问：无气泡，编辑式排版 ===== */
.q-bubble {
  display: flex;
  align-items: flex-start;
  margin-bottom: 18rpx;
  animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
/* 头像：缩小到 56rpx 纯色描边圆，是「发言人标记」而非「头像卡」
   （ChatGPT 用 24pt 小黑点，同一思路：存在感让位给文字） */
.q-avatar {
  width: 56rpx;
  height: 56rpx;
  flex-shrink: 0;
  margin-right: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  border-radius: 50%;
}
.q-avatar-img { width: 100%; height: 100%; display: block; }
.q-body { flex: 1; min-width: 0; max-width: 92%; }

/* meta 行：名字+类型+追问 三档字阶 */
.q-meta {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
  flex-wrap: wrap;
  margin-bottom: 8rpx;
}
.q-name {
  font-size: 24rpx;
  font-weight: $weight-semibold;
  color: $text-3;
  letter-spacing: 0.5rpx;
}
/* 题型/追问：浅灰填充小标记，mono 字体带一点「档案标签」感 */
.q-type {
  font-size: 20rpx;
  color: $text-3;
  letter-spacing: 0.5rpx;
}
.q-follow-up {
  font-size: 20rpx;
  color: $accent-deep;
  font-weight: $weight-semibold;
  letter-spacing: 0.5rpx;
}

/* 提问正文：没有气泡，就是排版良好的文字本身。
   去掉白底/描边/投影后，阅读节奏完全由字阶和间距承担——
   这正是 ChatGPT iOS「model 侧无 bubble」的做法，长题干读起来最省力。
   题干是本页字号最大的文字（30rpx），用户回答反而是 28rpx：
   「问题大、回答小」的层级暗示——你的任务是把题答好。 */
.q-content {
  position: relative;
  font-size: 30rpx;
  color: $text-1;
  line-height: 1.72;
  font-weight: $weight-medium;
  letter-spacing: 0.2rpx;
  padding: 4rpx 0 2rpx;
  word-break: break-word;
  white-space: pre-wrap;
  display: block;
}

.q-content.fs-small { font-size: 27rpx; line-height: 1.62; }
.q-content.fs-medium { font-size: 30rpx; line-height: 1.7; }
.q-content.fs-large { font-size: 35rpx; line-height: 1.78; }
.a-content.fs-small { font-size: 27rpx; line-height: 1.62; }
.a-content.fs-medium { font-size: 30rpx; line-height: 1.7; }
.a-content.fs-large { font-size: 35rpx; line-height: 1.78; }

/* "播报"动作：浅灰填充小胶囊，是题干下方的一个「动作」而非装饰物。
   空闲态足够安静；播放时变黑材质，成为页面里第二个深色实体（第一个是用户回答） */
.q-actions { margin-top: 16rpx; display: flex; gap: 12rpx; flex-wrap: wrap; }
.tts-pill {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 22rpx;
  background: $bg-fill;
  border: 1rpx solid transparent;
  border-radius: $radius-pill;
  transition:
    background 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    border-color 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    box-shadow 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}
.tts-pill-icon { width: 26rpx; height: 26rpx; flex-shrink: 0; }
.tts-pill-text {
  font-size: 23rpx;
  font-weight: 600;
  color: #3D3D3D;
  line-height: 1.3;
  transition: color 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}
/* 播放中：黑材质（与首页主按钮同语言），视觉锚点一眼可寻 */
.tts-pill.playing {
  border-color: transparent;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 8rpx 20rpx rgba(26, 26, 26, 0.25);
  animation: chipPop 0.36s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.tts-pill.playing .tts-pill-text { color: #FFFFFF; }
/* 暂停态：白底但描边加深，与"可继续"语义区分 */
.tts-pill.paused { border-color: rgba(26, 26, 26, 0.12); }

/* ===== 回答气泡（右对齐、黑材质，页面唯一的深色实体）=====
   非对称语法的另一半：AI 侧无容器，用户侧是实体。白画布上这颗黑泡
   是整页的视觉重心，也是「我的作答」的存在感来源。
   字号比题干小一档（28 vs 30）：问题是主角，作答是对问题的回应。 */
.a-bubble {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-bottom: 18rpx;
  animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.a-content {
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  color: #FFFFFF;
  border-radius: $radius-md $radius-md 6rpx $radius-md;
  padding: 20rpx 26rpx;
  max-width: 82%;
  font-size: 28rpx;
  line-height: 1.68;
  font-weight: $weight-medium;
  box-sizing: border-box;
  word-break: break-word;
  white-space: pre-wrap;
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 12rpx 28rpx rgba(26, 26, 26, 0.22);
}
.a-meta { margin-top: 10rpx; font-size: 20rpx; color: $text-3; margin-right: 8rpx; }

@keyframes slideUpFade {
  0%   { opacity: 0; transform: translateY(20rpx); }
  100% { opacity: 1; transform: translateY(0); }
}

/* ===== 思考中：去卡片，就是一行小点 + 文字 =====
   上一版是灰画布上的白卡，现在画布变白，白卡等于隐形卡；
   且提问侧已经全面去气泡，思考态理应跟上同一语法。 */
.thinking-bubble {
  display: flex;
  align-items: center;
  padding: 6rpx 0;
  margin: 0 0 32rpx 74rpx;
  width: fit-content;
  max-width: calc(100% - 74rpx);
  box-sizing: border-box;
  animation: slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.thinking-dots { display: flex; gap: 8rpx; margin-right: 16rpx; }
.dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: $ink;
  animation: bounce 1.4s infinite ease-in-out both;
}
.dot:nth-child(1) { animation-delay: -0.32s; }
.dot:nth-child(2) { animation-delay: -0.16s; }
@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); opacity: 0.5; }
  40% { transform: scale(1); opacity: 1; }
}
.thinking-text { font-size: 26rpx; color: $text-3; }

/* ===== AI 免责声明 ===== */
.ai-disclaimer {
  display: flex;
  justify-content: center;
  padding: 16rpx 40rpx 4rpx;
  text-align: center;
}
.ai-disclaimer text {
  font-size: 20rpx;
  /* 白画布上回到 $text-4：它本就是「存在但不抢戏」的注脚 */
  color: $text-4;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

/* ===== 输入区域：托盘 ===== */
.input-area {
  position: relative;
  z-index: 10;
  flex-shrink: 0;
  box-sizing: border-box;
  background: #FFFFFF;
  border-top: 1rpx solid $border-glass;
  padding: 18rpx 24rpx 0;
  padding-bottom: calc(18rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

/* 计时器：mono 数字 + 跳动红点，收进凹陷小托座
   它是「这道题的节拍器」，不该浮在空中，但也不能抢戏 */
.timer-chip {
  display: inline-flex;
  align-items: center;
  gap: 12rpx;
  align-self: center;
  margin: 0 auto 14rpx;
  padding: 8rpx 24rpx;
  background: $bg-fill;
  border-radius: $radius-pill;
  box-shadow: inset 0 1rpx 3rpx rgba(26, 26, 26, 0.06);
}
.timer-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: $danger;
  display: inline-block;
  animation: pulse 1.2s infinite ease-in-out;
}
.timer-text {
  font-family: $font-mono;
  font-size: 24rpx;
  color: $ink;
  font-weight: $weight-bold;
  font-variant-numeric: tabular-nums;
  letter-spacing: 1rpx;
}

/* ===== 输入栏：凹陷字段 + 凸起按键（v13 材质版）=====
   质感来自「凿」与「凸」的对比，而不是堆投影：
   - composer 是被托盘「凿」下去的字段：浅灰底 + 顶沿内凹阴影 + 底沿内亮边，
     像铣出来的输入槽，手指落点天然被凹槽引导
   - 模式钮/发送键是「凸」在字段之上的按键：白底渐变 + 顶亮边 + 贴地投影
   - 聚焦时字段点亮（升白 + 描边加深），像槽底被照亮
   这是实体键盘/计算器按键的语言，纯黑体系里最出质感的一套。 */
.composer {
  display: flex;
  align-items: flex-end;
  gap: 8rpx;
  min-height: 96rpx;
  padding: 10rpx 10rpx 10rpx 12rpx;
  background: $bg-fill;
  border: 1rpx solid rgba(26, 26, 26, 0.05);
  /* 48rpx = 单行(96rpx)的一半高 → 单行仍是胶囊观感；多行时退化为圆角矩形 */
  border-radius: $radius-xl;
  box-sizing: border-box;
  /* 内凹字段：顶沿压阴影 + 底沿受光，两头一出就是「槽」 */
  box-shadow:
    inset 0 2rpx 4rpx rgba(26, 26, 26, 0.07),
    inset 0 -1rpx 0 rgba(255, 255, 255, 0.9);
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.composer.focused {
  /* 聚焦：槽底点亮，描边加深，内凹收浅——「灯打开了」 */
  background: #FCFCFC;
  border-color: rgba(26, 26, 26, 0.16);
  box-shadow:
    inset 0 1rpx 3rpx rgba(26, 26, 26, 0.05),
    inset 0 -1rpx 0 rgba(255, 255, 255, 1),
    0 1rpx 8rpx rgba(26, 26, 26, 0.05);
}

/* 模式切换：凸起的白键圆钮（与发送键同语言），在凹陷字段上清晰可辨 */
.mode-btn {
  width: 64rpx;
  height: 64rpx;
  /* 底对齐下补偿：64+6=70，中心距底 38rpx，与文本块(76rpx)中心齐平 */
  margin-bottom: 6rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #F4F4F4 100%);
  border: 1rpx solid rgba(26, 26, 26, 0.08);
  border-radius: 50%;
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 1),
    0 1rpx 3rpx rgba(26, 26, 26, 0.10),
    0 3rpx 8rpx rgba(26, 26, 26, 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-sizing: border-box;
  transition: background 0.2s ease, transform 0.15s ease, border-color 0.2s ease, box-shadow 0.15s ease;
}
.mode-btn:active {
  transform: scale(0.94);
  /* 按下：凸键压回槽里，高光收掉 */
  box-shadow: inset 0 1rpx 3rpx rgba(26, 26, 26, 0.08);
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

.input-wrapper {
  flex: 1;
  min-width: 0;
  padding: 0 8rpx;
  box-sizing: border-box;
}
/* 文本域：单行 18+40+18=76rpx（与发送键等高），随内容增高，超 5 行后内部滚动 */
.text-input {
  display: block;
  width: 100%;
  min-height: 76rpx;
  max-height: 260rpx;
  padding: 18rpx 0;
  line-height: 40rpx;
  font-size: 29rpx;
  color: $text-1;
  font-weight: $weight-medium;
  background: transparent;
  border: none;
  box-sizing: border-box;
}
.voice-area {
  flex: 1;
  min-width: 0;
  /* 与文字模式的文本域/发送键同高（76rpx）：切换模式时 composer 高度不变，
     左侧模式钮与右侧语音键高度一致，不会出现「一边高一边矮」 */
  height: 76rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}
/* 自定义组件宿主节点（<voice-button>）才是 .voice-area 的真正 flex 子项，
   组件内部 .voice-btn 的 flex:1 作用不到宿主上（宿主默认 block、不伸展），
   导致黑键缩成内容宽的"孤岛"漂在白胶囊中间。让宿主撑满，.voice-btn 再填满宿主。 */
.voice-area voice-button {
  display: block;
  width: 100%;
}

/* 发送键：凸起的圆键。未激活=白键灰箭头（还不能发），激活=黑材质白箭头。
   未激活态必须与模式钮同语言（白键），否则在凹陷字段里一颗灰圆像坏的 */
.send-btn {
  width: 76rpx;
  height: 76rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #F2F2F2 100%);
  border: 1rpx solid rgba(26, 26, 26, 0.08);
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 1),
    0 1rpx 3rpx rgba(26, 26, 26, 0.10),
    0 4rpx 10rpx rgba(26, 26, 26, 0.07);
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out,
              background 0.25s ease, box-shadow 0.2s ease, border-color 0.2s ease;
  box-sizing: border-box;
}
.send-icon {
  width: 36rpx;
  height: 36rpx;
  display: block;
}
.send-btn.active {
  /* 输入栏里唯一的主行动：黑材质圆钮（与首页主按钮同一语言） */
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  border-color: transparent;
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 4rpx 12rpx rgba(26, 26, 26, 0.28);
}
.send-btn.active:active {
  transform: scale(0.92);
}
.send-btn.loading {
  opacity: 0.55;
}

/* ===== 识别预览：浅灰填充面板（与 composer 同表面阶梯） ===== */
.recognized-preview {
  background: $bg-fill;
  border-radius: $radius-md;
  padding: 22rpx 26rpx;
  margin-top: 16rpx;
}
.recognized-text {
  font-size: 28rpx;
  color: $text-1;
  display: block;
  margin-bottom: 16rpx;
  line-height: 1.6;
}
.recognized-actions { display: flex; justify-content: flex-end; gap: 16rpx; }
.recognized-btn {
  font-size: 26rpx;
  color: $text-3;
  padding: 6rpx 4rpx;
  transition: all 0.2s ease;
}
.recognized-btn.primary {
  color: $accent-deep;
  font-weight: $weight-semibold;
  padding: 6rpx 12rpx;
  background: $bg-fill;
  border-radius: $radius-pill;
}

</style>
