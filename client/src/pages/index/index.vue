<template>
  <view class="page">
    <!-- 状态栏占位 -->
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <!-- 问候头部：右侧为胶囊让位（paddingRight = 胶囊宽度 + 边距） -->
    <view class="header anim-in" :style="{ paddingRight: capsuleGap + 'px' }">
      <view class="user-info" hover-class="hover-press" @click="onUserInfoTap">
        <image class="avatar" :src="userStore.userInfo?.avatar_url || '/static/default-avatar.png'" mode="aspectFill" @error="onAvatarError" />
        <view class="user-detail">
          <view class="greeting-row">
            <text class="greeting">{{ greeting }}，</text>
            <text class="username">{{ userStore.userInfo?.nickname || '同学' }}</text>
          </view>
          <view class="streak-row" v-if="userStore.isLoggedIn">
            <image class="streak-icon" :src="ICONS.flame" mode="aspectFit" v-if="userStore.stats?.streak_days" />
            <text class="streak" v-if="userStore.stats?.streak_days">已连续练习 {{ userStore.stats.streak_days }} 天</text>
            <text class="streak muted" v-else>今天也来练习一题吧</text>
          </view>
          <view class="streak muted" v-else>点击登录，同步面试记录与评分报告</view>
        </view>
      </view>
      <view class="header-settings" hover-class="hover-press" @click="goSettings">
        <image class="settings-icon" :src="ICONS.setting" mode="aspectFit" />
      </view>
    </view>

    <!-- HERO：全页视觉锚点。
         黑材质大卡（与统计页/我的页同源的语言）+ 右上声波呼吸 + 右下溢出的同心圆，
         让「开始面试」成为整页唯一的主角，而不是又一个扁平按钮。 -->
    <view class="hero anim-in d1" hover-class="hero-press" @click="goToConfig">
      <!-- 胶片颗粒层：把 CSS 渐变的"塑料感"变成有呼吸的材质（不拦截点击） -->
      <image class="hero-grain" src="/static/grain.png" mode="aspectFill" :style="{ opacity: grainOpacity }" />
      <!-- 扫描光：斜向白色光带缓慢巡游，是"高级黑"的标志性细节 -->
      <view class="hero-sheen"></view>
      <!-- 溢出卡片的同心圆：被 overflow 裁掉一半，是"溢出几何"式的装饰 -->
      <view class="hero-ring r1"></view>
      <view class="hero-ring r2"></view>

      <view class="hero-inner">
        <view class="hero-top">
          <text class="hero-eyebrow">AI 模拟面试</text>
          <!-- 声波：音量曲线（中间高两边低）+ 错峰呼吸，是语音面试产品最贴切的视觉隐喻。
               delay / height 在 script 里预算好，不写在模板里（WXML 表达式能力有限） -->
          <view class="hero-wave">
            <view
              v-for="bar in waveBars"
              :key="bar.i"
              class="wave-bar"
              :style="{ height: bar.h + 'rpx', animationDelay: bar.delay }"
            ></view>
          </view>
        </view>

        <view class="hero-title">
          <!-- 编辑式排版：小字轻量衬 + 巨字重量主角，负字距收紧才显精致 -->
          <text class="hero-title-line sub">开始一场</text>
          <text class="hero-title-line main">模拟面试</text>
        </view>
        <view class="hero-rule"></view>
        <text class="hero-sub">AI 面试官实时追问 · 语音/文字作答 · 五维评分报告</text>

        <view class="hero-cta" hover-class="hover-press-strong">
          <image class="hero-cta-icon" :src="ICONS.mic" mode="aspectFit" />
          <text class="hero-cta-text">立即开始</text>
          <view class="hero-cta-arrow">
            <image class="hero-cta-arrow-icon" :src="ICONS['arrow-up']" mode="aspectFit" />
          </view>
        </view>
      </view>
    </view>

    <!-- 数据区：左右分栏，拒绝四格横排的平庸。
         左侧平均分做绝对主角（巨数字 + 段位徽章 + 仪表刻度条，把死数字变成方向感），
         右侧三个配角指标竖排，靠一条竖细线与主角分区。段位口径与统计页一致。 -->
    <view class="metrics anim-in d2">
      <view class="metrics-main">
        <view class="metrics-main-head">
          <text class="metric-label">平均分</text>
          <view class="grade-badge" v-if="gradeText">
            <text class="grade-badge-text">{{ gradeText }}</text>
          </view>
        </view>
        <view class="metric-hero-row">
          <text class="metric-hero-num">{{ avgDisplay }}</text>
          <text class="metric-hero-unit" v-if="avgScore !== null">分</text>
        </view>
        <!-- 仪表刻度条：0-100 的位置游标，比静态数字多一层"仪表"的精密感。
             无数据时轨道保留但游标隐藏，不显示假的 0 -->
        <view class="meter">
          <view class="meter-cursor" :style="{ left: meterPct }" v-if="avgScore !== null"></view>
        </view>
        <text class="metric-tip">{{ gradeTip }}</text>
      </view>
      <view class="metrics-side">
        <view class="metric-item">
          <text class="metric-side-num">{{ userStore.stats?.total_interviews || 0 }}</text>
          <text class="metric-side-label">场次</text>
        </view>
        <view class="metric-item">
          <text class="metric-side-num">{{ userStore.stats?.total_questions_answered || 0 }}</text>
          <text class="metric-side-label">答题</text>
        </view>
        <view class="metric-item">
          <text class="metric-side-num">{{ practiceDuration.value }}<text class="metric-side-unit">{{ practiceDuration.unit }}</text></text>
          <text class="metric-side-label">时长</text>
        </view>
      </view>
    </view>

    <!-- 有进行中的面试：脉冲点条目（弱化的存在感，但"进行中"是活的） -->
    <view class="resume anim-in d3" v-if="resumeInfo" hover-class="hover-press-strong" @click="goResume">
      <view class="resume-dot"></view>
      <view class="resume-main">
        <text class="resume-title">有进行中的面试</text>
        <text class="resume-sub">{{ resumeInfo.positionName || '模拟面试' }} · 已进行 {{ resumeInfo.roundCount || 1 }} 轮</text>
      </view>
      <view class="resume-go">继续</view>
    </view>

        <!-- 快速练习：入口条而非按钮。左侧黑材质图标块与 Hero 呼应（大黑-小黑），
         闪电图标语义贴切"快速"，副文案说明玩法，箭头与区块标题同语言。 -->
    <view class="sub-action anim-in d3" hover-class="hover-press" @click="goToQuickPractice">
      <view class="sub-icon">
        <image class="sub-icon-img" :src="ICONS['zap-white']" mode="aspectFit" />
      </view>
      <view class="sub-text">
        <text class="sub-title">快速练习</text>
        <text class="sub-desc">随机一道题 · AI 即时点评</text>
      </view>
      <image class="sub-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
    </view>

    <!-- 热门岗位 -->
    <view class="section anim-in d4" v-if="hotPositions.length > 0">
      <view class="section-header">
        <view class="section-title-wrap">
          <view class="section-title-mark"></view>
          <text class="section-title">热门岗位</text>
          <text class="section-title-no">01</text>
        </view>
        <view class="section-more" hover-class="hover-press" @click="goToPositions">
          <text class="section-more-text">岗位库</text>
          <image class="section-more-arrow" :src="ICONS['chevron-right-gray']" mode="aspectFit" />
        </view>
      </view>
      <scroll-view scroll-x class="hot-scroll" :show-scrollbar="false">
        <view class="hot-inner">
          <view
            v-for="pos in hotPositions"
            :key="pos._id"
            class="hot-card"
            hover-class="hover-press-strong"
            @click="startFromHot(pos)"
          >
            <!-- 编辑式序号：描边大数字压在卡角（no 在 script 里预算），
                 描边比实心填充更"期刊"，且不与卡面抢重量 -->
            <text class="hot-index">{{ pos.no }}</text>
            <text class="hot-cat">{{ pos.category || '岗位' }}</text>
            <text class="hot-name">{{ pos.name }}</text>
            <view class="hot-foot">
              <text class="hot-go">去练习</text>
              <view class="hot-go-line"></view>
            </view>
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- 最近面试记录 -->
    <view class="section anim-in d5" v-if="recentInterviews.length > 0">
      <view class="section-header">
        <view class="section-title-wrap">
          <view class="section-title-mark"></view>
          <text class="section-title">最近面试</text>
          <text class="section-title-no">02</text>
        </view>
        <view class="section-more" hover-class="hover-press" @click="goToHistory">
          <text class="section-more-text">查看全部</text>
          <image class="section-more-arrow" :src="ICONS['chevron-right-gray']" mode="aspectFit" />
        </view>
      </view>
      <interview-card
        v-for="item in recentInterviews"
        :key="item._id"
        :data="item"
        @click="goToDetail(item._id)"
      />
    </view>

    <!-- v31 首屏骨架屏：此前本页只有 loading 布尔标记，加载期是完全空白的首页。
         骨架屏按真实卡片的骨架排布（标题行 + 元信息 + 右侧分块），数据回来后原地替换，
         视觉上是"内容长出来"而不是"突然出现"。
         ⚠️ 用 v-if / v-else-if 与下方三个状态（loadError / needLogin / empty）串成一条链，
         保证任意时刻只显示其中一种，不会出现"骨架屏和空态同时出现"。 -->
    <view v-else-if="loading && recentInterviews.length === 0" class="section sk-wrap">
      <view class="section-header">
        <view class="section-title-wrap">
          <view class="section-title-mark"></view>
          <text class="section-title">最近面试</text>
          <text class="section-title-no">02</text>
        </view>
      </view>
      <view v-for="i in 2" :key="'sk-' + i" class="sk-card">
        <view class="sk-row">
          <view class="skeleton sk-title"></view>
          <view class="skeleton sk-badge"></view>
        </view>
        <view class="skeleton sk-meta"></view>
        <view class="sk-row sk-row-foot">
          <view class="skeleton sk-meta sk-meta-sm"></view>
          <view class="skeleton sk-dot"></view>
        </view>
      </view>
    </view>

    <!-- 加载失败：给可重试的错误态，而不是把网络故障伪装成「还没有面试记录」 -->
    <view v-else-if="loadError" class="load-error" hover-class="hover-press" @click="loadData">
      <text class="load-error-text">数据加载失败，点击重试</text>
    </view>
    <!-- 未登录：不说「还没有面试记录」（那是事实错误），给明确的登录引导 -->
    <view v-else-if="needLogin" class="load-error" hover-class="hover-press" @click="onUserInfoTap">
      <text class="load-error-text">点击登录，同步你的面试记录与评分报告</text>
    </view>
    <empty-state v-else-if="!loading && recentInterviews.length === 0" text="还没有面试记录，来一场真实的模拟面试吧" />

    <!-- 成就解锁仪式：快速练习完回首页 / 下次打开时补播。
         :visible 由页面传（组件里写 onShow 收不到分发，见宿主组件注释）。 -->
    <medal-ceremony-host :visible="pageVisible" />
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow, onHide, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import InterviewCard from '@/components/interview-card/interview-card.vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import MedalCeremonyHost from '@/components/medal-ceremony-host/medal-ceremony-host.vue'
import { getInterviewList } from '@/api/interview'
import { getPositions } from '@/api/position'
import { getInterviewProgress } from '@/utils/interview'
import { ICONS } from '@/utils/svg-icons'
import { go, tab, NAV } from '@/utils/nav'

/* 本页是否前台：tabBar 页切走后仍挂在内存里，仪式宿主需要它来避免后台偷偷播完
   （详见 medal-ceremony-host 的 visible 注释）。 */
const pageVisible = ref(false)

const userStore = useUserStore()

/* ===== 顶部几何：必须在**首帧就是真实值**（v30 修复）=====
 *
 * 症状（用户实锤）：从首页进「最近面试 → 详情页」，再点详情页的「继续这场面试」，
 * 转场瞬间顶部会露出一块本不属于该页的内容（首页的「平均分 / D / 段位 / 场次」）。
 * 而**从历史页走同一条路径却不会**。
 *
 * 根因是**初始化时机不一致**：
 *   历史页：`initStatusBar()` 在模块级**同步**调用 → 首帧 geometry 就是真值
 *   首页  ：`onMounted(() => initStatusBar())` → 首帧先用兜底 44px 渲染，
 *           挂载后才跳成真实高度
 * 于是首页首帧的 `.status-bar` 占位高度是错的，整页内容相对真值偏移；
 * 这个偏移在离开页面/转场时表现为顶部那块错位的残影。
 *
 * ⚠️ 面试页早就修过同一个问题，它的注释写得很清楚：
 *   「几何必须在首帧就是真实值：初始化在模块级同步执行，而不是丢到 onMounted。
 *     否则首帧用假几何渲染、onMounted 后再跳到真几何，整页内容会跟着跳一下」
 * 首页是同一个 bug 的**漏网实例** —— 改成同一套做法。
 *
 * 为什么保留 ref：几何变了要触发重渲染（如旋转屏、分屏）；
 * 但**初值必须是同步实测值**，不能是兜底常量。 */
const measureHeaderMetrics = () => {
  const def = { statusBar: 44, capsuleGap: 96 }
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    const statusBar = win.statusBarHeight || 44
    // 胶囊避让：首页是自定义导航页，右上角设置图标必须避开微信胶囊
    //（原生层级在页面之上，不避让会被盖住点不到）。与 settings/help 等页同一套几何。
    let capsuleGap = 96
    try {
      const rect = typeof uni.getMenuButtonBoundingClientRect === 'function'
        ? uni.getMenuButtonBoundingClientRect() : null
      if (rect && rect.left && win.windowWidth) capsuleGap = win.windowWidth - rect.left + 14
    } catch (e) { /* 部分环境无胶囊 API，保留兜底值 */ }
    return { statusBar, capsuleGap }
  } catch (e) { return def }
}

// 模块级同步求值：首帧即真实几何（这是本次修复的核心）
const initMetrics = measureHeaderMetrics()
const statusBar = ref(initMetrics.statusBar)
const capsuleGap = ref(initMetrics.capsuleGap)
const initStatusBar = () => {
  const m = measureHeaderMetrics()
  statusBar.value = m.statusBar
  capsuleGap.value = m.capsuleGap
}
const recentInterviews = ref([])
const hotPositions = ref([])
const resumeInfo = ref(null)
// 列表加载失败标记：与「暂无记录」空态区分开，给重试入口
const loadError = ref(false)
// 未登录（用户主动退出后不再静默重登）：与「暂无记录」区分开，给登录引导。
// 三者互斥优先级：loadError > needLogin > 空态（见模板）。
const needLogin = ref(false)
/* 首屏加载标记（v24 新增）：本页此前没有任何 loading 态，空态判据直接是
   recentInterviews.length === 0，而它的初值就是 []。冷启动/切回 tab 时接口
   往返的 200-800ms 里，页面会先渲染出一屏「还没有面试记录，来一场真实的
   模拟面试吧」—— 对一个有几十场记录的老用户是直接的事实错误。
   与项目既有原则一致：「列表失败 ≠ 空列表」「未登录 ≠ 没练过」，这里补上
   「加载中 ≠ 没有数据」这一态。初值 true，loadData 的 finally 里置 false。 */
const loading = ref(true)

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

/* 练习时长：不足 1 小时显示分钟（v24 口径统一）。
 * 原实现 Math.round(minutes/60) 会把 20 分钟显示成「0h」——统计页与我的页
 * 早已改用分钟口径并写了注释（「像功能坏了」），首页是唯一漏网的，导致
 * 同一份数据在首页显示 0h、在统计页显示 20 分钟，两个 tab 互相打脸。 */
const practiceDuration = computed(() => {
  const m = Math.round(userStore.stats?.total_practice_minutes || 0)
  if (m < 60) return { value: m, unit: 'min' }
  const h = m / 60
  // 1 位小数（10.5h）；整数时省掉 .0，读数更干净
  return { value: Number.isInteger(h) ? h : Math.round(h * 10) / 10, unit: 'h' }
})

/* 平均分主角：段位与目标文案与统计页同源（S90/A80/B70/C60），保持产品口径统一；
 * 无数据时给"完成一场后显示"的引导而不是显示 0 分。
 * v24 判据统一：原来用 `s > 0`，会把「真的考了 0 分」也显示成「还没练过」——
 * 这正是统计页注释里明令废弃的旧判据（见 stats/index.vue 的 avgNum）。
 * 改用 scored_interview_count（服务端已返回）区分「没参与过」与「参与过但 0 分」。 */
const avgScore = computed(() => {
  const s = userStore.stats?.average_score
  if (typeof s !== 'number') return null
  const counted = Number(userStore.stats?.scored_interview_count) || 0
  return counted > 0 ? Math.round(s * 10) / 10 : null
})
const avgDisplay = computed(() => (avgScore.value === null ? '—' : avgScore.value))
const gradeText = computed(() => {
  if (avgScore.value === null) return ''
  if (avgScore.value >= 90) return 'S'
  if (avgScore.value >= 80) return 'A'
  if (avgScore.value >= 70) return 'B'
  if (avgScore.value >= 60) return 'C'
  return 'D'
})
/* ⚠️ 2026-12-12 修正（与 stats 页同源，用户截图实锤）：
   avgScore === null 时**一律**回「完成一场面试后显示平均分」，但 counted===0 有两种成因：
     ① 一场都没做            → 这句文案对
     ② 做了 N 场但一场都没拿到有效评分（AI 评分失败 scoring_degraded / 报告没生成）
   ② 时首页同一屏右侧就写着「N 场次」，却被告���「完成一场面试」——
   事实错误，且会让人怀疑自己的练习记录丢了。按场次区分。 */
const avgEmptyReason = computed(() => {
  const done = Number(userStore.stats?.total_interviews) || 0
  return done > 0 ? 'scored-none' : 'no-interview'
})
const gradeTip = computed(() => {
  if (avgScore.value === null) {
    return avgEmptyReason.value === 'scored-none'
      ? '练习已完成，但未产生评分'
      : '完成一场面试后显示平均分'
  }
  if (avgScore.value >= 90) return 'S 级 · 面霸水准，保持住'
  const lines = [
    { min: 80, next: 'S', at: 90 },
    { min: 70, next: 'A', at: 80 },
    { min: 60, next: 'B', at: 70 },
    { min: 0, next: 'C', at: 60 }
  ]
  const line = lines.find(l => avgScore.value >= l.min)
  const need = Math.round((line.at - avgScore.value) * 10) / 10
  return `距 ${line.next} 级还差 ${need} 分`
})

// 声波柱的错峰延迟 + 音量曲线高度：在 JS 里算成字符串，模板只做绑定（WXML 表达式能力有限）
// 音量曲线：中间高两边低，比等高竖条更像真实声波，也是"语音产品"的视觉签名
const waveBars = [0, 1, 2, 3, 4, 5, 6].map((i) => {
  const dist = Math.abs(i - 3)          // 距中心的距离 0..3
  const h = 42 - dist * 9               // 42 / 33 / 24 / 15，中间高两边低
  return { i, delay: (i * 0.12).toFixed(2) + 's', h: Math.max(12, h) }
})

// 仪表刻度游标位置：平均分映射到 0-100% 的轨道位置（无数据时不渲染游标）
const meterPct = computed(() => {
  if (avgScore.value === null) return '0%'
  return Math.min(100, Math.max(0, avgScore.value)).toFixed(1) + '%'
})

// 颗粒透明度：克制一点，只加"材质"不加亮度（0.5 会把黑卡提亮发灰）
const grainOpacity = ref(0.35)

const onAvatarError = () => {}

const loadResume = () => {
  const saved = getInterviewProgress()
  if (!saved?.interview) return
  /* 岗位名从哪来（P1 修复，2026-10-08）：
     旧实现读 `saved.interview.position_name`，但 currentInterview 的两个来源都不含该字段 ——
       · 创建面试的响应只有 { interview_id, status, first_question }
       · 服务端重建路径写的是 { interview_id, first_question }
     于是 `|| '模拟面试'` **永远命中**：不管用户选的是「Java开发」还是「产品经理」，
     首页「继续面试」卡片一律显示「模拟面试 · 已进行 N 轮」。
     正确的岗位名在 `saved.config.position_name`（startInterview(config) 时随进度一起落盘），
     兜底顺序：config.position_name → currentInterview.position_name → 通用文案。 */
  const positionName =
    saved.config?.position_name ||
    saved.interview.position_name ||
    '模拟面试'
  resumeInfo.value = {
    positionName,
    roundCount: Math.max(saved.rounds?.length || 1, 1)
  }
}

// onShow 节流：tab 页常驻，切来切去会反复触发 onShow。1.5 秒内不重发——
// 数据不会在这 1.5 秒里变旧，但 4 个 tab 各发一串请求会把微信的 10 并发上限
// 挤满，导致切页时所有请求排队、界面卡住。下拉刷新强制刷新不受此限。
// 注意：仅在「已拿到过数据」时节流，首次加载失败后必须允许重试。
let lastLoadAt = 0
let hasLoaded = false
const loadData = async (force = false) => {
  const now = Date.now()
  if (!force && hasLoaded && now - lastLoadAt < 1500) return
  lastLoadAt = now
  hasLoaded = true
  loadError.value = false
  try {
    if (!userStore.isLoggedIn) {
      const res = await userStore.wxLogin()
      if (!res && !userStore.isLoggedIn) {
        /* 主动退出过的用户会走到这里（wxLogin(false) 尊重「已退出」标记不静默重登）。
           P2 修复：必须标记 needLogin，否则下方空态会显示「还没有面试记录，来一场真实的
           模拟面试吧」—— 对一个根本没登录的用户，这句话在事实层面是错的（他不是「没练过」，
           而是「没登录」），还与同屏上方「点击登录，同步面试记录与评分报告」自相矛盾。
           history / stats 两个 tab 页都已做了同样的登录态分支，首页是唯一漏掉的。 */
        needLogin.value = true
        return
      }
    }
    needLogin.value = false
    await userStore.fetchStats(force)
    const [interviewRes, positionRes] = await Promise.allSettled([
      getInterviewList({ page: 1, page_size: 3 }),
      getPositions({})
    ])
    // 列表失败 ≠ 空列表：标错误态给重试（岗位卡失败可容忍，只隐藏该区块）
    if (interviewRes.status === 'rejected') loadError.value = true
    recentInterviews.value = interviewRes.value?.list || []
    const list = positionRes.value || []
    // 序号在 JS 里格式化好（WXML 不支持 String().padStart() 这类方法调用）
    hotPositions.value = list.slice(0, 4).map((p, i) => ({ ...p, no: String(i + 1).padStart(2, '0') }))
  } catch (e) {
    loadError.value = true
    console.error('加载首页数据失败', e)
  } finally {
    /* 无论成功、失败还是未登录提前 return，都要撤掉 loading——
       否则空态被 v-if="!loading" 永久挡住，页面会停在空白上。 */
    loading.value = false
  }
  loadResume()
}

const onUserInfoTap = () => {
  // 已登录：与「我的」页 hero 一致，进编辑资料（v24 修复）。
  // 原来是无声 return —— 而小程序启动就静默登录，等于 99% 的用户点头像毫无反应。
  if (userStore.isLoggedIn) return go('/pages/profile-edit/index', NAV.quick)
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true)
    .then(() => userStore.fetchStats())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => { uni.hideLoading(); loadData() })
}

/* v31 转场语义（见 utils/nav.js）：
   · 进入配置/练习用 NAV.enter（自下浮起，暗示"进入一段对话"）
   · 列表→详情用 NAV.quick（更快，保持"快进快出"）
   · switchTab 微信不支持 animationType，仍走原生 */
const goToConfig = () => go('/pages/interview-config/index', NAV.enter)
const goToQuickPractice = () => go('/pages/quick-practice/index', NAV.enter)
const goToHistory = () => tab('/pages/history/index')
const goToPositions = () => go('/pages/positions/index', NAV.quick)
const goToDetail = (id) => go(`/pages/history-detail/index?id=${id}`, NAV.quick)
const goResume = () => {
  // 带 id 进入：面试页会用服务端状态校验这场面试是否仍在进行，
  // 防止点「继续」掉进已在别端结束的幽灵会话
  const saved = getInterviewProgress()
  const id = saved?.interview?.interview_id || saved?.interview?._id
  go(id ? `/pages/interview/index?id=${id}` : '/pages/interview/index', NAV.cover)
}
const startFromHot = (pos) => {
  uni.setStorageSync('quick_position', JSON.stringify({ name: pos.name, id: pos._id }))
  go('/pages/interview-config/index', NAV.enter)
}
const goSettings = () => go('/pages/settings/index', NAV.quick)

onMounted(() => { initStatusBar() })
onShareAppMessage(() => ({ title: '我的面试小屋 · AI 模拟面试，随时开练', path: '/pages/index/index' }))
onShow(() => {
  pageVisible.value = true
  loadData()
})
onHide(() => { pageVisible.value = false })
onPullDownRefresh(async () => {
  await loadData(true)
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  padding: 0 48rpx 48rpx;
  background: #FFFFFF;
}
.page::before { display: none; }
.status-bar { width: 100%; flex-shrink: 0; }

/* ===== 顶部问候（编辑式：问候放大做主角，名字退成次级） ===== */
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 4rpx 32rpx;
}
.user-info { display: flex; align-items: center; flex: 1; min-width: 0; }
.avatar {
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  margin-right: 22rpx;
  background: #F5F5F5;
  flex-shrink: 0;
  /* v23：3rpx 纯黑粗描边是全站孤例（像贴了圈黑胶带），改 hairline */
  border: 1rpx solid $border-glass;
}
.user-detail { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.greeting-row { display: flex; align-items: baseline; gap: 10rpx; max-width: 100%; }
.greeting { font-size: 42rpx; font-weight: 800; color: #1A1A1A; letter-spacing: -1rpx; line-height: 1.15; flex-shrink: 0; }
.username {
  font-size: 30rpx;
  font-weight: 600;
  color: #3D3D3D;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.streak-row { display: flex; align-items: center; margin-top: 10rpx; gap: 8rpx; }
.streak-icon { width: 22rpx; height: 22rpx; flex-shrink: 0; }
.streak { font-size: 23rpx; color: #3D3D3D; font-weight: 500; }
.streak.muted { color: #888888; }
.header-settings {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  background: #F5F5F5;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  position: relative;
  /* v30：热区 72→88rpx(36pt→44pt)，**圆形按钮仍是 72rpx**。
     齿轮是首页右上唯一的常驻入口（每个 tab 页都有），却只有 36pt。
     这里不能直接加到 88 —— 顶栏高度是跟着状态栏走的，
     圆钮涨到 88 会把 header 顶出一块、破坏与其他 tab 页顶栏的对齐。
     所以用透明 ::after 把热区撑出去：伪元素属于本节点，点它等于点按钮，
     视觉尺寸与顶栏布局一分不变。 */
  &::after {
    content: '';
    position: absolute;
    top: -8rpx;
    bottom: -8rpx;
    left: -8rpx;
    right: -8rpx;
  }
}
.settings-icon { width: 36rpx; height: 36rpx; }

/* ===== HERO 黑材质大卡（Editorial Noir）=====
 * 与统计页 hero / 我的页段位卡同源的材质语言：
 * 纵向明度渐变 + 内亮边（受光面）+ 大落影（浮起来）。
 * 本页加三层质感：
 *   ① hero-grain 胶片颗粒——把渐变的"塑料感"变成有呼吸的材质
 *   ② hero-sheen 扫描光——斜向高光缓慢巡游，是"高级黑"的标志性细节
 *   ③ 编辑式字号对比——小字衬 + 巨字主角，杂志封面的层级感
 * 溢出的同心圆与声波让它"活着"，而不是一张死板的黑块。 */
.hero {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  overflow: hidden;
  padding: 36rpx 40rpx 34rpx;
  margin-bottom: 40rpx;
  border-radius: $radius-xl;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 24rpx 56rpx rgba(26, 26, 26, 0.32);
  /* v29：落影随之收浅，做出「压下去」的物理感；scale/opacity 交回全局
     $press-*-strong 刻度（原先写死 0.985，与 token 漂了两轮）。 */
  transition: opacity $motion-base $ease-out, transform $motion-base $ease-out,
              box-shadow $motion-base $ease-out;
}
/* v29：按压幅度用 $press-*-strong 这组"大体量"刻度（0.85 / 0.985），
   而不是行级的 0.72 / 0.975 —— 对一张占半屏的黑卡，行级值读作"界面顿了一下"。
   写在本地 .hero-press 而不是靠两个 hover-class 并列：
   **微信只保证 hover-class 绑定单个 class 名**（传 "a b" 在部分基础库上
   整条失效，按压会毫无反应），且这也省掉一次样式解析。
   我的页 hero 已改挂全局 .hover-press-strong，两边手感一致。 */
.hero-press {
  opacity: $press-opacity-strong;
  transform: scale($press-scale-strong);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 10rpx 28rpx rgba(26, 26, 26, 0.32);
}

/* 胶片颗粒层：铺满卡片、不拦截点击（pointer-events），
 * 透明度由 JS 控制方便低端机降级。
 * 不用 mix-blend-mode（小程序 image 组件支持不稳定，会整块变白）——
 * 颗粒图本身就是"白点 + 透明"，以低透明度叠在黑卡上天然就是提亮的颗粒效果。 */
.hero-grain {
  position: absolute;
  top: 0; left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 1;
}

/* 扫描光：一道斜向白色光带，从左下到右上缓慢巡游。
 * 用绝对定位 + transform 动画（GPU 友好），不触发重排 */
.hero-sheen {
  position: absolute;
  top: -60%;
  left: -30%;
  width: 180rpx;
  height: 220%;
  pointer-events: none;
  z-index: 2;
  background: linear-gradient(90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.10) 45%,
    rgba(255, 255, 255, 0.16) 50%,
    rgba(255, 255, 255, 0.10) 55%,
    rgba(255, 255, 255, 0) 100%);
  transform: rotate(20deg) translateX(-120rpx);
  animation: heroSheen 8s $ease-out infinite;
}
@keyframes heroSheen {
  0% { transform: rotate(20deg) translateX(-120rpx); }
  55%, 100% { transform: rotate(20deg) translateX(900rpx); }
}

/* 内容层置于颗粒与扫描光之上，避免文字被颗粒压暗 */
.hero-inner { position: relative; z-index: 3; width: 100%; }

/* 溢出卡片边缘的同心圆，被 overflow 裁切，是"溢出几何"装饰 */
.hero-ring {
  position: absolute;
  border-radius: 50%;
  border: 1rpx solid rgba(255, 255, 255, 0.10);
  pointer-events: none;
  z-index: 1;
}
.hero-ring.r1 { width: 440rpx; height: 440rpx; right: -150rpx; bottom: -210rpx; }
.hero-ring.r2 { width: 680rpx; height: 680rpx; right: -280rpx; bottom: -340rpx; border-color: rgba(255, 255, 255, 0.05); }

.hero-top {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.hero-eyebrow {
  font-size: 22rpx;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.55);
  letter-spacing: 3rpx;
}
/* 声波：音量曲线（中间高两边低）+ 从底部错峰呼吸，GPU 友好的 transform 缩放 */
.hero-wave { display: flex; align-items: flex-end; gap: 6rpx; height: 42rpx; }
.wave-bar {
  width: 4rpx;
  border-radius: 4rpx;
  background: rgba(255, 255, 255, 0.85);
  transform-origin: center bottom;
  animation: waveBar 1.1s $ease-smooth infinite;
}
@keyframes waveBar {
  0%, 100% { transform: scaleY(0.3); opacity: 0.45; }
  50% { transform: scaleY(1); opacity: 1; }
}

/* 编辑式标题：两行字号字重对比——
 * 「开始一场」轻量小字做衬，「模拟面试」重量巨字做主角，是杂志封面的层级语言 */
.hero-title { margin-top: 26rpx; display: flex; flex-direction: column; position: relative; }
.hero-title-line {
  font-family: $font-display;
  color: #FFFFFF;
  line-height: 1.08;
}
.hero-title-line.sub {
  font-size: 32rpx;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.62);
  letter-spacing: 0;
}
.hero-title-line.main {
  font-size: 64rpx;
  font-weight: 900;
  letter-spacing: -2rpx;
  margin-top: 6rpx;
}
/* 标题下的短规则线：编辑式"句号"，比直接接正文更有节奏 */
.hero-rule {
  width: 56rpx;
  height: 4rpx;
  border-radius: 2rpx;
  background: rgba(255, 255, 255, 0.28);
  margin-top: 24rpx;
}
.hero-sub {
  display: block;
  margin-top: 18rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.55);
  font-weight: 500;
  line-height: 1.5;
  position: relative;
}
/* 白色胶囊 CTA：黑卡上唯一的高对比实体，"可以按"的暗示明确。
 * 按下时光斑左移（配合整卡 scale），箭头跟随右探，是"活的按钮" */
.hero-cta {
  display: inline-flex;
  align-items: center;
  gap: 14rpx;
  margin-top: 34rpx;
  padding: 19rpx 22rpx 19rpx 38rpx;
  border-radius: $radius-pill;
  background: #FFFFFF;
  position: relative;
  overflow: hidden;
  transition: transform $motion-fast $ease-out, box-shadow $motion-fast $ease-out;
}
/* v29：scale 0.97 → $press-scale-strong。这颗白胶囊是黑卡上唯一的高对比实体，
   体量接近按钮，原值比全站刻度更深，按下去会明显"缩一格"。 */
/* v29 注：此处原有 `.hero-cta:active { transform: scale(...); box-shadow: ... }`，
   已按 v31「小程序不支持 :active 伪类」统一改为模板上的
   hover-class="hover-press-strong"（等效：scale $press-scale-strong + opacity）。
   下方这条 .hero-cta-icon 是同批误删的，现在补回 —— 缺了它 <image> 没有显式
   尺寸，会被 flex 拉伸成整张卡片大小（真机截图：话筒糊满 hero、"立即开始"被挤成竖排）。 */
.hero-cta-icon { width: 30rpx; height: 30rpx; flex-shrink: 0; }
.hero-cta-text { font-size: 30rpx; font-weight: 700; color: #1A1A1A; }
/* CTA 箭头小圆点：黑底白箭头，与主按钮的"实心黑"语言呼应，
 * 按下时箭头右探 4rpx，给出方向性反馈 */
.hero-cta-arrow {
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: transform $motion-fast $ease-out;
}
/* v31：原先是 `.hero-cta:active .hero-cta-arrow { transform: translateX(4rpx) }`，
   依赖已被删掉的父级 :active 规则 → 箭头右探的反馈实际上从未生效过。
   改由 hover-class 驱动：hover 时给容器加 .hover-press-strong，
   用它作后代选择器前缀，箭头随按压右探。
   （小程序里 hover-class 挂上的类会保留在元素上直到松手，后代选择器可用。） */
.hover-press-strong .hero-cta-arrow { transform: translateX(4rpx); }
.hero-cta-arrow-icon { width: 22rpx; height: 22rpx; transform: rotate(45deg); }

/* ===== 数据区：左右分栏，主次分明 =====
 * 左侧平均分是主角：64rpx 巨数字 + 黑底段位徽章 + 目标文案。
 * 右侧三个配角竖排，一条竖细线分区。打破了"四格横排"的报表感。 */
.metrics {
  display: flex;
  align-items: stretch;
  gap: 36rpx;
  padding-top: 30rpx;
  margin-bottom: 32rpx;
  border-top: 1rpx solid #EBEBEB;
}
.metrics-main { display: flex; flex-direction: column; flex-shrink: 0; }
.metrics-main-head { display: flex; align-items: center; gap: 14rpx; }
.grade-badge {
  width: 44rpx;
  height: 44rpx;
  /* 圆角收进刻度（13 是全站唯一野生值） */
  border-radius: $radius-sm;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.grade-badge-text {
  font-family: $font-display;
  font-size: 26rpx;
  font-weight: 900;
  color: #FFFFFF;
  line-height: 1;
}
.metric-hero-row { display: flex; align-items: baseline; gap: 8rpx; margin-top: 16rpx; }
.metric-hero-num {
  font-family: $font-mono;
  font-size: 72rpx;
  font-weight: $weight-heavy;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -3rpx;
  font-variant-numeric: tabular-nums;
}
.metric-hero-unit {
  font-size: 22rpx;
  font-weight: 500;
  color: #888888;
}
/* 仪表刻度条：凹槽轨道 + 白色游标。轨道用更深的灰，游标用纯黑，
 * 是"精密仪表"的语言，把一个死数字变成一个有位置的读数 */
.meter {
  position: relative;
  width: 240rpx;
  height: 6rpx;
  border-radius: 4rpx;
  background: #EBEBEB;
  margin-top: 24rpx;
  overflow: visible;
}
.meter-cursor {
  position: absolute;
  top: 50%;
  width: 18rpx;
  height: 18rpx;
  border-radius: 50%;
  background: #1A1A1A;
  border: 3rpx solid #FFFFFF;
  /* 游标投影减半（18rpx 小点扛不住重影）；过渡收进刻度（0.8s 像卡住爬行） */
  box-shadow: 0 1rpx 4rpx rgba(26, 26, 26, 0.16);
  transform: translate(-50%, -50%);
  transition: left $motion-slow $ease-out;
}
.metric-tip {
  display: block;
  margin-top: 14rpx;
  font-size: 22rpx;
  color: #888888;
  font-weight: 500;
}
/* 配角竖排：竖细线分区，数字与标签同行 baseline 对齐 */
.metrics-side {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 20rpx;
  padding-left: 36rpx;
  border-left: 1rpx solid #EBEBEB;
  min-width: 0;
}
.metric-item { display: flex; align-items: baseline; gap: 12rpx; }
.metric-side-num {
  font-family: $font-display;
  font-size: 36rpx;
  font-weight: 800;
  color: #1A1A1A;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -1rpx;
}
.metric-side-unit { font-size: 18rpx; font-weight: 500; color: #888888; }
.metric-side-label {
  font-size: 20rpx;
  color: #888888;
  font-weight: 500;
  letter-spacing: 1rpx;
}

/* ===== 进行中的面试（脉冲点条目） ===== */
.resume {
  display: flex;
  align-items: center;
  padding: 26rpx 32rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-lg;
  background: #FAFAFA;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 脉冲点：黑点 + 向外扩散的波纹，是"进行中"最直观的状态语言 */
.resume-dot {
  position: relative;
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
  background: #1A1A1A;
  flex-shrink: 0;
  margin-right: 24rpx;
}
/* 波纹走伪元素：只动 transform + opacity（全在合成层）。
   v31：原实现直接把 box-shadow 挂 .resume-dot 上 —— box-shadow 的 spread
   变化会触发 paint，而这个点位于 tabBar 首屏且无限循环播放，等于持续重绘。 */
.resume-dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(26, 26, 26, 0.30);
  animation: pulseDot 1.8s $ease-out infinite;
}
@keyframes pulseDot {
  0%   { transform: scale(1);   opacity: 0.55; }
  70%  { transform: scale(2.4); opacity: 0; }
  100% { transform: scale(2.4); opacity: 0; }
}
.resume-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.resume-title { font-size: 28rpx; font-weight: 700; color: #1A1A1A; }
.resume-sub { font-size: 22rpx; color: #888888; margin-top: 6rpx; }
.resume-go {
  flex-shrink: 0;
  padding: 11rpx 30rpx;
  border-radius: $radius-pill;
  background: #FFFFFF;
  color: #1A1A1A;
  font-size: 26rpx;
  font-weight: 700;
}

/* ===== 快速练习入口条 ===== */
.sub-action {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 20rpx 28rpx;
  margin-bottom: 40rpx;
  border-radius: $radius-lg;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 黑材质图标块：与 Hero 大黑卡同源语言（渐变 + 受光面内亮边 + 小落影），尺度缩小不抢戏。
 * 外层一圈缓慢呼吸的阴影：静态页面上的"活气"，幅度极小不抢戏 */
.sub-icon {
  position: relative;
  width: 64rpx;
  height: 64rpx;
  border-radius: $radius-md;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 6rpx 16rpx rgba(26, 26, 26, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  animation: iconGlow 3.6s $ease-out infinite;
}
@keyframes iconGlow {
  0%, 100% { box-shadow: inset 0 0 0 1rpx rgba(255,255,255,0.13), inset 0 2rpx 0 rgba(255,255,255,0.30), 0 6rpx 16rpx rgba(26, 26, 26, 0.16); }
  50%      { box-shadow: inset 0 0 0 1rpx rgba(255,255,255,0.13), inset 0 2rpx 0 rgba(255,255,255,0.30), 0 10rpx 26rpx rgba(26, 26, 26, 0.26); }
}
.sub-icon-img { width: 32rpx; height: 32rpx; }
.sub-text { flex: 1; display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.sub-title { font-size: 30rpx; font-weight: 700; color: #1A1A1A; line-height: 1.2; }
.sub-desc { font-size: 22rpx; color: #888888; font-weight: 500; }
.sub-arrow { width: 17rpx; height: 17rpx; flex-shrink: 0; }
/* ===== 区块通用 ===== */
/* v30：28 → 48rpx。本页 .section 只用于「热门岗位」与「最近面试」两个块，
   所以这 28rpx 就是**两个栏目之间的实际间距** —— 而 uni.scss 的基座铁律
   第 4 条写着「区块间距 ≥48rpx，宁可空不可挤」。首页是全站唯一破例的一处，
   两个栏目挤在一起，与统计页/设置页/帮助页同样的两栏并置手感不一致。
   注：.section 上方的 resume / sub-action 已各自带 margin-bottom，
   它们的间距是另算的，不受这条影响。 */
.section { margin-bottom: 48rpx; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18rpx; padding: 0 4rpx; }

/* ===== v31 首屏骨架屏 =====
 * 排布对齐 interview-card 的真实结构（左侧 岗位名+元信息 / 右侧 分数徽章），
 * 让数据回来时的替换是"原地填充"而不是"版式跳变"。
 * 骨架块尺寸刻意做成真实卡片的近似值，避免出现"骨架很矮、真卡很高"的落差。 */
.sk-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 16rpx;
  padding: 28rpx 32rpx;
  margin-bottom: 16rpx;
  background: $bg-muted;
  border-radius: $radius-lg;
}
.sk-row { display: flex; align-items: center; justify-content: space-between; gap: 20rpx; }
.sk-row-foot { margin-top: 8rpx; }
.sk-title { width: 240rpx; height: 30rpx; }
.sk-badge { width: 96rpx; height: 40rpx; border-radius: $radius-sm; }
.sk-meta  { width: 100%; height: 22rpx; }
.sk-meta-sm { width: 160rpx; }
.sk-dot   { width: 72rpx; height: 22rpx; border-radius: $radius-sm; }
.section-title-wrap { display: flex; align-items: center; gap: 14rpx; }
/* 标题左侧小竖条：编辑式眉标，是"刊物栏目"的质感来源 */
.section-title-mark { width: 8rpx; height: 28rpx; border-radius: 4rpx; background: #1A1A1A; flex-shrink: 0; }
.section-title { @include sec-heading; }
/* 栏目编号：mono 小字、极淡，是"期刊栏目"的质感，不与标题抢重量。
   v29 字重 600 → $weight-bold，与统计/设置/帮助/关于页的同角色编号对齐
   （此前全站并存 600 / 700 / bold 三档，编号是栏目记号，不该比标题还轻）。 */
.section-title-no {
  @include mono-index;
  margin-left: 2rpx;
}
/* 区块「更多」入口：v28 由 `<text>岗位库 ›</text>` 改为 label + chevron 图标。
   箭头尺寸 13rpx 按"字符墨迹等高"标定（原 font-size 24rpx 下字符墨迹仅 8.6rpx，
   见 _tools/arrow_size_calibration.py）；图标与文字基线靠 align-items:center 对齐。 */
.section-more {
  display: flex;
  align-items: center;
  gap: 6rpx;
  /* v29：两个「更多」入口补 hover-press，配套的 transition 也在这里 */
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
.section-more-text { font-size: 24rpx; color: #888888; }
.section-more-arrow { width: 13rpx; height: 13rpx; flex-shrink: 0; }

/* ===== 热门岗位横滑 ===== */
.hot-scroll { width: 100%; }
.hot-inner { display: flex; gap: 16rpx; padding: 4rpx 4rpx 8rpx; }
.hot-card {
  position: relative;
  overflow: hidden;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  flex-shrink: 0;
  width: 220rpx;
  padding: 28rpx 24rpx;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  background: $bg-card;
  display: flex;
  flex-direction: column;
}
/* 编辑式序号：描边大数字压在右上角，描边比实心更"期刊"，且不与卡面抢重量。
   -webkit-text-stroke 在小程序 iOS 稳定、部分 Android 版本不渲染描边——
   所以保留一个极淡的填充色作兜底：有描边时描边为主、填充近乎不可见；
   无描边时退回淡灰填充，序号仍在，不会"消失"。 */
.hot-index {
  position: absolute;
  top: 18rpx;
  right: 20rpx;
  font-family: $font-mono;
  font-size: 64rpx;
  font-weight: 900;
  line-height: 1;
  color: rgba(26, 26, 26, 0.10);
  -webkit-text-stroke: 2rpx rgba(26, 26, 26, 0.22);
}
.hot-cat {
  align-self: flex-start;
  font-size: 20rpx;
  color: #1A1A1A;
  background: $bg-fill;
  padding: 4rpx 14rpx;
  border-radius: $radius-pill;
  font-weight: 500;
}
.hot-name { font-size: 30rpx; font-weight: 700; color: #1A1A1A; margin-top: 16rpx; line-height: 1.3; }
/* 底部 CTA：文字 + 自适应短横线，比"去练习 ›"更克制、更编辑 */
.hot-foot {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 18rpx;
}
.hot-go { font-size: 22rpx; color: #1A1A1A; font-weight: 600; }
.hot-go-line { width: 20rpx; height: 2rpx; background: #1A1A1A; border-radius: 1rpx; }

/* ===== 加载失败重试 ===== */
.load-error {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48rpx 0;
}
.load-error-text { font-size: 26rpx; color: #888888; }
</style>
