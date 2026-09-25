<template>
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
      <view class="error-btn" @click="onLogin">微信一键登录</view>
    </view>

    <template v-else>
    <!-- 数据总览：平均分是这页的主角，单独一张黑卡承载段位与距离下一段位的进度；
         其余指标是配角，退成一条细分隔带，主次一眼可分。 -->
    <view class="overview" v-if="stats">
      <view class="hero" :class="{ 'hero-s': isSGrade }">
        <view class="hero-top">
          <text class="hero-label">平均分</text>
          <view class="hero-grade">
            <text class="hero-grade-letter">{{ gradeText }}</text>
          </view>
        </view>
        <view class="hero-num-row">
          <text class="hero-num">{{ avgDisplay }}</text>
          <text class="hero-unit" v-if="avgScore !== null">分</text>
        </view>
        <!-- 进度条 = 当前分数在 0-100 的位置，配合下方文案「距 X 级还差 Y 分」，
             让一个死数字变成一个有方向的目标。 -->
        <view class="hero-bar">
          <view class="hero-bar-fill" :style="{ width: barPct + '%' }"></view>
        </view>
        <text class="hero-tip">{{ gradeTip }}</text>
      </view>

      <view class="strip">
        <view class="strip-cell">
          <text class="strip-num">{{ stats.total_interviews || 0 }}</text>
          <text class="strip-label">面试场次</text>
        </view>
        <view class="strip-cell">
          <text class="strip-num">{{ stats.total_questions_answered || 0 }}</text>
          <text class="strip-label">答题总数</text>
        </view>
        <view class="strip-cell">
          <view class="strip-num-row">
            <text class="strip-num">{{ practice.num }}</text>
            <text class="strip-unit">{{ practice.unit }}</text>
          </view>
          <text class="strip-label">练习时长</text>
        </view>
        <view class="strip-cell">
          <text class="strip-num">{{ stats.streak_days || 0 }}</text>
          <text class="strip-label">连续天数</text>
        </view>
      </view>
    </view>

    <!-- 能力雷达 -->
    <view class="section">
      <view class="section-head">
        <text class="section-index">01</text>
        <text class="section-title">能力雷达</text>
        <view class="section-line"></view>
      </view>
      <view class="card">
        <score-radar :scores="radarData" />
      </view>
    </view>

    <!-- 分数趋势：严格近30天。窗口内没数据时不回退历史，
         但空态文案必须说清是「没练过」还是「练过但太久」——否则用户看着
         上面的平均分有值、这里却说「暂无数据」，会以为是 bug。 -->
    <view class="section">
      <view class="section-head">
        <text class="section-index">02</text>
        <text class="section-title">分数趋势 · 近30天</text>
        <view class="section-line"></view>
      </view>
      <view class="card">
        <echart v-if="trendOption" :option="trendOption" :height="300" />
        <view v-else class="empty">{{ trendEmptyText }}</view>
      </view>
    </view>

    <!-- 练习日历 -->
    <view class="section">
      <view class="section-head">
        <text class="section-index">03</text>
        <text class="section-title">练习日历 · {{ heatmapRangeLabel }}</text>
        <view class="section-line"></view>
      </view>
      <view class="card">
        <calendar-heatmap :data="heatmapData" :weeks="8" />
        <view v-if="!hasHeatmapData" class="empty-sub">还没有练习记录，开始一场面试点亮日历吧</view>
      </view>
    </view>

    <view v-if="loadError" class="error-block">
      <text class="error-tip">统计加载失败，请检查网络</text>
      <view class="error-btn" @click="loadData">重新加载</view>
    </view>
    <view v-else-if="!stats" class="loading">加载中...</view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
import CalendarHeatmap from '@/components/calendar-heatmap/calendar-heatmap.vue'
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
    stats.value = await userStore.fetchStats(force)
    // fetchStats 失败不抛错（内部吞掉只返回 null）→ 显式判空进错误态
    if (!stats.value) loadError.value = true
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
  const labels = { expression_logic: '表达逻辑', professional_depth: '专业深度', adaptability: '应变能力', fluency: '流畅度', structure_completeness: '结构完整' }
  return Object.entries(stats.value.dimension_scores).map(([k, v]) => ({ name: labels[k] || k, score: v?.score ?? v }))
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

onShow(() => loadData())
onPullDownRefresh(async () => { await loadData(true); uni.stopPullDownRefresh() })

/* ===== 平均分主角卡 =====
 * 段位线：S 90 / A 80 / B 70 / C 60，与报告页、个人页的等级定义保持一致。
 * 没有报告时 average_score 为 0，不能显示「0 分 D 级」——那是系统在骂人。
 */
const avgScore = computed(() => {
  const s = stats.value?.average_score
  return typeof s === 'number' && s > 0 ? s : null
})
const avgDisplay = computed(() => (avgScore.value === null ? '—' : avgScore.value))

const gradeText = computed(() => {
  if (avgScore.value === null) return '—'
  if (avgScore.value >= 90) return 'S'
  if (avgScore.value >= 80) return 'A'
  if (avgScore.value >= 70) return 'B'
  if (avgScore.value >= 60) return 'C'
  return 'D'
})
const isSGrade = computed(() => avgScore.value !== null && avgScore.value >= 90)

// 「距 A 级还差 2.5 分」：有目标感的文案，比孤零零一个数字有动力
const gradeTip = computed(() => {
  if (avgScore.value === null) return '完成一场面试后显示平均分'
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

/* 练习时长：不足 1 小时显示分钟。
   原来是 Math.round(minutes / 60)，练 20 分钟会显示「0 小时」，像功能坏了。 */
const practice = computed(() => {
  const m = Math.round(stats.value?.total_practice_minutes || 0)
  if (m < 60) return { num: String(m), unit: '分钟' }
  const h = m / 60
  return { num: h < 10 ? (Math.round(h * 10) / 10).toString() : String(Math.round(h)), unit: '小时' }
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
.overview { margin-bottom: 48rpx; }

/* 主角卡：黑材质。整页只有这一处大块深色，视线必然先落在这里。 */
.hero {
  position: relative;
  border-radius: $radius-xl;
  padding: 36rpx 40rpx 32rpx;
  margin-bottom: 20rpx;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 10rpx 24rpx rgba(26, 26, 26, 0.30);
  overflow: hidden;
}
.hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}
.hero-label {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.55);
  font-weight: $weight-semibold;
  letter-spacing: 2rpx;
}
/* 段位徽章：S 级用实心白底黑字，是整页唯一的「奖励感」高光 */
.hero-grade {
  width: 56rpx;
  height: 56rpx;
  border-radius: 18rpx;
  background: rgba(255, 255, 255, 0.10);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
}
.hero-grade-letter {
  font-size: 32rpx;
  font-weight: $weight-heavy;
  color: #FFFFFF;
  line-height: 1;
}
.hero-s .hero-grade {
  background: #FFFFFF;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.35);
}
.hero-s .hero-grade-letter { color: $ink; }

.hero-num-row {
  display: flex;
  align-items: baseline;
  margin-top: 20rpx;
  gap: 8rpx;
}
.hero-num {
  font-size: 88rpx;
  font-weight: $weight-heavy;
  color: #FFFFFF;
  line-height: 0.95;
  letter-spacing: -2rpx;
  font-variant-numeric: tabular-nums;
  font-family: $font-mono;
}
.hero-unit {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.45);
  font-weight: $weight-medium;
}

/* 进度条：凹槽 + 白条。轨道用更深的黑，和卡面拉开但不抢戏。 */
.hero-bar {
  height: 6rpx;
  border-radius: 4rpx;
  background: rgba(0, 0, 0, 0.35);
  margin-top: 28rpx;
  overflow: hidden;
}
.hero-bar-fill {
  height: 100%;
  border-radius: 4rpx;
  background: #FFFFFF;
  /* 宽度由 JS 从 0 推到目标，这里负责滚过去 */
  transition: width 0.9s $ease-out;
}
.hero-tip {
  display: block;
  margin-top: 16rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.55);
  font-weight: $weight-medium;
}

/* 配角带：四个指标平铺，只靠细分隔线分区，不再各自套卡。
   与主角卡一大一小、一深一浅，层级关系才立得住。 */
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
  color: #999999;
  font-weight: $weight-medium;
}
.strip-label {
  font-size: 20rpx;
  color: #999999;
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
  font-family: $font-mono;
  font-size: 20rpx;
  font-weight: 700;
  color: #C8C8C8;
  letter-spacing: 1rpx;
  flex-shrink: 0;
}
.section-title {
  font-size: 32rpx;
  font-weight: 800;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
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

.loading { text-align: center; padding: 100rpx; color: #888888; }
.error-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 140rpx 40rpx;
}
.error-tip { font-size: 26rpx; color: #888888; margin-bottom: 32rpx; }
.error-btn {
  padding: 20rpx 64rpx;
  border-radius: 50rpx;
  background: #1A1A1A;
  color: #FFFFFF;
  font-size: 28rpx;
  font-weight: 700;
}
</style>
