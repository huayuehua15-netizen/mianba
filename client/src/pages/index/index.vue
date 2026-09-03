<template>
  <view class="page">
    <!-- 问候头部 -->
    <view class="header">
      <view class="user-info" @click="onUserInfoTap">
        <image class="avatar" :src="userStore.userInfo?.avatar_url || '/static/default-avatar.png'" mode="aspectFill" @error="onAvatarError" />
        <view class="user-detail">
          <text class="greeting">{{ greeting }}，{{ userStore.userInfo?.nickname || '同学' }}</text>
          <view class="streak-row" v-if="userStore.isLoggedIn">
            <image class="streak-icon" :src="ICONS.calendar" mode="aspectFit" v-if="userStore.stats?.streak_days" />
            <text class="streak" v-if="userStore.stats?.streak_days">已连续练习 {{ userStore.stats.streak_days }} 天</text>
            <text class="streak muted" v-else>今天也来练习一题吧</text>
          </view>
          <view class="streak muted" v-else>点击登录，同步面试记录与评分报告</view>
        </view>
      </view>
      <view class="header-settings" @click="goSettings">
        <image class="settings-icon" :src="ICONS.setting" mode="aspectFit" />
      </view>
    </view>

    <!-- 继续上次面试 -->
    <view class="resume-card" v-if="resumeInfo" @click="goResume">
      <view class="resume-icon">
        <image class="resume-icon-img" :src="ICONS.mic" mode="aspectFit" />
      </view>
      <view class="resume-main">
        <text class="resume-title">有进行中的面试</text>
        <text class="resume-sub">{{ resumeInfo.positionName || '模拟面试' }} · 已进行 {{ resumeInfo.roundCount || 1 }} 轮</text>
      </view>
      <view class="resume-btn">继续</view>
    </view>

    <!-- 核心数据四格 -->
    <view class="stats-card glass-panel">
      <view class="stat-item">
        <text class="stat-num">{{ userStore.stats?.total_interviews || 0 }}</text>
        <text class="stat-label">面试次数</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-num">{{ userStore.stats?.average_score || '--' }}</text>
        <text class="stat-label">平均分</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-num">{{ practiceHours }}<text class="stat-unit">h</text></text>
        <text class="stat-label">练习时长</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-num">{{ userStore.stats?.total_questions_answered || 0 }}</text>
        <text class="stat-label">答题总数</text>
      </view>
    </view>

    <!-- 主操作区 -->
    <view class="action-area">
      <view class="main-btn" @click="goToConfig">
        <image class="main-btn-icon" :src="ICONS.mic" mode="aspectFit" />
        <text class="btn-text">开始面试</text>
      </view>
      <view class="btn-secondary" @click="goToQuickPractice">
        <text class="btn-text">快速练习（单题）</text>
      </view>
    </view>

    <!-- 热门岗位 -->
    <view class="section" v-if="hotPositions.length > 0">
      <view class="section-header">
        <text class="section-title">热门岗位</text>
        <text class="section-more" @click="goToPositions">岗位库</text>
      </view>
      <scroll-view scroll-x class="hot-scroll" :show-scrollbar="false">
        <view class="hot-inner">
          <view
            v-for="pos in hotPositions"
            :key="pos._id"
            class="hot-card"
            @click="startFromHot(pos)"
          >
            <text class="hot-cat">{{ pos.category || '岗位' }}</text>
            <text class="hot-name">{{ pos.name }}</text>
            <text class="hot-go">去练习 ›</text>
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- 最近面试记录 -->
    <view class="section" v-if="recentInterviews.length > 0">
      <view class="section-header">
        <text class="section-title">最近面试</text>
        <text class="section-more" @click="goToHistory">查看全部</text>
      </view>
      <interview-card
        v-for="item in recentInterviews"
        :key="item._id"
        :data="item"
        @click="goToDetail(item._id)"
      />
    </view>

    <!-- 空状态 -->
    <empty-state v-if="recentInterviews.length === 0" text="还没有面试记录，来一场真实的模拟面试吧" />
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import InterviewCard from '@/components/interview-card/interview-card.vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList } from '@/api/interview'
import { getPositions } from '@/api/position'
import { getInterviewProgress } from '@/utils/interview'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()
const recentInterviews = ref([])
const hotPositions = ref([])
const resumeInfo = ref(null)

// 按时间段问候
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const practiceHours = computed(() => {
  const minutes = userStore.stats?.total_practice_minutes || 0
  return Math.round(minutes / 60) || 0
})

const onAvatarError = () => { /* 头像加载失败静默，image 组件有默认占位 */ }

const loadResume = () => {
  const saved = getInterviewProgress()
  if (!saved?.interview) return
  resumeInfo.value = {
    positionName: saved.interview.position_name || '模拟面试',
    roundCount: Math.max(saved.rounds?.length || 1, 1)
  }
}

const loadData = async () => {
  try {
    if (!userStore.isLoggedIn) {
      // 退出登录标记期间不给未登录用户静默自动登录（wxLogin 内部处理标记）；
      // 等用户显式点击「点击登录」再登。未登录时首页只展示引导，不发业务请求。
      const res = await userStore.wxLogin()
      if (!res && !userStore.isLoggedIn) return
    }
    await userStore.fetchStats()
    const [interviewRes, positionRes] = await Promise.allSettled([
      getInterviewList({ page: 1, page_size: 3 }),
      getPositions({})
    ])
    recentInterviews.value = interviewRes.value?.list || []
    // 精选前 4 个岗位（按接口默认 sort_order 排序）
    const list = positionRes.value || []
    hotPositions.value = list.slice(0, 4)
  } catch (e) {
    console.error('加载首页数据失败', e)
  }
  loadResume()
}

// 未登录时点头像区 = 登录；已登录时点击无操作（昵称编辑入口在看板/我的页）
const onUserInfoTap = () => {
  if (userStore.isLoggedIn) return
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true)
    .then(() => userStore.fetchStats())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => { uni.hideLoading(); loadData() })
}

const goToConfig = () => uni.navigateTo({ url: '/pages/interview-config/index' })
const goToQuickPractice = () => uni.navigateTo({ url: '/pages/quick-practice/index' })
const goToHistory = () => uni.switchTab({ url: '/pages/history/index' })
const goToPositions = () => uni.navigateTo({ url: '/pages/positions/index' })
const goToDetail = (id) => uni.navigateTo({ url: `/pages/history-detail/index?id=${id}` })
// 进行中的面试：直接进面试页，由该页恢复进度
const goResume = () => uni.navigateTo({ url: '/pages/interview/index' })
// 热门岗位直接开练：携带岗位信息跳到配置页，省去重新选岗
const startFromHot = (pos) => {
  uni.setStorageSync('quick_position', JSON.stringify({ name: pos.name, id: pos._id }))
  uni.navigateTo({ url: '/pages/interview-config/index?auto=1' })
}

onMounted(() => { /* 占位：数据加载统一走 onShow（tab 切回即刷新，避免数据陈旧） */ })
onShow(loadData)
onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  padding: calc(var(--status-bar-height) + 24rpx) 32rpx 48rpx;
  background: $bg-page;
}

/* ===== 顶部问候 ===== */
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 4rpx 28rpx;
}
.user-info { display: flex; align-items: center; flex: 1; min-width: 0; }
.avatar {
  width: 96rpx;
  height: 96rpx;
  border-radius: 50%;
  margin-right: 20rpx;
  background: $accent-soft;
  flex-shrink: 0;
  border: 3rpx solid rgba(200, 182, 255, 0.4);
}
.user-detail { display: flex; flex-direction: column; min-width: 0; }
.greeting { font-size: 36rpx; font-weight: $weight-black; color: $ink; letter-spacing: -0.5rpx; }
.daily-row { display: flex; align-items: center; margin-top: 8rpx; gap: 8rpx; }
.streak-icon { width: 26rpx; height: 26rpx; }
.streak { font-size: 23rpx; color: $accent-deep; }
.streak.muted { color: $text-3; }
.header-settings {
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  background: rgba(200, 182, 255, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.settings-icon { width: 36rpx; height: 36rpx; }

/* ===== 继续上次面试 ===== */
.resume-card {
  display: flex;
  align-items: center;
  padding: 24rpx 28rpx;
  margin-bottom: 20rpx;
  border-radius: $radius-lg;
  background: rgba(168, 216, 255, 0.18);
  border: 1rpx solid rgba(168, 216, 255, 0.45);
}
.resume-card:active { opacity: 0.7; }
.resume-icon {
  width: 72rpx;
  height: 72rpx;
  border-radius: 24rpx;
  background: rgba(168, 216, 255, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
  flex-shrink: 0;
}
.resume-icon-img { width: 38rpx; height: 38rpx; }
.resume-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.resume-title { font-size: 30rpx; font-weight: $weight-bold; color: $ink; }
.resume-sub { font-size: 23rpx; color: $text-3; margin-top: 6rpx; }
.resume-btn {
  padding: 12rpx 32rpx;
  border-radius: $radius-pill;
  background: $accent;
  color: #fff;
  font-size: 26rpx;
  font-weight: $weight-semibold;
}

/* ===== 数据四格 ===== */
.stats-card {
  display: flex;
  align-items: center;
  padding: 30rpx 20rpx;
  margin-bottom: 24rpx;
}
.stat-item { flex: 1; display: flex; flex-direction: column; align-items: center; }
.stat-num { font-size: 40rpx; font-weight: $weight-black; color: $ink; line-height: 1.1; font-variant-numeric: tabular-nums; }
.stat-unit { font-size: 20rpx; color: $text-2; font-weight: $weight-regular; }
.stat-label { font-size: 21rpx; color: $text-3; margin-top: 8rpx; }
.stat-divider { width: 1rpx; height: 56rpx; background: $border-glass; }

/* ===== 主操作区 ===== */
.action-area { margin-bottom: 32rpx; }
.main-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  height: 100rpx;
  margin-bottom: 20rpx;
  background: $accent;
  color: #fff;
  border-radius: $radius-lg;
  box-shadow: $shadow-pop;
}
.main-btn:active { opacity: 0.85; }
.main-btn-icon { width: 44rpx; height: 44rpx; }
.btn-text { font-size: 32rpx; font-weight: $weight-semibold; letter-spacing: 2rpx; }
.btn-secondary {
  background: $bg-muted;
  color: $accent;
  border-radius: $radius-lg;
  height: 84rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: $weight-medium;
  border: 1rpx solid $border-glass;
}
.btn-secondary:active { opacity: 0.7; }

/* ===== 区块通用 ===== */
.section { margin-bottom: 28rpx; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16rpx; padding: 0 4rpx; }
.section-title { font-size: 30rpx; font-weight: $weight-bold; color: $ink; }
.section-more { font-size: 24rpx; color: $text-3; }

/* ===== 热门岗位横滑 ===== */
.hot-scroll { width: 100%; }
.hot-inner { display: flex; gap: 16rpx; padding: 4rpx 4rpx 8rpx; }
.hot-card {
  flex-shrink: 0;
  width: 200rpx;
  padding: 24rpx;
  border-radius: $radius-lg;
  background: rgba(255, 255, 255, 0.8);
  border: 1rpx solid $border-glass;
  display: flex;
  flex-direction: column;
}
.hot-card:active { opacity: 0.7; }
.hot-cat {
  align-self: flex-start;
  font-size: 20rpx;
  color: $accent-deep;
  background: $accent-soft;
  padding: 4rpx 14rpx;
  border-radius: $radius-pill;
}
.hot-name { font-size: 28rpx; font-weight: $weight-bold; color: $ink; margin-top: 16rpx; }
.hot-go { font-size: 22rpx; color: $text-3; margin-top: 12rpx; }
</style>