<template>
  <view class="page">
    <!-- 面试类型 -->
    <view class="cfg-section">
      <view class="cfg-head">
        <view class="cfg-mark"></view>
        <text class="cfg-label">面试类型</text>
        <text class="cfg-no">01</text>
      </view>
      <view class="type-tabs">
        <view
          v-for="item in interviewTypes"
          :key="item.value"
          class="type-tab"
          hover-class="tab-press"
          :class="{ active: form.interview_type === item.value }"
          @click="form.interview_type = item.value"
        >
          {{ item.label }}
        </view>
      </view>
    </view>

    <!-- 目标岗位：单套选择机制：点击选择器展开分类标签，点标签即选中 -->
    <view class="cfg-section">
      <view class="cfg-head">
        <view class="cfg-mark"></view>
        <text class="cfg-label">目标岗位/专业</text>
        <text class="cfg-tag" v-if="!form.position_name">必选</text>
        <text class="cfg-no">02</text>
      </view>
      <view class="position-selector" hover-class="hover-press" @click="toggleExpand">
        <text :class="['position-text', { placeholder: !form.position_name, 'just-picked': positionJustPicked }]">
          {{ form.position_name || '请选择岗位' }}
        </text>
        <!-- 展开箭头：v28 由文字字符 › + CSS rotate(90deg) 换成 morph-icon，
             收起 ›（浅灰）↔ 展开 ⌄（墨黑）之间播放 morphicons 烘焙的**纯旋转**变形
             （两段几何互为 90° 旋转，Procrustes 识别为 residual≈0，是旋转而非硬掰）。
             尺寸由 .arrow 的 width/height 决定（17rpx，按"字符墨迹等高"实测标定，
             见 _tools/arrow_size_calibration.py —— 字符墨迹只占字号 36%，
             直接沿用 font-size 会明显偏大）。 -->
        <morph-icon
          class="arrow"
          frames="chevron-right-down-ash"
          frames-alt="chevron-right-down"
          :active="expanded"
          :fallback="ICONS['chevron-right-ash']"
          :fallback-alt="ICONS['chevron-right']"
        />
      </view>
      <!-- 展开的岗位分类 + 全部岗位 -->
      <view v-if="expanded" class="position-expanded">
        <!-- 分类分段控件：底条内嵌浮起白块，与下方岗位胶囊在形态上拉开层级 -->
        <view class="cat-tabs-wrap">
          <scroll-view scroll-x class="cat-tabs" :show-scrollbar="false">
            <view class="cat-tabs-inner">
              <view
                v-for="cat in categories"
                :key="cat"
                class="cat-tab"
                :class="{ active: activeCategory === cat }"
                hover-class="tab-press"
                @click="activeCategory = cat"
              >
                {{ cat }}
              </view>
            </view>
          </scroll-view>
        </view>
        <!-- 分组微表头：标签 + 规则线 + mono 计数，编辑式微排版 -->
        <view class="grid-head">
          <text class="grid-label">{{ activeCategory === '全部' ? '全部岗位' : activeCategory }}</text>
          <view class="grid-rule"></view>
          <text class="grid-count">{{ displayedPositions.length }}</text>
        </view>
        <!-- 分类下的岗位目录：严格两列对齐的方格阵列。
             不用参差的胶囊墙 —— 宽度不一的胶囊换行后右边缘参差不齐，
             视觉上就是「随手排的标签」；锁定等宽的方格排成阵列才像「设计过的目录」。
             ⚠️ 这里刻意不显示题库题量：本页紧邻下方就有「面试轮次」设置，
             放一个「31题」在旁边会让人误以为这轮面试要问 31 道题 -->
        <view class="position-grid">
          <view
            v-for="(pos, pi) in displayedPositions"
            :key="pos._id"
            class="position-tile"
            :class="{ active: form.position_name === pos.name }"
            :style="{ animationDelay: pillDelay(pi) }"
            hover-class="tile-press"
            hover-start-time="0"
            @click="pickPosition(pos)"
          >
            <text class="tile-name">{{ pos.name }}</text>
          </view>
          <view v-if="displayedPositions.length === 0" class="empty-cat">该分类暂无岗位</view>
        </view>
        <!-- 岗位库请求失败时给重试入口，不能只是「暂无岗位」把人打发走 -->
        <view v-if="loadError" class="reload-row">
          <text class="reload-text">岗位加载失败</text>
          <text class="reload-btn" hover-class="hover-press" @click="reloadPositions">重试</text>
        </view>
      </view>
    </view>

    <!-- 难度选择 -->
    <view class="cfg-section">
      <view class="cfg-head">
        <view class="cfg-mark"></view>
        <text class="cfg-label">难度等级</text>
        <text class="cfg-no">03</text>
      </view>
      <view class="difficulty-options">
        <view
          v-for="item in difficulties"
          :key="item.value"
          class="difficulty-option"
          hover-class="hover-press"
          :class="{ active: form.difficulty === item.value }"
          @click="form.difficulty = item.value"
        >
          <text class="diff-label">{{ item.label }}</text>
          <text class="diff-desc">{{ item.desc }}</text>
        </view>
      </view>
    </view>

    <!-- 面试官音色：内联展开（点击触发行在卡片内展开选项，不用遮罩/抽屉） -->
    <view class="cfg-section">
      <view class="cfg-toggle-row">
        <view class="cfg-head-inline">
          <view class="cfg-mark"></view>
          <text class="cfg-label">面试官音色</text>
          <text class="cfg-no">04</text>
        </view>
        <view class="voice-picker" hover-class="hover-press" @click="voiceSheetVisible = !voiceSheetVisible">
          <text class="voice-current">{{ voiceOptions[voiceIndex].label }}</text>
          <!-- 音色选择器箭头：语义与岗位选择器**不同**（收起 ⌄ → 展开 ⌃，原实现靠
               CSS rotate(-90deg) 转文字字符）。故用独立的 chevron-down-up 帧序列。 -->
          <morph-icon
            class="voice-arrow"
            frames="chevron-down-up-gray"
            :active="voiceSheetVisible"
            :fallback="ICONS['chevron-down-gray']"
          />
        </view>
      </view>

      <!-- 内联选项列表：展开时在触发行正下方逐条出现 -->
      <view class="voice-list" v-if="voiceSheetVisible">
        <view
          v-for="(v, i) in voiceOptions"
          :key="v.value"
          class="voice-row"
          :class="{ selected: form.tts_voice === v.value }"
          hover-class="voice-row-press"
          @click="onVoiceChange(i)"
        >
          <view class="voice-row-main">
            <text class="voice-row-label">{{ v.label }}</text>
            <text class="voice-row-trait">{{ v.trait }}{{ v.gender ? ' · ' + v.gender + '声' : '' }}</text>
          </view>
          <view class="voice-check" v-if="form.tts_voice === v.value"></view>
        </view>
      </view>

      <text class="form-hint" v-else>{{ voiceOptions[voiceIndex].trait }} · {{ voiceOptions[voiceIndex].gender }}声 · 题目出现自动播报，气泡上可暂停/继续</text>
    </view>

    <!-- 轮次设置 -->
    <view class="cfg-section">
      <view class="cfg-toggle-row">
        <view class="cfg-head-inline">
          <view class="cfg-mark"></view>
          <text class="cfg-label">面试轮次</text>
          <text class="cfg-no">05</text>
        </view>
        <view class="stepper">
          <!-- v32：到达边界时给明确的禁用态。
               原先 3 轮时再点「−」、15 轮时再点「＋」都是**静默无反应**
               （changeRounds 里 next 超界就直接 return）—— 用户分不清
               "点到边了"和"按钮坏了"，只会连点。现在按钮自己变灰。 -->
          <view
            class="step-btn"
            :class="{ disabled: form.total_rounds <= 3 }"
            :hover-class="form.total_rounds <= 3 ? 'none' : 'hover-press'"
            @click="changeRounds(-1)"
          ><text class="step-btn-glyph">−</text></view>
          <text class="step-value">{{ form.total_rounds }}</text>
          <view
            class="step-btn"
            :class="{ disabled: form.total_rounds >= 15 }"
            :hover-class="form.total_rounds >= 15 ? 'none' : 'hover-press'"
            @click="changeRounds(1)"
          ><text class="step-btn-glyph">＋</text></view>
        </view>
      </view>
    </view>

    <!-- 回答方式 -->
    <view class="cfg-section">
      <view class="cfg-toggle-row">
        <view class="cfg-head-inline">
          <view class="cfg-mark"></view>
          <text class="cfg-label">默认语音作答</text>
          <text class="cfg-no">06</text>
        </view>
        <switch
          :checked="form.answer_mode === 'voice'"
          :disabled="!voiceAvailable"
          @change="toggleAnswerMode"
          color="#1A1A1A"
        />
      </view>
      <text class="form-hint">
        {{ voiceAvailable ? '进入面试后默认按住说话，也可随时切换为文字输入' : '语音能力未就绪，已默认为文字作答' }}
      </text>
    </view>

    <!-- 计时开关 -->
    <view class="cfg-section">
      <view class="cfg-toggle-row">
        <view class="cfg-head-inline">
          <view class="cfg-mark"></view>
          <text class="cfg-label">每题计时</text>
          <text class="cfg-no">07</text>
        </view>
        <!-- 必须以事件回传的 e.detail.value 为准：
             用 !form.timer_enabled 取反会因连续快速切换而与真实开关状态失同步 -->
        <switch :checked="form.timer_enabled" @change="onTimerSwitch" color="#1A1A1A" />
      </view>
    </view>

    <!-- 底部开始按钮 -->
    <view class="footer">
      <view class="estimate">
        <text class="estimate-label">预计用时</text>
        <text class="estimate-num">{{ form.total_rounds * 3 }}</text>
        <text class="estimate-unit">分钟</text>
      </view>
      <!-- v31 今日额度：全程不收费，但每天最多 10 场（防刷 + 保护 AI/TTS 额度）。
           必须在**点开始之前**就让用户看到剩余次数，否则用户点了才被拒会以为程序坏了。
           拿不到额度（接口失败）时不显示这一行，也不阻塞开始 —— 宁可少显示，
           不能因为一次查询失败就不让用户面试。 -->
      <text
        v-if="quota && quota.limit"
        class="quota-hint"
        :class="{ empty: quota.remaining <= 0 }"
      >{{ quota.remaining > 0 ? `今日还剩 ${quota.remaining}/${quota.limit} 场 · 免费` : '今日次数已用完，明天 0 点恢复' }}</text>
      <view
        class="start-btn"
        hover-class="hover-press"
        :class="{ disabled: !canStart || quotaExhausted }"
        @click="startInterview"
      >
        <text class="start-btn-text">开始面试</text>
        <view class="start-btn-arrow">
          <image class="start-btn-arrow-icon" :src="ICONS['arrow-up']" mode="aspectFit" />
        </view>
        <!-- 扫描光：斜向高光缓慢巡游，与首页 Hero 同源 -->
        <view class="start-btn-sheen"></view>
      </view>
    </view>

    <!-- 开场加载层：后端同步生成首题（AI 最长 60s），必须给出有品牌感的等待，
         而不是系统 spinner 干转 —— IP 浮动 + 进度点 + 分阶段文案 -->
    <loading-overlay
      v-if="starting"
      title="AI 面试官正在入场"
      sub="正在根据岗位与难度准备开场提问，请稍候"
      :stages="bootStages"
    />
  </view>
</template>


<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { useInterviewStore } from '@/store/modules/interview'
import { useUserStore } from '@/store/modules/user'
import { getPositions } from '@/api/position'
import { getDailyQuota } from '@/api/interview'
import { showOverloadNotice } from '@/utils/serviceNotice'
import { ICONS } from '@/utils/svg-icons'
import LoadingOverlay from '@/components/loading-overlay/loading-overlay.vue'
// 显式引入：模板直接用了 <morph-icon>，原先靠全局 usingComponents 兜底。
// 全局注册块已删除，补 import 后行为不变。
import MorphIcon from '@/components/morph-icon/morph-icon.vue'

const interviewStore = useInterviewStore()

const interviewTypes = [
  { label: '专升本', value: '专升本' },
  { label: '考研复试', value: '考研复试' },
  { label: '校园招聘', value: '校招' },
  { label: '社会招聘', value: '社招' },
  { label: '自定义', value: '自定义' }
]

const difficulties = [
  { value: 'easy', label: '简单', desc: '基础友好' },
  { value: 'medium', label: '中等', desc: '兼顾深度' },
  { value: 'hard', label: '困难', desc: '压力挑战' }
]

/* 面试官音色（与后端 ttsService.VOICES 白名单一致；cosyvoice-v3-flash 可用）
 *
 * ⚠️ 2026-10-11：**已移除「专属复刻音」**（声音复刻音色，value 形如
 *   `cosyvoice-v3-flash-mianba-955358dc8f504f4295d34d760b090faf`）。
 * 原因：用户实测反馈该音色播报**有噪音**。它经由"参考音频→克隆"得到，
 * 即便做过谱减法降噪（v2，SNR 13.2dB）实听仍有杂音 —— 音质达不到播报标准，
 * 直接下线，只保留 5 个官方音色（音质稳定）。
 * 后端 `ttsService.DEPRECATED_VOICES` 已把复刻音的新旧两个 voice_id
 * 都映射到默认音色，因此正在进行的旧会话 / 本地 storage 里残留的复刻音
 * 仍能正常播报（只是换成默认音色），不会出现"选了却听不到声音"。 */
const voiceOptions = [
  { value: 'longanyang', label: '阳光大男孩', trait: '清爽活力', gender: '男' },
  { value: 'longfei_v3', label: '热血磁性男', trait: '低沉磁性', gender: '男' },
  { value: 'longyingxun_v3', label: '年轻青涩男', trait: '温和谦逊', gender: '男' },
  { value: 'longanhuan', label: '欢脱元气女', trait: '明亮活泼', gender: '女' },
  { value: 'longyingjing_v3', label: '低调冷静女', trait: '知性沉稳', gender: '女' }
]
// 自定义底部弹层：可见性 + 选中即收起
const voiceSheetVisible = ref(false)
/* 音色下标：找不到时归一到 0（默认音色）。
 * 必须做这个兜底 —— 模板直接读 `voiceOptions[voiceIndex]`，
 * 而 storage/URL 里可能残留已下线的复刻音 ID（findIndex 返回 -1），
 * 不做归一就会渲染出空标签。 */
const voiceIndex = computed({
  get: () => {
    const i = voiceOptions.findIndex((v) => v.value === form.value.tts_voice)
    return i >= 0 ? i : 0
  },
  set: (i) => { form.value.tts_voice = voiceOptions[i].value }
})
const onVoiceChange = (i) => {
  voiceIndex.value = i
  voiceSheetVisible.value = false
}

// 语音插件（WechatSI）需要在微信公众平台开通并在 manifest 声明后才可用。
// 默认改为文字作答：旧的默认 voice 在插件不可用时，用户一进面试就撞上「语音不可用」。
const voiceAvailable = ref(false)

const form = ref({
  interview_type: '校招',
  position_id: '',
  position_name: '',
  difficulty: 'medium',
  tts_voice: 'longanyang',
  total_rounds: 8,
  answer_mode: 'text',
  timer_enabled: false
})

const expanded = ref(false)
const positions = ref([])
const categories = ref(['全部'])
const activeCategory = ref('全部')
const loadError = ref(false)
const starting = ref(false)
/* URL 是否显式带入了岗位名（?position_name=...）。
   用于防止 onMounted 读 storage 时覆盖 URL 的显式意图 —— 见 onLoad 的说明。 */
const hasUrlPosition = ref(false)

/* 开场加载分阶段文案：首题由 AI 同步生成（10~30s 常态），
   静态一句"正在准备"会让 20 秒的等待像卡死，按时间推进文案给出"在动"的感觉。
   计时器在 loading-overlay 组件内部管理，页面销毁时自动清理 */
const bootStages = [
  [8000, '正在阅读岗位要求'],
  [18000, '正在打磨第一道问题'],
  [30000, '马上就好，正在做最后检查']
]

/* 分类兜底：接口失败/数据为空时也至少有分类可点，避免只剩「全部」一个空壳。
 * v31：补「设计」「职能」—— 岗位库已扩到 8 大类 78 个岗位，
 * 兜底列表落后会让用户在接口失败时点不到这两类。
 * （正常路径是从返回数据聚合分类，见下方 loadPositions，不依赖本常量。） */
const FALLBACK_CATEGORIES = ['全部', '技术', '产品', '设计', '运营', '市场', '职能', '专升本专业', '考研专业']

const displayedPositions = computed(() => {
  if (activeCategory.value === '全部') return positions.value
  return positions.value.filter(p => p.category === activeCategory.value)
})

/* 胶囊错落入场延迟：每颗递增 24ms，超过 12 颗后不再累加
   （避免第 21 颗等半秒才出现，观感变拖沓） */
const pillDelay = (i) => `${Math.min(i, 12) * 24}ms`

const canStart = computed(() => !!form.value.position_name)

/* ===== v31 今日额度 =====
 * 全程不收费，但每人每天最多 10 场（后端强制，防刷 + 保护 AI/TTS 额度）。
 * 前端只做「提前告知」和「按钮态」，**不做拦截判定** ——
 * 真实限额永远以后端为准（客户端可被绕过，且多端登录时本地计数会不准）。
 * 拿不到额度就不显示提示、也不禁用按钮：宁可少提示，
 * 不能因为一次查询失败就让用户无法开始面试。 */
const quota = ref(null)
const quotaExhausted = computed(() => !!(quota.value && quota.value.limit && quota.value.remaining <= 0))
const loadQuota = async () => {
  try {
    const q = await getDailyQuota()
    if (q && typeof q.remaining === 'number') quota.value = q
  } catch (e) { /* 静默：额度查不到不影响面试 */ }
}

/** 把后端给的重置时刻（ISO 串）格式化成北京时间「M月D日 HH:mm」 */
const formatResetTime = (iso) => {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    // 后端返回的是 UTC ISO，这里加 8 小时换算成北京时间再取字段
    const cst = new Date(d.getTime() + 8 * 3600 * 1000)
    const hh = String(cst.getUTCHours()).padStart(2, '0')
    const mm = String(cst.getUTCMinutes()).padStart(2, '0')
    return `${cst.getUTCMonth() + 1}月${cst.getUTCDate()}日 ${hh}:${mm}`
  } catch (e) { return '' }
}

const changeRounds = (delta) => {
  const next = form.value.total_rounds + delta
  if (next >= 3 && next <= 15) form.value.total_rounds = next
}

const toggleAnswerMode = (e) => {
  const on = !!e.detail.value
  if (on && !voiceAvailable.value) {
    uni.showToast({ title: '语音能力未就绪，请先用文字作答', icon: 'none' })
    return
  }
  form.value.answer_mode = on ? 'voice' : 'text'
}

const onTimerSwitch = (e) => {
  form.value.timer_enabled = !!e.detail.value
}

const toggleExpand = () => {
  expanded.value = !expanded.value
}

const pickPosition = (pos) => {
  form.value.position_name = pos.name
  form.value.position_id = pos._id || ''
  expanded.value = false
  /* v32：选中的确认反馈。
     原实现在同一 tick 里既写入岗位名、又把 expanded 置 false —— 整个目录面板瞬间
     消失，而"被点的那一格变黑"（.position-tile.active 的墨材质 + chipPop）
     **一次都没被人看见**。用户唯一能确认"选上了"的证据，是收起来之后
     选择器里那行字换了 —— 一次静默的文字替换。
     这里给那行字补一次短促的强调（0.24s 内收进基座刻度），把"换成了"讲清楚。
     用定时器而不是 CSS :key 重挂：小程序端 vdom 的 key 行为跨基础库不一致，
     定时器行为可预期，且卸载时统一清理。 */
  pulsePicked()
}

/* 岗位名强调脉冲：加类 → 一个动效周期后移除（类留着会让下次选同一岗位不再触发）。
   两条定时器串成一条链：先让类**一定被摘掉**（同一 tick 内反复加同一个类不会重播，
   Vue 会合并），下一帧再加回去，动效才每次都从 0 开始。 */
const positionJustPicked = ref(false)
let pickedTimer = null
const pulsePicked = () => {
  positionJustPicked.value = false
  if (pickedTimer) clearTimeout(pickedTimer)
  pickedTimer = setTimeout(() => {
    positionJustPicked.value = true
    pickedTimer = setTimeout(() => { positionJustPicked.value = false }, 380)
  }, 20)
}

const startInterview = async () => {
  if (!canStart.value) {
    uni.showToast({ title: '请选择目标岗位', icon: 'none' })
    return
  }
  // 登录前置：主动退出过的用户走到这里必然 401，与其让用户等 15s 超时后
  // 看到「创建面试失败」（文案还误导），不如当场给出登录引导
  const userStore = useUserStore()
  if (!userStore.isLoggedIn) {
    /* 这一处本来就有「请先登录」弹窗，直接把它当作合规告知载体，
       避免连弹两个 modal。文案与全站 LOGIN_CONSENT_TEXT 保持一致：
       明确只使用 openid、不取昵称/头像/手机号。 */
    uni.showModal({
      title: '登录说明',
      content: '登录后会使用你的微信身份标识（openid）创建账号，用于保存面试记录与评分报告。\n\n我们不会获取你的微信昵称、头像、手机号。完整说明见「我的 → 设置 → 隐私政策」。',
      confirmText: '同意并登录',
      cancelText: '暂不登录',
      success: (r) => {
        if (!r.confirm) return
        uni.showLoading({ title: '登录中...', mask: true })
        userStore.wxLogin(true)
          .then(() => { startInterview() })
          .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
          .finally(() => uni.hideLoading())
      },
      fail: () => {}
    })
    return
  }
  // 防重复点击：AI 生成首题较慢，连点会创建出多场面试、浪费额度也污染历史列表
  if (starting.value) return

  /* 额度耗尽：不发注定失败的请求，直接给出明确的恢复时间。
     后端也会拦（429），这里只是让用户少等一次网络往返、早点知道原因。 */
  if (quotaExhausted.value) {
    const resetTip = quota.value?.reset_at
      ? `明天 0 点（${formatResetTime(quota.value.reset_at)}）自动恢复。`
      : '明天 0 点自动恢复。'
    uni.showModal({
      title: '今日次数已用完',
      content: `每人每天最多 ${quota.value.limit} 场模拟面试，${resetTip}\n\n本功能完全免费，限额只为保证大家都能稳定使用。`,
      confirmText: '知道了',
      showCancel: false
    })
    return
  }

  starting.value = true

  try {
    const payload = { ...form.value }

    // 若来自"自定义题目"，携带题目进入面试。
    // 注意：只读不删——创建成功后才清，创建失败（网络/超时）时保留题组便于重试，避免用户重填
    let usedCustomQuestions = false
    const custom = uni.getStorageSync('current_custom_questions')
    if (custom) {
      try {
        const item = typeof custom === 'string' ? JSON.parse(custom) : custom        // 后端期望 string[]，自定义题页存的是 { position_name, questions: [] }，这里只取数组
        if (Array.isArray(item?.questions) && item.questions.length > 0) {
          payload.custom_questions = item.questions
          payload.position_name = item.position_name || payload.position_name
          usedCustomQuestions = true
        }
      } catch (e) { /* 忽略解析异常 */ }
    }

    // 记录本次所用音色：服务端恢复会话（resumeFromServer）重建的 config 不含 tts_voice，
    // 面试页回退到这份 storage，保证恢复的会话也用用户选的音色
    uni.setStorageSync('lastTtsVoice', form.value.tts_voice)
    await interviewStore.startInterview(payload)
    /* v31（P1）：startInterview 会同步生成首题（AI 最长 60s），期间用户完全可能
       点返回离开本页。若不判存活，续体会在**用户已经到达的页面**上执行
       uni.redirectTo —— 表现为「我退出来了，几十秒后它自己跳进面试页」。
       这里提前退出；面试已在服务端创建，用户可从首页「继续面试」回到它。 */
    if (destroyed) return
    // 创建成功：本次题组已随面试提交，清掉本地暂存
    if (usedCustomQuestions) uni.removeStorageSync('current_custom_questions')
    // 语音不可用时强制回落文字模式，避免进入面试页后是语音盘却用不了
    interviewStore.answerMode = voiceAvailable.value ? payload.answer_mode : 'text'
    uni.redirectTo({ url: '/pages/interview/index' })
    // 成功路径不关遮罩：页面随 redirectTo 销毁，遮罩自动消失。
    // 若在这里 starting=false，跳转动画期间会露出配置页 → 闪烁。
  } catch (e) {
    if (destroyed) return
    starting.value = false
    uni.showToast({ title: e?.message || '创建面试失败，请重试', icon: 'none' })
  }
}

const reloadPositions = async () => {
  try {
    const res = await getPositions({})
    positions.value = res || []
    const cats = Array.from(new Set((res || []).map(p => p.category).filter(Boolean)))
    categories.value = cats.length ? ['全部', ...cats] : FALLBACK_CATEGORIES
    loadError.value = false
  } catch (e) {
    // 接口失败：分类仍有完整兜底，岗位重试按钮继续可点
    categories.value = FALLBACK_CATEGORIES
    loadError.value = true
    uni.showToast({ title: '加载失败，请检查网络', icon: 'none' })
  }
}

/* 从「岗位库」页选完岗位后回传（用事件总线，不再直接改上一页实例的 $vm）。
 * ⚠️ 必须回一个 consumed 确认：岗位库有三个入口（首页「岗位库 ›」/ 我的 → 岗位库 /
 * 本页展开选择器），只有本页是监听者。岗位库靠这个确认判断「有没有人接」，
 * 没人接时就把选中的岗位带参跳到本页（否则首页/我的那两个入口点选后毫无反应，见 P1）。 */
const onPositionSelected = (payload) => {
  if (!payload) return
  form.value.position_name = payload.name || ''
  form.value.position_id = payload.id || ''
  expanded.value = false
  // 同步回确认：告诉岗位库「本页接住了，按原契约 navigateBack 即可」
  if (uni.$emit) uni.$emit('positionSelected:consumed')
}

// AI Skill 等外部入口带参直达（如 ?position_name=Java开发&difficulty=hard&total_rounds=5）：
// 旧实现只读 storage（quick_position），URL 参数全部丢弃，跳转后表单仍是空的
onLoad((options = {}) => {
  if (options.position_name) form.value.position_name = decodeURIComponent(options.position_name)
  if (options.interview_type && interviewTypes.some(t => t.value === options.interview_type)) {
    form.value.interview_type = options.interview_type
  }
  if (['easy', 'medium', 'hard'].includes(options.difficulty)) form.value.difficulty = options.difficulty
  const rounds = Number(options.total_rounds)
  if (rounds >= 3 && rounds <= 15) form.value.total_rounds = rounds
  /* 记录「URL 是否显式指定了岗位」：下面 onMounted 读 storage 时不能覆盖它。
     （P1 修复）旧实现里 onLoad 先跑、onMounted 后跑且**无条件赋值**，
     于是 `?position_name=Java开发` 这种 AI Skill / 分享入口的显式意图，
     会被上一次遗留的 current_custom_questions 静默改写成别的岗位；
     若该对象缺 position_name，`|| ''` 还会把岗位名清成空（显示"请选择岗位"）。
     而 current_custom_questions 只在 startInterview 成功后才清（失败时按注释是**故意保留**的），
     所以"创建失败过一次"就会让后续所有带参入口串岗。 */
  hasUrlPosition.value = !!options.position_name
})

onMounted(async () => {
  // 语音回答（按住说话）已改为「原生录音 + 服务端 ASR」，不再依赖微信同声传译插件
  // （该插件仅对企业主体开放，个人主体添加被拒），微信端恒可用
  // #ifdef MP-WEIXIN
  voiceAvailable.value = true
  // #endif

  uni.$on('positionSelected', onPositionSelected)

  // v31：拉今日额度（并行，不阻塞页面渲染）—— 用户能提前看到还剩几场
  loadQuota()
  /* 调试入口：让自动化脚本能在模拟器里真实触发「服务繁忙」弹窗，用于核对文案排版。
     ⚠️ 安全性说明：这是 `uni.$on` 事件监听，**只能由小程序内部代码 emit 触发**，
     外部（用户、网络、其他小程序）无法调用 —— 不构成攻击面。
     且它只弹一个提示框，没有任何副作用。因此无需条件编译，
     保留它可让后续维护者随时用 `uni.$emit('debug:overload', 'tts')` 复核文案。 */
  uni.$on('debug:overload', (scene) => showOverloadNotice({ scene: scene || 'asr', force: true }))

  // 支持从"自定义题目"页直接带入岗位名称。
  // 但**不能覆盖 URL 显式指定的岗位**（URL 优先级最高：代表用户此刻的明确意图，
  // 而 storage 可能是上次创建失败遗留的旧值，见 onLoad 里的说明）。
  const custom = uni.getStorageSync('current_custom_questions')
  if (custom && !hasUrlPosition.value) {
    try {
      const item = typeof custom === 'string' ? JSON.parse(custom) : custom
      // 只在确实取到非空岗位名时赋值，避免用空串把已有选择抹掉
      const name = item?.position_name
      if (name) form.value.position_name = name
    } catch (e) { /* 解析失败时忽略，用户可手动选择 */ }
  }

  try {
    const res = await getPositions({})
    positions.value = res || []
    const cats = Array.from(new Set((res || []).map(p => p.category).filter(Boolean)))
    categories.value = cats.length ? ['全部', ...cats] : FALLBACK_CATEGORIES
    loadError.value = false
  } catch (e) {
    loadError.value = true
    categories.value = FALLBACK_CATEGORIES
  }

  // 首页「热门岗位」直达：自动选中并展开，少一步「重新选岗」
  const quick = uni.getStorageSync('quick_position')
  if (quick) {
    try {
      const item = typeof quick === 'string' ? JSON.parse(quick) : quick
      if (item?.name) {
        form.value.position_name = item.name
        form.value.position_id = item.id || ''
        // 尝试把分类也切到该岗位对应分类，让列表聚焦
        const p = positions.value.find(x => x._id === item.id || x.name === item.name)
        if (p?.category) activeCategory.value = p.category
      }
    } catch (e) { /* 解析失败忽略 */ }
    uni.removeStorageSync('quick_position')
  }
})

/* 页面销毁标记（v31）：startInterview 会同步生成首题（AI 最长 60s），
   期间用户可能返回离开；续体必须知道自己已经不在页面上（见 handleStart 的说明）。 */
let destroyed = false

onUnmounted(() => {
  destroyed = true
  // 必须解绑：页面销毁后仍监听会在下次进入时重复触发
  uni.$off('positionSelected', onPositionSelected)
  // 选岗脉冲的定时器同理：页面已销毁还回调会写一个不再存在的 ref
  if (pickedTimer) { clearTimeout(pickedTimer); pickedTimer = null }
})

/* ⚠️ 2026-10-12 修复「次日额度不刷新」：
 * 面试配置页是 tab 流程里的普通页面，但小程序**页面实例会常驻**——
 * 用户昨天进过本页，实例留在内存中；今天从首页再进来时，若走的是原有实例，
 * onMounted **不会重跑**，于是 quota 永远是昨天那份："今天还剩 9/10 场" 一直不变。
 * 额度是**按天**变的东西（北京时间 0 点重置），必须在每次页面可见时重新拉取。
 * onShow 在「首次挂载」和「每次从后台/其他页返回」都会触发，正是需要的时机。
 * （onLoad 只触发一次，同样不够；onMounted 与 onShow 首次重复调用 loadQuota
 *   无害——同一份数据、幂等，且两次之间用户可能已用掉场次。） */
onShow(() => {
  loadQuota()
})
</script>

<style lang="scss" scoped>
.page::before {
  display: none;
}

.page {
  padding: 16rpx 48rpx calc(220rpx + env(safe-area-inset-bottom));
  background: #FFFFFF;
  min-height: 100vh;
  box-sizing: border-box;
}

/* ===== 编辑式分组：去掉等重玻璃盒，用小竖条标题 + 通栏细线分区 =====
 * Refactoring UI「少用边框」：层次由留白与字重承担，不再一整页盒子套盒子。 */
.cfg-section {
  padding: 30rpx 0 32rpx;
  border-top: 1rpx solid #EBEBEB;
}
.cfg-section:first-child {
  border-top: none;
  padding-top: 12rpx;
}
.cfg-head {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-bottom: 22rpx;
}
.cfg-head-inline {
  display: flex;
  align-items: center;
  gap: 14rpx;
  flex: 1;
  min-width: 0;
}
/* 标题小竖条：与首页区块标题同语言 */
.cfg-mark {
  width: 8rpx;
  height: 26rpx;
  border-radius: 4rpx;
  background: #1A1A1A;
  flex-shrink: 0;
}
.cfg-label {
  font-size: 28rpx;
  font-weight: 700;
  color: #1A1A1A;
}
/* 栏目编号：mono 小字极淡，期刊栏目感，不与标题抢重量（与首页同源）。
 * v32：改用 uni.scss 的 @mixin mono-index —— 与首页 .section-title-no、
 * 快速练习 .section-index 同一个配方。此前本页手写 600 字重、缺
 * font-variant-numeric，与那两处的 700 / tabular-nums 是三份拷贝。 */
.cfg-no {
  @include mono-index;
  margin-left: 2rpx;
}
/* 必选标记：岗位未选时提醒，选完即消失 */
.cfg-tag {
  font-size: 18rpx;
  font-weight: 600;
  color: #888888;
  background: #F5F5F5;
  padding: 4rpx 12rpx;
  border-radius: $radius-pill;
  letter-spacing: 1rpx;
}
/* 开关/触发行：标题在左，控件在右 */
.cfg-toggle-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20rpx;
}

.form-hint {
  font-size: 22rpx;
  color: #888888;
  margin-top: 14rpx;
  display: block;
  line-height: 1.5;
}

.type-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.type-tab {
  padding: 14rpx 28rpx;
  border-radius: $radius-pill;
  background: #F5F5F5;
  font-size: 26rpx;
  color: #3D3D3D;
  /* 动效收进全站刻度（原 0.28s Material 曲线越界），缓动换 $ease-out */
  transition: background-color $motion-base $ease-out, color $motion-base $ease-out, transform $motion-fast $ease-bounce;
}


.type-tab.active {
  background: #1A1A1A;
  color: #FFFFFF;
  font-weight: 700;
  /* 选中时做一次轻回弹，切换"发生了"的可感反馈（时长收进刻度，曲线复用基座） */
  animation: chipPop $motion-base $ease-bounce;
}

.position-selector {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20rpx 4rpx;
  border-bottom: 1rpx solid #EBEBEB;
  /* v29：补 opacity —— 本行的 :active 只改 opacity，而 transition 原本只声明了
     border-color，于是按压是瞬切（按下瞬间变淡、松手瞬间变回），没有那层
     "顿一下"的触感。 */
  transition: border-color $motion-fast $ease-out, opacity $motion-fast $ease-out;
}

.position-text {
  font-size: 32rpx;
  font-weight: 600;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
}

.position-text.placeholder {
  color: #C8C8C8;
}

/* v32：选中岗位后的确认强调。
   原实现里"点一格 → 面板收起 → 选择器文字换了"是一次静默替换：
   格子变黑的反馈被随后的收起盖掉了，用户只看到一行字变了。
   这里让那行字轻推一下（位移 6rpx、0.24s），是"它换了"的落点，
   而不是装饰性弹跳。 */
.position-text.just-picked {
  animation: pickedIn $motion-base $ease-out both;
}
@keyframes pickedIn {
  from { opacity: 0.3; transform: translateY(6rpx); }
  to   { opacity: 1;   transform: none; }
}

/* 展开箭头（岗位选择器）。
   v28：由文字字符 › + rotate(90deg) 改为 morph-icon，尺寸不再由 font-size 决定，
   而是 width/height —— 17rpx 是"字符墨迹等高"的实测标定值
   （字符 › 在 36rpx 下墨迹仅 12.8rpx 高，直接沿用字号会明显偏大，
   见 _tools/arrow_size_calibration.py）。颜色由帧序列烘焙（收起 #C8C8C8 / 展开 #1A1A1A），
   不再需要 .open 改 color 与 transform。 */
.arrow {
  width: 17rpx;
  height: 17rpx;
  flex-shrink: 0;
}

.position-expanded {
  margin-top: 20rpx;
  padding-top: 20rpx;
  border-top: 1rpx dashed #EBEBEB;
  /* v32：展开面板本身补一次入场。
     原先只有下方 .position-tile 有 stagger（tileIn），分类分段控件那一整条
     是**硬闪出来**的 —— 面板一展开，先是灰底分段条"啪"地出现，然后方格
     才逐个浮上来，两层节奏打架。给容器一个 0.16s 的纯淡入（不位移），
     让"面板开了"先发生，方格错落跟在其后，成为一层而不是两层。 */
  animation: fadeIn $motion-fast $ease-out both;
}

.cat-tabs-wrap {
  margin-bottom: 22rpx;
  background: #F5F5F5;
  border-radius: $radius-pill;
  padding: 6rpx;
  /* v23：去掉 inset 凹槽影，与全局 .seg-bar 同一语言（层次靠填充差，不靠拟物凹槽） */
}

.cat-tabs {
  white-space: nowrap;
  width: 100%;
  box-sizing: border-box;
}

.cat-tabs-inner {
  display: inline-flex;
  padding-right: 8rpx;
}

.cat-tab {
  display: inline-block;
  padding: 13rpx 32rpx;
  border-radius: $radius-pill;
  background: transparent;
  /* v32：25rpx 是全站唯一一处 .cat-tab 专属字号（紧挨的 .type-tab 是 26rpx、
     全局 .chip 也是 26rpx）。同一屏两种 chip 字号差 1rpx，读起来像没对齐。
     归到 $font-sm(24rpx)：分类是次级筛选项，比岗位格(26rpx)低一档更合理。 */
  font-size: $font-sm;
  color: $text-muted;
  /* 缓动换全站 $ease-out（原裸 ease 是第三种曲线） */
  transition: background-color $motion-base $ease-out, color $motion-base $ease-out, box-shadow $motion-base $ease-out;
}

.cat-tab.active {
  background: #FFFFFF;
  color: #1A1A1A;
  font-weight: 700;
  /* 浮起：软投影让白块从灰底上「抬」起来，不再是一块贴纸 */
  box-shadow: 0 2rpx 8rpx rgba(26, 26, 26, 0.10), 0 1rpx 2rpx rgba(26, 26, 26, 0.06);
}

/* 按压并入全局刻度（原 0.68 是又一套野生参数） */
.tab-press { opacity: $press-opacity; transform: scale($press-scale); }

/* 分组微表头：标签 + 规则线 + mono 计数 */
.grid-head {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 18rpx;
}

.grid-label {
  flex-shrink: 0;
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: #1A1A1A;
  letter-spacing: 1rpx;
}

.grid-rule {
  flex: 1;
  height: 1rpx;
  /* 纯色替代黑色渐变（渐隐线两端抗锯齿不一致，左端发毛显脏） */
  background: $border-glass;
}

.grid-count {
  flex-shrink: 0;
  font-family: $font-mono;
  font-size: 22rpx;
  font-weight: $weight-bold;
  color: #C8C8C8;
  font-variant-numeric: tabular-nums;
}

.position-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
}

/* 岗位方格：等宽锁定两列，排成规整阵列 */
.position-tile {
  flex: 0 0 calc((100% - 14rpx) / 2);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10rpx;
  min-height: 96rpx;
  padding: 14rpx 20rpx;
  /* 圆角收进刻度（24→$radius-md），描边归位基座色板（#E8E8E8→$border-glass） */
  border-radius: $radius-md;
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  /* backwards：延迟期间保持首帧（隐形），演完不残留 transform，
     hover 缩放才不会被动画的 fill 覆盖 */
  /* v32：0.34s + 自定义 cubic-bezier(0.16, 1, 0.3, 1) 是全站唯一一处越界刻度
     （基座 0.16/0.24/0.36，缓动只认 $ease-out）。方格阵列属于"出现即到位"的
     批量内容，0.24s 比 0.34s 更干净 —— 78 个格子里最慢的那颗原先要等
     288ms 延迟 + 340ms 动画。 */
  animation: tileIn $motion-base $ease-out backwards;
  /* 缓动换 $ease-out；白卡层次只靠 hairline，删掉肉眼不可见的 micro-shadow 噪声 */
  transition: background-color $motion-base $ease-out, border-color $motion-base $ease-out, box-shadow $motion-base $ease-out;
}

@keyframes tileIn {
  from { opacity: 0; transform: translateY(10rpx); }
  to { opacity: 1; transform: translateY(0); }
}

.tile-name {
  flex: 1;
  min-width: 0;
  font-size: 26rpx;
  font-weight: 600;
  color: #1A1A1A;
  line-height: 1.25;
}

/* 按压并入全局刻度（原 0.96/0.92 又是一套野生参数） */
.tile-press {
  opacity: $press-opacity;
  transform: scale($press-scale);
}

.position-tile.active {
  /* 选中=黑材质唯一配方；transition 已含 color 跨帧，避免"闪黑" */
  background-image: $ink-gradient;
  border-color: transparent;
  box-shadow: $ink-edge, 0 4rpx 12rpx rgba(26, 26, 26, 0.22);
}
.position-tile.active .tile-name { color: #FFFFFF; }

.empty-cat {
  font-size: 24rpx;
  color: $text-3;
  padding: 24rpx 0;
}

.reload-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 20rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid #EBEBEB;
}

.reload-text {
  font-size: 24rpx;
  color: #888888;
}

.reload-btn {
  font-size: 24rpx;
  color: #1A1A1A;
  font-weight: 600;
  padding: 4rpx 16rpx;
  /* v29：这是错误分支里唯一的出口，按下去必须给反馈。
     纯 <text> 默认不支持 hover-class 的视觉变化，补上 transition 才平滑。 */
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}

.difficulty-options {
  display: flex;
  gap: 16rpx;
}

.difficulty-option {
  flex: 1;
  padding: 26rpx 20rpx;
  border: 1rpx solid $border-glass;
  border-radius: $radius-lg;
  text-align: center;
  background: $bg-card;
  position: relative;
  overflow: hidden;
  /* 选中态切换动画：材质、描边、落影、文字色一起过渡；
     transform 用带回弹的曲线，按下/选中都有"键"的手感。
     v23：时长收进刻度（原 0.32s 越界），缓动换 $ease-out / $ease-bounce。 */
  transition:
    background-color $motion-base $ease-out,
    border-color $motion-base $ease-out,
    box-shadow $motion-base $ease-out,
    transform $motion-base $ease-bounce;
}

/* 未选中卡的顶部一条极淡的发丝高光，让白卡有"受光面"的暗示 */
.difficulty-option::before {
  content: '';
  position: absolute;
  top: 0; left: 20%; right: 20%;
  height: 1rpx;
  background: linear-gradient(90deg, transparent, rgba(26, 26, 26, 0.10), transparent);
  opacity: 1;
  transition: opacity 0.32s $ease-out;
}

.difficulty-option.active {
  /* 与首页主按钮/段位卡同一套黑材质：明度渐变 + 内亮边倒角 + 落影。
   * 纯黑平面（改前）在三颗白键中间只是一块"更黑的色"，没有可以按的暗示。 */
  border-color: transparent;
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 10rpx 24rpx rgba(26, 26, 26, 0.30);
  /* 切到哪颗，哪颗做一次回弹 pop —— 时长收进刻度（原 0.36s 越界），曲线复用基座 */
  animation: chipPop $motion-base $ease-bounce;
}
/* 选中后隐藏顶部发丝，黑卡自身已有内亮边 */
.difficulty-option.active::before { opacity: 0; }

@keyframes chipPop {
  0%   { transform: scale(0.93); }
  55%  { transform: scale(1.03); }
  100% { transform: scale(1); }
}

.difficulty-option.active .diff-label {
  color: #FFFFFF;
}

.difficulty-option.active .diff-desc {
  /* 副文案不再纯白 —— 拉开主/副文字层次 */
  color: rgba(255, 255, 255, 0.72);
}

.diff-label {
  font-size: 30rpx;
  font-weight: 700;
  color: #1A1A1A;
  display: block;
  transition: color $motion-base $ease-out;
}

.diff-desc {
  font-size: 22rpx;
  color: #888888;
  margin-top: 6rpx;
  display: block;
  transition: color $motion-base $ease-out;
}

.stepper {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.step-btn {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  width: 64rpx;
  height: 64rpx;
  border-radius: 50%;
  background: #F5F5F5;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  /* v30：热区 64→88rpx(32pt→44pt)，圆钮仍是 64rpx。
     这是「面试轮数」步进器 —— 每次点都直接改变面试的题目数量，
     32pt 在真机上偏难点中。步进器两侧有 8rpx gap，
     ::after 只纵向扩 12rpx、横向 4rpx（横向扩太多会让相邻两钮的热区互相吞掉，
     反而更容易误按）。 */
  &::after {
    content: '';
    position: absolute;
    top: -12rpx;
    bottom: -12rpx;
    left: -4rpx;
    right: -4rpx;
  }
}
/* 全宽字符 −／＋ 替代裸 -/+：字模在圆钮内视觉居中，不再是 ASCII 减号贴中线、加号占全高的偏心 */
.step-btn-glyph {
  font-size: 32rpx;
  color: #1A1A1A;
  font-weight: 600;
  line-height: 1;
  /* v32：颜色纳入过渡 —— 否则到达边界那一刻是黑→灰瞬切 */
  transition: color $motion-fast $ease-out;
}

.step-value {
  min-width: 104rpx;
  text-align: center;
  /* mono 字体巨数字 + tabular-nums：数字跳动时宽度不抖，仪表感 */
  font-family: $font-mono;
  font-size: 56rpx;
  font-weight: $weight-heavy;
  color: #1A1A1A;
  font-variant-numeric: tabular-nums;
  letter-spacing: -2rpx;
}

/* v32：步进器到达边界（3 / 15 轮）时按钮变灰。
   此前超界点击在 changeRounds 里静默 return —— 按钮外观与可点时完全一样，
   用户读到的不是"到头了"而是"点了没反应"，于是反复连点。
   禁用态对齐全局 .btn-primary.disabled 的语言：浅填充回落 + $text-4。
   （transition 已在下方 .step-btn 里声明，含 background-color，这里不再重复） */
.step-btn.disabled {
  background: $bg-fill-strong;
  opacity: 1;
}
.step-btn.disabled .step-btn-glyph { color: $text-4; }

.footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 18rpx 48rpx calc(28rpx + env(safe-area-inset-bottom));
  /* 实色白 + 顶 hairline，与全局 .glass 一致（底栏不模糊，小程序 backdrop-filter 不稳） */
  background: #FFFFFF;
  border-top: 1rpx solid $border-glass;
  /* ⚠️ 2026-10-12：底栏 position:fixed 但**原本没设 z-index**，会掉回默认层级
     与内容层竞位，页面刚进时可能先渲染在内容之后。明确抬到最高层，定位稳定。 */
  z-index: 10;
}

/* 预计用时：mono 数字 + tabular-nums，轮次加减时数字宽度不抖 */
.estimate {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8rpx;
  margin-bottom: 16rpx;
}
.estimate-label {
  font-size: 24rpx;
  color: #888888;
  font-weight: 500;
}
.estimate-num {
  font-family: $font-mono;
  font-size: 30rpx;
  font-weight: $weight-bold;
  color: #1A1A1A;
  font-variant-numeric: tabular-nums;
}
.estimate-unit {
  font-size: 22rpx;
  color: #888888;
  font-weight: 500;
}

/* 今日额度提示（v31）：与「预计用时」同一行下方，字号更小、颜色更淡 ——
   它是**辅助信息**，不能比主操作（开始按钮）更抢眼。
   额度用尽时转红，因为那一刻它变成了用户必须知道的原因。 */
.quota-hint {
  display: block;
  text-align: center;
  font-size: 22rpx;
  color: $text-3;
  margin: -6rpx 0 14rpx;
  line-height: 1.4;
}
.quota-hint.empty {
  color: $danger;
  font-weight: $weight-semibold;
}

/* 开始按钮：黑材质，与首页 Hero CTA 同源语言。高度对齐基座按钮刻度（96→104）。 */
.start-btn {
  position: relative;
  overflow: hidden;
  height: 104rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 16rpx 40rpx rgba(26, 26, 26, 0.30);
  color: #FFFFFF;
  border-radius: $radius-btn;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, box-shadow $motion-fast $ease-out;
}

.start-btn-text { font-size: 32rpx; font-weight: 700; letter-spacing: 0; position: relative; z-index: 2; }
/* 黑按钮内的白色箭头圆点：与首页 Hero CTA 完全同形 */
.start-btn-arrow {
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.22);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  position: relative;
  z-index: 2;
  transition: transform $motion-fast $ease-out;
}
/* v31：原先是 `.start-btn:active .start-btn-arrow { transform: translateX(4rpx) }`，
   依赖已删除的父级 :active 规则（小程序不支持该伪类）→ 这条箭头右探反馈
   实际上从未生效过。改由 hover-class 驱动：hover 时容器带 .hover-press，
   用它作后代选择器前缀。 */
.hover-press .start-btn-arrow { transform: translateX(4rpx); }
.start-btn-arrow-icon { width: 22rpx; height: 22rpx; transform: rotate(45deg); }

/* 扫描光：斜向高光 6 秒一轮缓慢巡游，与首页 Hero 同源。
   按钮禁用时不扫（不可用时不应有"活着"的暗示） */
.start-btn-sheen {
  position: absolute;
  top: -80%;
  left: -20%;
  width: 120rpx;
  height: 260%;
  background: linear-gradient(90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.10) 45%,
    rgba(255, 255, 255, 0.16) 50%,
    rgba(255, 255, 255, 0.10) 55%,
    rgba(255, 255, 255, 0) 100%);
  transform: rotate(20deg) translateX(-80rpx);
  animation: btnSheen 6s $ease-out infinite;
  pointer-events: none;
  z-index: 1;
}
@keyframes btnSheen {
  0% { transform: rotate(20deg) translateX(-80rpx); }
  55%, 100% { transform: rotate(20deg) translateX(760rpx); }
}

/* 禁用态对齐全局 btn-primary.disabled 语言（浅填充底+灰字，不再叠 opacity 致对比度不足）。
 * v32：字色 $text-4(#C8C8C8) → $text-3(#888888)。#C8C8C8 on #EBEBEB 只有 1.4:1，
 * 而 App.vue 的 .btn-primary.disabled 在 v24 就把这一项改成了 $text-3 并在注释里
 * 写明理由是「读作界面坏了，而不是还没选岗位」。本页与快速练习页是当时漏改的两处，
 * 于是同一颗「开始面试」按钮在「未选岗位」和「额度耗尽」两种禁用成因下，
 * 与首页主按钮的灰不是同一档灰。 */
.start-btn.disabled {
  background-image: none;
  background: $bg-fill-strong;
  box-shadow: none;
  color: $text-3;
  opacity: 1;
}
.start-btn.disabled .start-btn-sheen { display: none; }
.start-btn.disabled .start-btn-arrow { background: rgba(26, 26, 26, 0.06); box-shadow: inset 0 0 0 1rpx rgba(26, 26, 26, 0.10); }

/* ===== 面试官音色：触发行 + 内联展开 ===== */
.voice-picker {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 12rpx 24rpx;
  background: #F5F5F5;
  border-radius: $radius-pill;
  flex-shrink: 0;
  transition: background $motion-fast $ease-out;
}

.voice-current {
  font-size: 26rpx;
  font-weight: 600;
  color: #1A1A1A;
  line-height: 1.2;
}

/* 箭头随展开状态翻转，是「这一块正开着」的视觉确认。
   v28：由文字字符 › + rotate 改为 morph-icon（chevron-down-up 帧序列，纯旋转变形）。
   尺寸 14rpx 同样是"字符墨迹等高"实测标定值（原 font-size 30rpx，墨迹仅 10.8rpx）。
   颜色烘焙为 #888888，与原来一致；不再需要 .open 的 transform。 */
.voice-arrow {
  width: 14rpx;
  height: 14rpx;
  flex-shrink: 0;
}

/* 内联选项列表：就嵌在触发行下方，用浅底把整组托成「一块可选项」 */
.voice-list {
  margin-top: 20rpx;
  background: #FAFAFA;
  border: 1rpx solid $border-glass;
  border-radius: $radius-lg;
  overflow: hidden;
  animation: fadeUp $motion-fast $ease-out both;
}

.voice-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx;
  border-bottom: 1rpx solid #EFEFEF;
  transition: background $motion-fast $ease-out;
}
.voice-row:last-child { border-bottom: none; }
.voice-row-press { background: #F2F2F2; }

.voice-row-main {
  display: flex;
  flex-direction: column;
}

.voice-row-label {
  font-size: 28rpx;
  font-weight: 600;
  color: #1A1A1A;
}
.voice-row.selected .voice-row-label { font-weight: 800; }

.voice-row-trait {
  font-size: 22rpx;
  color: #888888;
  margin-top: 4rpx;
}

/* 选中标记：实心圆点 + 同心描边环，是"单选"的清晰语言（比孤零零一个点更明确） */
.voice-check {
  position: relative;
  width: 20rpx;
  height: 20rpx;
  border-radius: 50%;
  background: #1A1A1A;
  flex-shrink: 0;
}
.voice-check::before {
  content: '';
  position: absolute;
  top: -6rpx; left: -6rpx; right: -6rpx; bottom: -6rpx;
  border-radius: 50%;
  border: 1rpx solid rgba(26, 26, 26, 0.25);
}
</style>
