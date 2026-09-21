<template>
  <!-- page-style 动态锁定页面滚动：海报弹层打开时 page 禁止滚动，
       关闭后恢复。不加这层，弹层背后的报告页会跟随鼠标滚轮/触摸滚动穿透（用户实锤） -->
  <page-meta :page-style="showPoster ? 'overflow: hidden;' : ''" />
  <view class="report-page" :class="{ 'poster-open': showPoster }">
    <!-- 加载态：与面试页「生成报告」遮罩同款，跳转过来视觉无断裂；
         轮询期间一直盖住页面，直到报告就绪或轮询耗尽才露出错误态 -->
    <loading-overlay
      v-if="showLoading"
      title="生成报告中"
      sub="AI 正在回顾你的全部作答"
      :stages="reportStages"
    />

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
        </view>
      </view>

      <!-- 五维雷达图 -->
      <view class="card glass-panel">
        <text class="card-title">能力分析</text>
        <!-- 海报弹层打开时卸载雷达图：echart 是 canvas 2d 原生组件，同层渲染一旦退化
             层级最高，不透明遮罩也盖不住——会穿透叠在海报纸面上（用户截图实锤：
             海报上凭空多出一个雷达五边形 + 五个维度标签，与海报自己的五维条错位重叠）。
             卸载后关闭海报重新挂载，echart onMounted 会自动重绘 -->
        <score-radar v-if="!showPoster" :scores="dimensionScores" />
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
      <view
        class="poster-mask"
        v-if="showPoster"
        @click.self="showPoster = false"
        catchtouchmove="noop"
      >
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
          />
        </view>
      </view>
      <!-- #endif -->
    </template>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onUnload, onShareAppMessage } from '@dcloudio/uni-app'
import ScoreCircle from '@/components/score-circle/score-circle.vue'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
import LoadingOverlay from '@/components/loading-overlay/loading-overlay.vue'
// #ifdef MP-WEIXIN
import SharePoster from '@/components/share-poster/share-poster.vue'
// #endif
import { getReport } from '@/api/report'
import { getInterviewDetail } from '@/api/interview'

const loading = ref(true)
const report = ref(null)
// 轮询耗尽标记：只有轮询用尽仍没拿到报告时，才撤掉遮罩露出错误态让用户手动重试
const pollExhausted = ref(false)
// 与面试页「生成报告」遮罩同款同文案，跳转过来视觉无断裂
const reportStages = [
  [6000, '正在回顾你的作答'],
  [14000, '正在五维评分'],
  [25000, '马上就好，正在撰写报告']
]
// 遮罩条件：首次加载中，或报告未就绪且轮询仍在进行
const showLoading = computed(() => loading.value || (!report.value && !pollExhausted.value))
const interviewInfo = ref(null)
const activeTab = ref('comments')
const interviewId = ref('')
const showPoster = ref(false)
// 空函数：catchtouchmove 需要一个事件处理函数，阻止真机上弹层背后的页面跟随手指滚动
// （page-style 的 overflow:hidden 管鼠标滚轮/页面级滚动，触摸滚动穿透由它兜底）
const noop = () => {}

// 修复 P1-4：报告生成异步，进入页面时常未就绪。自动轮询兜底：
//   - 起始间隔 2s（AI 调用刚发出，1-2s 内不会好）
//   - 指数退避：4s → 6s → 8s，最长 8s
//   - 上限：最多 6 次（≈ 2+4+6+8+8+8 = 36s），超时后由用户点"重新加载"
// 这样把"等几秒自动出报告"的体验给到，同时限制极端情况下无限轮询
const POLL_INTERVALS_MS = [2000, 4000, 6000, 8000, 8000, 8000]
let pollTimer = null
let pollRound = 0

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
  // 关键：必须同时置 pollExhausted，否则 showLoading = loading || (!report && !pollExhausted)
  // 恒为 true，「生成报告中」遮罩永久盖住错误态，用户无任何出口（外部 deep-link 缺 id 可复现）
  if (!interviewId.value) {
    loading.value = false
    report.value = null
    pollExhausted.value = true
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
    // 报告未就绪：启动自动轮询（「重新加载」按钮也走这里，重置轮次继续等）
    if (!report.value) {
      pollRound = 0
      pollExhausted.value = false
      pollReport()
    }
  }
}

/**
 * 修复 P1-4：自动轮询报告直到就绪
 * 设计：起始 2s 后第一次轮询（AI 调用刚发出，通常 1-2s 内不会好），
 *      失败/未就绪后指数退避到 8s，最多 6 次（≈ 36s 总等待）。
 *      停止条件：拿到 report / 轮询次数耗尽 / 页面卸载。
 */
const pollReport = async () => {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
  if (report.value) return // 已就绪
  if (pollRound >= POLL_INTERVALS_MS.length) {
    // 轮询耗尽：撤掉遮罩露出错误态，由用户决定是否继续等
    pollExhausted.value = true
    return
  }

  const delay = POLL_INTERVALS_MS[pollRound]
  pollRound += 1
  pollTimer = setTimeout(async () => {
    try {
      const data = await getReport(interviewId.value).catch(() => null)
      if (data) {
        report.value = data
        return
      }
    } catch (e) { /* 继续轮询 */ }
    // 还没好，继续下一轮
    if (!report.value) pollReport()
  }, delay)
}

const practiceAgain = () => {
  uni.redirectTo({ url: '/pages/interview-config/index' })
}
const goToHistory = () => {
  uni.switchTab({ url: '/pages/history/index' })
}

onShareAppMessage(() => ({
  title: `我在我的面试小屋的模拟面试拿了 ${report.value?.total_score ?? '--'} 分`,
  path: '/pages/index/index'
}))

onLoad((options) => {
  interviewId.value = options.id
  // loadData 在报告未就绪时会自动启动轮询（见 loadData 的 finally），无需此处再调
  loadData()
})

// 页面卸载清理：避免页面关掉后定时器还在跑（最坏情况是页面被缓存、timer 泄漏）
onUnload(() => {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
})
</script>

<style lang="scss" scoped>
/* 本页使用微信原生导航栏（pages.json 未设 navigationStyle: custom），
   不能再叠加 --status-bar-height，否则顶部会出现「导航栏 + 44px」的双重空白。
   只有 navigationStyle: custom 的页面才需要自己补状态栏高度。 */
.report-page {
  /* 底部留位 = fixed footer 实高（20+88+16+92+24 ≈ 240rpx，双行按钮）+ 60rpx 呼吸，
     否则免责声明最后一行会被 footer 盖住（真机实锤） */
  padding: 24rpx 48rpx calc(300rpx + env(safe-area-inset-bottom));
  background: #FFFFFF;
  min-height: 100vh;
  box-sizing: border-box;
}
.report-page::before { display: none; }
/* 海报弹层打开时锁死本页滚动：与 <page-meta> 的 overflow:hidden 双保险——
   page 级管页面整体滚动，这里兜底内容容器。不设 position:fixed，避免关闭后丢失滚动位置 */
.report-page.poster-open {
  height: 100vh;
  overflow: hidden;
}
.loading { text-align: center; padding: 100rpx 0; color: $text-3; }
.score-header { display: flex; align-items: center; padding: 32rpx; margin-bottom: 20rpx; }
.score-circle-wrap { width: 180rpx; height: 180rpx; margin-right: 24rpx; }
.score-meta { flex: 1; display: flex; flex-direction: column; }
.position-name { font-size: 32rpx; font-weight: $weight-bold; color: $text-1; margin-bottom: 12rpx; }

.card { padding: 28rpx; margin-bottom: 20rpx; }
.card-title { font-family: $font-serif; font-size: 36rpx; font-weight: $weight-black; color: $text-1; display: block; margin-bottom: 24rpx; letter-spacing: -1rpx; line-height: 1.2; }
.dimension-list { margin-top: 20rpx; }
.dimension-item { display: flex; align-items: center; margin-bottom: 16rpx; }
.dim-name { width: 140rpx; font-size: 24rpx; color: $text-2; }
.dim-bar-wrap { flex: 1; height: 12rpx; background: $bg-fill; border-radius: $radius-pill; margin: 0 16rpx; overflow: hidden; }
.dim-bar { height: 100%; background: $accent; border-radius: $radius-pill; }
.dim-score { width: 80rpx; text-align: right; font-size: 24rpx; color: $text-1; font-weight: $weight-semibold; }
.list-item { display: flex; align-items: flex-start; margin-bottom: 16rpx; }
.item-index { width: 40rpx; height: 40rpx; border-radius: 50%; background: $success-soft; color: $success-deep; display: flex; align-items: center; justify-content: center; font-size: 24rpx; font-weight: $weight-semibold; margin-right: 16rpx; flex-shrink: 0; }
.item-index.weakness { background: $danger-soft; color: $danger-deep; }
.item-text { flex: 1; font-size: 26rpx; color: $text-1; line-height: 1.6; }
.tab-bar { display: flex; gap: 8rpx; margin-bottom: 24rpx; background: $bg-card; padding: 6rpx; border: 1rpx solid $border-glass;
  border-radius: $radius-pill; }
.tab-item {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  font-size: 26rpx;
  color: $text-3;
  border-radius: $radius-pill;
  transition: all 0.2s ease;
}
.tab-item.active {
  background: #FFFFFF;
  color: $accent;
  font-weight: $weight-bold;
}
.round-comment { margin-bottom: 20rpx; padding-bottom: 20rpx; border-bottom: 1rpx solid $border-glass; }
.round-comment:last-child { border-bottom: none; }
.round-header { margin-bottom: 10rpx; display: flex; align-items: baseline; gap: 12rpx; }
.round-num {
  font-family: $font-serif;
  font-size: 30rpx;
  color: $accent;
  font-weight: $weight-black;
  letter-spacing: -0.5rpx;
  flex-shrink: 0;
}
.round-question { font-size: 26rpx; color: $text-1; font-weight: $weight-medium; }
.round-comment-text { font-size: 26rpx; color: $text-2; line-height: 1.7; margin-top: 8rpx; }
.suggestion-item { display: flex; align-items: flex-start; margin-bottom: 16rpx; }
.suggestion-text { flex: 1; font-size: 26rpx; color: $text-1; line-height: 1.7; }
.next-recommendation { margin-top: 20rpx; padding: 20rpx 24rpx; background: $accent-soft; border-radius: $radius-md; }
.rec-label { font-size: 24rpx; color: $accent; font-weight: $weight-semibold; margin-right: 8rpx; }
.rec-text { font-size: 26rpx; color: $text-1; }
.tab-empty { padding: 40rpx 0; text-align: center; }
.tab-empty-text { font-size: 26rpx; color: $text-3; }

/* AI 免责声明：页脚上方灰字 */
.ai-disclaimer {
  padding: 24rpx 48rpx 8rpx;
  text-align: center;
}
.ai-disclaimer text {
  font-size: 20rpx;
  color: $text-4;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

/* 底部操作：玻璃托盘（替代旧 fixed 白底） */
.footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  padding: 20rpx 32rpx calc(24rpx + env(safe-area-inset-bottom));
  background: rgba(255, 255, 255, 0.78);
  border-top: 1rpx solid $border-glass;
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
.state-title { font-size: 32rpx; font-weight: $weight-bold; color: $text-1; }
.state-tip { font-size: 24rpx; color: $text-3; margin-top: 12rpx; line-height: 1.6; }
.state-btns { display: flex; gap: 16rpx; margin-top: 40rpx; flex-wrap: wrap; justify-content: center; }
.state-btn {
  height: 88rpx;
  min-width: 200rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  color: $text-1;
  font-weight: $weight-medium;
  background: $bg-card;
  border-radius: $radius-xl;
  padding: 0 32rpx;
  box-sizing: border-box;
}
.state-btn.primary {
  background: $accent;
  color: #fff;
  font-weight: $weight-bold;
}


/* footer 三按钮：统一 v9 .btn 高度 */
.footer .btn-primary,
.footer .btn-secondary {
  flex: 1;
  height: 88rpx;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: $radius-btn;
  font-size: 28rpx;
  font-weight: $weight-medium;
}
.footer .btn-primary { background: $ink; color: #fff; font-weight: $weight-bold; }
/* 白底 + hairline：$bg-muted(#FAFAFA) 落在白卡片上只差 2%，按钮边界等于没有，
   而浅填充在本项目是「禁用态」的语言（.btn-primary.disabled）。 */
.footer .btn-secondary {
  background: $bg-card;
  border: 1rpx solid $border-strong;
  color: $ink;
}
/* 分享海报按钮占一整行，与上方两按钮用间距隔开 */
.footer .share-poster-btn { flex-basis: 100%; margin-top: 4rpx; }

/* 分享海报弹出层 */
.poster-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  /* 不透明：半透明遮罩会透出背景报告页的雷达图与五维条，与海报自己的五维条
     叠在一起，视觉上像「条目重复 / 标签错位」（用户实锤）。遮罩的职责就是
     隔离背景，不透明才干净 */
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;
}
.poster-panel {
  /* 宽度与海报画布精确对齐：660rpx(330px) - 左右内边距 30rpx(15px)×2 = 300px = 画布 W，
     画布既不溢出也不留缝 */
  width: 660rpx;
  background: #FFFFFF;
  border-radius: $radius-lg;
  padding: 30rpx;
  box-sizing: border-box;
}
.poster-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
  padding: 0 8rpx;
}
.poster-head-title { font-size: 30rpx; font-weight: $weight-bold; color: $text-1; }
.poster-head-close {
  font-size: 44rpx;
  color: $text-3;
  line-height: 1;
  padding: 4rpx 12rpx;
}
</style>
