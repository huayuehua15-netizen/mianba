<template>
  <!-- 弹层期间锁掉页面滚动（v25 滚动穿透修复）。
       ⚠️ page-meta 必须是**页面内第一个节点**，且不能被 wx:if / wx:for 动态增删。
       它不能写在 .page 这层 view 里面（编译后仍算「不是第一个节点」，
       会报「<page-meta>: 只能是页面内的第一个节点」），所以必须与 .page 平级、
       放在模板最开头。用 style 绑定切换而非 v-if，挂载位置始终不变。 -->
  <page-meta :page-style="sheetLockStyle" />

  <view class="page">
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <view class="nav">
      <view class="nav-side nav-left"></view>
      <view class="nav-center">
        <text class="nav-title">数据</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <!-- 未登录（主动退出过）：登录引导，而不是全 0 假数据 -->
    <view v-if="needLogin" class="error-block">
      <text class="error-tip">登录后查看你的平均分、能力雷达与练习日历</text>
      <view class="btn-retry" hover-class="hover-press" @click="onLogin">微信一键登录</view>
    </view>

    <template v-else>
    <!-- 加载中（v24 上移到所有内容之前）：原先这行在页面最末尾、三个 section 之下，
         首屏根本看不到，而那时三个 section 会各自渲染「没数据」的空态。 -->
    <view v-if="!stats && !loadError" class="loading">加载中...</view>
    <!-- 数据总览：平均分是这页的主角，用编辑式栏目承载段位刻度尺；
         其余指标是配角，退成一条细分隔带，主次一眼可分。 -->
    <view class="overview" v-if="stats">
      <!-- 主角区：编辑式数据页。不做反色黑卡（首页/报告页已用过，全站一个模子会腻），
           改靠「巨号 mono 数字 + 精细刻度尺」的编辑式排版做页面锚点，
           让统计页有「冷静的数据终端」气质，与其他页的黑材质拉开差异。 -->
      <view class="hero anim-in">
        <!-- 栏目眉栏：发丝线 + 小字 + 发丝线，杂志栏目的经典语言，
             先给这块「数据终端」一个明确的开始，而不是数字直接怼在页面上 -->
        <view class="hero-eyebrow">
          <view class="hero-eyebrow-line"></view>
          <text class="hero-eyebrow-text">数据总览</text>
          <view class="hero-eyebrow-line"></view>
        </view>
        <view class="hero-top">
          <text class="hero-label">平均分</text>
          <view class="hero-grade" :class="{ 'hero-grade-s': isSGrade }">
            <text class="hero-grade-letter">{{ gradeText }}</text>
          </view>
        </view>
        <view class="hero-num-row">
          <text class="hero-num">{{ avgCount }}</text>
          <text class="hero-unit" v-if="avgScore !== null">分</text>
        </view>
        <!-- 次级数据行：近30天真实最高分，给主角平均分一个佐证，
             也让这块区域的信息密度配得上它的版面权重 -->
        <view class="hero-sub" v-if="bestRecent !== null">
          <text class="hero-sub-key">近30天最佳</text>
          <text class="hero-sub-val">{{ bestRecent }} 分</text>
        </view>
        <!-- 段位刻度尺：细线轨道 + 段位刻度线 + 游标，把一个死数字变成一台有方向的仪表。
             刻度位置即真实段位线（60/70/80/90），数据诚实不打折扣。 -->
        <view class="hero-meter">
          <view class="hero-meter-track">
            <view class="hero-meter-fill" :style="{ width: barPct + '%' }"></view>
            <view
              v-for="m in gradeMarks"
              :key="m.key"
              class="hero-meter-tick"
              :style="{ left: m.pct + '%' }"
            ></view>
            <view
              v-if="avgScore !== null"
              class="hero-meter-cursor"
              :style="{ left: barPct + '%' }"
            ></view>
          </view>
          <view class="hero-meter-scale">
            <text
              v-for="m in gradeMarks"
              :key="m.key"
              class="hero-meter-letter"
              :class="{ active: gradeText === m.key }"
              :style="letterStyle(m)"
            >{{ m.key }}</text>
          </view>
        </view>
        <text class="hero-tip">{{ gradeTip }}</text>
        <!-- 底部发丝线：给这块开放式栏目一个收口，与上方眉栏首尾呼应 -->
        <view class="hero-rule-bottom"></view>
      </view>

      <view class="strip anim-in d1">
        <view class="strip-cell">
          <text class="strip-num">{{ interviewCount }}</text>
          <text class="strip-label">面试场次</text>
        </view>
        <view class="strip-cell">
          <text class="strip-num">{{ questionCount }}</text>
          <text class="strip-label">答题总数</text>
        </view>
        <view class="strip-cell">
          <view class="strip-num-row">
            <text class="strip-num">{{ practiceNum }}</text>
            <text class="strip-unit">{{ practiceInfo.unit }}</text>
          </view>
          <text class="strip-label">练习时长</text>
        </view>
        <view class="strip-cell">
          <text class="strip-num">{{ streakCount }}</text>
          <text class="strip-label">连续天数</text>
        </view>
      </view>
    </view>

    <!-- 能力雷达 -->
    <!-- v24：三个 section 原先无条件渲染，而它们的空态判据都基于 stats 的派生值。
         冷启动接口往返期间 stats 为 null，于是首屏会同时打出三条「你没数据」——
         「还没有有效评分」「暂无足够数据」「还没有练习记录」——对一个练了 20 场
         的用户是事实错误，且整页被撑成 1000rpx 的空态版面后又要整体重排。
         统一用 v-if="stats" 守住：数据到位后才可能命中各自的空态。 -->
    <view class="section anim-in d2" v-if="stats">
      <view class="section-head">
        <text class="section-index">01</text>
        <text class="section-title">能力雷达</text>
        <view class="section-line"></view>
      </view>
      <view class="card">
        <!-- 图表为 SVG 渲染（纯网页内容、无原生层），弹窗/遮罩正常覆盖，无穿透 -->
        <score-radar v-if="radarHasData" :scores="radarData" show-value />
        <!-- 一次有效评分都没有时不画空雷达（一圈空网格会让人以为「能力全 0」），
             直接说明原因与下一步该做什么 -->
        <view v-else class="radar-empty">
          <text class="radar-empty-title">还没有有效评分</text>
          <text class="radar-empty-desc">完成一场面试（至少作答一道正式题目）后，这里会生成你的五维能力图</text>
        </view>
        <!-- 样本量脚注：贴在卡片内、与图表同属一块，读作「图表注释」。
             原先挂在卡片外右对齐，像一行飘着的孤字（2026-10-08 真机反馈）。 -->
        <view v-if="radarHasData" class="radar-foot">
          <text class="radar-foot-text">{{ radarSampleText }}</text>
        </view>
      </view>
    </view>

    <!-- 分数趋势：严格近30天。窗口内没数据时不回退历史，
          但空态文案必须说清是「没练过」还是「练过但太久」——否则用户看着
          上面的平均分有值、这里却说「暂无数据」，会以为是 bug。 -->
    <view class="section anim-in d3" v-if="stats">
      <view class="section-head">
        <text class="section-index">02</text>
        <text class="section-title">分数趋势 · 近30天</text>
        <view class="section-line"></view>
      </view>
      <view class="card">
        <!-- 同上：SVG 渲染，无原生层，弹窗开关零影响。
             不传 height → 按实测宽度等比（高度随机型自适应，见 echart.vue 说明），
             小屏不会变窄高条、大屏不会变扁宽条。 -->
        <echart v-if="trendOption" :option="trendOption" />
        <view v-else class="empty">{{ trendEmptyText }}</view>
      </view>
    </view>

    <!-- 练习日历 -->
    <view class="section anim-in d4" v-if="stats">
      <view class="section-head">
        <text class="section-index">03</text>
        <text class="section-title">练习日历 · {{ heatmapRangeLabel }}</text>
        <view class="section-line"></view>
      </view>
      <view class="card">
        <calendar-heatmap :data="heatmapData" :weeks="12" dark @select-day="openDayDetail" />
        <view v-if="!hasHeatmapData" class="empty-sub">还没有练习记录，完成一场面试就会在这里落墨</view>
      </view>
    </view>

    <!-- 当日详情：「练习小票」居中票证卡。点选某个有记录的日期后从屏幕中央弹出
         （票根字段 + 24h 时间轴 + 打孔撕裂线 + 条码票脚，见组件头注释）。
         整块交互已经抽成独立组件（遮罩淡入 + 弹性缩放入场 + 明细时间轴），
         页面只负责「给数据」与「按 320ms 时序卸载」，不再持有任何动画状态。 -->
    <day-detail-sheet
      :visible="sheetVisible"
      :detail="dayDetail"
      @close="closeDayDetail"
      @select-session="onSelectSession"
    />

    <!-- 错误态分两种（v24）：
         ① 从没有过数据（首屏失败）→ 整块错误态占位，给重试；
         ② 已有数据但这次刷新失败 → 只给一条轻提示，旧数据继续显示。
         这个区分很重要：v24 之前 fetchStats 失败会把 stats 置空，用户下拉刷新一次
         就看到"辛苦积累的数据当场消失"；现在数据保住了，但若仍用整块错误态，
         会出现「顶部报加载失败、下面数据都在」的自相矛盾观感。 -->
    <view v-if="loadError && !stats" class="error-block">
      <text class="error-tip">统计加载失败，请检查网络</text>
      <view class="btn-retry" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>
    <view v-else-if="loadError && stats" class="refresh-fail" hover-class="hover-press" @click="loadData">
      <text class="refresh-fail-text">刷新失败，显示的是上次数据 · 点击重试</text>
    </view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import { useCountUp } from '@/composables/useCountUp'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
import CalendarHeatmap from '@/components/calendar-heatmap/calendar-heatmap.vue'
import DayDetailSheet from '@/components/day-detail-sheet/day-detail-sheet.vue'
import Echart from '@/components/echart/echart.vue'
import { getLineOption } from '@/utils/charts'

const userStore = useUserStore()
const stats = ref(null)
const loadError = ref(false)
// 未登录（主动退出过）态：显示登录引导而不是全 0 假数据
const needLogin = ref(false)

const statusBar = ref(44)
try {
  const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
  statusBar.value = win.statusBarHeight || 44
} catch (e) {}

// onShow 节流：tab 页常驻，切来切去反复触发 onShow。1.5 秒内不重发，
// 且 fetchStats 自身也带短时去重，双重避免与别的 tab 请求挤占并发上限。
let lastLoadAt = 0
let hasLoaded = false
const loadData = async (force = false) => {
  const now = Date.now()
  if (!force && hasLoaded && now - lastLoadAt < 1500) return
  lastLoadAt = now
  hasLoaded = true
  loadError.value = false
  // 未登录（主动退出过）：给登录引导而不是全 0 假数据（那会让用户以为数据丢了）
  if (!userStore.isLoggedIn) {
    needLogin.value = true
    stats.value = null
    return
  }
  needLogin.value = false
  try {
    /* v24 修复「下拉刷新失败 → 整页数据凭空消失」：
       原写法 `stats.value = await fetchStats()`，而 fetchStats 的契约是失败返回 null，
       于是地铁里下拉刷新一次，总览/雷达/趋势/日历四块会被一个错误块整体替换 ——
       用户看到的是「辛苦积累的数据当场没了」，比不刷新糟得多。
       改为：只在拿到新数据时覆盖，失败时保留旧数据并单独标注（顶部错误条）。 */
    const next = await userStore.fetchStats(force)
    if (next) {
      stats.value = next
      loadError.value = false
    } else {
      loadError.value = true
    }
  } catch (e) { loadError.value = true }
}

// 登录引导：显式登录（force 清「已退出」标记）后重新加载
const onLogin = () => {
  if (userStore.isLoggedIn) { loadData(); return }
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true)
    .then(() => loadData())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => uni.hideLoading())
}

const radarData = computed(() => {
  if (!stats.value?.dimension_scores) return []
  const labels = { expression_logic: '表达逻辑', professional_depth: '专业深度', adaptability: '应变能力', fluency: '流畅度', structure_completeness: '结构完整性' }
  return Object.entries(stats.value.dimension_scores).map(([k, v]) => ({ name: labels[k] || k, score: v?.score ?? v }))
})

/* 雷达图基于几次「真正评估过」的**面试**（后端 dimension_sample_size）。
   为什么必须标出来：雷达与平均分**口径故意不同**——
   平均分把未作答的场次按 0 分计入（诚实、且防止靠不答刷分），
   雷达只统计真正评估过的（用「没测过」去稀释「测过」会把能力说低）。
   不标样本量的话，用户会以为雷达是拿全部场次平均出来的，数字对不上就又成了 bug。
   ⚠️ 单位是「场面试」不是「次作答」：dimension_sample_size = 有维度分的**报告数**，
   一份报告 = 一场面试（哪怕这场答了 3 题也只算 1）。2026-10-08 曾误写成「次有效作答」。 */
const radarSampleSize = computed(() => Number(stats.value?.dimension_sample_size) || 0)
const radarHasData = computed(() => radarSampleSize.value > 0)
const radarSampleText = computed(() => {
  const n = radarSampleSize.value
  return n > 0 ? `基于 ${n} 场已评分面试` : ''
})

const trendOption = computed(() => {
  const trend = stats.value?.recent_trend
  if (!trend || trend.length === 0) return null
  const xData = trend.map((t) => t.date)
  const yData = trend.map((t) => t.score)
  return getLineOption(xData, yData)
})
// 空态分两种：从没面过（真没数据）/ 面过但都在 30 天前（数据过期）。
// 前者催他去练，后者告诉他历史还在、只是窗口内没有——不能说「暂无数据」。
const trendEmptyText = computed(() => {
  if (avgScore.value === null) return '暂无足够数据，多完成几次面试即可看到趋势'
  return '近30天没有新的面试记录，完成一场即可看到走势'
})

const heatmapData = computed(() => {
  const list = stats.value?.heatmap || []
  const map = {}
  list.forEach((item) => { if (item?.date) map[item.date] = item.count || 1 })
  return map
})
const hasHeatmapData = computed(() => Object.keys(heatmapData.value).length > 0)
// 同 trendRangeLabel：后端回退全部历史时标「全部记录」，标题与数据必须一致
const heatmapRangeLabel = computed(() => stats.value?.heatmap_range || '近90天')

/* ===== 当日详情抽屉 =====
 * 位移/跟手/进出场全部由 day-detail-sheet 组件内部负责，页面只做两件事：
 *   1. 给数据：把选中的那天解析成 detail 快照（月/日/周几在 JS 里算好，WXML 不做日期计算）
 *   2. 控时序：收到 close 后立刻卸 visible 触发收回动画，320ms 后再卸载组件
 *      （320ms 必须与组件内部 CLOSE_MS 常量一致，否则会出现「收一半被卸载」的跳切）
 */
const CLOSE_MS = 320
const emptyDay = () => ({ date: '', md: 0, d: 0, week: '', sessions: [], count: 0, minutes: 0 })
const dayDetail = ref(emptyDay())
const sheetVisible = ref(false)
/* 页面滚动锁（v25 滚动穿透修复）：与 sheetVisible 分开维护。
   sheetVisible 在「收回动画播完后」才置 false，而滚动锁必须覆盖
   「弹层已可见 → 用户开始滚 → 收到 close → 动画收完」整个区间 ——
   若直接用 sheetVisible 驱动，锁会在动画刚开始时就松开，用户快速点击关闭的
   那一瞬间仍能带动背景页。因此独立成一个 ref，由 open/close 成对置位。 */
const sheetLocked = ref(false)
let sheetHideTimer = null

/* 弹层期间的页面级滚动锁。
   用 style 绑定（而不是 v-if）切换：page-meta 不能被 wx:if / wx:for 动态增删，
   它必须常驻在模板里、只改 page-style 的内容。 */
const sheetLockStyle = computed(() => (sheetLocked.value ? 'overflow:hidden;' : ''))

const weekdayName = (d) => ['日', '一', '二', '三', '四', '五', '六'][d]
// 返回该日期在统计原始 heatmap 里的 sessions 明细（[{ time, minutes, position, interview_id }]）
const findDaySessions = (date) => {
  const item = (stats.value?.heatmap || []).find((x) => x?.date === date)
  return Array.isArray(item?.sessions) ? item.sessions : []
}

const openDayDetail = (date) => {
  // 关闭途中又点开：撤销卸载，面板保持打开直接换内容（组件会按 date 重播入场）
  if (sheetHideTimer) { clearTimeout(sheetHideTimer); sheetHideTimer = null }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
  const sessions = findDaySessions(date)
  dayDetail.value = {
    date,
    md: m ? Number(m[2]) : 0,
    d: m ? Number(m[3]) : 0,
    week: d ? weekdayName(d.getDay()) : '',
    sessions,
    count: sessions.length,
    minutes: sessions.reduce((s, x) => s + (Number(x.minutes) || 0), 0)
  }
  sheetLocked.value = true
  sheetVisible.value = true
}

const closeDayDetail = () => {
  if (!sheetVisible.value) return
  if (sheetHideTimer) clearTimeout(sheetHideTimer)
  // 组件内部收到 visible=false 后播 320ms 收回动画，这里等它播完再卸载
  sheetHideTimer = setTimeout(() => {
    sheetVisible.value = false
    // 锁到动画真正结束才解：提前解会让「点关闭的瞬间」成为穿透窗口
    sheetLocked.value = false
    dayDetail.value = emptyDay()
    sheetHideTimer = null
  }, CLOSE_MS)
}

/* 点某条明细 → 跳该场面试详情。
 * 点击反馈与提速都在弹窗组件内完成（行内转圈节拍 + 详情预取），这里只负责：
 * 收回抽屉（避免返回时抽屉还悬在页面上）+ navigateTo。
 * 旧数据可能没有 interview_id，组件侧已拦截不发事件，这里再兜一层防御。 */
const onSelectSession = (s) => {
  if (!s?.interview_id) return
  closeDayDetail()
  uni.navigateTo({
    url: `/pages/history-detail/index?id=${s.interview_id}`,
    // 路由被拒（极端并发/系统拒绝）时显式告知，不让用户停在无反馈的原地
    fail: () => uni.showToast({ title: '打开失败，请重试', icon: 'none' })
  })
}

onUnmounted(() => {
  if (sheetHideTimer) clearTimeout(sheetHideTimer)
})

onShow(() => loadData())
onPullDownRefresh(async () => { await loadData(true); uni.stopPullDownRefresh() })

/* ===== 平均分主角卡 =====
 * 段位线：S 90 / A 80 / B 70 / C 60，与报告页、个人页的等级定义保持一致。
 *
 * 「有没有数据」的判据必须是 `scored_interview_count`（参与统计的场次），**不能再用 `s > 0`**：
 * 2026-10-08 口径调整后，**未作答的场次按 0 分计入平均**（用户决策：进去不想答直接结束 = 0 分），
 * 于是「真的考了 0 分」和「一场都没考」的 average_score 都是 0 —— 旧判据会把前者
 * 也显示成「完成一场面试后显示平均分」，等于把用户已经做过的事说成没做过。
 * 现在：一场都没参与 → 显示「—」；参与了但拿 0 分 → 如实显示「0 分 · D 级」。 */
const avgScore = computed(() => {
  const s = stats.value?.average_score
  if (typeof s !== 'number') return null
  const counted = Number(stats.value?.scored_interview_count) || 0
  return counted > 0 ? s : null
})

const gradeText = computed(() => {
  if (avgScore.value === null) return '—'
  if (avgScore.value >= 90) return 'S'
  if (avgScore.value >= 80) return 'A'
  if (avgScore.value >= 70) return 'B'
  if (avgScore.value >= 60) return 'C'
  return 'D'
})
const isSGrade = computed(() => avgScore.value !== null && avgScore.value >= 90)

/* 「距 A 级还差 2.5 分」：有目标感的文案，比孤零零一个数字有动力
 *
 * ⚠️ 2026-12-12 修正（用户截图实锤）：原来 avgScore === null 时**一律**回
 * 「完成一场面试后显示平均分」。但 scored_interview_count === 0 有两种成因：
 *   ① 一场都没做            → 这句文案是对的
 *   ② 做了 N 场但**一场都没拿到有效评分**
 *      （AI 评分全程失败 scoring_degraded=true，或报告压根没生成成功）
 * ② 时用户明明看到旁边写着「11 场次」，却被告���「完成一场面试」——
 *    事实错误，而且会让人以为自己的练习记录丢了（截图里就是这个观感）。
 * 现在按场次区分：做过了就如实说明"做过了但没有评分"，并给出下一步动作。 */
const avgEmptyReason = computed(() => {
  const done = Number(stats.value?.total_interviews) || 0
  if (done > 0) return 'scored-none'
  return 'no-interview'
})

// 「距 A 级还差 2.5 分」：有目标感的文案，比孤零零一个数字有动力
const gradeTip = computed(() => {
  if (avgScore.value === null) {
    return avgEmptyReason.value === 'scored-none'
      ? '练习已完成，但未产生评分（答完一题即可生成）'
      : '完成一场面试后显示平均分'
  }
  if (avgScore.value >= 90) return 'S 级·面霸水准，保持住'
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

/* 段位刻度尺：刻度位置 = 段位线在 0-100 上的真实位置。
 * D 在左端点（0），C/B/A/S 分别在 60/70/80/90 —— 与 gradeTip 的「距 X 级还差 Y 分」
 * 是同一套口径，游标落在哪儿、离下一段位线多远，用户一眼能对上号。 */
const gradeMarks = [
  { key: 'D', pct: 0 },
  { key: 'C', pct: 60 },
  { key: 'B', pct: 70 },
  { key: 'A', pct: 80 },
  { key: 'S', pct: 90 }
]
// 首末刻度做边缘对齐（ translateX(-50%) 会让 D / S 贴边裁切）
const letterStyle = (m) => {
  if (m.pct === 0) return { left: '0%', transform: 'translateX(0)' }
  return { left: m.pct + '%', transform: 'translateX(-50%)' }
}

/* 次级数据：近30天单场最高分。和趋势图同源（recent_trend），不是另造一套数。
   趋势为空（近30天没练）时返回 null，hero-sub 整行不显示——不展示假数据。 */
const bestRecent = computed(() => {
  const trend = stats.value?.recent_trend || []
  /* ⚠️ 2026-12-12：后端把「无有效评分」的天标为 score:null（折线断开而非画 0 分，
     见 userController.js 的 scoredCount 说明）。原来的 `Number(t.score) || 0`
     会把 null 变成 0，让「近30天最高分」显示 0 分 —— 那是假的，比不显示更糟。
     现在只对有效数值求最大值；一个都没有时返回 null。 */
  const scores = trend
    .map((t) => (typeof t.score === 'number' && Number.isFinite(t.score) ? t.score : null))
    .filter((s) => s !== null)
  return scores.length ? Math.max(...scores) : null
})

/* ===== 数字滚动：数据回来后从 0 缓动到真值，给「加载完成」的反馈 =====
 * 非数字（'—'）直接透传，不会出现「— 在跳」的怪象。
 *
 * v31：本页一次挂 5 个 useCountUp（下方 day-detail-sheet 里还有 2 个），
 * 以前全部无错峰同帧启动、且各自 60fps 逐帧 setData → 峰值 300+ 次/秒，
 * 低端安卓机上卡片肉眼可见地抽搐。
 * 现在统一 fps=32（30fps，数字滚动观感无损）+ delay 逐项错开 90ms：
 * 既把 setData 砍到约 1/4，又让「数据逐项到位」比五处同时抽动更像加载完成。 */
const avgCount = useCountUp(computed(() => (avgScore.value === null ? '—' : avgScore.value)), {
  duration: 1000, decimals: 1, fps: 32, delay: 0
})
const interviewCount = useCountUp(computed(() => stats.value?.total_interviews || 0), { duration: 900, fps: 32, delay: 90 })
const questionCount = useCountUp(computed(() => stats.value?.total_questions_answered || 0), { duration: 900, fps: 32, delay: 180 })
const streakCount = useCountUp(computed(() => stats.value?.streak_days || 0), { duration: 900, fps: 32, delay: 270 })

/* 练习时长：不足 1 小时显示分钟。
   原来是 Math.round(minutes / 60)，练 20 分钟会显示「0 小时」，像功能坏了。 */
const practiceInfo = computed(() => {
  const m = Math.round(stats.value?.total_practice_minutes || 0)
  if (m < 60) return { value: m, decimals: 0, unit: '分钟' }
  const h = m / 60
  return h < 10
    ? { value: Math.round(h * 10) / 10, decimals: 1, unit: '小时' }
    : { value: Math.round(h), decimals: 0, unit: '小时' }
})
// decimals 传函数：分钟/小时的小数位不同，跟着单位一起切
const practiceNum = useCountUp(computed(() => practiceInfo.value.value), {
  duration: 900,
  decimals: () => practiceInfo.value.decimals,
  fps: 32,
  delay: 360   // 接在 4 个之后错开，本页 5 个数字共铺开 360ms
})

/* 进度条从 0 滚到当前分位，给一个「数据加载完成」的反馈。
   初始 0，等 stats 回来后再设真值，过渡才有起点；
   用 watch 而不是 onMounted——onMounted 时 stats 往往还没请求回来。 */
const barPct = ref(0)
watch(avgScore, (v) => {
  setTimeout(() => {
    barPct.value = v === null ? 0 : Math.min(100, Math.max(3, v))
  }, 240)
})
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: #FFFFFF;
  padding: 0 48rpx 48rpx;
  box-sizing: border-box;
}
.page::before { display: none; }
.status-bar { width: 100%; }

.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 88rpx;
  position: relative;
}
.nav-side { flex-shrink: 0; width: 80rpx; height: 64rpx; }
.nav-center {
  position: absolute; left: 0; right: 0; top: 0; bottom: 0;
  display: flex; align-items: center; justify-content: center;
  pointer-events: none;
}
.nav-title {
  font-size: 34rpx;
  font-weight: 800;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
}

/* ===== 数据总览 ===== */
.overview { margin-bottom: 40rpx; }

/* 主角区：编辑式数据页。
 * 刻意不做反色黑卡——首页/报告页/个人页都用了同款黑材质，统计页再照抄就是
 * 千篇一律。这里改用「巨号 mono 数字 + 精细刻度尺 + 大留白」的编辑式排版，
 * 层次靠字号对比与发丝线承担，白底上的近纯黑巨字本身就是最强的视觉锚点。 */
.hero {
  position: relative;
  padding: 12rpx 4rpx 0;
  margin-bottom: 8rpx;
}
/* 栏目眉栏：两侧发丝线夹一个小字，是「编辑式排版」的招牌结构 */
.hero-eyebrow {
  display: flex;
  align-items: center;
  gap: 20rpx;
  margin-bottom: 28rpx;
}
.hero-eyebrow-line {
  flex: 1;
  height: 1rpx;
  background: $hint;
}
.hero-eyebrow-text {
  font-size: 20rpx;
  font-weight: $weight-bold;
  color: $ash;
  letter-spacing: 4rpx;
  flex-shrink: 0;
}
.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.hero-label {
  font-size: 24rpx;
  color: $mauve;
  font-weight: $weight-semibold;
  letter-spacing: 2rpx;
}
/* 段位徽章：白底用描边胶囊（克制）；S 级才实心黑，是整页唯一的「奖励感」高光 */
.hero-grade {
  padding: 6rpx 22rpx;
  border-radius: $radius-pill;
  border: 1rpx solid $border-strong;
  background: $bg-card;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hero-grade-letter {
  font-size: 24rpx;
  font-weight: $weight-heavy;
  color: $ink;
  line-height: 1.4;
}
.hero-grade-s {
  background: $ink;
  border-color: $ink;
  /* v23：S 的奖励感已由"实心黑即高光"承担，删掉白底小徽章的违规落影 */
}
.hero-grade-s .hero-grade-letter { color: #FFFFFF; }

.hero-num-row {
  display: flex;
  align-items: baseline;
  margin-top: 8rpx;
  gap: 10rpx;
}
/* 巨号数字：比其他页更大一号（88→112rpx），是「数据页」的专属字号特权 */
.hero-num {
  font-size: 112rpx;
  font-weight: $weight-heavy;
  color: $ink;
  line-height: 0.95;
  letter-spacing: -3rpx;
  font-variant-numeric: tabular-nums;
  font-family: $font-mono;
}
.hero-unit {
  font-size: 26rpx;
  color: $mauve;
  font-weight: $weight-medium;
}
/* 次级数据行：mono 键 + mono 值，用竖线分隔，是「数据终端」的字段式排布 */
.hero-sub {
  display: flex;
  align-items: baseline;
  gap: 14rpx;
  margin-top: 14rpx;
}
.hero-sub-key {
  font-size: 22rpx;
  color: $mauve;
  font-weight: $weight-medium;
  letter-spacing: 1rpx;
}
.hero-sub-key::before {
  content: '';
  display: inline-block;
  width: 2rpx;
  height: 18rpx;
  background: $ash;
  margin-right: 14rpx;
  vertical-align: -2rpx;
}
.hero-sub-val {
  font-size: 26rpx;
  color: $ink-soft;
  font-weight: $weight-bold;
  font-family: $font-mono;
  font-variant-numeric: tabular-nums;
}

/* 段位刻度尺：细线轨道 + 墨色填充 + 段位刻度线 + 白心游标。
   刻度就是真实段位线（60/70/80/90），游标落在哪儿、离下一段位线多远一目了然，
   且与 gradeTip 的「距 X 级还差 Y 分」是同一套口径。 */
.hero-meter { margin-top: 36rpx; }
.hero-meter-track {
  position: relative;
  height: 4rpx;
  border-radius: 2rpx;
  /* 归位灰阶（#E4E4E4 是板外私色） */
  background: $hint;
}
.hero-meter-fill {
  position: absolute;
  left: 0; top: 0; bottom: 0;
  border-radius: 2rpx;
  /* 数据条转实色（单色体系里渐变只留给黑材质卡，数据可视化不在豁免列） */
  background: $ink;
  /* 宽度由 JS 从 0 推到目标，这里负责滚过去 */
  transition: width 0.9s $ease-out;
}
.hero-meter-tick {
  position: absolute;
  top: -5rpx;
  bottom: -5rpx;
  width: 1rpx;
  background: #C8C8C8;
  transform: translateX(-50%);
}
.hero-meter-cursor {
  position: absolute;
  top: 50%;
  width: 20rpx;
  height: 20rpx;
  margin-top: -10rpx;
  margin-left: -10rpx;
  border-radius: 50%;
  background: #FFFFFF;
  /* 存在感改由加粗墨描边承担（原 4rpx+重落影在白底上发浮，违反"白底小元素无落影"） */
  border: 5rpx solid $ink;
  transition: left 0.9s $ease-out;
}
.hero-meter-scale {
  position: relative;
  height: 30rpx;
  margin-top: 16rpx;
}
.hero-meter-letter {
  position: absolute;
  top: 0;
  font-family: $font-mono;
  font-size: 19rpx;
  font-weight: 700;
  color: #C8C8C8;
  line-height: 1;
  transition: color $motion-base $ease-out, font-size $motion-base $ease-out;
}
.hero-meter-letter.active {
  color: $ink;
  font-size: 23rpx;
}
.hero-tip {
  display: block;
  margin-top: 20rpx;
  font-size: 24rpx;
  color: $mauve;
  font-weight: $weight-medium;
}
/* 底部发丝线：与眉栏首尾呼应，给开放式栏目收口；
   比 margin 更重要的是它让这块区域「成立」为一个完整的版面单元 */
.hero-rule-bottom {
  height: 1rpx;
  background: $hint;
  margin-top: 32rpx;
}

/* 配角带：四个指标平铺，只靠细分隔线分区，不再各自套卡。
   主角区已是开放式的编辑式排版，配角收进一张轻描边卡，一开一合，层级才立得住。 */
.strip {
  display: flex;
  align-items: stretch;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 8rpx 0;
}
.strip-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  padding: 16rpx 4rpx;
}
.strip-cell + .strip-cell {
  border-left: 1rpx solid $border-glass;
}
.strip-num-row {
  display: flex;
  align-items: baseline;
  gap: 4rpx;
}
.strip-num {
  font-size: 40rpx;
  font-weight: $weight-heavy;
  color: $ink;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  font-family: $font-mono;
}
.strip-unit {
  font-size: 20rpx;
  color: $text-3;
  font-weight: $weight-medium;
}
.strip-label {
  font-size: 20rpx;
  color: $text-3;
  font-weight: $weight-medium;
}

/* 区块 */
.section { padding: 0 0 44rpx; }
/* 分区标题：mono 编号 + 延伸线，与设置/帮助/关于/快速练习页同语言 */
.section-head {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-bottom: 20rpx;
}
.section-index {
  @include mono-index;
}
.section-title {
  @include sec-heading;
  flex-shrink: 0;
}
.section-line {
  flex: 1;
  height: 1rpx;
  background: #EBEBEB;
}
.card {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 28rpx;
}

/* 练习日历（v27）：全 app 的黑卡已经饱和（首页/报告页/我的页），
 * 这台「记录仪」改用纸面语言——普通白卡 + 勾线空格 + 墨点密度，
 * 与本页 hero 的编辑式数据排版同族，材质身份与所有黑卡页面拉开。
 * 卡片本身零特殊样式，视觉全在 calendar-heatmap 组件内部。 */

.empty {
  height: 300rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #888888;
  font-size: 24rpx;
}
.empty-sub {
  text-align: center;
  padding: 24rpx;
  font-size: 22rpx;
  color: #888888;
}

.loading { text-align: center; padding: 100rpx; color: $text-3; }
.error-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 40rpx;
}
.error-tip { font-size: 26rpx; color: $text-3; margin-bottom: 32rpx; }
/* 刷新失败轻提示（v24）：已有数据时不让整块错误态覆盖真实内容，
   只在顶部压一条发丝下划线的窄条，点它重试。克制、不抢数据。 */
.refresh-fail {
  padding: 20rpx 40rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-md;
  background: $bg-muted;
  text-align: center;
}
.refresh-fail-text { font-size: 24rpx; color: $text-3; }
/* 重试/登录按钮已改用全局 .btn-retry（见 App.vue），此处不再重复定义 */

/* 雷达图样本量脚注：贴在卡片内、图表正下方并居中，上方一条发丝分隔线，
   读作「这张图的注释」。原先挂在卡片外右对齐（像一行飘着的孤字），
   2026-10-08 真机反馈「UI 不好看」后改到卡内。
   （本页 style 未引入 uni.scss 变量，故沿用页面既有的字面色值。） */
.radar-foot {
  margin-top: 4rpx;
  padding-top: 18rpx;
  border-top: 1rpx solid $hint;
  text-align: center;
}
.radar-foot-text {
  font-size: 20rpx;
  color: $text-3;
  letter-spacing: 1rpx;
}

/* 无有效评分时的雷达空态：不画空网格（一圈空网格会让人以为「能力全 0」），
   直接说清原因与下一步该做什么。 */
.radar-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 72rpx 40rpx;
}
.radar-empty-title {
  font-size: 28rpx;
  font-weight: 600;
  color: $text-2;
  margin-bottom: 12rpx;
}
.radar-empty-desc {
  font-size: 24rpx;
  color: #888888;
  line-height: 1.6;
  text-align: center;
}

/* 当日详情抽屉的样式已随交互一起搬进
 * components/day-detail-sheet/day-detail-sheet.vue（遮罩/面板/时间轴/跟手位移）。
 * 页面不再持有这类状态，样式留在这里会造成两套口径漂移的可能，故整体移除。 */
</style>
