<template>
  <view class="page">
    <view class="stats-grid">
      <view class="stat-item glass-panel"><text class="num">{{ stats?.total_interviews || 0 }}</text><text class="label">面试次数</text></view>
      <view class="stat-item glass-panel"><text class="num">{{ stats?.total_practice_minutes || 0 }}</text><text class="label">练习分钟</text></view>
      <view class="stat-item glass-panel"><text class="num">{{ stats?.total_questions_answered || 0 }}</text><text class="label">答题总数</text></view>
      <view class="stat-item glass-panel"><text class="num">{{ stats?.average_score != null ? stats.average_score : '--' }}</text><text class="label">平均分</text></view>
    </view>
    <view class="card glass-panel">
      <text class="card-title">能力雷达</text>
      <score-radar :scores="radarData" />
    </view>
    <view class="card glass-panel">
      <text class="card-title">分数趋势（近30天）</text>
      <echart v-if="trendOption" :option="trendOption" :height="300" />
      <view v-else class="trend-empty">
        <text class="placeholder-text">暂无足够数据，多完成几次面试即可看到趋势</text>
      </view>
    </view>

    <!-- 练习频率热力图（近8周） -->
    <view class="card glass-panel">
      <text class="card-title">练习日历</text>
      <calendar-heatmap :data="heatmapData" :weeks="8" />
      <view v-if="!hasHeatmapData" class="heatmap-empty">
        <text class="placeholder-text">还没有练习记录，开始一场面试点亮日历吧</text>
      </view>
    </view>

    <view v-if="loadError" class="error-block">
      <text class="error-tip">统计加载失败，请检查网络</text>
      <view class="error-btn" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>
    <view v-else-if="!stats" class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
import CalendarHeatmap from '@/components/calendar-heatmap/calendar-heatmap.vue'
import Echart from '@/components/echart/echart.vue'
import { getLineOption } from '@/utils/charts'

const userStore = useUserStore()
const stats = ref(null)
const loadError = ref(false)

const loadData = async () => {
  loadError.value = false
  try {
    stats.value = await userStore.fetchStats()
  } catch (e) {
    loadError.value = true
  }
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

// 后端返回 [{ date: 'YYYY-MM-DD', count }]，转换为组件期望的 { 'YYYY-MM-DD': count }
const heatmapData = computed(() => {
  const list = stats.value?.heatmap || []
  const map = {}
  list.forEach((item) => {
    if (item?.date) map[item.date] = item.count || 1
  })
  return map
})
const hasHeatmapData = computed(() => Object.keys(heatmapData.value).length > 0)

// tab 页 onShow 每次切回都刷新（首页/我的统一行为），避免刚结束面试却看到旧数据
onShow(loadData)
onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.page { padding: calc(var(--status-bar-height) + 24rpx) 32rpx 48rpx; background: $bg-page; }
.stats-grid { display: flex; flex-wrap: wrap; gap: 16rpx; margin-bottom: 20rpx; }
.stat-item { flex: 1; min-width: 45%; padding: 28rpx; text-align: center; }
.num { font-size: 44rpx; font-weight: $weight-heavy; color: $accent; font-family: $font-serif; display: block; }
.label { font-size: 24rpx; color: $text-3; margin-top: 6rpx; display: block; }
.card { padding: 28rpx; margin-bottom: 20rpx; }
.card-title { font-size: 30rpx; font-weight: $weight-bold; display: block; margin-bottom: 16rpx; color: $ink; }
.trend-empty { height: 300rpx; display: flex; align-items: center; justify-content: center; background: $bg-muted; border-radius: $radius-sm; }
.heatmap-empty { margin-top: 16rpx; padding: 24rpx; text-align: center; background: $bg-muted; border-radius: $radius-sm; }
.placeholder-text { font-size: 24rpx; color: $text-4; }
.loading { text-align: center; padding: 100rpx; color: $text-3; }
.error-block { display: flex; flex-direction: column; align-items: center; padding: 140rpx 40rpx; }
.error-tip { font-size: 26rpx; color: $text-3; margin-bottom: 32rpx; }
.error-btn {
  padding: 16rpx 48rpx;
  border-radius: $radius-pill;
  background: $accent;
  color: #fff;
  font-size: 28rpx;
  font-weight: $weight-semibold;
}
.hover-press { opacity: 0.7; }
</style>
