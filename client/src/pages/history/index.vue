<template>
  <view class="page">
    <!-- 状态栏占位 -->
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <!-- 自定义导航栏 -->
    <view class="nav">
      <view class="nav-side nav-left"></view>
      <view class="nav-center">
        <text class="nav-title">面试记录</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <!-- 未登录（主动退出过）：给登录入口，而不是「加载失败」死循环 -->
    <view v-if="needLogin" class="error-block">
      <text class="error-tip">登录后可查看你的面试记录与评分报告</text>
      <view class="error-btn" @click="onLogin">去登录</view>
    </view>

    <!-- 失败重试 -->
    <view v-else-if="loadError && list.length === 0" class="error-block">
      <text class="error-tip">加载失败，请检查网络</text>
      <view class="error-btn" @click="loadData">重新加载</view>
    </view>

    <template v-else>
      <view class="list">
        <view class="record" v-for="item in list" :key="item._id" @click="goDetail(item._id)">
          <view class="record-left">
            <text class="record-pos">{{ item.position_name }}</text>
            <text class="record-meta">{{ item.completed_rounds }}/{{ item.total_rounds }}轮 · {{ formatDate(item.started_at) }}</text>
            <text class="record-status" :class="item.status">{{ statusText(item.status) }}</text>
          </view>
          <view class="record-right" v-if="item.total_score != null">
            <text class="record-score">{{ item.total_score }}</text>
            <text class="record-grade" :class="'g-' + item.grade">{{ item.grade }}</text>
          </view>
        </view>
      </view>

      <empty-state v-if="!loading && list.length === 0" text="还没有面试记录" />
      <view v-if="loading && list.length === 0" class="loading">加载中...</view>
      <view v-if="loadingMore" class="loading">加载更多...</view>
      <view v-else-if="list.length > 0 && !hasMore" class="end-tip">没有更多了</view>
    </template>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onReachBottom, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList } from '@/api/interview'
import { useUserStore } from '@/store/modules/user'

const userStore = useUserStore()
const list = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const hasMore = ref(true)
const loadError = ref(false)
// 未登录（主动退出过）态：显示登录引导而不是「加载失败」
const needLogin = ref(false)
const PAGE_SIZE = 10

const statusBar = ref(44)
const initStatusBar = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    statusBar.value = win.statusBarHeight || 44
  } catch (e) {}
}
initStatusBar()

const loadData = async () => {
  loadError.value = false
  // 未登录（主动退出过）：不发注定 401 的请求，直接展示登录引导
  if (!userStore.isLoggedIn) {
    needLogin.value = true
    loading.value = false
    return
  }
  needLogin.value = false
  loading.value = true
  try {
    const res = await getInterviewList({ page: 1, page_size: PAGE_SIZE })
    list.value = res?.list || []
    hasMore.value = (res?.total || 0) > list.value.length
  } catch (e) {
    // 401 且无法自愈（主动退出过）：转登录引导；其余才按网络失败处理
    if (e?.authRequired) needLogin.value = true
    else loadError.value = true
  } finally {
    loading.value = false
  }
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

const loadMore = async () => {
  if (loading.value || loadingMore.value || !hasMore.value) return
  const page = Math.floor(list.value.length / PAGE_SIZE) + 1
  loadingMore.value = true
  try {
    const res = await getInterviewList({ page, page_size: PAGE_SIZE })
    const more = res?.list || []
    if (more.length === 0) {
      hasMore.value = false
    } else {
      list.value = list.value.concat(more)
      hasMore.value = (res?.total || 0) > list.value.length
    }
  } catch (e) {} finally { loadingMore.value = false }
}

const goDetail = (id) => uni.navigateTo({ url: `/pages/history-detail/index?id=${id}` })

const formatDate = (d) => d ? new Date(d).toLocaleDateString() : ''
const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

onShareAppMessage(() => ({ title: '我的面试小屋 · AI 模拟面试，随时开练', path: '/pages/index/index' }))
onShow(loadData)
onReachBottom(loadMore)
onPullDownRefresh(async () => { await loadData(); uni.stopPullDownRefresh() })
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
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.nav-title {
  font-size: 34rpx;
  font-weight: 800;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
}

/* 列表容器 */
.list {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 0 28rpx;
}
.record {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 32rpx 0;
  border-bottom: 1rpx solid #EBEBEB;
}
.record:last-child { border-bottom: none; }
.record:active { opacity: 0.6; }

.record-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.record-pos {
  font-size: 30rpx;
  font-weight: 700;
  color: #1A1A1A;
}
.record-meta {
  font-size: 22rpx;
  color: #888888;
}
.record-status {
  font-size: 22rpx;
  font-weight: 500;
  margin-top: 4rpx;
}
.record-status.completed { color: #1A1A1A; }
.record-status.in_progress { color: #888888; }
.record-status.interrupted { color: #888888; }

.record-right {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
  flex-shrink: 0;
}
.record-score {
  font-size: 48rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.record-grade {
  font-size: 22rpx;
  font-weight: 700;
  color: #FFFFFF;
  background: #1A1A1A;
  padding: 4rpx 12rpx;
  border-radius: $radius-xs;
}
.record-grade.g-S { background: #1A1A1A; }
.record-grade.g-A { background: #3D3D3D; }
.record-grade.g-B { background: #888888; }
.record-grade.g-C { background: #C8C8C8; }
.record-grade.g-D { background: #EBEBEB; color: #1A1A1A; }

.loading { text-align: center; padding: 60rpx; color: #888888; font-size: 24rpx; }
.end-tip { text-align: center; padding: 30rpx; color: #888888; font-size: 22rpx; }

.error-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 40rpx;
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
