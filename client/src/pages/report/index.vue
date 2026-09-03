<template>
  <view class="report-page">
    <!-- 加载态 -->
    <view v-if="loading" class="state-block">
      <text class="state-title">正在生成报告...</text>
      <text class="state-tip">AI 正在回顾你的作答，通常需要几秒</text>
    </view>

    <!-- 错误态：报告生成失败/尚未生成完时，必须有可恢复的出口，
         否则用户会卡在白屏且无从重试（报告是异步生成的，首次进入常常还没好） -->
    <view v-else-if="!report" class="state-block">
      <image class="state-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
      <text class="state-title">报告还没准备好</text>
      <text class="state-tip">面试报告由 AI 异步生成，请稍等几秒后重试</text>
      <view class="state-btns">
        <view class="state-btn primary" hover-class="hover-press" @click="loadData">重新加载</view>
        <view class="state-btn" hover-class="hover-press" @click="goToHistory">返回历史</view>
      </view>
    </view>

    <template v-else>
      <!-- 总分区域 -->
      <view class="score-header glass-panel">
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
      <view class="card glass-panel">
        <text class="card-title">能力分析</text>
        <score-radar :scores="dimensionScores" />
        <view class="dimension-list">
          <view v-for="(dim, key) in report.dimension_scores" :key="key" class="dimension-item">
            <text class="dim-name">{{ dimensionLabels[key] }}</text>
            <view class="dim-bar-wrap">
              <!-- 防御：个别维度缺分时按 0 渲染，避免空条宽或 NaN 撑爆布局 -->
              <view class="dim-bar" :style="{ width: Math.min(100, Math.max(0, Number(dim.score) || 0) * 10) + '%' }"></view>
            </view>
            <text class="dim-score">{{ dim.score || 0 }}/10</text>
          </view>
        </view>
      </view>

      <!-- 核心优点 -->
      <view class="card glass-panel">
        <text class="card-title">核心优点</text>
        <view v-if="!report.strengths || report.strengths.length === 0" class="tab-empty">
          <text class="tab-empty-text">暂无内容</text>
        </view>
        <view v-for="(item, idx) in report.strengths" :key="idx" class="list-item">
          <text class="item-index">{{ idx + 1 }}</text>
          <text class="item-text">{{ item }}</text>
        </view>
      </view>

      <!-- 待改进 -->
      <view class="card glass-panel">
        <text class="card-title">待改进</text>
        <view v-if="!report.weaknesses || report.weaknesses.length === 0" class="tab-empty">
          <text class="tab-empty-text">暂无内容</text>
        </view>
        <view v-for="(item, idx) in report.weaknesses" :key="idx" class="list-item">
          <text class="item-index weakness">{{ idx + 1 }}</text>
          <text class="item-text">{{ item }}</text>
        </view>
      </view>

      <!-- Tab切换：逐题点评 / 改进建议 -->
      <view class="card glass-panel">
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
          <!-- AI 偶发不返回逐题点评时给出空态，而不是一片空白 -->
          <view v-if="!report.round_comments || report.round_comments.length === 0" class="tab-empty">
            <text class="tab-empty-text">暂无逐题点评，看看下面的改进建议吧</text>
          </view>
          <view v-for="item in report.round_comments" :key="item.round_number" class="round-comment">
            <view class="round-header">
              <text class="round-num">第{{ item.round_number }}题</text>
              <text class="round-question">{{ item.question }}</text>
            </view>
            <text class="round-comment-text">{{ item.comment }}</text>
          </view>
        </view>

        <view v-else class="tab-content">
          <view v-if="!report.suggestions || report.suggestions.length === 0" class="tab-empty">
            <text class="tab-empty-text">暂无建议</text>
          </view>
          <view v-for="(item, idx) in report.suggestions" :key="idx" class="suggestion-item">
            <text class="suggestion-text">{{ item }}</text>
          </view>
          <view class="next-recommendation" v-if="report.next_recommendation">
            <text class="rec-label">推荐练习：</text>
            <text class="rec-text">{{ report.next_recommendation }}</text>
          </view>
        </view>
      </view>

      <!-- AI 免责声明：报告为 AI 生成内容，仅作学习参考 -->
      <view class="ai-disclaimer">
        <text>本报告由 AI 生成，仅供学习参考，不构成任何录用或评价依据</text>
      </view>

      <!-- 底部操作 -->
      <view class="footer">
        <view class="btn-secondary" @click="goToHistory">查看历史</view>
        <view class="btn-primary" @click="practiceAgain">再练一次</view>
        <!-- 分享海报：占满一整行，复用 glass 卡片风格 -->
        <view class="btn-secondary share-poster-btn" @click="showPoster = true">分享成绩海报</view>
      </view>

      <!-- 分享海报弹出层（仅微信小程序端可用，Canvas 2D 绘制） -->
      <!-- #ifdef MP-WEIXIN -->
      <view class="poster-mask" v-if="showPoster" @click.self="showPoster = false">
        <view class="poster-panel">
          <view class="poster-head">
            <text class="poster-head-title">面试成绩海报</text>
            <text class="poster-head-close" @click="showPoster = false">×</text>
          </view>
          <share-poster
            :score="report.total_score"
            :grade="report.grade"
            :position-name="interviewInfo?.position_name || ''"
            :dimension-scores="dimensionScores"
            :percentile="report.comparison?.percentile || null"
          />
        </view>
      </view>
      <!-- #endif -->
    </template>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import ScoreCircle from '@/components/score-circle/score-circle.vue'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
// #ifdef MP-WEIXIN
import SharePoster from '@/components/share-poster/share-poster.vue'
// #endif
import { getReport } from '@/api/report'
import { getInterviewDetail } from '@/api/interview'

const loading = ref(true)
const report = ref(null)
const interviewInfo = ref(null)
const activeTab = ref('comments')
const interviewId = ref('')
const showPoster = ref(false)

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
    score: Number(val?.score) || 0
  }))
})

const loadData = async () => {
  // 缺少 interviewId 时不要发起无效请求，否则会命中 /interviews/undefined/report
  if (!interviewId.value) {
    loading.value = false
    report.value = null
    uni.showToast({ title: '链接缺少场次信息', icon: 'none' })
    return
  }
  loading.value = true
  try {
    // 报告与详情分开请求：报告可能尚未生成完（404/业务码非 0），
    // 不应因此连带丢掉面试详情，否则页面连岗位名都显示不出来
    const [reportData, interviewData] = await Promise.all([
      getReport(interviewId.value).catch(() => null),
      getInterviewDetail(interviewId.value).catch(() => null)
    ])
    report.value = reportData || null
    interviewInfo.value = interviewData || null
  } catch (e) {
    report.value = null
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
/* 本页使用微信原生导航栏（pages.json 未设 navigationStyle: custom），
   不能再叠加 --status-bar-height，否则顶部会出现「导航栏 + 44px」的双重空白。
   只有 navigationStyle: custom 的页面才需要自己补状态栏高度。 */
.report-page {
  padding: 24rpx 32rpx calc(180rpx + env(safe-area-inset-bottom));
  background: $bg-page;
  min-height: 100vh;
  box-sizing: border-box;
}
.loading { text-align: center; padding: 100rpx 0; color: $text-3; }
.score-header { display: flex; align-items: center; padding: 32rpx; margin-bottom: 20rpx; }
.score-circle-wrap { width: 180rpx; height: 180rpx; margin-right: 24rpx; }
.score-meta { flex: 1; display: flex; flex-direction: column; }
.position-name { font-size: 32rpx; font-weight: $weight-bold; color: $ink; margin-bottom: 12rpx; }
.score-comparison { font-size: 24rpx; color: $accent; }
.card { padding: 28rpx; margin-bottom: 20rpx; }
.card-title { font-size: 30rpx; font-weight: $weight-bold; color: $ink; display: block; margin-bottom: 20rpx; }
.dimension-list { margin-top: 20rpx; }
.dimension-item { display: flex; align-items: center; margin-bottom: 16rpx; }
.dim-name { width: 140rpx; font-size: 24rpx; color: $text-2; }
.dim-bar-wrap { flex: 1; height: 12rpx; background: $bg-muted; border-radius: $radius-pill; margin: 0 16rpx; overflow: hidden; }
.dim-bar { height: 100%; background: $accent; border-radius: $radius-pill; }
.dim-score { width: 80rpx; text-align: right; font-size: 24rpx; color: $ink; font-weight: $weight-semibold; }
.list-item { display: flex; align-items: flex-start; margin-bottom: 16rpx; }
.item-index { width: 40rpx; height: 40rpx; border-radius: 50%; background: $success-soft; color: #3a9b6e; display: flex; align-items: center; justify-content: center; font-size: 24rpx; font-weight: $weight-semibold; margin-right: 16rpx; flex-shrink: 0; }
.item-index.weakness { background: $danger-soft; color: #d56b80; }
.item-text { flex: 1; font-size: 26rpx; color: $ink; line-height: 1.6; }
.tab-bar { display: flex; border-bottom: 1rpx solid $border-glass; margin-bottom: 20rpx; }
.tab-item { flex: 1; text-align: center; padding: 16rpx 0; font-size: 28rpx; color: $text-3; }
.tab-item.active { color: $accent; font-weight: $weight-semibold; border-bottom: 4rpx solid $accent; }
.round-comment { margin-bottom: 20rpx; padding-bottom: 20rpx; border-bottom: 1rpx solid $border-glass; }
.round-header { margin-bottom: 10rpx; }
.round-num { font-size: 24rpx; color: $accent; font-weight: $weight-semibold; margin-right: 12rpx; }
.round-question { font-size: 26rpx; color: $ink; }
.round-comment-text { font-size: 26rpx; color: $text-2; line-height: 1.6; }
.suggestion-item { display: flex; align-items: flex-start; margin-bottom: 16rpx; }
.suggestion-text { flex: 1; font-size: 26rpx; color: $ink; line-height: 1.6; }
.next-recommendation { margin-top: 20rpx; padding: 16rpx; background: $accent-soft; border-radius: $radius-sm; }
.rec-label { font-size: 24rpx; color: $accent; font-weight: $weight-semibold; }
.rec-text { font-size: 26rpx; color: $ink; }
.tab-empty { padding: 40rpx 0; text-align: center; }
.tab-empty-text { font-size: 26rpx; color: $text-3; }

/* AI 免责声明：页脚上方灰字 */
.ai-disclaimer {
  padding: 24rpx 48rpx 8rpx;
  text-align: center;
}
.ai-disclaimer text {
  font-size: 20rpx;
  color: #B8B4CA;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}
/* fixed 底栏必须避开 iPhone 底部小黑条，否则按钮被 home indicator 压住 */
.footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  gap: 20rpx;
  padding: 20rpx 32rpx calc(20rpx + env(safe-area-inset-bottom));
  background: $bg-page;
}

/* 加载/错误态占位 */
.state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 48rpx;
  text-align: center;
}
.state-mascot { width: 200rpx; height: 200rpx; margin-bottom: 32rpx; }
.state-title { font-size: 32rpx; font-weight: $weight-bold; color: $ink; }
.state-tip { font-size: 24rpx; color: $text-3; margin-top: 12rpx; line-height: 1.6; }
.state-btns { display: flex; gap: 20rpx; margin-top: 40rpx; }
.state-btn {
  padding: 18rpx 40rpx;
  border-radius: $radius-pill;
  font-size: 28rpx;
  color: $text-2;
  background: $bg-card;
  border: 1rpx solid $border-glass;
}
.state-btn.primary { background: $accent; color: #fff; border-color: transparent; }
.hover-press { opacity: 0.7; }
.footer .btn-primary, .footer .btn-secondary { flex: 1; height: 80rpx; display: flex; align-items: center; justify-content: center; border-radius: $radius-lg; font-size: 28rpx; }
.footer .btn-primary { background: $accent; color: #fff; box-shadow: $shadow-pop; }
.footer .btn-secondary { background: $bg-muted; color: $accent; border: 1rpx solid $border-glass; }
/* 分享海报按钮占一整行，与上方两按钮用间距隔开 */
.footer { flex-wrap: wrap; }
.footer .share-poster-btn { flex-basis: 100%; margin-top: 4rpx; }

/* 分享海报弹出层 */
.poster-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(20, 18, 30, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;
}
.poster-panel {
  width: 640rpx;
  background: $bg-card;
  border-radius: $radius-lg;
  padding: 28rpx;
  box-sizing: border-box;
}
.poster-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
  padding: 0 8rpx;
}
.poster-head-title { font-size: 30rpx; font-weight: $weight-bold; color: $ink; }
.poster-head-close {
  font-size: 44rpx;
  color: $text-3;
  line-height: 1;
  padding: 4rpx 12rpx;
}
</style>
