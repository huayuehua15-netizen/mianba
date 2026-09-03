<template>
  <view class="page">
    <!-- 首屏加载失败：可重试，不让用户卡在空态误以为没有记录 -->
    <view v-if="loadError && list.length === 0" class="error-block">
      <text class="error-tip">加载失败，请检查网络</text>
      <view class="error-btn" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>

    <template v-else>
      <view class="card glass-panel" v-for="item in list" :key="item._id" @click="goDetail(item._id)">
        <view class="card-header">
          <text class="position">{{ item.position_name }}</text>
          <text class="type">{{ item.interview_type }}</text>
        </view>
        <view class="card-meta">
          <text>{{ item.completed_rounds }}/{{ item.total_rounds }}轮</text>
          <text>{{ formatDate(item.started_at) }}</text>
        </view>
        <view class="card-footer">
          <text class="card-status" :class="item.status">{{ statusText(item.status) }}</text>
          <view class="card-actions">
            <view class="card-score" v-if="item.total_score != null">
              <text class="score-num">{{ item.total_score }}</text>
              <text class="score-grade" :class="'g-' + item.grade">{{ item.grade }}</text>
            </view>
            <text class="card-del" @click.stop="onDelete(item)">删除</text>
          </view>
        </view>
      </view>

      <empty-state v-if="!loading && list.length === 0" text="还没有面试记录" />
      <view v-if="loading && list.length === 0" class="loading">加载中...</view>
      <view v-if="loadingMore" class="loading">加载更多...</view>
      <view v-else-if="list.length > 0 && !hasMore" class="loading end-tip">没有更多了</view>
    </template>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onReachBottom, onPullDownRefresh } from '@dcloudio/uni-app'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList, deleteInterview } from '@/api/interview'

const list = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const hasMore = ref(true)
const loadError = ref(false)
const PAGE_SIZE = 10

const loadData = async () => {
  loadError.value = false
  loading.value = true
  try {
    const res = await getInterviewList({ page: 1, page_size: PAGE_SIZE })
    list.value = res?.list || []
    hasMore.value = (res?.total || 0) > list.value.length
  } catch (e) {
    loadError.value = true
    if (list.value.length === 0) uni.showToast({ title: '加载失败，请检查网络', icon: 'none' })
  } finally {
    loading.value = false
  }
}

// 触底加载下一页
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
  } catch (e) {
    uni.showToast({ title: '加载更多失败', icon: 'none' })
  } finally {
    loadingMore.value = false
  }
}

const goDetail = (id) => uni.navigateTo({ url: `/pages/history-detail/index?id=${id}` })

const deletingId = ref('')
const onDelete = (item) => {
  // 防重复点击：连点删除会重复请求同一记录
  if (deletingId.value === item._id) return
  uni.showModal({
    title: '删除面试记录',
    content: `确定删除「${item.position_name}」的这场面试及其评分报告吗？删除后不可恢复。`,
    confirmColor: '#E63946',
    success: async (res) => {
      if (!res.confirm) return
      deletingId.value = item._id
      try {
        await deleteInterview(item._id)
        list.value = list.value.filter(i => i._id !== item._id)
        uni.showToast({ title: '已删除', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: e.message || '删除失败', icon: 'none' })
      } finally {
        deletingId.value = ''
      }
    }
  })
}

const formatDate = (d) => d ? new Date(d).toLocaleDateString() : ''
const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

// 仅用 onShow：uni-app 中 onShow 在首次进入时也会触发，
// 若同时挂 onMounted 会导致首屏重复请求两次接口（已验证）。
onShow(loadData)
onReachBottom(loadMore)
onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.page { padding: calc(var(--status-bar-height) + 24rpx) 32rpx 48rpx; background: $bg-page; }
.card {
  padding: 28rpx;
  margin-bottom: 20rpx;
}
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14rpx; }
.position { font-size: 30rpx; font-weight: $weight-bold; color: $ink; }
.type { font-size: 22rpx; color: $accent; background: $accent-soft; padding: 4rpx 16rpx; border-radius: $radius-pill; }
.card-meta { display: flex; justify-content: space-between; font-size: 24rpx; color: $text-3; }
.card-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 14rpx; }
.card-actions { display: flex; align-items: center; gap: 20rpx; }
.card-del { font-size: 24rpx; color: $danger; padding: 6rpx 12rpx; border: 1rpx solid $danger-soft; border-radius: $radius-sm; }
.card-status { font-size: 24rpx; }
.card-status.completed { color: $success; }
.card-status.in_progress { color: $peach; }
.card-status.interrupted { color: $text-3; }
.card-score { display: flex; align-items: baseline; }
.score-num { font-size: 36rpx; font-weight: $weight-heavy; color: $accent; font-family: $font-serif; }
.score-grade { margin-left: 8rpx; font-size: 22rpx; font-weight: $weight-semibold; color: #fff; background: $accent; padding: 2rpx 12rpx; border-radius: $radius-sm; }
.score-grade.g-S { background: $pink; }
.score-grade.g-A { background: $peach; }
.score-grade.g-B { background: $blue; }
.score-grade.g-C { background: $ash; }
.score-grade.g-D { background: #D6D2E2; }
.loading { text-align: center; padding: 60rpx; color: $text-3; }
.end-tip { padding: 30rpx; font-size: 24rpx; }
.error-block { display: flex; flex-direction: column; align-items: center; padding: 120rpx 40rpx; }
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
