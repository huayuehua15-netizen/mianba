<template>
  <view class="page">
    <template v-if="detail">
      <!-- 页头：岗位大标题 + meta 一行 + 继续按钮 -->
      <view class="page-head">
        <view class="page-head-main">
          <text class="page-head-title">{{ detail.position_name }}</text>
          <view class="page-head-meta">
            <text>{{ detail.interview_type }}</text>
            <text class="dot">·</text>
            <text>完成 {{ detail.completed_rounds }} 轮</text>
            <text class="dot">·</text>
            <text>用时 {{ formatDuration(detail.duration_seconds) }}</text>
          </view>
        </view>
        <view class="status-tag">
          <text class="status-text">{{ statusText(detail.status) }}</text>
        </view>
      </view>

      <!-- 进行中的面试：黑材质卡 + 脉冲点，与首页同源语言 -->
      <view v-if="detail.status === 'in_progress'" class="resume-card" hover-class="hover-press" @click="goResume">
        <view class="resume-left">
          <view class="resume-dot"></view>
          <text class="resume-text">继续这场面试</text>
        </view>
        <!-- v28：原为文字字符 →，换成与全站同源的 chevron-right 图标。
             卡片是黑材质渐变（#333→#161616），故用白色变体（原字符为白 70%）。
             尺寸按"字符墨迹等高"标定（34rpx 字号 → 墨迹约 12rpx，图标给 15rpx）。 -->
        <image class="resume-arrow" :src="ICONS['chevron-right-white']" mode="aspectFit" />
      </view>

      <!-- 成绩卡 + 报告入口（v24 新增）：这是本页此前最大的缺口。
           历史详情页原本只有「逐题回放」（题目/我的回答/AI 单轮点评/追问），
           而 total_score、grade、strengths、weaknesses、suggestions、五维数据
           在这页里 0 次出现 —— 报告页（pages/report/index）在全项目的入口只有
           面试页的 4 处 redirectTo。结果：用户当场看完报告→退出→从历史点进来，
           那份五维报告就再也找不回来了（只能重打一场）。
           这里补一张成绩卡主操作，把「已完成」的场次接回报告页。
           报告是异步生成的，detail.report 为空时不显示入口（避免点进去是错误态）。 -->
      <view class="score-card" v-if="detail.status === 'completed' && detail.total_score != null">
        <view class="score-main">
          <text class="score-label">本场总分</text>
          <view class="score-row">
            <text class="score-num">{{ detail.total_score }}</text>
            <text class="score-unit">分</text>
            <view class="score-grade" :class="'g-' + (detail.grade || 'D')" v-if="detail.grade">
              <text class="score-grade-text">{{ detail.grade }}</text>
            </view>
          </view>
        </view>
        <view
          class="score-go"
          :class="{ 'is-off': !detail.report }"
          hover-class="hover-press"
          @click="goReport"
        >
          <text class="score-go-text">{{ detail.report ? '查看完整报告' : '报告未生成' }}</text>
          <image class="score-go-arrow" v-if="detail.report" :src="ICONS['chevron-right-white']" mode="aspectFit" />
        </view>
      </view>

      <!-- 轮次列表：编辑式对话流，去盒子、细线分隔。
           层级：问题（主角）> AI 点评（黑材质反色块，故事重点）> 我的回答（引述式弱化）> 追问 -->
      <view class="rounds">
        <view class="round" v-for="round in rounds" :key="round.round_number">
          <view class="round-head">
            <text class="round-no">{{ round.no }}</text>
            <text class="round-type">{{ round.question_type }}</text>
          </view>
          <text class="question">{{ round.question }}</text>

          <view v-if="round.user_answer" class="answer-block">
            <text class="block-label">我的回答</text>
            <text class="answer">{{ round.user_answer }}</text>
          </view>

          <view v-if="round.ai_feedback" class="feedback-block">
            <text class="feedback-label">AI 点评</text>
            <text class="feedback">{{ round.ai_feedback }}</text>
          </view>

          <view v-if="round.follow_ups?.length" class="follow-ups">
            <view class="follow-up" v-for="(fu, fidx) in round.follow_ups" :key="fidx">
              <text class="fu-q">追问{{ fidx + 1 }}：{{ fu.question }}</text>
              <text class="fu-a" v-if="fu.user_answer">{{ fu.user_answer }}</text>
            </view>
          </view>
        </view>
      </view>

      <view v-if="rounds.length === 0" class="empty-tip">这场面试暂无轮次记录</view>

      <!-- 单条删除：数据控制权到「每一条记录」粒度（用户可删除任意自己的数据）。
           破坏性次级操作：hairline 框架给出可点击的「形」，危险语义只交给图标与文字的红色——
           不用淡红填充/淡红描边（低透明度红在白底发粉发脏），也不与「继续这场面试」
           的黑材质主操作争抢视觉权重。 -->
      <view class="delete-row" hover-class="hover-press" @click="onDelete">
        <image class="del-icon" :src="trashIcon" mode="aspectFit" />
        <text class="delete-text">删除这条记录</text>
      </view>
    </template>

    <view v-else-if="loadError" class="state-block">
      <text class="state-title">加载失败</text>
      <text class="state-tip">请检查网络后重试</text>
      <view class="btn-retry" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>
    <view v-else class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { getInterviewDetail, deleteInterview } from '@/api/interview'
import { getInterviewProgress, clearInterviewProgress } from '@/utils/interview'
import { formatDuration } from '@/utils/format'
import { ICONS } from '@/utils/svg-icons'

const detail = ref(null)
const rounds = ref([])
const interviewId = ref('')
const loadError = ref(false)

const loadData = async () => {
  if (!interviewId.value) { loadError.value = true; return }
  loadError.value = false
  try {
    const res = await getInterviewDetail(interviewId.value)
    detail.value = res || null
    // 序号在 JS 里格式化好（WXML 不支持 String().padStart()），用编辑式 01/02 呈现
    rounds.value = (res?.rounds || []).map((r, i) => ({ ...r, no: String(i + 1).padStart(2, '0') }))
    if (!res) loadError.value = true
  } catch (e) {
    detail.value = null
    loadError.value = true
  }
  // 若从统计页弹窗进入：请求在点击行时已预取发出（见 api/interview.js），
  // 这里 await 的多半是已完成的 Promise，首屏直接渲染内容，不再出现加载态
}

const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

// 垃圾桶图标：SVG data-URI。不用文字字符 ×（那是「关闭」语义且字体里偏心），
// 也不用淡红填充（白底发粉）。线性描边图标 + 红色文字，危险语义干净利落。
const trashIcon = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#B4453F" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">` +
  `<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>`
)

const goResume = () => {
  uni.navigateTo({ url: `/pages/interview/index?id=${interviewId.value}` })
}

/* 查看完整报告（v24 新增）：报告页入参是面试 id，与本页同一个 id。
   报告未生成时（detail.report 为空）不做跳转，避免用户点进去只看到错误态。 */
const goReport = () => {
  if (!detail.value?.report) {
    uni.showToast({ title: '这场报告尚未生成', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/report/index?id=${interviewId.value}` })
}

// 删除这条记录：服务端删除（接口自带归属校验）+ 本地进度属于该场时一并清掉，
// 防止首页残留「继续」幽灵卡
const onDelete = () => {
  uni.showModal({
    title: '删除记录',
    content: '删除后这场面试的作答与评分将无法找回，确定删除吗？',
    confirmColor: '#B4453F',
    success: async (res) => {
      if (!res.confirm) return
      try {
        uni.showLoading({ title: '删除中...', mask: true })
        await deleteInterview(interviewId.value)
        const saved = getInterviewProgress()
        if (saved?.interview?.interview_id === interviewId.value) clearInterviewProgress()
        uni.hideLoading()
        uni.showToast({ title: '已删除', icon: 'success' })
        setTimeout(() => uni.navigateBack(), 500)
      } catch (e) {
        uni.hideLoading()
        uni.showToast({ title: e?.message || '删除失败，请重试', icon: 'none' })
      }
    }
  })
}

onLoad((options = {}) => {
  interviewId.value = options.id || ''
  loadData()
})
</script>

<style lang="scss" scoped>
.page {
  padding: 24rpx 48rpx calc(48rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  background: #FFFFFF;
  box-sizing: border-box;
}
.page::before { display: none; }

/* 页头 */
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24rpx;
  margin-bottom: 32rpx;
}
.page-head-main { flex: 1; min-width: 0; }
.page-head-title {
  font-size: 56rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1.1;
  letter-spacing: -2rpx;
  display: block;
}
.page-head-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8rpx;
  margin-top: 16rpx;
  font-size: 24rpx;
  color: #888888;
}
.page-head-meta .dot { color: #C8C8C8; }
.status-tag {
  flex-shrink: 0;
  margin-top: 12rpx;
  padding: 6rpx 16rpx;
  background: #1A1A1A;
  border-radius: $radius-pill;
}
.status-text { font-size: 22rpx; color: #FFFFFF; font-weight: 600; }

/* 进行中：黑材质卡 + 脉冲点，与首页 Hero / resume 同源语言 */
.resume-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 30rpx 32rpx;
  margin-bottom: 36rpx;
  border-radius: $radius-xl;
  /* 黑材质唯一配方收口（原 180deg 竖向渐变与全站 155deg 斜向不一致） */
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 16rpx 40rpx rgba(26, 26, 26, 0.28);
}
.resume-left { display: flex; align-items: center; gap: 18rpx; }
.resume-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: #FFFFFF;
  flex-shrink: 0;
  animation: pulseDotLight 1.8s $ease-out infinite;
}
@keyframes pulseDotLight {
  0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.40); }
  70% { box-shadow: 0 0 0 14rpx rgba(255, 255, 255, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0); }
}
.resume-text { font-size: 30rpx; font-weight: 700; color: #FFFFFF; }
/* v28：文字字符 → 已换成 chevron 图标，尺寸由 width/height 决定（不再是 font-size） */
.resume-arrow { width: 15rpx; height: 15rpx; flex-shrink: 0; }

/* ===== 成绩卡（v24）=====
   用黑材质（与首页 Hero / 报告页 Hero 同源），因为「查看完整报告」是本页最重要的
   主操作——用户从历史进来，最想要的往往不是逐题回放，而是那份五维报告。
   卡片同时给出总分与段位，让「有分数但详情页不提分数」的断层消失。 */
.score-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
  padding: 28rpx 32rpx;
  margin-bottom: 36rpx;
  border-radius: $radius-xl;
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 16rpx 40rpx rgba(26, 26, 26, 0.26);
  overflow: hidden;
}
.score-main { display: flex; flex-direction: column; min-width: 0; }
.score-label {
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: rgba(255, 255, 255, 0.62);
  letter-spacing: 2rpx;
}
.score-row { display: flex; align-items: baseline; gap: 10rpx; margin-top: 12rpx; }
.score-num {
  font-family: $font-display;
  font-size: 72rpx;
  font-weight: $weight-black;
  color: #FFFFFF;
  line-height: 1;
  letter-spacing: -2rpx;
  font-variant-numeric: tabular-nums;
}
.score-unit { font-size: 22rpx; color: rgba(255, 255, 255, 0.55); font-weight: $weight-medium; }
/* 段位方块：黑卡上的反白徽章（与列表页的实心徽章区分开——这里是深底） */
.score-grade {
  width: 40rpx;
  height: 40rpx;
  border-radius: 12rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: #FFFFFF;
  margin-left: 6rpx;
}
.score-grade-text {
  font-family: $font-display;
  font-size: 24rpx;
  font-weight: 900;
  color: $ink;
  line-height: 1;
}
/* 主操作：白胶囊（黑卡上的唯一高对比实体，与首页 Hero CTA 同语言） */
.score-go {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 18rpx 24rpx;
  border-radius: $radius-pill;
  background: #FFFFFF;
  flex-shrink: 0;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 报告未生成：降为描边态，不给「可以点」的错觉 */
.score-go.is-off {
  background: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.18);
}
.score-go-text { font-size: 28rpx; font-weight: $weight-bold; color: $ink; }
.score-go.is-off .score-go-text { color: rgba(255, 255, 255, 0.62); }
.score-go-arrow { width: 13rpx; height: 13rpx; flex-shrink: 0; }

/* ===== 轮次列表 ===== */
.rounds { display: flex; flex-direction: column; }
.round {
  padding: 36rpx 0 34rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.round:last-child { border-bottom: none; }
.round-head { display: flex; align-items: center; gap: 16rpx; margin-bottom: 20rpx; }
.round-no {
  font-family: $font-mono;
  font-size: 34rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -1rpx;
}
.round-type {
  font-size: 20rpx;
  color: #888888;
  background: $bg-fill;
  padding: 5rpx 16rpx;
  border-radius: $radius-pill;
  font-weight: 500;
  letter-spacing: 1rpx;
}
.question {
  font-size: 31rpx;
  font-weight: 700;
  color: #1A1A1A;
  line-height: 1.6;
  display: block;
  margin-bottom: 24rpx;
  word-break: break-word;
}

/* 我的回答：引述式弱化（左侧细线，不抢戏） */
.answer-block { margin-bottom: 20rpx; }
.block-label {
  font-size: 20rpx;
  color: #888888;
  font-weight: 600;
  letter-spacing: 2rpx;
  display: block;
  margin-bottom: 10rpx;
}
.answer {
  display: block;
  font-size: 27rpx;
  color: #3D3D3D;
  line-height: 1.75;
  word-break: break-word;
  border-left: 2rpx solid #DCDCDC;
  padding-left: 20rpx;
}

/* AI 点评：整页的故事重点 → 黑材质反色块。
 * data-ink 原则：重要的内容用最强的对比，让反馈「无法被忽略」。 */
.feedback-block {
  margin-bottom: 20rpx;
  padding: 26rpx 28rpx;
  border-radius: $radius-lg;
  background-image: $ink-gradient;
  box-shadow: $ink-edge;
}
.feedback-label {
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.50);
  font-weight: 600;
  letter-spacing: 2rpx;
  display: block;
  margin-bottom: 12rpx;
}
.feedback {
  display: block;
  font-size: 27rpx;
  color: #FFFFFF;
  line-height: 1.75;
  word-break: break-word;
}

/* 追问：浅填充小卡，次要存在 */
.follow-ups { display: flex; flex-direction: column; gap: 12rpx; }
.follow-up {
  padding: 20rpx 24rpx;
  background: #FAFAFA;
  border-radius: $radius-md;
}
.fu-q {
  font-size: 26rpx;
  color: #1A1A1A;
  font-weight: 700;
  display: block;
  line-height: 1.6;
  margin-bottom: 6rpx;
}
.fu-a {
  font-size: 24rpx;
  color: #888888;
  display: block;
  line-height: 1.65;
  word-break: break-word;
}

.empty-tip { text-align: center; padding: 80rpx 0; font-size: 26rpx; color: #888888; }

.state-block { display: flex; flex-direction: column; align-items: center; padding: 160rpx 0; }
.state-title { font-size: 32rpx; color: #1A1A1A; font-weight: 700; }
.state-tip { font-size: 24rpx; color: #888888; margin-top: 10rpx; }
/* 重试按钮改用全局 .btn-retry（见 App.vue）；原按钮自带的 32rpx 上间距移到这里 */
.state-block .btn-retry { margin-top: 32rpx; }

.loading { text-align: center; padding: 160rpx 0; color: $text-3; font-size: 24rpx; }

/* 单条删除：hairline 框架 + 红色图标文字。危险色 #B4453F 是设计系统里唯一允许的
 * 语义红（仅状态/警示用，不作装饰）；框架保持中性，红色只在图标和文字上做点睛。 */
.delete-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
  height: 88rpx;
  margin-top: 28rpx;
  border: 1rpx solid $border-strong;
  border-radius: $radius-btn;
  background: #FFFFFF;
}
.del-icon { width: 30rpx; height: 30rpx; flex-shrink: 0; }
.delete-text {
  font-size: 27rpx;
  color: #B4453F;
  font-weight: 600;
  letter-spacing: 0.5rpx;
}
</style>
