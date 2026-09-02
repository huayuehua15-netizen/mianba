<template>
  <view class="page">
    <!-- 页头 -->
    <view class="page-head">
      <text class="page-title">我的</text>
      <text class="page-sub">记录每一次学习成长</text>
    </view>

    <!-- 身份卡：未登录引导登录，已登录展示资料 -->
    <view class="hero-card glass-panel">
      <view class="hero-top" @click="goEditProfile">
        <view class="avatar-wrap">
          <view v-if="!effectiveAvatar" class="avatar-letter">{{ avatarLetter }}</view>
          <image v-else class="avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
          <view class="avatar-edit-badge" v-if="userStore.isLoggedIn">编辑</view>
        </view>
        <view class="hero-info">
          <template v-if="userStore.isLoggedIn">
            <text class="nickname">{{ userStore.userInfo?.nickname || '微信用户' }}</text>
            <text class="bio">{{ userStore.userInfo?.bio || '这个人很懒，什么都没留下~' }}</text>
          </template>
          <template v-else>
            <text class="nickname">未登录</text>
            <text class="bio">登录后同步面试记录与评分报告</text>
          </template>
        </view>
        <text class="hero-arrow">›</text>
      </view>

      <view class="streak-badge" v-if="userStore.stats?.streak_days">
        <image class="streak-icon" :src="ICONS.calendar" mode="aspectFit" />
        <text class="streak-text">已连续练习 {{ userStore.stats.streak_days }} 天</text>
      </view>
    </view>

    <!-- 成长数据：2×2 四宫格信息图风格 -->
    <view class="stats-grid">
      <view class="stat-card" :class="'c' + (1)" @click="goHistory">
        <text class="stat-icon" :style="{ background: '#EEF6FF' }">🎙</text>
        <view class="stat-info">
          <text class="stat-label">面试次数</text>
          <text class="stat-num">{{ userStore.stats?.total_interviews || 0 }}</text>
        </view>
      </view>
      <view class="stat-card" :class="'c' + (2)" @click="goStats">
        <text class="stat-icon" :style="{ background: '#F3EEFF' }">🏷</text>
        <view class="stat-info">
          <text class="stat-label">平均分</text>
          <text class="stat-num">{{ userStore.stats?.average_score || '--' }}</text>
        </view>
      </view>
      <view class="stat-card" :class="'c' + (3)" @click="goStats">
        <text class="stat-icon" :style="{ background: '#E8F8F0' }">⏱</text>
        <view class="stat-info">
          <text class="stat-label">练习时长</text>
          <text class="stat-num">{{ Math.round((userStore.stats?.total_practice_minutes || 0) / 60) || 0 }}<text class="stat-unit">h</text></text>
        </view>
      </view>
      <view class="stat-card" :class="'c' + (4)" @click="goStats">
        <text class="stat-icon" :style="{ background: '#FFEAF0' }">🔥</text>
        <view class="stat-info">
          <text class="stat-label">连续天数</text>
          <text class="stat-num">{{ userStore.stats?.streak_days || 0 }}<text class="stat-unit">天</text></text>
        </view>
      </view>
    </view>

    <!-- 常用功能 -->
    <view class="section">
      <view class="section-head">
        <text class="section-title">常用功能</text>
        <text class="section-more" @click="goHistory">查看全部 ›</text>
      </view>
      <view class="grid glass-panel">
        <view class="grid-item" @click="goQuickPractice">
          <view class="grid-icon" style="background: #FFEAF0;"><image class="grid-icon-img" :src="ICONS.zap" mode="aspectFit" /></view>
          <text class="grid-text">快速练习</text>
        </view>
        <view class="grid-item" @click="goPositions">
          <view class="grid-icon" style="background: #EAF3FF;"><image class="grid-icon-img" :src="ICONS.briefcase" mode="aspectFit" /></view>
          <text class="grid-text">岗位库</text>
        </view>
        <view class="grid-item" @click="goCustomQuestions">
          <view class="grid-icon" style="background: #F3EEFF;"><image class="grid-icon-img" :src="ICONS['file-text']" mode="aspectFit" /></view>
          <text class="grid-text">自定义题目</text>
        </view>
        <view class="grid-item" @click="goStats">
          <view class="grid-icon" style="background: #E8F8F0;"><image class="grid-icon-img" :src="ICONS['setting-grid']" mode="aspectFit" /></view>
          <text class="grid-text">统计分析</text>
        </view>
      </view>
    </view>

    <!-- 设置与偏好 -->
    <view class="menu-group">
      <text class="group-title">设置与偏好</text>
      <view class="menu-list glass-panel">
        <view class="menu-item" @click="goSettings">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS.setting" mode="aspectFit" /><text class="menu-text">全部设置</text></view>
          <view class="menu-extra">
            <text class="menu-extra-text">{{ settingsHint }}</text>
            <text class="menu-arrow">›</text>
          </view>
        </view>
        <view class="menu-item">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS.volume" mode="aspectFit" /><text class="menu-text">语音播报</text></view>
          <switch :checked="voiceBroadcast" @change="onSwitchVoice" color="#C8B6FF" />
        </view>
        <view class="menu-item">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS.bell" mode="aspectFit" /><text class="menu-text">震动反馈</text></view>
          <switch :checked="haptic" @change="onSwitchHaptic" color="#C8B6FF" />
        </view>
      </view>
    </view>

    <!-- 服务与支持 -->
    <view class="menu-group">
      <text class="group-title">服务与支持</text>
      <view class="menu-list glass-panel">
        <view class="menu-item" @click="goHelp">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS['help-circle']" mode="aspectFit" /><text class="menu-text">帮助与反馈</text></view>
          <text class="menu-arrow">›</text>
        </view>
        <view class="menu-item" @click="goAbout">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS['info-circle']" mode="aspectFit" /><text class="menu-text">关于面霸AI</text></view>
          <view class="menu-extra"><text class="menu-extra-text">v1.0.0</text><text class="menu-arrow">›</text></view>
        </view>
        <view class="menu-item" @click="clearCache">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS.trash" mode="aspectFit" /><text class="menu-text">清除缓存</text></view>
          <view class="menu-extra"><text class="menu-extra-text">{{ cacheSize }}</text><text class="menu-arrow">›</text></view>
        </view>
      </view>
    </view>

    <!-- 数据管理 -->
    <view class="menu-group">
      <text class="group-title">数据管理</text>
      <view class="menu-list glass-panel">
        <view class="menu-item" @click="onClearMyData">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS['man-delete']" mode="aspectFit" /><text class="menu-text danger">清空我的数据</text></view>
          <text class="menu-arrow">›</text>
        </view>
      </view>
    </view>

    <!-- 退出登录 -->
    <view class="logout-btn" @click="onLogout" v-if="userStore.isLoggedIn">退出登录</view>
    <view class="footer-space"></view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useUserStore } from '@/store/modules/user'
import { clearMyData } from '@/api/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()
const voiceBroadcast = ref(true)
const haptic = ref(true)
const avatarError = ref(false)
const cacheSize = ref('0 B')

const effectiveAvatar = computed(() => {
  if (avatarError.value) return ''
  return userStore.userInfo?.avatar_url || ''
})
const avatarLetter = computed(() => {
  const n = userStore.userInfo?.nickname || ''
  return n ? n.trim().charAt(0).toUpperCase() : '我'
})
const settingsHint = computed(() => {
  const parts = []
  if (!voiceBroadcast.value) parts.push('静音')
  if (!haptic.value) parts.push('无震动')
  return parts.length ? parts.join(' · ') : '已开启全部'
})

const onAvatarError = () => { avatarError.value = true }

// 语音/震动偏好：读取并持久化到本地存储
const loadSettings = () => {
  const vb = uni.getStorageSync('voiceBroadcast')
  voiceBroadcast.value = vb === '' || vb === null || vb === undefined ? true : !!vb
  const hp = uni.getStorageSync('haptic')
  haptic.value = hp === '' || hp === null || hp === undefined ? true : !!hp
}
const persistVoice = () => uni.setStorageSync('voiceBroadcast', voiceBroadcast.value)
const persistHaptic = () => uni.setStorageSync('haptic', haptic.value)
const onSwitchVoice = (e) => { voiceBroadcast.value = e.detail.value; persistVoice() }
const onSwitchHaptic = (e) => { haptic.value = e.detail.value; persistHaptic() }

const goEditProfile = () => uni.navigateTo({ url: '/pages/profile-edit/index' })
const goCustomQuestions = () => uni.navigateTo({ url: '/pages/custom-questions/index' })
const goHistory = () => uni.switchTab({ url: '/pages/history/index' })
const goStats = () => uni.switchTab({ url: '/pages/stats/index' })
const goSettings = () => uni.navigateTo({ url: '/pages/settings/index' })
const goHelp = () => uni.navigateTo({ url: '/pages/help/index' })
const goAbout = () => uni.navigateTo({ url: '/pages/about/index' })
const goQuickPractice = () => uni.navigateTo({ url: '/pages/quick-practice/index' })
const goPositions = () => uni.navigateTo({ url: '/pages/positions/index' })

// 估算缓存大小（uni.storage 是同步 API，简单遍历 keys 长度估算）
const calcCacheSize = () => {
  try {
    const info = uni.getStorageInfoSync()
    const keys = info.keys || []
    let total = 0
    keys.forEach(k => {
      try {
        const v = uni.getStorageSync(k)
        // 对象/数组没有 length，直接取会得到 undefined → total 变 NaN。统一序列化后量长度。
        const str = typeof v === 'string' ? v : JSON.stringify(v || '')
        total += str.length
      } catch (e) { /* 单个 key 读取失败不阻塞统计 */ }
    })
    if (total < 1024) cacheSize.value = `${total} B`
    else if (total < 1024 * 1024) cacheSize.value = `${(total / 1024).toFixed(1)} KB`
    else cacheSize.value = `${(total / 1024 / 1024).toFixed(2)} MB`
  } catch (e) {
    cacheSize.value = '--'
  }
}

const clearCache = () => {
  uni.showModal({
    title: '清除缓存',
    content: '确定清除本地缓存吗？将仅清理本机存储，不影响你的面试数据。',
    success: (res) => {
      if (!res.confirm) return
      try {
        // 仅清理非业务 key（保留登录态、用户设置、自定义题目等）
        const safeKeys = ['token', 'userInfo', 'voiceBroadcast', 'haptic', 'fontSize', 'theme', 'keepProgress', 'current_custom_questions', 'interview_progress', 'wxUserInfo']
        const info = uni.getStorageInfoSync()
        ;(info.keys || []).forEach(k => { if (!safeKeys.includes(k)) try { uni.removeStorageSync(k) } catch (e) {} })
        calcCacheSize()
        uni.showToast({ title: '已清除', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: '清除失败', icon: 'none' })
      }
    }
  })
}

const onClearMyData = () => {
  uni.showModal({
    title: '清空我的数据',
    content: '将永久删除你在面霸AI的全部面试记录与评分报告，且不可恢复。确定继续吗？',
    confirmColor: '#E0637A',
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

const loggingOut = ref(false)
const onLogout = () => {
  // 防重复点击：连点会触发多次登出/重拉起
  if (loggingOut.value) return
  uni.showModal({
    title: '退出登录',
    content: '确定退出当前账号吗？',
    success: (res) => {
      if (!res.confirm) return
      loggingOut.value = true
      try {
        // 必须走 store 的 logout()：isLoggedIn 是 getter（派生自 token），
        // 直接 userStore.isLoggedIn = false 属于给计算属性赋值，会被静默忽略。
        userStore.logout()
        uni.removeStorageSync('wxUserInfo')
        uni.reLaunch({ url: '/pages/index/index' })
      } catch (e) {
        loggingOut.value = false
        uni.showToast({ title: '操作失败', icon: 'none' })
      }
    }
  })
}

onMounted(() => {
  loadSettings()
  calcCacheSize()
  if (userStore.isLoggedIn) {
    userStore.fetchStats()
  }
})
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  padding: calc(var(--status-bar-height) + 24rpx) 32rpx 48rpx;
  background: $bg-page;
}

/* 页头 */
.page-head { padding: 20rpx 8rpx 32rpx; }
.page-title {
  display: block;
  font-family: $font-serif;
  font-size: 56rpx;
  font-weight: $weight-black;
  color: $ink;
  letter-spacing: -1rpx;
  line-height: 1.1;
}
.page-sub {
  display: block;
  font-size: 24rpx;
  color: $text-3;
  margin-top: 12rpx;
}

/* 身份卡 */
.hero-card {
  padding: 32rpx 28rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-lg;
}
.hero-top { display: flex; align-items: center; }
.avatar-wrap {
  position: relative;
  width: 120rpx;
  height: 120rpx;
  border-radius: 50%;
  background: $accent;
  border: 4rpx solid #fff;
  margin-right: 24rpx;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.avatar-letter {
  color: #fff;
  font-family: $font-serif;
  font-size: 60rpx;
  font-weight: $weight-heavy;
  line-height: 1;
}
.avatar-img { width: 100%; height: 100%; }
.avatar-edit-badge {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(58, 58, 82, 0.85);
  color: #fff;
  font-size: 18rpx;
  padding: 2rpx 12rpx;
  border-radius: $radius-pill;
  line-height: 1.4;
}
.hero-info { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.nickname {
  font-family: $font-serif;
  font-size: 40rpx;
  font-weight: $weight-bold;
  color: $ink;
  letter-spacing: -0.5rpx;
}
.bio {
  font-size: 22rpx;
  color: $text-3;
  margin-top: 6rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hero-arrow {
  font-size: 40rpx;
  color: $text-3;
  margin-left: 12rpx;
  flex-shrink: 0;
  line-height: 1;
}
.streak-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin-top: 20rpx;
  padding: 8rpx 16rpx;
  background: $accent-soft;
  border-radius: $radius-pill;
}
.streak-icon { width: 28rpx; height: 28rpx; flex-shrink: 0; }
.streak-text { font-size: 22rpx; color: $accent; font-weight: $weight-medium; }

/* 2×2 统计网格：信息图风格 */
.stats-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 20rpx;
  margin-bottom: 32rpx;
}
.stat-card {
  width: calc(50% - 10rpx);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  padding: 28rpx 24rpx;
  border-radius: $radius-lg;
  background: $bg-muted;
  border: 1rpx solid $border-glass;
}
.stat-card:active { opacity: 0.7; }
.stat-icon {
  width: 72rpx;
  height: 72rpx;
  border-radius: 24rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 36rpx;
  margin-right: 20rpx;
  flex-shrink: 0;
}
.stat-info { display: flex; flex-direction: column; min-width: 0; }
.stat-label { font-size: 22rpx; color: $text-3; }
.stat-num {
  font-family: $font-serif;
  font-size: 48rpx;
  font-weight: $weight-black;
  color: $ink;
  line-height: 1.1;
  margin-top: 6rpx;
  font-variant-numeric: tabular-nums;
}
.stat-unit { font-size: 22rpx; margin-left: 2rpx; }

/* 区块通用 */
.section { margin-bottom: 28rpx; }
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14rpx;
  padding: 0 8rpx;
}
.section-title,
.group-title {
  display: block;
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: $text-3;
  letter-spacing: 2rpx;
}
.section-more { font-size: 24rpx; color: $accent; }

/* 功能宫格 */
.grid {
  display: flex;
  padding: 32rpx 12rpx;
  border-radius: $radius-lg;
}
.grid-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14rpx;
}
.grid-item:active { opacity: 0.65; }
.grid-icon {
  width: 100rpx;
  height: 100rpx;
  border-radius: 30rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}
.grid-icon-img { width: 48rpx; height: 48rpx; }
.grid-text { font-size: 24rpx; color: $text-2; font-weight: $weight-medium; }

/* 菜单组 */
.menu-group { margin-bottom: 28rpx; }
.menu-list { border-radius: $radius-lg; overflow: hidden; }
.menu-item {
  display: flex;
  align-items: center;
  padding: 28rpx;
  border-bottom: 1rpx solid $border-glass;
}
.menu-item:last-child { border-bottom: none; }
.menu-item:active { background: rgba(200, 182, 255, 0.1); }
.menu-lead { flex: 1; display: flex; align-items: center; gap: 20rpx; min-width: 0; }
.menu-icon { width: 38rpx; height: 38rpx; flex-shrink: 0; }
.menu-text { font-size: 30rpx; color: $ink; font-weight: $weight-medium; }
.menu-text.danger { color: #E0637A; }
.menu-arrow { font-size: 32rpx; color: $text-4; flex-shrink: 0; }
.menu-extra { display: flex; align-items: center; gap: 8rpx; }
.menu-extra-text { font-size: 24rpx; color: $text-3; }

/* 退出登录 */
.logout-btn {
  margin-top: 24rpx;
  padding: 20rpx 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  color: #E0637A;
  font-weight: $weight-semibold;
  letter-spacing: 2rpx;
}
.logout-btn:active { opacity: 0.55; }
.footer-space { height: 40rpx; }
</style>