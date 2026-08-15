<template>
  <view class="report-page">
    <view v-if="loading" class="loading">加载中...</view>
    <template v-else>
      <!-- 总分区域 -->
      <view class="score-header">
        <view class="score-circle-wrap">
          <score-circle :score="report.total_score" :grade="report.grade" />
        </view>
        <view class="score-meta">
          <text class="position-name">{{ interviewInfo?.position_name }}</text>
          <text class="score-comparison" v-if="report.comparison">
            超越了 {{ report.comparison.percentile }}% 的同岗位候选人
          </text>
        </view>
      </view>

      <!-- 五维雷达图 -->
      <view class="card">
        <text class="card-title">能力分析</text>
        <score-radar :scores="dimensionScores" />
        <view class="dimension-list">
          <view v-for="(dim, key) in report.dimension_scores" :key="key" class="dimension-item">
            <text class="dim-name">{{ dimensionLabels[key] }}</text>
            <view class="dim-bar-wrap">
              <view class="dim-bar" :style="{ width: (dim.score * 10) + '%' }"></view>
            </view>
            <text class="dim-score">{{ dim.score }}/10</text>
          </view>
        </view>
      </view>

      <!-- 核心优点 -->
      <view class="card">
        <text class="card-title">✨ 核心优点</text>
        <view v-for="(item, idx) in report.strengths" :key="idx" class="list-item">
          <text class="item-index">{{ idx + 1 }}</text>
          <text class="item-text">{{ item }}</text>
        </view>
      </view>

      <!-- 待改进 -->
      <view class="card">
        <text class="card-title">📌 待改进</text>
        <view v-for="(item, idx) in report.weaknesses" :key="idx" class="list-item">
          <text class="item-index weakness">{{ idx + 1 }}</text>
          <text class="item-text">{{ item }}</text>
        </view>
      </view>

      <!-- Tab切换：逐题点评 / 改进建议 -->
      <view class="card">
        <view class="tab-bar">
          <text
            class="tab-item"
            :class="{ active: activeTab === 'comments' }"
            @click="activeTab = 'comments'"
          >逐题点评</text>
          <text
            class="tab-item"
            :class="{ active: activeTab === 'suggestions' }"
            @click="activeTab = 'suggestions'"
          >改进建议</text>
        </view>

        <view v-if="activeTab === 'comments'" class="tab-content">
          <view v-for="item in report.round_comments" :key="item.round_number" class="round-comment">
            <view class="round-header">
              <text class="round-num">第{{ item.round_number }}题</text>
              <text class="round-question">{{ item.question }}</text>
            </view>
            <text class="round-comment-text">{{ item.comment }}</text>
          </view>
        </view>

        <view v-else class="tab-content">
          <view v-for="(item, idx) in report.suggestions" :key="idx" class="suggestion-item">
            <text class="suggestion-icon">💡</text>
            <text class="suggestion-text">{{ item }}</text>
          </view>
          <view class="next-recommendation" v-if="report.next_recommendation">
            <text class="rec-label">推荐练习：</text>
            <text class="rec-text">{{ report.next_recommendation }}</text>
          </view>
        </view>
      </view>

      <!-- 底部操作 -->
      <view class="footer">
        <view class="btn-secondary" @click="goToHistory">查看历史</view>
        <view class="btn-primary" @click="practiceAgain">再练一次</view>
      </view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import ScoreCircle from '@/components/score-circle/score-circle.vue'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
import { getReport } from '@/api/report'
import { getInterviewDetail } from '@/api/interview'

const loading = ref(true)
const report = ref(null)
const interviewInfo = ref(null)
const activeTab = ref('comments')
const interviewId = ref('')

const dimensionLabels = {
  expression_logic: '表达逻辑',
  professional_depth: '专业深度',
  adaptability: '应变能力',
  fluency: '语言流畅度',
  structure_completeness: '结构完整性'
}

const dimensionScores = computed(() => {
  if (!report.value?.dimension_scores) return []
  return Object.entries(report.value.dimension_scores).map(([key, val]) => ({
    name: dimensionLabels[key] || key,
    score: val.score
  }))
})

const loadData = async () => {
  try {
    const [reportData, interviewData] = await Promise.all([
      getReport(interviewId.value),
      getInterviewDetail(interviewId.value)
    ])
    report.value = reportData
    interviewInfo.value = interviewData
  } catch (e) {
    console.error('加载报告失败', e)
    uni.showToast({ title: '加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

const practiceAgain = () => {
  uni.redirectTo({ url: '/pages/interview-config/index' })
}
const goToHistory = () => {
  uni.switchTab({ url: '/pages/history/index' })
}

onLoad((options) => {
  interviewId.value = options.id
  loadData()
})
</script>

<style lang="scss" scoped>
.report-page { padding: 24rpx; padding-bottom: 160rpx; }
.loading { text-align: center; padding: 100rpx 0; color: #999; }
.score-header { display: flex; align-items: center; background: #fff; border-radius: 16rpx; padding: 32rpx; margin-bottom: 20rpx; }
.score-circle-wrap { width: 180rpx; height: 180rpx; margin-right: 24rpx; }
.score-meta { flex: 1; display: flex; flex-direction: column; }
.position-name { font-size: 32rpx; font-weight: 600; color: #1a1a1a; margin-bottom: 12rpx; }
.score-comparison { font-size: 24rpx; color: #5B8FF9; }
.card { background: #fff; border-radius: 16rpx; padding: 28rpx; margin-bottom: 20rpx; }
.card-title { font-size: 30rpx; font-weight: 600; color: #1a1a1a; display: block; margin-bottom: 20rpx; }
.dimension-list { margin-top: 20rpx; }
.dimension-item { display: flex; align-items: center; margin-bottom: 16rpx; }
.dim-name { width: 140rpx; font-size: 24rpx; color: #666; }
.dim-bar-wrap { flex: 1; height: 12rpx; background: #f0f0f0; border-radius: 6rpx; margin: 0 16rpx; overflow: hidden; }
.dim-bar { height: 100%; background: linear-gradient(90deg, #5B8FF9, #7B61FF); border-radius: 6rpx; }
.dim-score { width: 80rpx; text-align: right; font-size: 24rpx; color: #333; font-weight: 600; }
.list-item { display: flex; align-items: flex-start; margin-bottom: 16rpx; }
.item-index { width: 40rpx; height: 40rpx; border-radius: 50%; background: #e8f5e9; color: #4caf50; display: flex; align-items: center; justify-content: center; font-size: 24rpx; font-weight: 600; margin-right: 16rpx; flex-shrink: 0; }
.item-index.weakness { background: #fff3e0; color: #ff9800; }
.item-text { flex: 1; font-size: 26rpx; color: #333; line-height: 1.6; }
.tab-bar { display: flex; border-bottom: 1rpx solid #eee; margin-bottom: 20rpx; }
.tab-item { flex: 1; text-align: center; padding: 16rpx 0; font-size: 28rpx; color: #999; }
.tab-item.active { color: #5B8FF9; font-weight: 600; border-bottom: 4rpx solid #5B8FF9; }
.round-comment { margin-bottom: 20rpx; padding-bottom: 20rpx; border-bottom: 1rpx solid #f5f5f5; }
.round-header { margin-bottom: 10rpx; }
.round-num { font-size: 24rpx; color: #5B8FF9; font-weight: 600; margin-right: 12rpx; }
.round-question { font-size: 26rpx; color: #333; }
.round-comment-text { font-size: 26rpx; color: #666; line-height: 1.6; }
.suggestion-item { display: flex; align-items: flex-start; margin-bottom: 16rpx; }
.suggestion-icon { margin-right: 12rpx; font-size: 28rpx; }
.suggestion-text { flex: 1; font-size: 26rpx; color: #333; line-height: 1.6; }
.next-recommendation { margin-top: 20rpx; padding: 16rpx; background: #f0f5ff; border-radius: 12rpx; }
.rec-label { font-size: 24rpx; color: #5B8FF9; font-weight: 600; }
.rec-text { font-size: 26rpx; color: #333; }
.footer { position: fixed; bottom: 0; left: 0; right: 0; display: flex; gap: 20rpx; padding: 20rpx 24rpx 40rpx; background: #fff; }
.footer .btn-primary, .footer .btn-secondary { flex: 1; height: 80rpx; display: flex; align-items: center; justify-content: center; border-radius: 40rpx; font-size: 28rpx; }
.footer .btn-primary { background: linear-gradient(135deg, #5B8FF9, #7B61FF); color: #fff; }
.footer .btn-secondary { background: #f5f6fa; color: #666; }
</style>
