<template>
  <view class="page">
    <view class="card" v-for="item in list" :key="item._id" @click="goDetail(item._id)">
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
    <empty-state v-if="!loading && list.length === 0" icon="📋" text="还没有面试记录" />
    <view v-if="loading" class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList, deleteInterview } from '@/api/interview'

const list = ref([])
const loading = ref(true)

const loadData = async () => {
  try {
    loading.value = true
    const res = await getInterviewList({ page: 1, page_size: 50 })
    list.value = res?.list || []
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

const goDetail = (id) => uni.navigateTo({ url: `/pages/history-detail/index?id=${id}` })

const onDelete = (item) => {
  uni.showModal({
    title: '删除面试记录',
    content: `确定删除「${item.position_name}」的这场面试及其评分报告吗？删除后不可恢复。`,
    confirmColor: '#e54d42',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteInterview(item._id)
        list.value = list.value.filter(i => i._id !== item._id)
        uni.showToast({ title: '已删除', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: e.message || '删除失败', icon: 'none' })
      }
    }
  })
}

const formatDate = (d) => d ? new Date(d).toLocaleDateString() : ''
const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

onMounted(loadData)
onShow(loadData)
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; }
.card { background: #fff; border-radius: 16rpx; padding: 24rpx; margin-bottom: 16rpx; }
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12rpx; }
.position { font-size: 30rpx; font-weight: 600; color: #1a1a1a; }
.type { font-size: 22rpx; color: #5B8FF9; background: #f0f5ff; padding: 4rpx 16rpx; border-radius: 16rpx; }
.card-meta { display: flex; justify-content: space-between; font-size: 24rpx; color: #999; }
.card-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 12rpx; }
.card-actions { display: flex; align-items: center; gap: 20rpx; }
.card-del { font-size: 24rpx; color: #e54d42; padding: 6rpx 12rpx; border: 1rpx solid #f5c6c0; border-radius: 12rpx; }
.card-status { font-size: 24rpx; }
.card-status.completed { color: #4caf50; }
.card-status.in_progress { color: #ff9800; }
.card-status.interrupted { color: #999; }
.card-score { display: flex; align-items: baseline; }
.score-num { font-size: 34rpx; font-weight: 700; color: #5B8FF9; }
.score-grade { margin-left: 8rpx; font-size: 22rpx; font-weight: 600; color: #fff; background: #5B8FF9; padding: 2rpx 12rpx; border-radius: 12rpx; }
.score-grade.g-S { background: #f5576c; }
.score-grade.g-A { background: #ff9800; }
.score-grade.g-B { background: #5B8FF9; }
.score-grade.g-C { background: #9e9e9e; }
.score-grade.g-D { background: #bdbdbd; }
.loading { text-align: center; padding: 60rpx; color: #999; }
</style>
