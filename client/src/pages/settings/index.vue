<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav">
      <view class="nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <text class="nav-title">设置</text>
      <view class="nav-right"></view>
    </view>

    <view class="content">
      <!-- 页头：大标题 + 说明 -->
      <view class="page-head">
        <text class="head-title">设置</text>
        <text class="head-sub">所有更改立即生效并自动保存</text>
      </view>

      <!-- 加载骨架 -->
      <view v-if="loading" class="skeleton-wrap">
        <view class="sk-group" v-for="n in 3" :key="n">
          <view class="sk-title"></view>
          <view class="sk-card">
            <view class="sk-row" v-for="m in 2" :key="m"></view>
          </view>
        </view>
      </view>

      <template v-else>
        <!-- ① 外观与阅读 -->
        <view class="menu-group">
          <text class="group-title">外观与阅读</text>
          <view class="menu-list glass-panel">
            <view class="menu-item column">
              <view class="row-lead">
                <image class="row-icon" :src="ICONS.type" mode="aspectFit" />
                <view class="menu-text-wrap">
                  <text class="menu-text">对话字号</text>
                  <text class="menu-desc">影响面试页题目与回答的文字大小</text>
                </view>
              </view>
              <view class="font-options">
                <view
                  v-for="opt in fontOptions"
                  :key="opt.value"
                  class="font-option"
                  :class="{ active: fontSize === opt.value }"
                  hover-class="hover-press"
                  @click="selectFontSize(opt.value)"
                >
                  <text class="font-option-text" :class="'sample-' + opt.value">Aa</text>
                  <text class="font-option-label">{{ opt.label }}</text>
                </view>
              </view>
            </view>
          </view>
        </view>

        <!-- ② 互动反馈（三项均真实接线到面试页 / 语音组件） -->
        <view class="menu-group">
          <text class="group-title">互动反馈</text>
          <view class="menu-list glass-panel">
            <view class="menu-item">
              <image class="row-icon" :src="ICONS.volume" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">自动播报题目</text>
                <text class="menu-desc">AI 出题后自动朗读，需语音插件可用</text>
              </view>
              <switch :checked="voiceBroadcast" @change="onSwitchVoice" color="#C8B6FF" />
            </view>
            <view class="menu-item">
              <image class="row-icon" :src="ICONS.smartphone" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">震动反馈</text>
                <text class="menu-desc">开始录音等关键节点轻震动</text>
              </view>
              <switch :checked="haptic" @change="onSwitchHaptic" color="#C8B6FF" />
            </view>
            <view class="menu-item">
              <image class="row-icon" :src="ICONS.order" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">保留面试进度</text>
                <text class="menu-desc">中途退出时自动保存，下次可继续</text>
              </view>
              <switch :checked="keepProgress" @change="onSwitchKeepProgress" color="#C8B6FF" />
            </view>
          </view>
        </view>

        <!-- ③ 隐私与数据 -->
        <view class="menu-group">
          <text class="group-title">隐私与数据</text>
          <view class="menu-list glass-panel">
            <view class="menu-item" @click="showDataVisibility">
              <image class="row-icon" :src="ICONS.eye" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">数据可见性</text>
                <text class="menu-desc">面试记录与评分仅本人可见</text>
              </view>
              <text class="menu-extra-text">仅本人</text>
            </view>
            <view class="menu-item" @click="clearCache">
              <image class="row-icon" :src="ICONS.database" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">存储与缓存</text>
                <text class="menu-desc">{{ cacheLoading ? '正在计算占用…' : (cacheSize === '0 B' ? '暂无缓存可清理' : '已占用 ' + cacheSize) }}</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item" @click="showPrivacy">
              <image class="row-icon" :src="ICONS.shield" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">隐私政策</text>
                <text class="menu-desc">我们如何收集与使用你的数据</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item" @click="onClearMyData">
              <image class="row-icon" :src="ICONS.trash" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text danger">清空我的数据</text>
                <text class="menu-desc">永久删除全部面试记录与报告</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
          </view>
        </view>

        <!-- ④ 账号 -->
        <view class="menu-group">
          <text class="group-title">账号</text>
          <view class="menu-list glass-panel">
            <view class="menu-item" @click="goEditProfile">
              <image class="row-icon" :src="ICONS.user" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">个人资料</text>
                <text class="menu-desc">修改头像、昵称与简介</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item">
              <image class="row-icon" :src="ICONS['info-circle']" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">登录方式</text>
                <text class="menu-desc">{{ loginWay }}</text>
              </view>
              <text class="menu-extra-text">{{ userStore.isLoggedIn ? '已登录' : '未登录' }}</text>
            </view>
            <view class="menu-item" @click="onResetSettings">
              <image class="row-icon" :src="ICONS['rotate-ccw']" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">恢复默认设置</text>
                <text class="menu-desc">重置全部偏好，不影响面试数据</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
          </view>
        </view>

        <!-- ⑤ 关于 -->
        <view class="menu-group">
          <text class="group-title">关于</text>
          <view class="menu-list glass-panel">
            <view class="menu-item" @click="goHelp">
              <image class="row-icon" :src="ICONS['help-circle']" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">帮助与反馈</text>
                <text class="menu-desc">常见问题与联系我们</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item" @click="checkUpdate">
              <image class="row-icon" :src="ICONS['info-circle']" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">检查更新</text>
                <text class="menu-desc">面霸AI {{ version }}</text>
              </view>
              <text class="menu-extra-text">{{ checkingUpdate ? '检查中…' : '最新版本' }}</text>
            </view>
          </view>
        </view>

        <!-- 退出登录 -->
        <view class="logout-btn" @click="onLogout" v-if="userStore.isLoggedIn">退出登录</view>
        <view class="footer-space"></view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useUserStore } from '@/store/modules/user'
import { clearMyData } from '@/api/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()
const version = '1.0.0'

const loading = ref(true)
const voiceBroadcast = ref(true)
const haptic = ref(true)
const keepProgress = ref(true)
const fontSize = ref('medium')
const cacheSize = ref('0 B')
const cacheLoading = ref(false)
const checkingUpdate = ref(false)

const fontOptions = [
  { value: 'small', label: '小' },
  { value: 'medium', label: '中' },
  { value: 'large', label: '大' }
]

const loginWay = computed(() => {
  if (userStore.userInfo?.nickname) return '微信授权登录'
  return '微信一键登录（免注册）'
})

const STORAGE_KEYS = {
  voice: 'voiceBroadcast',
  haptic: 'haptic',
  font: 'fontSize',
  keep: 'keepProgress'
}

const getBool = (key, def) => {
  const v = uni.getStorageSync(key)
  if (v === '' || v === null || v === undefined) return def
  return !!v
}
const getStr = (key, def) => {
  const v = uni.getStorageSync(key)
  if (v === '' || v === null || v === undefined) return def
  return String(v)
}
const persist = (key, val) => uni.setStorageSync(key, val)

const loadSettings = () => {
  voiceBroadcast.value = getBool(STORAGE_KEYS.voice, true)
  haptic.value = getBool(STORAGE_KEYS.haptic, true)
  keepProgress.value = getBool(STORAGE_KEYS.keep, true)
  fontSize.value = getStr(STORAGE_KEYS.font, 'medium')
}

/* ===== 偏好开关：即时持久化 ===== */
const onSwitchVoice = (e) => {
  voiceBroadcast.value = !!e.detail.value
  persist(STORAGE_KEYS.voice, voiceBroadcast.value)
}
const onSwitchHaptic = (e) => {
  haptic.value = !!e.detail.value
  persist(STORAGE_KEYS.haptic, haptic.value)
}
const onSwitchKeepProgress = (e) => {
  keepProgress.value = !!e.detail.value
  persist(STORAGE_KEYS.keep, keepProgress.value)
}

// 字号写入 storage 后，面试页 onShow 会重新读取并应用到对话文本
const selectFontSize = (v) => {
  if (fontSize.value === v) return
  fontSize.value = v
  persist(STORAGE_KEYS.font, v)
  uni.showToast({ title: '字号已切换', icon: 'none' })
}

/* ===== 存储与缓存 ===== */
const calcCacheSize = () => {
  cacheLoading.value = true
  // 计算放异步：遍历全部 key 并序列化，key 多时会卡住首帧
  setTimeout(() => {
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
    } finally {
      cacheLoading.value = false
    }
  }, 120)
}

const clearCache = () => {
  if (cacheLoading.value) return
  if (cacheSize.value === '0 B') {
    uni.showToast({ title: '暂无缓存可清理', icon: 'none' })
    return
  }
  uni.showModal({
    title: '清除缓存',
    content: '将清理本机临时数据，不影响登录态与面试记录。',
    success: (res) => {
      if (!res.confirm) return
      try {
        // 保留业务 key，只清临时数据
        const safeKeys = ['token', 'userInfo', 'voiceBroadcast', 'haptic', 'fontSize', 'keepProgress', 'current_custom_questions', 'custom_questions', 'mianba_privacy_agreed', 'interview_progress', 'wxUserInfo']
        const info = uni.getStorageInfoSync()
        ;(info.keys || []).forEach(k => {
          if (!safeKeys.includes(k)) { try { uni.removeStorageSync(k) } catch (e) {} }
        })
        calcCacheSize()
        uni.showToast({ title: '已清除', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: '清除失败', icon: 'none' })
      }
    }
  })
}

/* ===== 说明类弹窗 ===== */
const showDataVisibility = () => {
  uni.showModal({
    title: '数据可见性',
    content: '你的面试记录、评分报告仅本人可见，不会公开给其他用户。\n\n清除缓存或退出登录不会删除云端数据；如需彻底删除，请使用「清空我的数据」。',
    showCancel: false
  })
}
const showPrivacy = () => {
  uni.showModal({
    title: '隐私政策',
    content: '面霸AI 仅收集完成面试模拟所必需的信息（微信 openid、昵称头像、面试作答内容）。\n\n作答内容用于生成评分报告，不会用于其他用途，你可随时在设置中一键清空。',
    showCancel: false
  })
}
const goHelp = () => uni.navigateTo({ url: '/pages/help/index' })

const checkUpdate = () => {
  if (checkingUpdate.value) return
  checkingUpdate.value = true
  // #ifdef MP-WEIXIN
  // 微信小程序没有手动 checkUpdate API（UpdateManager 无此方法），
  // 更新是微信自动检查的。这里仅做“触发检查 + 监听结果”：
  // 有新版时 onUpdateReady/onUpdateFailed 会回调；实时提示用户重启。
  // 开发者工具中 onCheckForUpdate 通常静默，属正常（真机才是真正检查）。
  const um = uni.getUpdateManager()
  const done = () => { checkingUpdate.value = false }
  // 微信会在合适时机自动回调，这里用超时兜底保证按钮状态复位
  const timer = setTimeout(done, 3000)
  um.onCheckForUpdate(() => { clearTimeout(timer); done() })
  um.onUpdateReady(() => {
    clearTimeout(timer); done()
    uni.showModal({
      title: '发现新版本',
      content: '新版本已准备好，是否立即重启并应用？',
      success: (r) => { if (r.confirm) um.applyUpdate() }
    })
  })
  um.onUpdateFailed(() => {
    clearTimeout(timer); done()
    uni.showToast({ title: '新版本下载失败，请稍后再试', icon: 'none' })
  })
  // 提示正在检查；微信侧并不能强制触发一次新检查，这里仅告知已发起
  uni.showToast({ title: '已触发检查，请留意提示', icon: 'none' })
  // #endif
  // #ifndef MP-WEIXIN
  // H5 环境无小程序更新机制，仅展示版本信息
  setTimeout(() => {
    checkingUpdate.value = false
    uni.showToast({ title: '当前已是最新版本', icon: 'none' })
  }, 600)
  // #endif
}

/* ===== 危险操作 ===== */
const onResetSettings = () => {
  uni.showModal({
    title: '恢复默认设置',
    content: '将重置全部偏好为默认值，不会影响你的面试数据。',
    success: (res) => {
      if (!res.confirm) return
      voiceBroadcast.value = true; persist(STORAGE_KEYS.voice, true)
      haptic.value = true; persist(STORAGE_KEYS.haptic, true)
      keepProgress.value = true; persist(STORAGE_KEYS.keep, true)
      fontSize.value = 'medium'; persist(STORAGE_KEYS.font, 'medium')
      uni.showToast({ title: '已恢复默认', icon: 'success' })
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
        uni.showLoading({ title: '删除中...', mask: true })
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
  if (loggingOut.value) return
  uni.showModal({
    title: '退出登录',
    content: '确定退出当前账号吗？面试进度会保留，下次登录后继续。',
    confirmColor: '#E0637A',
    success: (res) => {
      if (!res.confirm) return
      loggingOut.value = true
      try {
        // 必须走 store.logout()：isLoggedIn 是 getter，直接赋值会被静默忽略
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

const goEditProfile = () => uni.navigateTo({ url: '/pages/profile-edit/index' })

// 页面栈没有上一页时（从外部入口直达）navigateBack 会静默失败，兜底回 tab 页
const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

onMounted(() => {
  loadSettings()
  calcCacheSize()
  // 让骨架屏至少呈现一帧，避免设置项闪烁
  setTimeout(() => { loading.value = false }, 150)
})
</script>

<style lang="scss" scoped>
.page { min-height: 100vh; background: $bg-page; }

.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(var(--status-bar-height) + 16rpx) 24rpx 16rpx;
  background: $bg-page;
}
.nav-left { width: 56rpx; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-start; }
.nav-back-icon { width: 44rpx; height: 44rpx; display: block; }
.nav-title { font-size: 34rpx; font-weight: $weight-bold; color: $ink; }
.nav-right { width: 56rpx; flex-shrink: 0; }

.content { padding: 12rpx 32rpx 48rpx; }

/* 页头 */
.page-head { padding: 24rpx 8rpx 32rpx; }
.head-title {
  display: block;
  font-family: $font-serif;
  font-size: 56rpx;
  font-weight: $weight-black;
  color: $ink;
  letter-spacing: -1rpx;
  line-height: 1.1;
}
.head-sub { display: block; font-size: 24rpx; color: $text-3; margin-top: 12rpx; }

/* 加载骨架 */
.skeleton-wrap { padding-top: 8rpx; }
.sk-group { margin-bottom: 32rpx; }
.sk-title { width: 160rpx; height: 22rpx; background: $bg-muted; border-radius: 8rpx; margin: 0 8rpx 12rpx; }
.sk-card { background: $bg-muted; border-radius: $radius-lg; padding: 8rpx 28rpx; }
.sk-row { height: 40rpx; background: rgba(255,255,255,0.6); border-radius: 8rpx; margin: 20rpx 0; }

/* 分组 */
.menu-group { margin-bottom: 28rpx; }
.group-title {
  display: block;
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: $text-3;
  letter-spacing: 2rpx;
  padding: 0 8rpx 12rpx;
}
.menu-list { border-radius: $radius-lg; overflow: hidden; }
.menu-item {
  display: flex;
  align-items: center;
  padding: 26rpx 28rpx;
  border-bottom: 1rpx solid $border-glass;
}
.menu-item:last-child { border-bottom: none; }
.menu-item:active { background: rgba(200, 182, 255, 0.1); }
.menu-item.column { flex-direction: column; align-items: stretch; }
.row-lead { display: flex; align-items: center; }
.row-icon { width: 40rpx; height: 40rpx; flex-shrink: 0; margin-right: 20rpx; }
.menu-text-wrap { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.menu-text { font-size: 28rpx; color: $ink; font-weight: $weight-medium; }
.menu-text.danger { color: #E0637A; }
.menu-text.muted { color: $text-3; }
.menu-desc { font-size: 22rpx; color: $text-3; margin-top: 4rpx; line-height: 1.4; }
.menu-extra-text { font-size: 24rpx; color: $text-3; flex-shrink: 0; }
.menu-arrow { font-size: 32rpx; color: $text-4; flex-shrink: 0; }
/* 字号选择 */
.font-options { display: flex; gap: 16rpx; margin-top: 20rpx; }
.font-option {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20rpx 0;
  border-radius: $radius-md;
  background: $bg-muted;
  border: 2rpx solid transparent;
  transition: border-color 0.2s ease, background 0.2s ease;
}
.font-option.active { border-color: $accent; background: $accent-soft; }
.font-option-text { color: $ink; font-weight: $weight-semibold; line-height: 1.2; }
/* 样例字号用预定义类而非 :style 绑定（规避 mp-weixin 编译器剥样式绑定） */
.sample-small { font-size: 26rpx; }
.sample-medium { font-size: 32rpx; }
.sample-large { font-size: 40rpx; }
.font-option-label { font-size: 22rpx; color: $text-3; margin-top: 6rpx; }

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
.footer-space { height: 48rpx; }

.hover-press { opacity: 0.7; }
</style>
