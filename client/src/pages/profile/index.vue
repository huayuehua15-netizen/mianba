<template>
  <view class="page">
    <!-- 身份 Hero：头像与昵称横向排布，身份区有存在感 -->
    <view class="hero" @click="onHeroTap">
      <view class="hero-bg"></view>
      <view class="hero-main">
        <view class="avatar-wrap">
          <view v-if="!effectiveAvatar" class="avatar-letter">{{ avatarLetter }}</view>
          <image v-else class="avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
          <view class="avatar-edit" v-if="userStore.isLoggedIn">
            <image class="avatar-edit-icon" :src="ICONS['edit-pen']" mode="aspectFit" />
          </view>
        </view>
        <view class="hero-info">
          <template v-if="userStore.isLoggedIn">
            <text class="nickname">{{ userStore.userInfo?.nickname || '微信用户' }}</text>
            <text class="bio">{{ userStore.userInfo?.bio || '这个人很懒，什么都没留下~' }}</text>
          </template>
          <template v-else>
            <text class="nickname">未登录</text>
            <text class="bio">点击登录，同步面试记录与评分报告</text>
          </template>
        </view>
      </view>
      <view class="hero-foot" v-if="userStore.isLoggedIn">
        <view class="streak-pill">
          <image class="streak-icon" :src="ICONS.calendar" mode="aspectFit" />
          <text>已连续练习 {{ userStore.stats?.streak_days || 0 }} 天</text>
        </view>
        <view class="edit-pill">
          <image class="edit-icon" :src="ICONS['edit-pen-white']" mode="aspectFit" />
          <text>编辑资料</text>
        </view>
      </view>
    </view>

    <!-- 数据看板：平均分大圆环 + 三数据 -->
    <view class="board glass-panel">
      <view class="board-score">
        <score-circle :score="avgScore" :grade="gradeText" />
      </view>
      <view class="board-stats">
        <view class="board-item" @click="goHistory">
          <text class="board-num">{{ userStore.stats?.total_interviews || 0 }}</text>
          <text class="board-label">累计面试</text>
        </view>
        <view class="board-item" @click="goStats">
          <text class="board-num">{{ practiceHours }}<text class="board-unit">h</text></text>
          <text class="board-label">练习时长</text>
        </view>
        <view class="board-item" @click="goStats">
          <text class="board-num">{{ userStore.stats?.total_questions_answered || 0 }}</text>
          <text class="board-label">答题总数</text>
        </view>
      </view>
      <view v-if="!userStore.isLoggedIn" class="board-login" @click="goLogin">
        登录后查看完整成长数据
      </view>
    </view>

    <!-- 学习入口 -->
    <view class="section">
      <view class="section-head">
        <text class="section-title">开始学习</text>
      </view>
      <view class="entry-grid glass-panel">
        <view class="entry-item" @click="goQuickPractice">
          <view class="entry-icon" style="background: #FFEAF0;"><image class="entry-icon-img" :src="ICONS.zap" mode="aspectFit" /></view>
          <text class="entry-text">快速练习</text>
        </view>
        <view class="entry-item" @click="goPositions">
          <view class="entry-icon" style="background: #EAF3FF;"><image class="entry-icon-img" :src="ICONS.briefcase" mode="aspectFit" /></view>
          <text class="entry-text">岗位库</text>
        </view>
        <view class="entry-item" @click="goCustomQuestions">
          <view class="entry-icon" style="background: #F3EEFF;"><image class="entry-icon-img" :src="ICONS['file-text']" mode="aspectFit" /></view>
          <text class="entry-text">自定义题目</text>
        </view>
        <view class="entry-item" @click="goHistory">
          <view class="entry-icon" style="background: #EFF8F0;"><image class="entry-icon-img" :src="ICONS.order" mode="aspectFit" /></view>
          <text class="entry-text">面试记录</text>
        </view>
      </view>
    </view>

    <!-- 设置与服务：一张卡 -->
    <view class="section">
      <view class="section-head">
        <text class="section-title">更多</text>
      </view>
      <view class="menu-card glass-panel">
        <view class="menu-item" @click="goSettings">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS.setting" mode="aspectFit" /><text class="menu-text">设置</text></view>
          <view class="menu-extra">
            <text class="menu-extra-text">{{ settingsHint }}</text>
            <text class="menu-arrow">›</text>
          </view>
        </view>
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
        <view class="menu-item" @click="onClearMyData">
          <view class="menu-lead"><image class="menu-icon" :src="ICONS['man-delete']" mode="aspectFit" /><text class="menu-text danger">清空我的数据</text></view>
          <text class="menu-arrow">›</text>
        </view>
      </view>
    </view>

    <!-- 退出登录：白卡红字，与上方菜单卡同构 -->
    <view class="logout-btn" hover-class="logout-btn-press" @click="onLogout" v-if="userStore.isLoggedIn">
      <image class="logout-icon" :src="ICONS['log-out']" mode="aspectFit" />
      <text>退出登录</text>
    </view>
    <view class="footer-space"></view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import { clearMyData } from '@/api/user'
import { ICONS } from '@/utils/svg-icons'
import ScoreCircle from '@/components/score-circle/score-circle.vue'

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
const practiceHours = computed(() => {
  const minutes = userStore.stats?.total_practice_minutes || 0
  return Math.round(minutes / 60) || 0
})
const avgScore = computed(() => {
  const s = userStore.stats?.average_score
  return s && !Number.isNaN(s) ? s : '--'
})
const gradeText = computed(() => {
  const s = userStore.stats?.average_score
  if (!s || Number.isNaN(s)) return '—' // 未达成等级，占位
  if (s >= 90) return 'S'
  if (s >= 80) return 'A'
  if (s >= 70) return 'B'
  if (s >= 60) return 'C'
  return 'D'
})
// 后端 stats.heatmap 数据仅统计页使用，此处不再引用
const settingsHint = computed(() => {
  const parts = []
  if (!voiceBroadcast.value) parts.push('静音')
  if (!haptic.value) parts.push('无震动')
  return parts.length ? parts.join(' · ') : '已开启全部'
})

const onAvatarError = () => { avatarError.value = true }

// 语音/震动偏好：状态由设置页写入，这里仅读取用于提示文案
const loadSettings = () => {
  const vb = uni.getStorageSync('voiceBroadcast')
  voiceBroadcast.value = vb === '' || vb === null || vb === undefined ? true : !!vb
  const hp = uni.getStorageSync('haptic')
  haptic.value = hp === '' || hp === null || hp === undefined ? true : !!hp
}

const onHeroTap = () => {
  if (userStore.isLoggedIn) return uni.navigateTo({ url: '/pages/profile-edit/index' })
  // 未登录（含刚退出登录）：点身份区 = 显式登录（force 会清除「已退出」标记）
  uni.showLoading({ title: '登录中...' })
  userStore.wxLogin(true)
    .then(() => userStore.fetchStats())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => uni.hideLoading())
}
const goLogin = () => onHeroTap()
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
        const safeKeys = ['token', 'userInfo', 'voiceBroadcast', 'haptic', 'fontSize', 'theme', 'keepProgress', 'current_custom_questions', 'custom_questions', 'mianba_privacy_agreed', 'interview_progress', 'wxUserInfo']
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
})

// tab 页每次切回都刷新统计（与首页/统计页统一）；首次进入时 onShow 晚于 onMounted 触发，天然覆盖首屏
onShow(() => {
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

/* ===== 身份 Hero：浅紫实底，身份有存在感 ===== */
.hero {
  position: relative;
  overflow: hidden;
  border-radius: $radius-xl;
  padding: 40rpx 32rpx 28rpx;
  margin-bottom: 24rpx;
  background: rgba(200, 182, 255, 0.22);
  border: 1rpx solid rgba(200, 182, 255, 0.35);
}
.hero-bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 12% 10%, rgba(255, 255, 255, 0.85) 0%, transparent 45%),
    radial-gradient(circle at 92% 20%, rgba(255, 181, 197, 0.35) 0%, transparent 40%);
  pointer-events: none;
}
/* 头像 + 昵称信息横向排布，是个人主页的标准构图 */
.hero-main {
  position: relative;
  display: flex;
  align-items: center;
  gap: 28rpx;
}
.avatar-wrap {
  position: relative;
  flex-shrink: 0;
  width: 128rpx;
  height: 128rpx;
  border-radius: 50%;
  background: #fff;
  border: 6rpx solid rgba(255, 255, 255, 0.9);
  box-shadow: $shadow-pop;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  box-sizing: border-box;
}
.avatar-letter {
  color: $accent-deep;
  font-size: 56rpx;
  font-weight: $weight-heavy;
  line-height: 1;
}
.avatar-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
}
.avatar-edit {
  position: absolute;
  right: -6rpx;
  bottom: -6rpx;
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: #fff;
  border: 3rpx solid #fff;
  box-shadow: 0 2rpx 8rpx rgba(150, 140, 180, 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
}
.avatar-edit-icon { width: 26rpx; height: 26rpx; }
.hero-info {
  flex: 1;
  min-width: 0;
}
.nickname {
  display: block;
  font-size: 40rpx;
  font-weight: $weight-black;
  color: $ink;
  letter-spacing: -0.5rpx;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bio {
  display: block;
  margin-top: 10rpx;
  font-size: 24rpx;
  color: $text-3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hero-foot {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-top: 24rpx;
}
.streak-pill,
.edit-pill {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 20rpx;
  border-radius: $radius-pill;
  font-size: 22rpx;
  font-weight: $weight-medium;
}
.streak-pill { background: rgba(255, 255, 255, 0.85); color: $accent-deep; }
.streak-icon { width: 26rpx; height: 26rpx; }
.edit-pill { background: $accent; color: #fff; }
.edit-icon { width: 24rpx; height: 24rpx; }

/* ===== 数据看板 ===== */
.board {
  display: flex;
  align-items: center;
  padding: 28rpx 32rpx;
  margin-bottom: 28rpx;
}
.board-score { flex-shrink: 0; }
.board-stats {
  flex: 1;
  display: flex;
  margin-left: 16rpx;
}
.board-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
  padding: 12rpx 0;
}
.board-item:active { opacity: 0.55; }
.board-num {
  font-size: 36rpx;
  font-weight: $weight-black;
  color: $ink;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.board-unit { font-size: 22rpx; font-weight: $weight-regular; color: $text-2; }
.board-label { font-size: 20rpx; color: $text-3; }
.board-login {
  margin-top: 20rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid $border-glass;
  text-align: center;
  font-size: 24rpx;
  color: $accent-deep;
}

/* ===== 区块通用 ===== */
.section { margin-bottom: 28rpx; }
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 14rpx;
  padding: 0 8rpx;
}
.section-title {
  font-size: 28rpx;
  font-weight: $weight-bold;
  color: $ink;
}
.section-sub { font-size: 22rpx; color: $text-3; }
.section-more { font-size: 22rpx; color: $accent; }

/* 学习入口宫格 */
.entry-grid {
  display: flex;
  padding: 32rpx 12rpx;
  border-radius: $radius-lg;
}
.entry-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14rpx;
}
.entry-item:active { opacity: 0.65; }
.entry-icon {
  width: 92rpx;
  height: 92rpx;
  border-radius: 32rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.entry-icon-img { width: 44rpx; height: 44rpx; }
.entry-text { font-size: 24rpx; color: $text-2; font-weight: $weight-medium; }

/* 菜单卡 */
.menu-card {
  border-radius: $radius-lg;
  overflow: hidden;
}
.menu-item {
  display: flex;
  align-items: center;
  padding: 28rpx;
  border-bottom: 1rpx solid $border-glass;
}
.menu-item:last-child { border-bottom: none; }
.menu-item:active { background: rgba(200, 182, 255, 0.1); }
.menu-lead { flex: 1; display: flex; align-items: center; gap: 20rpx; min-width: 0; }
.menu-icon { width: 40rpx; height: 40rpx; flex-shrink: 0; }
.menu-text { font-size: 28rpx; color: $ink; font-weight: $weight-medium; }
.menu-text.danger { color: #E0637A; }
.menu-arrow { font-size: 32rpx; color: $text-4; flex-shrink: 0; }
.menu-extra { display: flex; align-items: center; gap: 8rpx; }
.menu-extra-text { font-size: 22rpx; color: $text-3; }

/* 退出登录：白卡红字，按压转浅红底，与上方菜单卡同构 */
.logout-btn {
  margin-top: 36rpx;
  height: 96rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  background: #FFFFFF;
  border: 1rpx solid rgba(224, 99, 122, 0.28);
  border-radius: $radius-lg;
  box-shadow: $shadow-card;
  font-size: 28rpx;
  color: #E0637A;
  font-weight: $weight-semibold;
  letter-spacing: 2rpx;
  box-sizing: border-box;
  transition: background 0.2s ease;
}
.logout-btn-press { background: #FFF1F3 !important; }
.logout-icon { width: 36rpx; height: 36rpx; flex-shrink: 0; }
.footer-space { height: 40rpx; }
</style>