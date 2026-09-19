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

      <!-- 进行中的面试 -->
      <view v-if="detail.status === 'in_progress'" class="resume-card" hover-class="hover-press" @click="goResume">
        <text class="resume-text">继续这场面试</text>
        <text class="resume-arrow">→</text>
      </view>

      <!-- 轮次列表 -->
      <view class="rounds">
        <view class="round-card" v-for="(round, idx) in rounds" :key="round.round_number">
          <view class="round-head">
            <view class="round-left">
              <text class="round-num">第{{ round.round_number }}轮</text>
              <text class="round-type">{{ round.question_type }}</text>
            </view>
          </view>
          <text class="question">{{ round.question }}</text>

          <view v-if="round.user_answer" class="answer-block">
            <text class="block-label">我的回答</text>
            <text class="answer">{{ round.user_answer }}</text>
          </view>

          <view v-if="round.ai_feedback" class="feedback-block">
            <text class="block-label">AI 点评</text>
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

      <!-- 单条删除：数据控制权到「每一条记录」粒度（用户可删除任意自己的数据） -->
      <view class="delete-row" hover-class="hover-press" @click="onDelete">
        <text class="delete-text">删除这条记录</text>
      </view>
    </template>

    <view v-else-if="loadError" class="state-block">
      <text class="state-title">加载失败</text>
      <text class="state-tip">请检查网络后重试</text>
      <view class="retry-btn" @click="loadData">重新加载</view>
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
    rounds.value = res?.rounds || []
    if (!res) loadError.value = true
  } catch (e) {
    detail.value = null
    loadError.value = true
  }
}

const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

const goResume = () => {
  uni.navigateTo({ url: `/pages/interview/index?id=${interviewId.value}` })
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

/* 进行中 */
.resume-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 32rpx;
  margin-bottom: 32rpx;
  background: #1A1A1A;
  border-radius: $radius-xl;
}
.resume-text { font-size: 30rpx; font-weight: 700; color: #FFFFFF; }
.resume-arrow { font-size: 36rpx; color: #FFFFFF; line-height: 1; }

/* 轮次卡 */
.rounds { display: flex; flex-direction: column; gap: 24rpx; }
.round-card {
  padding: 32rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
.round-head { margin-bottom: 20rpx; }
.round-left { display: flex; align-items: baseline; gap: 16rpx; flex-wrap: wrap; }
.round-num {
  font-size: 36rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -1rpx;
}
.round-type {
  font-size: 22rpx;
  color: #888888;
  background: $bg-fill;
  padding: 6rpx 16rpx;
  border-radius: $radius-pill;
}
.question {
  font-size: 30rpx;
  color: #1A1A1A;
  line-height: 1.7;
  display: block;
  margin-bottom: 24rpx;
  word-break: break-word;
}

.answer-block { margin-top: 16rpx; }
.block-label {
  font-size: 22rpx;
  color: #888888;
  font-weight: 600;
  letter-spacing: 0.5rpx;
  display: block;
  margin-bottom: 10rpx;
}
/* display:block 不能少。
 * <text> 在小程序里默认 display:inline，而 inline 元素的**垂直 padding 不参与
 * 行盒高度计算** —— 背景会画出去、父容器不撑高，答案文字上下紧贴块边缘（上下各
 * 少 24rpx 留白）。同一份代码里的 .feedback 早就带了 display:block（说明这个坑
 * 曾经被发现并修过），只有 .answer 漏了。 */
.answer {
  display: block;
  font-size: 28rpx;
  color: #1A1A1A;
  background: $bg-fill;
  padding: 24rpx;
  border-radius: $radius-xl;
  line-height: 1.7;
  word-break: break-word;
}

.feedback-block { margin-top: 20rpx; }
.feedback {
  font-size: 26rpx;
  color: #1A1A1A;
  background: $bg-fill;
  padding: 24rpx;
  border-radius: $radius-xl;
  line-height: 1.7;
  word-break: break-word;
  display: block;
  border-left: 4rpx solid #1A1A1A;
}

/* 追问 */
.follow-ups { display: flex; flex-direction: column; gap: 16rpx; margin-top: 20rpx; }
.follow-up {
  padding: 24rpx;
  background: $bg-fill;
  border-radius: $radius-md;
}
.fu-q {
  font-size: 26rpx;
  color: #1A1A1A;
  font-weight: 700;
  display: block;
  line-height: 1.6;
  margin-bottom: 8rpx;
}
.fu-a {
  font-size: 25rpx;
  color: #888888;
  display: block;
  line-height: 1.6;
  word-break: break-word;
}

.empty-tip { text-align: center; padding: 80rpx 0; font-size: 26rpx; color: #888888; }

.state-block { display: flex; flex-direction: column; align-items: center; padding: 160rpx 0; }
.state-title { font-size: 32rpx; color: #1A1A1A; font-weight: 700; }
.state-tip { font-size: 24rpx; color: #888888; margin-top: 10rpx; }
.retry-btn {
  margin-top: 32rpx;
  padding: 20rpx 64rpx;
  border-radius: 50rpx;
  background: #1A1A1A;
  color: #FFFFFF;
  font-size: 28rpx;
  font-weight: 700;
}

.loading { text-align: center; padding: 160rpx 0; color: #888888; font-size: 26rpx; }

/* 单条删除：低调的红色文字行，不与「继续面试」主操作抢视觉 */
.delete-row { display: flex; justify-content: center; padding: 40rpx 0 8rpx; }
.delete-text { font-size: 26rpx; color: #B4453F; }
</style>
