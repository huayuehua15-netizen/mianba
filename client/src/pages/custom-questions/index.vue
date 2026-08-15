<template>
  <view class="page">
    <view class="add-btn" @click="showAdd = true">+ 新建自定义题目</view>
    <view class="list" v-if="list.length > 0">
      <view class="item" v-for="(item, idx) in list" :key="idx">
        <text class="item-name">{{ item.position_name }}</text>
        <text class="item-count">{{ item.questions.length }}道题</text>
        <view class="item-actions">
          <text class="action-btn" @click="useItem(item)">使用</text>
          <text class="action-btn delete" @click="deleteItem(idx)">删除</text>
        </view>
      </view>
    </view>
    <empty-state v-else icon="📝" text="还没有自定义题目，创建一个开始练习" />

    <!-- 新建弹窗 -->
    <u-popup v-model="showAdd" mode="bottom" border-radius="24">
      <view class="popup-content">
        <text class="popup-title">新建自定义题目</text>
        <input class="popup-input" v-model="newItem.position_name" placeholder="岗位/场景名称" />
        <textarea class="popup-textarea" v-model="newQuestionsText" placeholder="每行输入一道题目" auto-height />
        <view class="popup-actions">
          <text class="popup-btn cancel" @click="showAdd = false">取消</text>
          <text class="popup-btn confirm" @click="addItem">保存</text>
        </view>
      </view>
    </u-popup>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import EmptyState from '@/components/empty-state/empty-state.vue'

const list = ref([])
const showAdd = ref(false)
const newItem = ref({ position_name: '', questions: [] })
const newQuestionsText = ref('')

const loadData = () => {
  const saved = uni.getStorageSync('custom_questions')
  list.value = saved ? JSON.parse(saved) : []
}

const addItem = () => {
  if (!newItem.value.position_name.trim()) { uni.showToast({ title: '请输入名称', icon: 'none' }); return }
  const questions = newQuestionsText.value.split('\n').filter(q => q.trim())
  if (questions.length === 0) { uni.showToast({ title: '请输入至少一道题', icon: 'none' }); return }
  list.value.unshift({ ...newItem.value, questions })
  uni.setStorageSync('custom_questions', JSON.stringify(list.value))
  showAdd.value = false
  newItem.value = { position_name: '', questions: [] }
  newQuestionsText.value = ''
  uni.showToast({ title: '创建成功', icon: 'success' })
}

const deleteItem = (idx) => {
  uni.showModal({ title: '删除', content: '确定删除这组题目吗？', success: (res) => {
    if (res.confirm) { list.value.splice(idx, 1); uni.setStorageSync('custom_questions', JSON.stringify(list.value)) }
  }})
}

const useItem = (item) => {
  uni.setStorageSync('current_custom_questions', JSON.stringify(item))
  uni.navigateTo({ url: '/pages/interview-config/index' })
}

onMounted(loadData)
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; }
.add-btn { background: linear-gradient(135deg, #5B8FF9, #7B61FF); color: #fff; text-align: center; padding: 24rpx; border-radius: 12rpx; font-size: 28rpx; margin-bottom: 20rpx; }
.list { display: flex; flex-direction: column; gap: 12rpx; }
.item { background: #fff; border-radius: 12rpx; padding: 24rpx; }
.item-name { font-size: 30rpx; font-weight: 600; color: #1a1a1a; display: block; }
.item-count { font-size: 24rpx; color: #999; margin-top: 6rpx; display: block; }
.item-actions { display: flex; gap: 24rpx; margin-top: 12rpx; }
.action-btn { font-size: 26rpx; color: #5B8FF9; }
.action-btn.delete { color: #f44336; }
.popup-content { padding: 32rpx; }
.popup-title { font-size: 32rpx; font-weight: 600; display: block; margin-bottom: 20rpx; }
.popup-input { background: #f5f6fa; border-radius: 8rpx; padding: 20rpx; font-size: 28rpx; margin-bottom: 16rpx; }
.popup-textarea { background: #f5f6fa; border-radius: 8rpx; padding: 20rpx; font-size: 26rpx; min-height: 200rpx; width: 100%; }
.popup-actions { display: flex; gap: 20rpx; margin-top: 24rpx; }
.popup-btn { flex: 1; text-align: center; padding: 20rpx; border-radius: 8rpx; font-size: 28rpx; }
.popup-btn.cancel { background: #f5f6fa; color: #666; }
.popup-btn.confirm { background: #5B8FF9; color: #fff; }
</style>
