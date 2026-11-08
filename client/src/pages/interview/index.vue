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
    <!-- scroll-with-animation 绑定「是否正在打字」：
         打字时每 4 拍（128ms）就要重定位一次气泡底部，而微信的平滑滚动
         动画固定 300ms —— 等于每 128ms 打断并重启一次 300ms 的动画，
         滚动永远追不上，肉眼可见地顿挫抖动。
         所以打字期间关掉动画（瞬时定位反而跟手），演完后由 stopTyping
         补一次平滑滚动，让气泡稳稳落在底部。
         throttle 保持 true（默认 16ms）：v32 起本页有了 @scroll 监听
         （用于判断「用户是否已自行上滑」），但该处理器只写普通变量、
         仅在布尔翻转时才写 ref，16ms 节流足以吞掉合成滚动的高频事件，
         又不会让"滚出底部"的判定延迟可观。 -->
    <scroll-view
      scroll-y
      class="chat-area"
      :scroll-into-view="scrollToId"
      :scroll-with-animation="!typingKeyReactive"
      :throttle="true"
      @scroll="onChatScroll"
    >
      <view v-if="interviewStore.rounds.length === 0 && !interviewStore.isLoading" class="empty-state">
        <image class="empty-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
        <!-- 恢复失败（v24）：给明确出口，而不是停在「正在准备开场白...」假加载态 -->
        <template v-if="resumeFailed">
          <text class="empty-title">这场面试没能恢复</text>
          <text class="empty-tip">会话可能已在别处结束，或网络暂时不可用</text>
          <view class="empty-actions">
            <view class="btn btn-primary btn-sm empty-btn" hover-class="hover-press" @click="goToConfigFromFail">重新开始一场</view>
            <view class="btn btn-outline btn-sm empty-btn" hover-class="hover-press" @click="goHomeFromFail">返回首页</view>
          </view>
        </template>
        <template v-else>
          <text class="empty-title">准备开始</text>
          <text class="empty-tip">面霸君正在准备开场白...</text>
        </template>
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
        <!-- 首题（idx===0 且页面刚进入）已在打字机逐字揭示，不再叠加位移淡入，
             否则从配置页跳进来会「闪一下」；后续新题才播入场动画 -->
        <view class="q-bubble" :class="{ 'no-anim': idx === 0 && isFirstQuestionTyping }">
          <view class="q-avatar">
            <image class="q-avatar-img" src="/static/ip_mianba_smile.png" mode="aspectFit" />
          </view>
          <view class="q-body">
            <view class="q-meta">
              <text class="q-name">面霸君</text>
              <text class="q-type" v-if="round.questionType && round.questionType !== '专业知识'">{{ round.questionType }}</text>
            </view>
            <view class="q-content" :class="['fs-' + fontSize, { 'is-typing': isTyping('r' + (idx + 1)) }]">
              <text>{{ typedText('r' + (idx + 1), round.question) }}</text>
              <!-- 打字光标（v32）：改为 .q-content.is-typing::after 的零宽竖线，
                   不再是追加在字尾的行内文字节点。
                   旧实现把 «▍» 当 inline text 拼在最后 —— 它**占用排版宽度**：
                   一行刚好填满时，光标被挤到下一行 → 气泡当场高出一行；下一字进来后
                   文字重排、光标又缩回上一行 → 气泡再缩回去。于是**每到一个换行点，
                   气泡就「长一下、缩回去」抖一次**，滚动条随之跳动（流式文字最常见的抖动源）。
                   零宽伪元素（width:0 + border-right）保留墨线视觉，layout 宽度恒为 0，
                   气泡高度只随文字单调增长，不再回跳。 -->
            </view>
            <view class="q-actions" v-if="showAudio">
              <!-- v32 bug 修复：paused 必须**同时**要求"这一条正是当前播报条"。
                   旧写法 `paused: audioPaused` 只判断全局暂停标记 ——
                   整个页面有 N 条播报胶囊（每道题 + 每条追问各一枚），
                   只要当前那条被暂停，**所有**胶囊都会被挂上 .paused（描边加深），
                   看起来像是"每一条都在暂停状态"。多句并发/长对话时尤其明显。
                   现在改为 playingTag === 本条 && audioPaused，与 playing 同源判定。 -->
              <view class="tts-pill" :class="{ playing: playingTag === 'q' + idx, paused: playingTag === 'q' + idx && audioPaused, played: isPlayed('q' + idx) }" hover-class="hover-press" @click="playQuestion(round.question, 'q' + idx)">
                <!-- v28：播报中/暂停两态用 morph-icon 播放 播放↔暂停 的变形帧；
                     空闲态（还没点过）仍是静态灰喇叭，不参与变形。
                     两态图标颜色相反（黑材质底上白图标 / 白底上黑图标），
                     故用 frames + frames-alt 双序列 + 透明度交叉淡入。 -->
                <morph-icon
                  v-if="playingTag === 'q' + idx"
                  class="tts-pill-icon"
                  frames="play-pause"
                  frames-alt="play-pause-white"
                  :active="!audioPaused"
                  :fallback="ICONS['play']"
                  :fallback-alt="ICONS['pause-white']"
                />
                <image v-else class="tts-pill-icon" :src="ICONS['volume-deep']" mode="aspectFit" />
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

        <!-- 本轮 AI 点评：让「AI 刚听完我的回答、给出了判断」变成看得见的事。
             黑卡上的浅色细条（不是气泡），左竖线 + 分数 + 一句点评，克制不抢题面。 -->
        <view class="round-fb" v-if="round.userAnswer && hasRoundFeedback(round)">
          <view class="round-fb-mark"></view>
          <view class="round-fb-body">
            <view class="round-fb-head">
              <text class="round-fb-label">AI 点评</text>
              <text class="round-fb-score" v-if="roundAvg(round)">{{ roundAvg(round) }}<text class="round-fb-score-max"> / 10</text></text>
            </view>
            <text class="round-fb-text" v-if="round.roundComment">{{ round.roundComment }}</text>
          </view>
        </view>

        <!-- 追问列表 -->
        <template v-for="(fu, fIdx) in round.followUps" :key="'fu-' + fIdx">
          <!-- v32：追问气泡加 .is-follow-up —— 此前追问与主问题长得**完全一样**，
               唯一的区别是 meta 行里那枚「追问 1/2」小标签（19rpx 灰底）。
               滚动浏览时那一行很容易被跳过，于是「这题为什么又问一遍」的困惑
               常出现在连续追问里。现在用三个层次一起说明"这是同一条追问链"：
                 · 头像缩一档并降透明度（发言人仍是同一个，但退为次要）
                 · 竖线引文改浅（主问题 0.58→0.16，追问 0.34→0.10）
                 · 整体左缩 20rpx（"从属于上一题"的空间语义）
               不做背景块/不做卡片 —— 本页语法是"纸面引文"，加底色会造出
               第三种容器层级，与设计系统的「层次只靠描边或浅填充」相冲突。 -->
          <view class="q-bubble is-follow-up">
            <view class="q-avatar">
              <image class="q-avatar-img" src="/static/ip_mianba_smile.png" mode="aspectFit" />
            </view>
            <view class="q-body">
              <view class="q-meta">
                <text class="q-name">面霸君</text>
                <text class="q-follow-up">追问 {{ fIdx + 1 }}/2</text>
              </view>
              <view class="q-content" :class="['fs-' + fontSize, { 'is-typing': isTyping(`r${idx + 1}-fu${fIdx + 1}`) }]">
                <text>{{ typedText(`r${idx + 1}-fu${fIdx + 1}`, fu.question) }}</text>
              </view>
              <view class="q-actions" v-if="showAudio">
                <view class="tts-pill" :class="{ playing: playingTag === 'q' + idx + '-fu' + fIdx, paused: playingTag === 'q' + idx + '-fu' + fIdx && audioPaused, played: isPlayed('q' + idx + '-fu' + fIdx) }" hover-class="hover-press" @click="playQuestion(fu.question, 'q' + idx + '-fu' + fIdx)">
                  <!-- 与主问题同款：播报中/暂停两态走 morph-icon 变形，空闲态保持静态灰喇叭 -->
                  <morph-icon
                    v-if="playingTag === 'q' + idx + '-fu' + fIdx"
                    class="tts-pill-icon"
                    frames="play-pause"
                    frames-alt="play-pause-white"
                    :active="!audioPaused"
                    :fallback="ICONS['play']"
                    :fallback-alt="ICONS['pause-white']"
                  />
                  <image v-else class="tts-pill-icon" :src="ICONS['volume-deep']" mode="aspectFit" />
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
          <!-- 追问的 AI 点评：与主回答同一语言 -->
          <view class="round-fb" v-if="fu.userAnswer && hasRoundFeedback(fu)">
            <view class="round-fb-mark"></view>
            <view class="round-fb-body">
              <view class="round-fb-head">
                <text class="round-fb-label">AI 点评</text>
                <text class="round-fb-score" v-if="roundAvg(fu)">{{ roundAvg(fu) }}<text class="round-fb-score-max"> / 10</text></text>
              </view>
              <text class="round-fb-text" v-if="fu.roundComment">{{ fu.roundComment }}</text>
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
            <view class="q-content" :class="['fs-' + fontSize, { 'is-typing': isTyping(`r${idx + 1}-end`) }]">
              <text>{{ typedText(`r${idx + 1}-end`, round.endingRemark) }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- AI思考中（v32）：文案随时长三档递进（见 thinkingText），
           长等待补一行安抚副行；三点波浪节奏放慢到 1.4s（原 1.4s 但
           关键帧分布偏"急"，改为整周期内缓起缓落，读作"在想"而不是"在转"） -->
      <view v-if="interviewStore.isLoading" class="thinking-bubble">
        <view class="thinking-dots">
          <view class="dot"></view>
          <view class="dot"></view>
          <view class="dot"></view>
        </view>
        <view class="thinking-body">
          <text class="thinking-text">{{ thinkingText }}</text>
          <text class="thinking-hint" v-if="thinkingHint">{{ thinkingHint }}</text>
        </view>
      </view>

      <view id="chat-bottom" style="height: 1rpx;"></view>
    </scroll-view>

    <!-- 输入区域 -->
    <view class="input-area">
      <!-- 回到底部（v32）：用户向上翻阅历史时自动跟随让位，由这枚浮标给他出口。
           为什么需要它：长对话里用户上滑重读上一题后，新消息仍在到达；若不给按钮，
           用户只能自己一路划回去（且分不清"现在到底是不是最新"）。
           ⚠️ 定位：挂在 .input-area 内部（该容器 position:relative + z-index:10），
           bottom:100% 让它正好**贴在输入托盘上方**，随托盘高度（计时 chip 有无、
           键盘弹起）自动跟着走 —— 若改成相对整页 bottom 定值，托盘一变高就会被压住。
           形态：白胶囊 + 灰箭头，热区 88rpx=44pt；进出走 fadeIn（不位移），
           避免与滚动的像素抢注意力。 -->
      <view v-if="chatDetached" class="back-to-bottom" hover-class="hover-press" @click="backToBottom">
        <image class="back-to-bottom-icon" :src="ICONS['chevron-down-gray']" mode="aspectFit" />
        <text class="back-to-bottom-text">回到最新</text>
      </view>

      <!-- 计时器（顶部居中） -->
      <view v-if="interviewStore.config?.timer_enabled && timer > 0" class="timer-chip">
        <text class="timer-dot"></text>
        <text class="timer-text">{{ formatTime(timer) }}</text>
      </view>

      <!-- 统一输入条：一个圆角胶囊内排 模式钮 + 输入/语音 + 发送键（AI 对话产品标准构图）。
           关键：input 必须用 <view> 包一层，否则微信小程序原生 input 在 flex 容器里会换行独占一行 -->
      <view class="composer" :class="{ focused: inputFocused }">
        <!-- 模式切换：文字模式显示话筒（点击转语音），语音模式显示键盘（点击转文字）；AI 处理期间禁用防误触。
             v28：改用 morph-icon —— 话筒↔键盘之间播放 morphicons 烘焙的变形帧，
             切换时话筒的机身会"长"成键盘的外框，比硬切换更能说明"模式变了"。 -->
        <view
          class="mode-btn"
          :class="{ disabled: interviewStore.isLoading }"
          hover-class="hover-press"
          @click="!interviewStore.isLoading && setMode(interviewStore.answerMode === 'text' ? 'voice' : 'text')"
        >
          <morph-icon
            class="mode-icon"
            frames="mic-keyboard"
            :active="interviewStore.answerMode === 'voice'"
            :fallback="interviewStore.answerMode === 'text' ? ICONS.mic : ICONS.keyboard"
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
            confirm-type="send"
            :confirm-hold="true"
            @focus="inputFocused = true"
            @blur="inputFocused = false"
            @confirm="sendAnswer"
          />
        </view>
        <view v-else class="voice-area">
          <!-- 语音识别结果直接填进下方的输入框（自动切回文字模式），可改可发 —— 不另造预览层 -->
          <voice-button :disabled="interviewStore.isLoading" @result="onVoiceResult" @error="onVoiceError" />
        </view>

        <!-- 发送键：胶囊内整圆，无输入时浅灰底灰箭头，有输入时黑实底白箭头（激活态才提亮）。
             ⚠️ disabled 必须真的拦住点击（v31 修复）：
             此前只切了图标与 class，@click 仍然触发 sendAnswer ——
             用户在「AI 思考中」点发送，会走到 submitAnswer 的早退分支。
             配合 sendAnswer 的「受理才清空」，现在两条路径都不会丢输入；
             这里再补 disabled 让"不可点"与"看起来不可点"一致（避免无谓的点按与 toast 打扰）。 -->
        <view
          v-if="interviewStore.answerMode === 'text'"
          class="send-btn"
          :class="{ active: inputText.trim() && !interviewStore.isLoading, loading: interviewStore.isLoading }"
          hover-class="hover-press"
          @click="!interviewStore.isLoading && sendAnswer()"
        >
          <image class="send-icon" :src="inputText.trim() && !interviewStore.isLoading ? ICONS['arrow-up'] : ICONS['arrow-up-muted']" mode="aspectFit" />
        </view>
      </view>

      <!-- 识别结果直接进输入框，本页不再有独立预览层（旧的 .recognized-* 已删除） -->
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
// 显式引入：模板直接用了 <voice-button> 与 <morph-icon>，原先靠全局注册兜底。
// 全局 usingComponents 已删除，补 import 后行为不变且不再拖累其它 11 个页面。
import VoiceButton from '@/components/voice-button/voice-button.vue'
import MorphIcon from '@/components/morph-icon/morph-icon.vue'
import { replace, tab, relaunch, NAV } from '@/utils/nav'
import { isOverloadError, showOverloadNotice } from '@/utils/serviceNotice'

const interviewStore = useInterviewStore()

const inputText = ref('')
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
/* 必须在 setup 期间同步读一次设置，不能只放在 onMounted。
   原因：下方「自动接播」watcher 带 immediate，它在 setup 期间【同步】执行；
   而首题在配置页 startInterview 时就已经写进 store.rounds 了 ——
   也就是说 immediate 回调触发时 rounds.length 已经是 1。
   若此刻 voiceEnabled 还是 ref 默认值 true，用户在设置页关闭的
   「语音播报」对首题完全无效（实测复现：关掉播报后首题照样出声）。
   onMounted 里的那次调用保留，用于「从设置页返回」时重新读取（见 onShow 同理）。 */
loadVoiceEnabled()

/* ===== 自定义导航栏几何：真实状态栏高度 + 微信胶囊避让 =====
   全局 CSS 变量 --status-bar-height 是写死的 44px 兜底值，旧版把它乘 2 导致：
   1) 「结束」按钮钻到微信胶囊按钮下面
   2) 顶栏 padding 双倍、对话区顶边算错（消息钻进顶栏底下）
   这里用 getMenuButtonBoundingClientRect 实测，异常时回退安全默认值 */
/* 几何必须在首帧就是真实值：初始化在模块级同步执行，而不是丢到 onMounted。
   否则首帧用假几何渲染、onMounted 后再跳到真几何，整页内容会跟着跳一下
   —— 就是从配置页进来时那一下「闪烁」的主要来源。 */
const measureNavMetrics = () => {
  const def = { statusBar: 44, capsuleGap: 96 }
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
    return { statusBar, capsuleGap }
  } catch (e) { return def }
}
const navMetrics = ref(measureNavMetrics())
const initNavMetrics = () => { navMetrics.value = measureNavMetrics() }
const topBarStyle = computed(() => ({ paddingTop: navMetrics.value.statusBar + 'px' }))
const navBarStyle = computed(() => ({ paddingRight: navMetrics.value.capsuleGap + 'px' }))

/* 自动滚动到底部：scroll-into-view 只在值变化时触发，
   必须「清空 → 下一帧再赋值」才能在每条新消息后重新生效（旧实现是常量，只滚一次） */
const scrollToId = ref('chat-bottom')
let scrollTimer = null

/* ===== v32 滚动锚定：不要抢走用户正在读的内容 =====
 * 症状：用户在 AI 说完一段后向上翻、重读前面的题，此时
 *   · 打字机每 4 拍（128ms）一次 scrollToBottom
 *   · isLoading 翻转一次 scrollToBottom
 *   · rounds.length 变化再一次
 * 三条路径都会把用户从"正在读的第 2 轮"直接弹到列表最底部。
 * 对长对话来说这就是"正在看的内容被顶飞"，是聊天页最伤体验的一类缺陷。
 *
 * 修法（纯展示层，不碰任何业务状态）：
 *   1. 用 @scroll 的 scrollTop/scrollHeight + 实测视口高，判断"是否贴着底部"；
 *   2. 贴底 → 照常跟随（这是绝大多数时刻，行为与改动前完全一致）；
 *   3. 不贴底 → chatDetached=true，**自动滚动让位**，改由右下角「回到底部」按钮
 *      让用户自己决定什么时候回去（用户意图优先，且给出可见的出口）。
 *
 * ⚠️ 判定必须避开程序化滚动：scrollToBottom 自己也会产生 scroll 事件，
 *    若不设抑制窗口，一次自动滚动就会被误读成"用户离开底部"，
 *    然后自动跟随永久失效（比原来的抖动更糟）。故滚动的 400ms 内不判定。
 * ⚠️ 视口高用 selectorQuery 实测一次；拿不到（iCloud/低版本）时 nearBottom
 *    恒为 true → 退化为改动前的行为，绝不因为量不到就锁死滚动。 */
const chatDetached = ref(false)
let chatViewH = 0
let suppressScrollDetectUntil = 0
// 首帧视口测量的延迟定时器：卸载时必须取消，否则回调仍会跑一次 selectorQuery
let measureTimer = null

const measureChatViewport = () => {
  try {
    uni.createSelectorQuery()
      .select('.chat-area')
      .boundingClientRect((rect) => {
        if (rect && rect.height > 0) chatViewH = rect.height
      })
      .exec()
  } catch (e) { /* 量不到就退化为「始终跟随」 */ }
}

const onChatScroll = (e) => {
  const d = (e && e.detail) || {}
  // 程序化滚动窗口内不判定（见上方说明）
  if (Date.now() < suppressScrollDetectUntil) return
  const top = Number(d.scrollTop)
  const h = Number(d.scrollHeight)
  if (!Number.isFinite(top) || !Number.isFinite(h) || !chatViewH) {
    // 数据不全：保持"跟随"，不制造误判
    if (chatDetached.value) chatDetached.value = false
    return
  }
  // 距底 96rpx≈48px 以内算贴底（约一行文字，符合"我还在看最新"的直觉）
  const near = top + chatViewH >= h - 48
  const next = !near
  if (next !== chatDetached.value) chatDetached.value = next
}

const scrollToBottom = async (force = false) => {
  // 用户已上滑查看历史：自动跟随让位（force=true 用于用户自己的明确动作）
  if (chatDetached.value && !force) return
  chatDetached.value = false
  suppressScrollDetectUntil = Date.now() + 400
  scrollToId.value = ''
  await nextTick()
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => { scrollToId.value = 'chat-bottom' }, 60)
}
/* 「回到底部」：用户显式要求，强制滚回并恢复自动跟随 */
const backToBottom = () => {
  chatDetached.value = false
  scrollToBottom(true)
}

/* 页面是否已卸载（P1 修复，2026-10-11）。
   本页有若干「用户手势里发起、却在页面卸载后才 resolve」的长任务：
     · submitAnswer 的 SSE（AI 最长 60s）
     · 面试结束分支的两个串行 setTimeout（打字剩余时长 + 1.2s 停留）
   没有这个标记时，用户提交后立刻返回，几秒后会被**强行 redirectTo 到报告页** ——
   而那时用户已经在首页了。所有 await 之后与延迟回调开头都必须判它。 */
let destroyed = false
// 面试结束收尾的两个定时器（卸载时必须取消，否则在别的页面里触发跳转）
let endTimer1 = null
let endTimer2 = null
/* 三个"有新内容"的触发点（新轮次 / 新追问 / 进入思考态）统一走 scrollToBottom。
   它们只在「用户仍贴着底部」时生效 —— 见上方 chatDetached 的说明。 */
watch(() => interviewStore.rounds.length, () => { scrollToBottom() })
watch(() => {
  const last = interviewStore.rounds[interviewStore.rounds.length - 1]
  return last ? last.followUps.length : 0
}, () => { scrollToBottom() })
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
/* 当前正在逐字揭示的气泡 key（响应式）。
   typingKey 是普通变量、模板读不到；光标的 v-if 需要响应式驱动，另存一份。 */
const typingKeyReactive = ref('')
let typingScrollAcc = 0
const TYPE_INTERVAL = 32       // 每 32ms 推进一次：≈31 字/秒，接近真人语速
const TYPE_CHARS_PER_TICK = 1  // 每拍 1 字（中文）

/* ===== v30 打字节奏：分段提速，取代「整段匀速加速」=====
   旧实现（用户实锤「刚进去文字就出来一大半」）：
     const speedup = text.length > 60 ? Math.ceil(text.length / 60) : 1
     const step    = Math.max(1, speedup)
   一段 120 字的题面 → speedup = 2 → 每 32ms 刷 2 字 ≈ 62 字/秒，
   是真人语速（≈5 字/秒）的 12 倍。结果是「打字机」在视觉上完全失效：
   用户看到的是一段已经铺满的文字在快速收尾，只剩尾部一截还在动 ——
   恰好就是用户截图里描述的现象。

   为什么不能简单地把 speedup 调小：
     那样超长文本（AI 有时输出 200+ 字的结束语/追问）会演十几秒，
     用户干等，且期间无法作答。所以"长文本要收敛时长"这个需求本身是对的，
     错的是「从头就匀速全速」。

   现方案：分段提速（progressive），具体公式见 typingPlanOf()。
   要点：前 60 字一律 1 字/拍（真人语速），之后才逐步加速且**上限 3**。
   于是所有文本的开头都是真的"正在说话"，只有超长段落的尾部才加速收敛。 */

/* 本段打字的总时长与起始时刻：用于「还要多久演完」的精确估算。
   为什么必须由本页自己记账、而不能去读 store.lastTyped：
   消费 lastTyped 的 watcher 是 pre-flush 微任务，它排在 await 续体之前 ——
   等 submitAnswer 里 `await store.submitAnswer(...)` 返回时，lastTyped 早已被
   watcher 置空，读到的永远是 null（实测复现），于是「结束语还在逐字、
   遮罩却立刻盖上」的 bug 会稳定复现。改为本页自己记时间账，
   与 watcher 的消费时序彻底解耦。 */
let typingTotalMs = 0
let typingStartedAt = 0

/* 打字收尾：清定时器 + 补一次平滑滚动到底。
   必须在这里补滚：滚动动画在打字期间是关掉的（见模板 :scroll-with-animation），
   不补这一下，气泡最后一行会停在视口外一点点。 */
const stopTyping = () => {
  clearTypingTimer()
  scrollToBottom()
}

const clearTypingTimer = () => {
  if (typingTimer) { clearInterval(typingTimer); typingTimer = null }
  typingKey = null
  typingKeyReactive.value = ''
  typingTotalMs = 0
}

// 立即展示全部未完成的打字内容（发回答/结束面试/页面销毁时调用）
const flushTyping = () => {
  if (!typingTimer) return
  clearTypingTimer()
  Object.keys(typedMap).forEach((k) => { delete typedMap[k] })
}

/* 当前这段打字「还需要多久才演完」（ms）。
   由 startTyping 记账的总额减去已流逝时间得出；没有在打字时返回 0。 */
const typingRemainingMs = () => {
  if (!typingTimer || !typingTotalMs) return 0
  const elapsed = Date.now() - typingStartedAt
  return Math.max(0, typingTotalMs - elapsed)
}

// typedText(key, full)：打字进行中返回已揭示的前缀，否则返回全文
const typedText = (key, full) => {
  if (!full) return full
  return Object.prototype.hasOwnProperty.call(typedMap, key) ? typedMap[key] : full
}

// 某条气泡是否正在逐字揭示（打字光标的显隐依据）
const isTyping = (key) => typingKeyReactive.value === key

/* 首题是否正在打字：此时气泡内容正逐字揭示，本身就是最强的「内容在出现」反馈，
   再叠加 msgIn 位移+淡入会闪一下（从配置页跳进来的第一眼）。
   后续新题不在此列，照常播入场动画 */
const isFirstQuestionTyping = computed(() =>
  Object.prototype.hasOwnProperty.call(typedMap, 'r1')
)

// 预估一段文本的打字总时长（ms）。startTyping 用它记账（单一公式来源），
// typingRemainingMs 再据此减去已流逝时间得出「还要多久演完」。
//
// v30：必须与 startTyping 的**分段**推进同源计算。
// 旧版这里用"整段匀速 step"算，startTyping 也用匀速 step，两处一致；
// 改成分段后若这里仍按匀速算，估时会偏长 —— 而结束语那 1.2s 停留就是靠它
// 算出来的，偏长会让遮罩盖在半截结束语上（那正是 §0.43 P0-1 修过的 bug）。
// 所以两处都调用 typingPlanOf()，公式只有这一份。
const typingPlanOf = (text) => {
  const len = (text || '').length
  const NORMAL = 60   // 前 60 字保持真人语速
  const MAX = 3       // 之后每 60 字 +1 字/拍，上限 3

  // 逐段计算：先按 1 字/演完前 60 字，再按 speedup 演完剩余
  if (len <= NORMAL) return { step: TYPE_CHARS_PER_TICK, totalMs: len * TYPE_INTERVAL }
  const rest = len - NORMAL
  const step = Math.min(MAX, Math.ceil(len / NORMAL))
  // 首段：60 字 @1 拍/字；次段：rest 字 @step 拍/字
  const ticks = NORMAL + Math.ceil(rest / step)
  return { step, totalMs: ticks * TYPE_INTERVAL }
}

const typingDurationOf = (text) => typingPlanOf(text).totalMs

const startTyping = (key, text) => {
  if (!text) return
  // 上一条没演完又来新的：旧的直接跳到全文，避免两条同时逐字、画面混乱
  flushTyping()
  typingKey = key
  typingKeyReactive.value = key
  typedMap[key] = ''
  /* v30：分段提速 —— 前 60 字按真人语速逐字，之后才逐步加速（上限 3）。
     取代旧版"整段按 length/60 匀速加速"（120 字即 2 字/拍 ≈62 字/秒），
     那正是用户截图里「一进去就出来一大半、只剩尾巴在动」的成因。 */
  const { step } = typingPlanOf(text)
  // 记账：本段预计总时长（与 typingDurationOf 同一套公式，保证两处估算一致）
  typingTotalMs = typingDurationOf(text)
  typingStartedAt = Date.now()
  let pos = 0
  typingTimer = setInterval(() => {
    // 分段推进：位置未过 60 字时按 1 字/拍（真人语速），
    // 越过之后才用加速步长 —— 这样"开头正在说话"是真实的观感，
    // 而长文本仍在可接受时长内收敛（200 字 → 2.1s）。
    const curStep = pos < 60 ? TYPE_CHARS_PER_TICK : step
    pos = Math.min(text.length, pos + curStep)
    typedMap[key] = text.slice(0, pos)
    // 打字时气泡不断变高，每 4 拍补一次滚动，让新露出的字始终在视口内
    typingScrollAcc++
    if (typingScrollAcc % 4 === 0) scrollToBottom()
    if (pos >= text.length) {
      // 演完：从 map 移除，typedText 回落为全文（数据源单一，不维护两份文本）
      delete typedMap[key]
      // 用 stopTyping 而非 clearTypingTimer：顺带把平滑滚动补回来
      stopTyping()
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

/* v32：记录"这条已经播过一遍"。
 * 为什么需要它：三态此前只做出两态——空闲（灰喇叭「播报」）与播放中（黑底「暂停」）。
 * 播完之后胶片直接**回到空闲态**，与"从没点过"长得一模一样：
 * 用户听到一半被电话打断、回来想确认"刚才那道题我听完没有"时没有任何线索，
 * 只能凭记忆。现在播完留一个"已播"态（喇叭变实、文案「重播」），
 * 语义从"操作名"变成"这条的状态"，且不新增任何视觉重物 —— 只换字与图标色。
 * ⚠️ 纯展示层：只在 onEnded / playQuestion 成功路径里加一行记录，
 *    不改播放状态机的任何分支。 */
const playedTags = reactive({})
const isPlayed = (tag) => !!playedTags[tag]

// 播报按钮文案三态：空闲（播报）/ 播放中（暂停）/ 暂停（继续）
// 注：v28 起图标改由 <morph-icon> 直接按 playingTag/audioPaused 判定并播放变形帧，
// 原来的 ttsPillIcon(tag) 取值函数已随之删除（避免留下无引用的死代码）。
const ttsPillText = (tag) => {
  if (playingTag.value !== tag) return isPlayed(tag) ? '重播' : '播报'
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
        // v32：先记"已播"再清 playingTag —— 顺序不能反，
        // 否则中间那一拍 ttsPillText 会读到 isPlayed=false 而闪回「播报」
        if (playingTag.value === tag) {
          playedTags[tag] = true
          playingTag.value = ''
          audioPaused.value = false
        }
      },
      // onError 必须传：playTts 内部失败走这里，不传就等于静默吞错
      // （2026-09-17 实测：漏传导致 TTS 失败时「没声音也没提示」）
      onError: (e) => {
        console.error('[TTS] 播报失败:', e?.message || e)
        /* v31 过载降级：上游（百炼 CosyVoice）在高峰期会限流/5xx。
           旧实现直接弹 `语音播报失败：timeout of 30000ms exceeded` ——
           用户看到英文技术文案，会当成 bug 甚至以为手机坏了。
           现在识别为"使用人数较多"并给出温度化说明（同一会话只弹一次模态，
           后续降级为 toast，避免反复打断答题）。 */
        if (isOverloadError(e)) {
          // TTS 场景：题目文字已在屏幕上，提示用户"直接看文字"即可（与 ASR 的"改用键盘"不同）
          showOverloadNotice({ scene: 'tts' })
        } else {
          uni.showToast({ title: '语音播报失败：' + (e?.message || '未知错误'), icon: 'none' })
        }
        if (playingTag.value === tag) { playingTag.value = ''; audioPaused.value = false }
      }
    })
  } catch (e) {
    console.error('[TTS] 播报异常:', e)
    // 同上：过载走统一友好提示，其余保持原有文案
    if (isOverloadError(e)) showOverloadNotice()
    else uni.showToast({ title: '语音播报暂不可用', icon: 'none' })
    if (playingTag.value === tag) playingTag.value = ''
  }
  // #endif
}

/* 自动接播：题目文字出现的瞬间即开始播报（文字 → 声音无缝衔接，实时对话场景）。
   immediate: 首题在页面挂载前就已入列（startInterview 先写 store 再跳转），
   不加 immediate 首题永远赶不上 watcher —— 必须挂载即播。
   由设置页「语音播报」开关统一控制；手动点播报仍可暂停/继续。

   ⚠️ 2026-10-12 记录一次「改了又撤回」的尝试（勿重犯）：
   我在审核前自检时把这里改成了"首次播放必须用户点按钮"（userGestureDone 门槛），
   理由是微信要求"不得无用户交互自动播放音视频"。
   **该判断过度了，已按用户决定撤回**：
     · 用户是**主动点了「开始面试」**才进入本页的 —— 这本身就是明确的用户交互，
       播报是这个连续行为的自然延续，不属于"无交互自动播放"（那是针对
       "一进首页就放广告/音乐"这类被动播放）。
     · 更重要的：**进考场即听到面试官开口，是「AI 语音面试」的核心体验**，
       改成"等用户点一下"会伤掉产品最值钱的部分。
   · 项目自己的 docs/审核排查报告.md:720 只是把 TTS 自动播放标为
     "判定存在主观性的残余风险（S1）"，并非确定的驳回点。
   结论：保留自动播报。若将来审核**真的**因此被驳回，再改成手势门槛不迟
   （改法见 git 历史 bfd8d37，可直接回退参考）。 */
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

/* ===== 本轮 AI 点评（v24）=====
 * 服务端每轮都返回 round_score（五维 1-10）与 round_comment（≤50 字），并已通过
 * SSE 的 complete 帧整包下发；但前端此前只消费 feedback_type/content/question_type，
 * 把 AI 每轮的判断整个丢掉了 —— 用户在整场面试里看不到任何 AI 反馈。
 * 这两个函数供模板渲染点评条使用，并在 WXML 能力受限的前提下把计算留在 JS 侧。 */
const roundAvg = (round) => {
  const s = round && round.roundScore
  if (!s || typeof s !== 'object') return ''
  // 只统计有效分（自我介绍轮五维全 0，见 prompts/firstQuestion.js，不能当成「0 分」展示）
  const vals = Object.keys(s)
    .map(k => Number(s[k]))
    .filter(v => Number.isFinite(v) && v > 0)
  if (!vals.length) return ''
  return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)
}
const hasRoundFeedback = (round) => {
  if (!round) return false
  return !!(roundAvg(round) || round.roundComment)
}

const statusClass = computed(() => {
  if (interviewStore.isLoading) return 'status-thinking'
  if (interviewStore.interviewEnded) return 'status-done'
  return 'status-active'
})

/* ===== v32 等待文案：让"多久了"变成看得见的事实 =====
 * 原理由：SSE 首包 + AI 生成 + 内容安全检测串起来通常 3~12s，超长思考可达 20s+。
 * 旧实现全程一句「面试官思考中...」，第 12 秒和第 1 秒长得完全一样 ——
 * 用户无法判断"还在正常工作"还是"卡死了"，这是等待焦虑的直接来源，
 * 也最容易诱发"反复点发送 / 退出去重进"（后者会打断整场面试）。
 *
 * 做法：只依据**已有** isLoading 的进入时刻派生三档文案，不改任何状态赋值时机：
 *   0-6s  「面试官思考中…」      —— 正常节奏，不打扰
 *   6-14s 「正在组织下一句…」    —— 说明还在推进（此时多半在等首包）
 *   14s+  「稍等，这道题想得比较细」+ ② 一句安抚，不让用户以为坏了
 * 计时只在本气泡可见期间跑（watch isLoading），退出立刻清掉，不留定时器。
 * ⚠️ 这是纯展示派生：不参与任何请求、不改变 isLoading 的置位时机。 */
const thinkTick = ref(0)       // isLoading 已持续多少秒（0 表示刚进入）
let thinkTimer = null
const stopThinkTicker = () => {
  if (thinkTimer) { clearInterval(thinkTimer); thinkTimer = null }
}
watch(() => interviewStore.isLoading, (v) => {
  stopThinkTicker()
  thinkTick.value = 0
  if (!v) return
  thinkTimer = setInterval(() => { thinkTick.value += 1 }, 1000)
})
onUnmounted(stopThinkTicker)
const thinkingText = computed(() => {
  const t = thinkTick.value
  if (t >= 14) return '稍等，这道题想得比较细'
  if (t >= 6) return '正在组织下一句…'
  return '面试官思考中…'
})
/* 长等待才给副行（解释"没有卡住"），短等待保持一行安静 */
const thinkingHint = computed(() => (thinkTick.value >= 14 ? '网络正常时通常几秒就好' : ''))

/* 语音识别结果 → 直接填进输入框并切回文字模式。
   为什么这样最对：输入框、发送键本来就在 composer 里，识别完只要把文字放进去，
   用户看到的就是他平时打字时的那个界面 —— 可改可发，零新增 UI、零遮挡。
   （曾试过「识别结果预览面板」，2026-10-08 被否决：凭空多一层、聚焦弹键盘还会盖住底部） */
const onVoiceResult = (res) => {
  const text = (res && res.text) || ''
  if (!text.trim()) return
  inputText.value = text
  setMode('text')
}
/* 语音作答失败提示：必须透出组件传来的真实原因。
   旧实现是硬编码「语音识别不可用，请使用文字输入」——把 errMsg 整个丢掉，
   于是「没授权麦克风 / 录音读文件失败 / 网络 429 / 百炼 502 / 服务端返回空文本」
   全都长成同一句话，真机上根本无从定位（2026-10-08 排查的最大障碍）。 */
const onVoiceError = (e) => {
  uni.showToast({ title: (e && e.errMsg) || '语音识别不可用，请使用文字输入', icon: 'none', duration: 2500 })
}

/* 发送（发送键点击 / 键盘"发送"按钮，二者共用）。
 *
 * ⚠️ 曾经的 P0 数据丢失（2026-10-11 修复，勿改回）：
 * 旧写法是「无条件先清空，再发」——
 *     if (inputText.value.trim()) { submitAnswer(inputText.value); inputText.value = '' }
 * 而 submitAnswer 在 isLoading 时会**早退**（只弹一句 toast），并不消费这段文本。
 * 于是「AI 思考中，用户在输入框里写下第二条回答，再按发送」这一条完全正常的操作，
 * 结果是：toast 说「请稍候」，而刚写的字已经被清空、无法找回 —— 用户的输入被静默丢弃。
 * 而按钮 isLoading 时只是变淡、仍可点；键盘右下角的「发送」同样会触发 @confirm。
 *
 * 修法：先判断能不能提交，**提交被受理了才清空**。
 * 这样"没受理"的路径天然保留输入，用户不需要重打。 */
const sendAnswer = () => {
  const text = inputText.value
  if (!text.trim()) return
  // 与 submitAnswer 的守卫同源：AI 处理中不接受新提交，且**必须保留输入**
  if (interviewStore.isLoading) {
    uni.showToast({ title: '面试官正在思考，请稍候', icon: 'none' })
    return
  }
  // 受理成功才清空：清空与提交是同一决策，不能拆开
  inputText.value = ''
  inputFocused.value = false
  // true = 不区分焦点/触摸来源
  uni.hideKeyboard({ complete: () => {} })
  // 不 await：打字机/遮罩时序由 submitAnswer 内部处理，这里只要保证「已受理即清空」
  submitAnswer(text)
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
  // 记录提交时的轮次：失败自愈后据它判断这条回答是否已被服务端记录
  const submittedRound = interviewStore.currentRound
  resetTimer()
  try {
    const result = await interviewStore.submitAnswer(answer, duration)
    /* P1 修复（2026-10-11）：await 之后页面可能已经被用户关掉了。
       场景：提交回答 → 「思考中」→ 用户点返回并确认 → 本页 onUnmounted。
       而这次 await 仍会 resolve，续体会继续往下跑：把状态写回一个已销毁的页面、
       甚至 redirectTo 到报告页 —— 表现在用户身上就是
       「我已经退到首页了，几秒后突然自己跳到报告页」，且会话被 resetInterview 清空。
       所以每个 await 之后、每个延迟回调开头都必须确认页面还在。*/
    if (destroyed) return
    // SSE 正常关闭但既无 complete 也无 error 帧（流被截断/AI 返回异常）：
    // 静默无下文会让用户不知所措——把输入还回去、恢复计时并提示重发
    if (!result && !interviewStore.interviewEnded) {
      inputText.value = answer
      uni.showToast({ title: 'AI 未返回内容，请重试', icon: 'none' })
      startTimer()   // 计时始终进行（见 watch(questionKey) 上的说明），仅显示受 timer_enabled 控制
      return
    }
    inputText.value = ''
    // 成功后清除本地进度：面试已推进到新状态，旧进度再恢复会造成轮次错乱
    try { uni.removeStorageSync('interview_progress') } catch (e) { /* 清理异常忽略 */ }
    // 流程结束（AI 给出了结束语）→ 进入报告页
    if (interviewStore.interviewEnded) {
      const id = interviewStore.currentInterview?.interview_id
      /* 结束语正在逐字：遮罩必须等演完再盖，否则收尾发言被遮罩挡住、
         且跳转前 resetInterview 会清空对话——用户只能看到半截结束语。
         ⚠️ 这里必须用本页记账的 typingRemainingMs()，不能读 interviewStore.lastTyped：
         消费 lastTyped 的 watcher 是 pre-flush 微任务，排在 await 续体之前，
         等 `await interviewStore.submitAnswer()` 返回时 lastTyped 已被置空，
         读到的永远是 null → 遮罩立刻盖上 → 结束语被吞掉（实测稳定复现）。
         只有本页自己记的「剩余打字时长」与 watcher 时序无关。 */
      const typingMs = typingRemainingMs()
      /* 打字剩余时长 + 至少 1.2s 停留：原实现立即清屏跳转，收尾发言永远看不见。
         两个定时器句柄必须保存下来：页面卸载时要能取消，否则它们会在
         用户已经退到别的页面之后才触发 → resetInterview + 强行 redirectTo 报告页。
         回调内部同样要判 destroyed（句柄取消与"已销毁"标记双保险：
         卸载与回调触发可能挤在同一拍）。 */
      endTimer1 = setTimeout(() => {
        if (destroyed) return
        isGenerating.value = true
        endTimer2 = setTimeout(() => {
          if (destroyed) return
          interviewStore.resetInterview()
          replace(`/pages/report/index?id=${id}`, NAV.reveal)
        }, 1200)
      }, typingMs)
    }
  } catch (e) {
    // 页面已卸载：此时既不该改状态，也不该弹 toast（toast 会出现在别的页面上）
    if (destroyed) return
    const msg = e?.message || ''
    /* 轮次失步自愈：SSE 在「服务端已推进轮次」与「客户端收到 complete 帧」之间断开时，
       客户端仍停在旧轮次，此后每次提交都会被服务端以「轮次不匹配」拒绝，
       用户会陷入永远提交不上的死循环（只能退出重进）。
       这里用服务端状态重建会话，把用户捞回来 */
    if (/轮次不匹配|轮次不存在|会话(进度)?异常/.test(msg)) {
      const id = interviewStore.currentInterview?.interview_id
      if (id) {
        const ok = await resumeFromServer(id)
        if (destroyed) return // resumeFromServer 也是一次网络往返，回来时页面可能已关闭
        if (ok) {
          if (interviewStore.currentRound > submittedRound) {
            // 服务端已推进：这条回答其实已被记录，别让用户白白重打一遍
            inputText.value = ''
            uni.showToast({ title: '回答已记录，进度已同步', icon: 'none' })
          } else {
            // 服务端未收到：把回答还给用户
            inputText.value = answer
            uni.showToast({ title: '进度已同步，请重新提交', icon: 'none' })
          }
          startTimer()   // 计时始终进行（见 watch(questionKey) 上的说明），仅显示受 timer_enabled 控制
          return
        }
      }
    }
    // 失败时把输入内容还给用户，并恢复计时，避免「打了一半的字」随失败一起消失
    inputText.value = answer
    uni.showToast({ title: msg || '网络错误，请重试', icon: 'none' })
    startTimer()   // 计时始终进行（见 watch(questionKey) 上的说明），仅显示受 timer_enabled 控制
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
/* ⚠️ 2026-10-12 修复「作答时长恒为 0」：
 * 计时器原先被 `timer_enabled` 门控（那是用户在配置页选的"显示答题计时"开关，
 * 默认 false）。后果：**不开这个开关的用户，所有轮次的 answer_duration_seconds 都是 0**
 * —— 实测生产库 34 个轮次里 29 个为 0。
 * 而 answer_duration_seconds 正是「练习时长」统计的唯一数据源，
 * 于是"练习时长"对这些用户永远是 0（或回落到失真的旧字段）。
 *
 * 语义澄清（本次改正的核心）：
 *   · **计时**（测量作答耗时）= 统计需要，应当**始终进行**
 *   · **显示**（题干旁的计时 chip）= 用户体验，由 timer_enabled 控制
 * 两者此前被错误地绑在一起。现在计时永远跑，只在开关打开时才展示 chip
 * （模板里 `v-if="...timer_enabled && timer > 0"` 已天然满足显示控制）。
 *
 * 代价：每题多一个 1 秒 interval（可忽略，且 stopTimer 在切题/卸载时清理）。 */
watch(questionKey, () => {
  startTimer()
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
        else relaunch('/pages/index/index')
      }
    }
  })
}

const isEnding = ref(false)

/* 生成报告遮罩：结束面试时展示。
   ⚠️ 跳转前不关闭——页面随 redirectTo 销毁时遮罩自动消失；
   提前关会露出被 resetInterview 清空的「准备开始」空态，产生闪烁。 */
const isGenerating = ref(false)
/* 会话恢复失败（v24）：带 id 进来但服务端重建失败，或压根没有可继续的会话。
   原来这种情况会停在兜底空态「面霸君正在准备开场白...」——一个永远在等待、
   实际什么都没发生的假加载态，用户只能靠左上角返回自救。 */
const resumeFailed = ref(false)
/* 恢复失败态的两个出口（v24）。用 redirectTo 而非 navigateTo：
   失败的面试页留在栈里没有意义，返回它只会再次看到同一屏错误。 */
const goToConfigFromFail = () => replace('/pages/interview-config/index', NAV.enter)
const goHomeFromFail = () => tab('/pages/index/index')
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
          replace(`/pages/report/index?id=${id}`, NAV.reveal)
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

/* 从服务端按 id 重建会话（AI Skill 入口 / 历史详情「继续这场面试」/ 轮次失步自愈）：
   本地无对应进度时靠这条通路恢复，否则会落在空白会话页无法继续。
   返回 true 表示重建成功，调用方（提交失败自愈）据此决定后续提示 */
const resumeFromServer = async (id) => {
  // resetInterview 会把 answerMode 打回默认 text；用户在会话中途切过语音的话，
  // 同步一次进度就被悄悄改回文字模式——这里先存后恢复
  const prevAnswerMode = interviewStore.answerMode
  try {
    // 恢复前先清掉旧 store 状态：万一中途抛错或 server 数据不完整，
    // 不会留下「currentInterview 是旧的 / rounds 是新的」这种半初始化态
    interviewStore.resetInterview()
    const detail = await getInterviewDetail(id)
    if (!detail) throw new Error('面试不存在')
    if (detail.status !== 'in_progress') {
      // 已结束的面试不进会话页，直接带去看报告
      replace(`/pages/report/index?id=${id}`, NAV.reveal)
      return false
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
    // 恢复用户中途切过的作答模式（语音/文字）
    if (prevAnswerMode) interviewStore.answerMode = prevAnswerMode
    return true
  } catch (e) {
    uni.showToast({ title: e?.message || '恢复面试失败，请重试', icon: 'none' })
    return false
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
      /* v24：resumeFromServer 失败时只弹 toast 并返回 false，调用方原先不处理 ——
         此时 rounds=[]、isLoading=false，页面会渲染出兜底空态
         「准备开始 / 面霸君正在准备开场白...」，一个永远在等待、实际什么都没
         发生的假加载态；输入框还亮着，用户能对着空气作答。这里记下失败标记，
         由模板换成带出口的错误态。 */
      const ok = await resumeFromServer(routeId)
      if (!ok) resumeFailed.value = true
    } else {
      // 本地进度与目标场次一致：仍要校验服务端状态——该场可能已在别端结束，
      // 拿陈旧进度继续作答提交必报错（幽灵会话）。已结束直接带去报告页
      try {
        const detail = await getInterviewDetail(routeId)
        if (detail && detail.status !== 'in_progress') {
          try { uni.removeStorageSync('interview_progress') } catch (e) { /* 忽略 */ }
          replace(`/pages/report/index?id=${routeId}`, NAV.reveal)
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

  /* 无 id、无本地进度、也没有会话（分享链接进来 / 清缓存后重进 / 从带 id 的
     入口掉了参数）：同样不能停在「正在准备开场白...」的假加载态上，
     否则用户只能靠左上角返回自救。 */
  if (!routeId && !interviewStore.currentInterview && interviewStore.rounds.length === 0) {
    resumeFailed.value = true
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
  startTimer()   // 计时始终进行（见 watch(questionKey) 上的说明），仅显示受 timer_enabled 控制

  uni.setKeepScreenOn({ keepScreenOn: true })
  scrollToBottom()
  /* v32：量一次对话区真实高度，供"是否贴底"判定使用。
     延迟一帧 —— 首帧时 .chat-area 可能还没拿到最终高度（顶栏 padding 由
     :style 注入、实测状态栏高度后才有值），量早了会得到偏大的视口高，
     于是"贴底"永远判 false、"回到最新"一进页面就常驻。
     量不到时 chatViewH 保持 0，onChatScroll 会退化为"始终跟随"。 */
  if (measureTimer) clearTimeout(measureTimer)
  measureTimer = setTimeout(measureChatViewport, 120)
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
  // 先置销毁标记，再清理：让所有 in-flight 的 await 续体与延迟回调立即失效
  destroyed = true
  saveProgress()
  stopTimer()
  stopAudio()
  // 页面销毁清掉打字定时器：跳报告页后 setInterval 不能留在内存里继续跑
  clearTypingTimer()
  clearTimeout(scrollTimer)
  if (measureTimer) { clearTimeout(measureTimer); measureTimer = null }
  /* 收尾定时器必须取消（P1 修复）：它们原先只挂在闭包里、无人引用，
     用户中途返回后仍会触发 → resetInterview + redirectTo 报告页。 */
  clearTimeout(endTimer1)
  clearTimeout(endTimer2)
  uni.setKeepScreenOn({ keepScreenOn: false })
})
</script>

<style lang="scss" scoped>
/* ============================================================
   v14「纸面与墨」视觉升级（保留 v12/v13 全部交互逻辑）
   设计原则（参考 ChatGPT iOS + Linear + iOS 26 浮动输入条）：
   - 画布：白。Linear 的「画布即留白」，对话区不靠色块分层
   - 非对称：AI 提问无气泡（编辑式排版 + 墨色竖线引文），用户作答是墨材质实体泡
   - 字：中文微开字距(+0.4rpx) + 宽行距(1.72)，长题干读起来像印在纸上
   - 光标：题面逐字揭示时带呼吸光标，是「面试官正在说话」的呼吸感
   - 输入：从「凹陷槽」改为「浮岛胶囊」——通体柔影 + 聚焦抬升
   - 数字：mono + tabular-nums，轮次读数是本页唯一需精确读取的信息
   ============================================================ */

.interview-page {
  /* ===== v30：position:fixed → 100vh 正常流 =====
   *
   * 症状（用户实锤）：点「继续这场面试」进本页时，顶部会露出**底下那层页面**的
   * 内容（从首页进来时是首页 hero 黑卡的下边缘）。
   *
   * 根因：`position: fixed` 元素的包含块是**视口**，它**不跟随页面的转场动画平移**。
   * 本页从右侧/底部推入时，页面容器还在动画途中，而这个 fixed 根节点已经
   * 「钉」在最终位置 —— 两者错位，容器动画期间露出的区域就看到了下层页面。
   * 全站只有本页与快速练习页用了 fixed 根节点，而这个问题只在本页出现。
   *
   * 修法：用 `height: 100vh` 在**正常流**里撑满视口，布局效果与
   * `fixed; top:0; left:0; right:0; bottom:0` 完全等价
   * （同样是「撑满一屏的纵向 flex 三段」），但根节点会跟着页面一起做转场动画，
   * 不再与容器错位。
   *
   * ⚠️ 为什么保留 flex 三段结构：对话区是 `flex:1`，键盘弹起时
   *    `.input-area` 变高、对话区自动收缩，这是聊天页的正确行为，
   *    改动仅限于「根节点怎么撑满视口」，与内部布局无关。
   *
   * 白底注释（保留原意）：页面进入动画期间根节点若透明，会透过它看到底层
   * 页面残影。顶栏/对话区虽是白，但它们高度由布局决定，转场瞬间盖不满。 */
  position: relative;
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #FFFFFF;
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
  /* v30：热区 64→88rpx（32pt→44pt，微信可点元素建议值）。
     只放大热区，.nav-back-icon 仍是 44rpx —— 视觉零变化，纯可用性修复。 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  height: 88rpx;
}
.nav-left { justify-content: flex-start; }
.nav-right { justify-content: flex-end; padding-right: 16rpx; }

/* "结束"：描边胶囊副按钮。
 * 刻意不做成黑键主操作：答题才是本页主行动，结束是副操作且带轻度破坏性，
 * 抢了主视觉反而误导用户去结束面试。
 * 白顶栏上用 $border-strong 描边 + 轻投影分离即可（表面阶梯思路）。 */
.nav-end-btn {
  position: relative;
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
/* v30：热区补到 88rpx(44pt) 高 / 更宽，但**胶囊本体仍是 60rpx**。
 * 为什么不直接把胶囊加高：上面那段注释写明了本页的层级意图 ——
 * 「结束」是副操作，刻意不做大、不抢答题的主视觉。加高描边胶囊会让它
 * 变醒目，正好与设计意图相反。
 * 所以只在按钮上挂一层透明的 ::after 把热区撑出去：
 * 伪元素属于本节点，点它等于点按钮；视觉尺寸一分不变。
 * （::after 的用法与全站既有写法一致，见 .status-dot::before / .q-body::before。） */
.nav-end-btn::after {
  content: '';
  position: absolute;
  top: -14rpx;
  bottom: -14rpx;
  left: -24rpx;
  right: -24rpx;
}
.nav-end-label {
  font-size: 28rpx;
  color: $ink;
  font-weight: $weight-semibold;
  letter-spacing: 1rpx;
  line-height: 1.2;
}
/* 按压并入全局刻度（原 0.55/0.96 是第 5 套野生参数，白色描边钮上半消失感） */
.nav-end-press {
  opacity: $press-opacity;
  transform: scale($press-scale);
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
  letter-spacing: 1rpx;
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
  /* v14：轨道收到 6rpx，是「精密仪器刻度」而不是「进度条控件」 */
  height: 6rpx;
  background: $bg-fill;
  border-radius: $radius-pill;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: $accent;
  border-radius: $radius-pill;
  /* 时长收进动效刻度（原 0.4s 越界），缓动换全站 $ease-out */
  transition: width $motion-slow $ease-out;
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
  /* v29：裸 ease + 0.25s → 全站刻度（见 uni.scss $motion-base / $ease-out） */
  transition: background-color $motion-base $ease-out;
}
.status-text {
  font-size: 22rpx;
  color: $text-3;
  font-weight: $weight-medium;
  letter-spacing: 0.5rpx;
  line-height: 1.2;
}
/* 状态色：statusClass 返回的 status-active/-thinking/-done 与 status-mark
   挂在【同一个元素】上（见模板 `class="status-mark" :class="statusClass"`），
   所以必须用复合选择器，不能用后代选择器 `.status-active .status-mark`
   —— 后者永远匹配不到，圆点会一直是没有 background 的透明方块
   （已核对编译产物 wxml/wxss 确认）。 */
/* v23 单色化：$blue 已是指向灰的兼容别名，"已完成"落灰与"中断"语义混淆。
   三态改单色阶——进行中墨点、思考中灰点脉冲、已完成浅灰点，与全站 status-dot 口径一致。 */
.status-mark.status-active { background: $ink; }
.status-mark.status-thinking { background: $mauve; animation: pulse 1.2s infinite $ease-smooth; }
.status-mark.status-done { background: $ash; }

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
  /* 顶/底留白加大：消息不贴顶栏与输入托盘，呼吸感是「纸面」气质的底座 */
  padding: 24rpx 24rpx 36rpx;
  overflow: hidden;
  background: #FFFFFF;
}
.round-block { margin-bottom: 40rpx; }

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 0;
}
.empty-mascot { width: 220rpx; height: 220rpx; margin-bottom: 36rpx; }
.empty-title { font-size: 34rpx; font-weight: $weight-semibold; color: $text-1; margin-bottom: 14rpx; }
.empty-tip { font-size: 26rpx; color: $text-3; }
/* 恢复失败态的两个出口按钮：并排、等宽、不抢戏（这是错误分支，不是主流程） */
.empty-actions {
  display: flex;
  gap: 20rpx;
  margin-top: 40rpx;
}
.empty-btn { min-width: 240rpx; }

/* ===== 提问：无气泡，编辑式排版（v14「纸面与墨」）=====
   非对称语法保留（ChatGPT iOS 的 model 侧无 bubble），但把「裸文字」
   升级为「专栏式引文」：头像 + 一条上深下浅渐隐的墨色竖线，把整段
   提问拢成一份「正在宣读的题面」。竖线 3rpx，只做存在感提示，
   不与文字争夺注意。 */
.q-bubble {
  display: flex;
  align-items: flex-start;
  margin-bottom: 20rpx;
  animation: msgIn 0.44s cubic-bezier(0.22, 1, 0.36, 1) both;
}
/* 首题正在打字时禁用入场动画：打字机已在逐字揭示，
   叠加位移+淡入会让从配置页进来的第一眼闪一下 */
.q-bubble.no-anim { animation: none; }
/* 头像：56rpx 描边小圆，是「发言人标记」而非「头像卡」
   （ChatGPT 用 24pt 小黑点，同一思路：存在感让位给文字） */
.q-avatar {
  width: 56rpx;
  height: 56rpx;
  flex-shrink: 0;
  margin-right: 16rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  border-radius: 50%;
  box-shadow: inset 0 1rpx 3rpx rgba(26, 26, 26, 0.05);
}
.q-avatar-img { width: 100%; height: 100%; display: block; }

/* 提问主体：左侧墨色竖线把「这一整轮发言」拢成一段引文 */
.q-body {
  position: relative;
  flex: 1;
  min-width: 0;
  max-width: 92%;
  padding-left: 22rpx;
}
.q-body::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6rpx;
  bottom: 6rpx;
  width: 3rpx;
  border-radius: 3rpx;
  background: linear-gradient(180deg, rgba(26, 26, 26, 0.58) 0%, rgba(26, 26, 26, 0.20) 100%);
}

/* meta 行：名字 + 题型标签。
 * 2026-10-12 精致化：原 gap 10rpx 且 margin-bottom 10rpx，与正文的 30rpx/1.72
 * 行距挨在一起时「名字—标签—正文」三层的垂直节奏过密，读起来发散。 */
.q-meta {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
  margin-bottom: 14rpx;
}
.q-name {
  font-size: 24rpx;
  font-weight: $weight-semibold;
  color: $text-2;
  /* 字距 1rpx → 0.6rpx：小字号叠加字距会让名字显得"松散"，
     收紧后更紧实（与正文的 0.4rpx 形成"标题略松、正文最紧"的合理阶梯） */
  letter-spacing: 0.6rpx;
}
/* 题型/追问：描边与填充两种小标签，带一点「档案标签」的精密感
   （Linear 的 badge 语言：浅描边/浅填充 + 字距） */
.q-type {
  font-size: 20rpx;
  color: $text-3;
  letter-spacing: 0.4rpx;
  line-height: 1.4;
  padding: 4rpx 14rpx;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
}
.q-follow-up {
  font-size: 19rpx;
  color: $ink;
  font-weight: $weight-semibold;
  letter-spacing: 1rpx;
  line-height: 1.5;
  padding: 3rpx 14rpx;
  background: rgba(26, 26, 26, 0.05);
  border-radius: $radius-pill;
}

/* ===== 追问气泡（v32）=====
 * 目标：一眼看出「这是对上一题的追问」，而不是又一道新题。
 * 三种手段是叠加的，任何一种单独看都不够（此前只有那枚 19rpx 标签）：
 *   ① 头像缩一档 + 降透明度 —— 同一位发言人，但退为次要发言
 *   ② 引文竖线调浅 —— 主问题是"正在宣读的题面"，追问是"顺带补问"
 *   ③ 整体左缩 20rpx —— 空间上的从属关系（不靠背景块，见模板处的说明）
 * 文字字号**不动**：追问仍是需要认真作答的内容，缩小字号会削弱可读性，
 * 而层级已经由上述三点建立，不必再牺牲阅读。 */
.q-bubble.is-follow-up {
  margin-left: 20rpx;
  margin-bottom: 16rpx;
}
.q-bubble.is-follow-up .q-avatar {
  width: 46rpx;
  height: 46rpx;
  opacity: 0.72;
}
.q-bubble.is-follow-up .q-body::before {
  background: linear-gradient(180deg, rgba(26, 26, 26, 0.34) 0%, rgba(26, 26, 26, 0.10) 100%);
}
.q-bubble.is-follow-up .q-name { color: $text-3; font-weight: $weight-medium; }

/* 提问正文：没有气泡，就是排版良好的文字本身。
   阅读节奏完全由字阶与间距承担——这正是 ChatGPT iOS「model 侧无 bubble」
   的做法，长题干读起来最省力。
   中文微开字距(+0.4rpx) + 宽行距(1.72)：Linear 式的排版纪律，
   但中文是全宽方块字、正字距比负字距更松弛耐读。
   题干是本页字号最大的文字（30rpx），用户回答小一档（28rpx）：
   「问题大、回答小」的层级暗示——你的任务是把题答好。 */
.q-content {
  position: relative;
  font-size: 30rpx;
  color: $text-1;
  /* 2026-10-12 精致化：行距 1.72 → 1.78。
     题干通常 2~3 行，1.72 在 30rpx 下略挤、加上 pre-wrap 保留的换行会显得"密"；
     1.78 既保持紧凑又给中文字形留出呼吸位（中文行距的舒适区约 1.75~1.85）。 */
  line-height: 1.78;
  font-weight: $weight-medium;
  /* 字距 0.4rpx → 0.2rpx：中文正文叠加字距会让词与词之间"散开"，
     用户反馈"有些分散"的主因就在这；收紧后整段更像一个整体。 */
  letter-spacing: 0.2rpx;
  padding: 2rpx 0 2rpx;
  word-break: break-word;
  white-space: pre-wrap;
  display: block;
}

/* 打字光标（v32 重做）：零宽竖线跟在字尾，是「面试官正在说话」的呼吸感来源。
 *
 * ⚠️ 为什么必须是 ::after + width:0，而不是把 «▍» 拼在字尾：
 *   行内字形的「墨迹宽度」参与排版。一行恰好填满时，末尾那个光标字形会把
 *   剩余空间挤爆 → 光标自己掉到下一行 → 气泡瞬间高出一行；下一个字到了，
 *   文字重新分配行宽、光标又缩回上一行 → 气泡缩回去。
 *   逐字揭示每到一个换行点就「长一下、缩回去」，滚动条跟着跳 —— 这是流式
 *   对话里最容易被用户描述为「页面在抖」的那类缺陷。
 *   零宽伪元素只用 border 画墨线，**不占任何 layout 宽度**，
 *   气泡高度于是只随文字单调增长，永不回跳。
 *
 * 形态：width:0 + border-right 2rpx（与旧 ▍ 的墨迹粗细一致），
 *   height 1em 随 fs- 字号档等比缩放；blink 走 1s 慢呼吸（不是硬闪烁），
 *   长时间盯着也不刺眼。 */
.q-content.is-typing::after {
  content: '';
  display: inline-block;
  width: 0;
  height: 1em;
  vertical-align: -0.14em;
  border-right: 2rpx solid $ink;
  margin-left: 3rpx;
  opacity: 0.9;
  animation: caretBreathe 1s ease-in-out infinite;
}
/* 旧 .q-caret 保留为兼容别名：模板已改用 .is-typing::after，
   若将来有页面仍写 <text class="q-caret">，至少形态不至于全丢。 */
.q-caret {
  color: $ink;
  font-size: 0.8em;
  line-height: 1;
  margin-left: 3rpx;
  opacity: 0.9;
  animation: caretBreathe 1s ease-in-out infinite;
}
@keyframes caretBreathe {
  0%, 42%   { opacity: 0.9; }
  62%, 100% { opacity: 0.12; }
}

/* 字号档：三档的字距随字号反向微调 —— 小字要多一点字距才不糊，
   大字要收一点才不散（与 .q-content 正文 0.2rpx 同源逻辑）。 */
.q-content.fs-small  { font-size: 27rpx; line-height: 1.74; letter-spacing: 0.3rpx; }
.q-content.fs-medium { font-size: 30rpx; line-height: 1.78; letter-spacing: 0.2rpx; }
.q-content.fs-large  { font-size: 35rpx; line-height: 1.82; letter-spacing: 0.1rpx; }
.a-content.fs-small  { font-size: 27rpx; line-height: 1.74; letter-spacing: 0.3rpx; }
.a-content.fs-medium { font-size: 30rpx; line-height: 1.78; letter-spacing: 0.2rpx; }
.a-content.fs-large  { font-size: 35rpx; line-height: 1.82; letter-spacing: 0.1rpx; }

/* "播报"动作：描边小胶囊（与 meta 标签同语言），是题干下方的一个
   「动作」而非装饰物。空闲态足够安静；播放时变黑材质，
   成为页面里第二个深色实体（第一个是用户回答） */
.q-actions { margin-top: 18rpx; display: flex; gap: 12rpx; flex-wrap: wrap; }
.tts-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 22rpx;
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
  /* v29：Material 曲线 cubic-bezier(0.4,0,0.2,1) + 0.28s → 全站 $ease-out + 0.24s。
     播放/暂停切换是本页最高频的一次性动画，曲线不一致时它会比周围的
     打字机、光标呼吸明显"钝"一截。 */
  transition:
    background-color $motion-base $ease-out,
    border-color $motion-base $ease-out,
    box-shadow $motion-base $ease-out;
}
/* v32 热区：本体约 22+26(rpx 字高)+10×2 ≈ 58rpx（29pt），明显低于 44pt 建议值。
   "播报"是本页高频且需要精准点中的小目标（用户常在走路/通勤时点它），
   点偏一次就是"没反应"。用伪元素把热区补到 88rpx×接近整行宽，
   **视觉尺寸一分不变**（与 .nav-end-btn::after 同一手法）。
   ::after 属于本节点 → 点它等于点胶囊，不会穿过到下面的题面文字。 */
.tts-pill::after {
  content: '';
  position: absolute;
  top: -15rpx;
  bottom: -15rpx;
  left: -12rpx;
  right: -12rpx;
}
.tts-pill-icon { width: 26rpx; height: 26rpx; flex-shrink: 0; }
.tts-pill-text {
  font-size: 22rpx;
  font-weight: 600;
  color: #3D3D3D;
  line-height: 1.3;
  letter-spacing: 0.5rpx;
  transition: color $motion-base $ease-out;
}
/* 播放中：黑材质（与首页主按钮同语言），视觉锚点一眼可寻 */
.tts-pill.playing {
  border-color: transparent;
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 8rpx 20rpx rgba(26, 26, 26, 0.25);
  animation: chipPop $motion-base $ease-bounce;
}
.tts-pill.playing .tts-pill-text { color: #FFFFFF; }
/* 暂停态：白底但描边加深，与"可继续"语义区分。
   v32：语义改为「本条正在播、且被暂停了」——模板的 paused 判定已与本条 tag 绑定，
   .tts-pill.paused 不再会因为全局 audioPaused 命中全页所有胶囊。 */
.tts-pill.paused { border-color: rgba(26, 26, 26, 0.12); }

/* ===== 已播完（v32 第三态）=====
 * 播完不再整条回落成"从没点过"的样子 —— 那会让用户无法确认「这题我听完没有」。
 * 只改两处，都是最轻的语义变化，不新增任何色块：
 *   · 描边与文字提到"已读"档（$border-strong / $text-2）
 *   · 喇叭图标保持墨色（原本就是），文案换成「重播」
 * 刻意**不加**对勾之类的完成标记：TTS 只是辅助通道，把它做成"任务清单"
 * 会误导用户以为必须听完才算作答。 */
.tts-pill.played { border-color: $border-strong; }
.tts-pill.played .tts-pill-text { color: $text-2; }
/* 已播 + 正在播（重播中）：黑材质优先，避免两套描边同时生效时发灰 */
.tts-pill.played.playing { border-color: transparent; }
.tts-pill.played.playing .tts-pill-text { color: #FFFFFF; }

/* ===== 回答气泡（右对齐、墨材质，页面唯一的深色实体）=====
   非对称语法的另一半：AI 侧是「纸面引文」，用户侧是「墨锭」实体。
   v14 升级：斜向墨渐变（155°，左上偏亮 → 右下近黑）+ 更宽的内边距，
   圆角不对称收尾（右下角 6rpx，指向发送者），
   柔影压低、加一层贴地弥散，立体但不浮夸。
   字号比题干小一档（28 vs 30）：问题是主角，作答是对问题的回应。 */

.a-bubble {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-bottom: 20rpx;
  animation: msgIn 0.44s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.a-content {
  background-image: $ink-gradient;
  color: #FFFFFF;
  /* 尾角收进刻度（6→$radius-xs），视觉无差、刻度合规 */
  border-radius: $radius-md $radius-md $radius-xs $radius-md;
  padding: $sp-3 $sp-4;
  max-width: 82%;
  font-size: 28rpx;
  line-height: 1.78;
  font-weight: $weight-medium;
  letter-spacing: 0.2rpx;
  box-sizing: border-box;
  word-break: break-word;
  white-space: pre-wrap;
  box-shadow: $ink-edge, $ink-shadow;
}
/* 答题计时：mono 数字，与泡体拉开距离，是「这张泡」的注脚而非内容 */
.a-meta {
  margin-top: 10rpx;
  margin-right: 8rpx;
  font-size: 20rpx;
  color: $text-3;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.5rpx;
}

/* ===== 本轮 AI 点评（v24）=====
   白画布上「AI 刚给出了判断」的证据条。刻意比回答气泡轻得多：
   - 不用黑材质泡（那是「我的作答」的专属身份），改用左竖线 + 浅填充
   - 竖线取半透明墨色而非实心黑：它是「旁注」不是「发言人」
   - 分数用 mono + tabular-nums，与全站读数语言一致
   这一条把「AI 每轮都在评分」从后端日志变成用户可见的事实。 */
.round-fb {
  display: flex;
  align-items: stretch;
  margin: 0 0 20rpx 0;
  padding: 18rpx 22rpx 18rpx 0;
  background: #FAFAFA;
  border-radius: $radius-md;
  overflow: hidden;
  /* 复用本页 msgIn，让「点评」读作面试官的一次发言 */
  animation: msgIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.round-fb-mark {
  width: 3rpx;
  border-radius: 3rpx;
  background: linear-gradient(180deg, rgba(26, 26, 26, 0.42) 0%, rgba(26, 26, 26, 0.14) 100%);
  margin: 2rpx 18rpx 2rpx 16rpx;
  flex-shrink: 0;
}
.round-fb-body { flex: 1; min-width: 0; }
.round-fb-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12rpx;
}
.round-fb-label {
  font-size: 20rpx;
  font-weight: $weight-bold;
  color: $text-3;
  letter-spacing: 2rpx;
}
.round-fb-score {
  font-family: $font-mono;
  font-size: 32rpx;
  font-weight: $weight-heavy;
  color: $ink;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.5rpx;
}
.round-fb-score-max {
  font-size: 20rpx;
  font-weight: $weight-medium;
  /* v29：原 $text-4(#C8C8C8) 白底上仅 1.67:1。这是"/10"的量程分母 ——
     它是读数的一部分（"这轮 7 分，满分 10"），不是装饰性后缀，
     不可读等于让这条评分失去量纲。提到 $text-3(3.54:1)。 */
  color: $text-3;
  letter-spacing: 0;
}
.round-fb-text {
  display: block;
  margin-top: 8rpx;
  font-size: 25rpx;
  color: $text-2;
  line-height: 1.65;
  letter-spacing: 0.3rpx;
  word-break: break-word;
}

/* v14 入场：位移更克制(14rpx)、缓动更柔（cubic-bezier(0.22,1,0.36,1)），
   弹性收尾不夸张——「内容稳稳落定」比「飞入」更符合纸面气质 */
@keyframes msgIn {
  0%   { opacity: 0; transform: translateY(14rpx) scale(0.985); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

/* 播报胶囊激活时的一次回弹（@keyframes 在 scoped 下不跨页复用，本页内自留一份） */
@keyframes chipPop {
  0%   { transform: scale(0.93); }
  55%  { transform: scale(1.03); }
  100% { transform: scale(1); }
}

/* ===== 思考中：去卡片，就是一行小点 + 文字 =====
   上一版是灰画布上的白卡，现在画布变白，白卡等于隐形卡；
   且提问侧已经全面去气泡，思考态理应跟上同一语法。
   v14：与提问文字左对齐（躲过头像与竖线引文），圆点改为更柔的
   「呼吸波浪」——正弦式渐亮渐缩，不再是生硬的弹跳 */
.thinking-bubble {
  display: flex;
  /* v32：改为顶对齐 —— 长等待时会有第二行安抚文案，
     居中会让三点波浪随着行数变化上下浮，改为与首行字对齐。 */
  align-items: flex-start;
  padding: 6rpx 0;
  margin: 0 0 32rpx 94rpx;
  width: fit-content;
  max-width: calc(100% - 94rpx);
  box-sizing: border-box;
  animation: msgIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
}
/* 圆点相对第一行文字做光学齐平（11rpx 的圆在 25rpx/1.4 的行高中偏上一点最稳） */
.thinking-dots { display: flex; gap: 10rpx; margin-right: 16rpx; padding-top: 12rpx; }
.thinking-body { display: flex; flex-direction: column; min-width: 0; }
.dot {
  width: 11rpx;
  height: 11rpx;
  border-radius: 50%;
  background: $ink;
  /* v32 统一到全局 waveDot：原先本页自己写了一份 dotWave（scale 0.5→1、
     峰值落在 30%），与 App.vue 的 waveDot（0.4→1、峰值 40%）是两个形状。
     .skeleton 等全局用法走 waveDot，本页却走 dotWave —— 同一套"等待"语言
     两种节奏。这里删掉本地副本、直接引用全局 keyframes（App.wxss 定义，
     页面 WXSS 可直接 animation 引用，与 fadeUp/fadeIn 同一机制）。 */
  animation: waveDot 1.4s infinite ease-in-out both;
}
/* 相位错峰：-0.4/-0.2/0 让波峰从左向右扫过，读作"一条波在走"而不是"三颗一起闪" */
.dot:nth-child(1) { animation-delay: -0.4s; }
.dot:nth-child(2) { animation-delay: -0.2s; }
.dot:nth-child(3) { animation-delay: 0s; }
.thinking-text {
  font-size: 25rpx;
  color: $text-3;
  letter-spacing: 1rpx;
  line-height: 1.5;
  /* 文案三档切换时长度会变（5 字 → 7 字 → 10 字），给一个过渡避免"跳变" */
  transition: color $motion-base $ease-out;
}
/* 长等待安抚副行：比主行再轻一档，只交代"没卡住"，不解释技术原因 */
.thinking-hint {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $text-4;
  line-height: 1.4;
  letter-spacing: 0.5rpx;
  animation: fadeIn $motion-base $ease-out both;
}

/* ===== AI 免责声明 ===== */
.ai-disclaimer {
  display: flex;
  justify-content: center;
  padding: 16rpx 40rpx 8rpx;
  text-align: center;
}
.ai-disclaimer text {
  /* v24：原 20rpx/$text-4(#C8C8C8) 在白底上仅 1.67:1 对比度、10px 字号 ——
     这是 AI 生成内容的合规标识，做成"几乎看不见"会被判定为形式合规、实质规避。
     改 24rpx/$text-3(#888888, 3.54:1)：视觉重量几乎不变，但真正可读。 */
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.5;
  letter-spacing: 1rpx;
}

/* ===== 输入区域：浮岛输入栏（v14）=====
   参考方向：iOS 26 浮动聊天条 / Telegram 输入岛——输入栏不再「贴死」底边，
   而是从托盘上「浮」起来的一颗全圆角白色胶囊：通体柔影 + 顶沿高光，
   与白托盘之间靠投影分层（不靠描边生硬切分）。
   托盘只保留白底与一条发丝顶线，把视觉重量全部让给胶囊。 */
.input-area {
  position: relative;
  z-index: 10;
  flex-shrink: 0;
  box-sizing: border-box;
  background: #FFFFFF;
  border-top: 1rpx solid $border-glass;
  padding: 16rpx 24rpx;
  padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

/* ===== 回到底部浮标（v32）=====
 * 挂在 .input-area 内、bottom:100% —— 正好贴在输入托盘正上方。
 * 为什么不用 position:fixed：本页根节点已改为正常流 + overflow:hidden
 * （见 .interview-page 的 v30 说明），fixed 的包含块是视口、不跟随页面转场，
 * 会在切换页面的动画里"钉"在原地露出残影。相对 .input-area 定位既跟随转场，
 * 又自动避开键盘弹起（托盘整体上移，浮标跟着上移）。
 * 形态：白底 + hairline 描边 + $shadow-pop（浮层的下限刻度，不用重影），
 * 与全站的"次级浮层"同一语言；不压住文字 —— 对话区 padding-bottom 36rpx。 */
.back-to-bottom {
  position: absolute;
  right: 24rpx;
  bottom: 100%;
  margin-bottom: 16rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  height: 64rpx;
  padding: 0 24rpx;
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
  box-shadow: $shadow-pop;
  box-sizing: border-box;
  z-index: 3;
  /* 出现不位移只淡入：滚动本身已经在动，再叠一个位移动画会读作"页面又抖了一下" */
  animation: fadeIn $motion-fast $ease-out both;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 热区补到 88rpx（44pt）：本体 64rpx 不动，视觉不抢戏 ——
   与 .nav-end-btn::after 同一手法（伪元素属于本节点，点它等于点按钮）。 */
.back-to-bottom::after {
  content: '';
  position: absolute;
  top: -12rpx;
  bottom: -12rpx;
  left: -12rpx;
  right: -12rpx;
}
.back-to-bottom-icon { width: 24rpx; height: 24rpx; display: block; flex-shrink: 0; }
.back-to-bottom-text {
  font-size: 24rpx;
  font-weight: $weight-semibold;
  color: $text-2;
  letter-spacing: 0;
  line-height: 1;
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
  border: 1rpx solid rgba(26, 26, 26, 0.05);
  border-radius: $radius-pill;
  box-shadow: inset 0 1rpx 3rpx rgba(26, 26, 26, 0.06);
}
.timer-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  /* 计时不是错误：红色在单色页是最高注目度孤岛，改墨点（与 thinking dots 同色） */
  background: $ink;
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

/* ===== 输入栏：浮岛胶囊 =====
   质感来自「受光面 + 贴地柔影」，而不是堆投影：
   - 白色胶囊体带极浅明度渐变（受光在顶），不是死白的塑料片
   - 顶沿 1rpx 内亮边（光自上而下），底部近实远虚两层柔影托起整颗岛
   - 聚焦时不靠描边变黑，而是整颗岛「抬起来」：阴影加深、扩散更广，
     像键盘升起时的那一格触觉反馈（outline 在小程序不可靠，用阴影分层替代） */
.composer {
  display: flex;
  align-items: flex-end;
  gap: 10rpx;
  min-height: 96rpx;
  padding: 10rpx 10rpx 10rpx 14rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #FCFCFC 100%);
  border: 1rpx solid rgba(26, 26, 26, 0.07);
  /* 48rpx = 单行(96rpx)的一半高 → 单行仍是胶囊观感；多行时退化为圆角矩形 */
  border-radius: 48rpx;
  box-sizing: border-box;
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 1),
    0 2rpx 8rpx rgba(26, 26, 26, 0.05),
    0 14rpx 36rpx rgba(26, 26, 26, 0.07);
  /* v29：裸 ease + 0.24/0.28 异速 → 全站 $motion-base + $ease-out 同速。
     聚焦时描边与阴影必须同时到位，否则"灯亮"是两段而不是一次。 */
  transition: border-color $motion-base $ease-out, box-shadow $motion-base $ease-out;
}
.composer.focused {
  /* 聚焦：岛屿抬升，阴影加深扩散，描边轻微加深——「灯打开了」 */
  border-color: rgba(26, 26, 26, 0.16);
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 1),
    0 2rpx 12rpx rgba(26, 26, 26, 0.07),
    0 22rpx 52rpx rgba(26, 26, 26, 0.11);
}

/* 模式切换：凸起的白键圆钮（与发送键同语言）。
   v14 胶囊体变白，按键描边相应加深一档，才「浮」得出来 */
.mode-btn {
  width: 64rpx;
  height: 64rpx;
  /* 底对齐下补偿：64+6=70，中心距底 38rpx，与文本块(76rpx)中心齐平 */
  margin-bottom: 6rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #F4F4F4 100%);
  border: 1rpx solid rgba(26, 26, 26, 0.10);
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
  /* v29：时长收进刻度且同速。原先 background/border-color 走 0.2s、transform/box-shadow
     走 0.15s —— 按下时"缩下去"比"变暗"先到位，视觉上是一顿而非一次按压。 */
  transition: background-color $motion-fast $ease-out, transform $motion-fast $ease-out,
              border-color $motion-fast $ease-out, box-shadow $motion-fast $ease-out;
}
/* v29：删掉 .mode-btn:active —— 模板已挂 hover-class="hover-press"，
   两套反馈会同时生效（0.975 叠加 0.94 = 0.9165），一次按下缩两段。
   按下的"压回键面"感由 hover-press 的 scale + 本键的盒阴影静态差提供。 */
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
  padding: 0 6rpx;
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
  letter-spacing: 0.4rpx;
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

/* 发送键：凸起的圆键。未激活=白键灰箭头（还不能发），激活=墨材质白箭头。
   未激活态必须与模式钮同语言（白键），否则在白岛上像一颗坏掉的灰圆 */
.send-btn {
  width: 76rpx;
  height: 76rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #F2F2F2 100%);
  border: 1rpx solid rgba(26, 26, 26, 0.10);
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
              background-image $motion-fast $ease-out, box-shadow $motion-fast $ease-out,
              border-color $motion-fast $ease-out;
  box-sizing: border-box;
}
.send-icon {
  width: 36rpx;
  height: 36rpx;
  display: block;
}
.send-btn.active {
  /* 输入栏里唯一的主行动：墨材质圆钮（斜向受光，与回答气泡同一种「墨」） */
  background-image: $ink-gradient;
  border-color: rgba(0, 0, 0, 0.45);
  box-shadow: $ink-edge, 0 4rpx 12rpx rgba(26, 26, 26, 0.28);
}
/* v29：删掉 .send-btn.active:active —— 模板已挂 hover-class="hover-press"。
   两者同时生效时 scale 会叠成 0.92 × 0.975 ≈ 0.897，比模式键还多缩一档，
   两颗圆键按下去的手感一深一浅。 */
.send-btn.loading {
  opacity: 0.55;
}

/* ===== 语音识别结果 =====
   不在这里做预览/校对层：识别文本直接进上面的输入框（见 onVoiceResult），
   本页只保留 composer 那一套输入 + 发送。 */


</style>
