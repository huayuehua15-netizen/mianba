<template>
  <view class="page">
    <!-- 顶部用户信息 -->
    <view class="header">
      <view class="user-info">
        <image class="avatar" :src="userStore.userInfo?.avatar_url || '/static/default-avatar.png'" mode="aspectFill" />
        <view class="user-detail">
          <text class="nickname">{{ userStore.userInfo?.nickname || '未登录' }}</text>
          <text class="streak" v-if="userStore.stats?.streak_days">连续练习 {{ userStore.stats.streak_days }} 天</text>
        </view>
      </view>
    </view>

    <!-- 核心数据卡片 -->
    <view class="stats-card">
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
        <text class="stat-num">{{ userStore.stats?.total_practice_minutes || 0 }}</text>
        <text class="stat-label">练习分钟</text>
      </view>
    </view>

    <!-- 主操作区 -->
    <view class="action-area">
      <view class="btn-primary main-btn" @click="goToConfig">
        <text class="btn-icon">🎯</text>
        <text class="btn-text">开始面试</text>
      </view>
      <view class="btn-secondary" @click="goToQuickPractice">
        <text class="btn-text">快速练习（单题）</text>
      </view>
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
    <empty-state v-else icon="📝" text="还没有面试记录，开始你的第一场模拟面试吧" />
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import InterviewCard from '@/components/interview-card/interview-card.vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList } from '@/api/interview'

const userStore = useUserStore()
const recentInterviews = ref([])

const loadData = async () => {
  try {
    if (!userStore.isLoggedIn) await userStore.wxLogin()
    await userStore.fetchStats()
    const res = await getInterviewList({ page: 1, page_size: 3 })
    recentInterviews.value = res?.list || []
  } catch (e) {
    console.error('加载数据失败', e)
  }
}

const goToConfig = () => uni.navigateTo({ url: '/pages/interview-config/index' })
const goToQuickPractice = () => uni.navigateTo({ url: '/pages/quick-practice/index' })
const goToHistory = () => uni.switchTab({ url: '/pages/history/index' })
const goToDetail = (id) => uni.navigateTo({ url: `/pages/history-detail/index?id=${id}` })

onMounted(loadData)
onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; }
.header { padding: 20rpx 0; }
.user-info { display: flex; align-items: center; }
.avatar { width: 96rpx; height: 96rpx; border-radius: 50%; margin-right: 20rpx; }
.user-detail { display: flex; flex-direction: column; }
.nickname { font-size: 34rpx; font-weight: 600; color: #1a1a1a; }
.streak { font-size: 24rpx; color: #5B8FF9; margin-top: 6rpx; }
.stats-card { display: flex; align-items: center; background: #fff; border-radius: 16rpx; padding: 32rpx; margin-bottom: 32rpx; box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.04); }
.stat-item { flex: 1; display: flex; flex-direction: column; align-items: center; }
.stat-num { font-size: 40rpx; font-weight: 700; color: #1a1a1a; }
.stat-label { font-size: 24rpx; color: #999; margin-top: 8rpx; }
.stat-divider { width: 1rpx; height: 60rpx; background: #eee; }
.action-area { margin-bottom: 32rpx; }
.main-btn { display: flex; align-items: center; justify-content: center; height: 96rpx; margin-bottom: 20rpx; }
.btn-icon { font-size: 36rpx; margin-right: 12rpx; }
.btn-text { font-size: 32rpx; }
.btn-secondary { background: #fff; color: #5B8FF9; border-radius: 48rpx; height: 80rpx; display: flex; align-items: center; justify-content: center; font-size: 28rpx; border: 1rpx solid #5B8FF9; }
.section { margin-bottom: 24rpx; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16rpx; }
.section-title { font-size: 30rpx; font-weight: 600; color: #1a1a1a; }
.section-more { font-size: 24rpx; color: #999; }
</style>
