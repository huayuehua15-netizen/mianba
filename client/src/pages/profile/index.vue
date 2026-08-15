<template>
  <view class="page">
    <view class="profile-header">
      <image class="avatar" :src="userStore.userInfo?.avatar_url || '/static/default-avatar.png'" mode="aspectFill" />
      <text class="nickname">{{ userStore.userInfo?.nickname || '未登录' }}</text>
      <text class="stats">累计 {{ userStore.stats?.total_interviews || 0 }} 场面试 · 平均分 {{ userStore.stats?.average_score || '--' }}</text>
    </view>
    <view class="menu-list">
      <view class="menu-item" @click="goCustomQuestions">
        <text class="menu-icon">📝</text><text class="menu-text">我的自定义题目</text><text class="menu-arrow">›</text>
      </view>
      <view class="menu-item" @click="toggleVoiceBroadcast">
        <text class="menu-icon">🔊</text><text class="menu-text">语音播报</text>
        <switch :checked="voiceBroadcast" @change="onSwitchVoice" color="#5B8FF9" />
      </view>
      <view class="menu-item" @click="clearCache">
        <text class="menu-icon">🗑️</text><text class="menu-text">清除缓存</text><text class="menu-arrow">›</text>
      </view>
      <view class="menu-item" @click="onClearMyData">
        <text class="menu-icon">⚠️</text><text class="menu-text danger">清空我的数据</text><text class="menu-arrow">›</text>
      </view>
      <view class="menu-item" @click="showAbout">
        <text class="menu-icon">ℹ️</text><text class="menu-text">关于面霸AI</text><text class="menu-arrow">›</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useUserStore } from '@/store/modules/user'
import { clearMyData } from '@/api/user'

const userStore = useUserStore()
const voiceBroadcast = ref(true)

// 语音播报开关：读取并持久化到本地存储
const loadVoiceSetting = () => {
  const stored = uni.getStorageSync('voiceBroadcast')
  voiceBroadcast.value = stored === '' || stored === null || stored === undefined ? true : !!stored
}
const persistVoice = () => uni.setStorageSync('voiceBroadcast', voiceBroadcast.value)
const toggleVoiceBroadcast = () => { voiceBroadcast.value = !voiceBroadcast.value; persistVoice() }
const onSwitchVoice = (e) => { voiceBroadcast.value = e.detail.value; persistVoice() }

const goCustomQuestions = () => uni.navigateTo({ url: '/pages/custom-questions/index' })
const clearCache = () => {
  uni.showModal({ title: '清除缓存', content: '确定清除本地缓存吗？', success: (res) => { if (res.confirm) { uni.clearStorageSync(); uni.showToast({ title: '已清除', icon: 'success' }) } } })
}
const onClearMyData = () => {
  uni.showModal({
    title: '清空我的数据',
    content: '将永久删除你在面霸AI的全部面试记录与评分报告，且不可恢复。确定继续吗？',
    confirmColor: '#e54d42',
    success: async (res) => {
      if (!res.confirm) return
      try {
        uni.showLoading({ title: '删除中...' })
        await clearMyData()
        uni.hideLoading()
        uni.showToast({ title: '已全部清除', icon: 'success' })
        userStore.fetchStats()
      } catch (e) {
        uni.hideLoading()
        uni.showToast({ title: e.message || '操作失败', icon: 'none' })
      }
    }
  })
}
const showAbout = () => uni.showModal({ title: '面霸AI', content: 'AI驱动的实时面试模拟小程序\n版本 1.0.0', showCancel: false })

onMounted(() => { loadVoiceSetting(); if (userStore.isLoggedIn) userStore.fetchStats() })
</script>

<style lang="scss" scoped>
.page { padding-bottom: 40rpx; }
.profile-header { background: linear-gradient(135deg, #5B8FF9, #7B61FF); padding: 60rpx 24rpx 40rpx; display: flex; flex-direction: column; align-items: center; }
.avatar { width: 120rpx; height: 120rpx; border-radius: 50%; border: 4rpx solid #fff; margin-bottom: 16rpx; }
.nickname { font-size: 34rpx; font-weight: 600; color: #fff; }
.stats { font-size: 24rpx; color: rgba(255,255,255,0.8); margin-top: 8rpx; }
.menu-list { margin: 24rpx; background: #fff; border-radius: 16rpx; overflow: hidden; }
.menu-item { display: flex; align-items: center; padding: 28rpx 24rpx; border-bottom: 1rpx solid #f5f5f5; }
.menu-item:last-child { border-bottom: none; }
.menu-icon { font-size: 32rpx; margin-right: 16rpx; }
.menu-text { flex: 1; font-size: 28rpx; color: #333; }
.menu-text.danger { color: #e54d42; }
.menu-arrow { font-size: 32rpx; color: #ccc; }
</style>
