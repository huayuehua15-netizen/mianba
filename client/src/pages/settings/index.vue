<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav" :style="navBarStyle">
      <view class="nav-side nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <view class="nav-center">
        <text class="nav-title">设置</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <view class="content">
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
          <view class="menu-list">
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

        <!-- ② 互动反馈 -->
        <view class="menu-group">
          <text class="group-title">互动反馈</text>
          <view class="menu-list">
            <view class="menu-item">
              <image class="row-icon" :src="ICONS.volume" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">自动播报题目</text>
                <text class="menu-desc">AI 出题后自动朗读，换高质量音色播报</text>
              </view>
              <switch :checked="voiceBroadcast" @change="onSwitchVoice" :color="accentColor" />
            </view>
            <view class="menu-item">
              <image class="row-icon" :src="ICONS.smartphone" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">震动反馈</text>
                <text class="menu-desc">开始录音等关键节点轻震动</text>
              </view>
              <switch :checked="haptic" @change="onSwitchHaptic" :color="accentColor" />
            </view>
            <view class="menu-item">
              <image class="row-icon" :src="ICONS.order" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">保留面试进度</text>
                <text class="menu-desc">中途退出时自动保存，下次可继续</text>
              </view>
              <switch :checked="keepProgress" @change="onSwitchKeepProgress" :color="accentColor" />
            </view>
          </view>
        </view>

        <!-- ③ 隐私与数据 -->
        <view class="menu-group">
          <text class="group-title">隐私与数据</text>
          <view class="menu-list">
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
            <view class="menu-item" @click="goPrivacy">
              <image class="row-icon" :src="ICONS.shield" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">隐私政策</text>
                <text class="menu-desc">我们如何收集与使用你的数据</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item" @click="goAgreement">
              <image class="row-icon" :src="ICONS['info-circle']" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text">用户协议</text>
                <text class="menu-desc">服务范围、使用规范与免责说明</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item danger-item" @click="onClearMyData">
              <image class="row-icon" :src="ICONS.trash" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text danger">清空我的数据</text>
                <text class="menu-desc">永久删除全部面试记录与报告</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
            <view class="menu-item danger-item" @click="onAccountDelete">
              <image class="row-icon" :src="ICONS['log-out']" mode="aspectFit" />
              <view class="menu-text-wrap">
                <text class="menu-text danger">注销账号</text>
                <text class="menu-desc">删除账号与全部数据，操作不可恢复</text>
              </view>
              <text class="menu-arrow">›</text>
            </view>
          </view>
        </view>

        <!-- ④ 账号 -->
        <view class="menu-group">
          <text class="group-title">账号</text>
          <view class="menu-list">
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
          <view class="menu-list">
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
                <text class="menu-desc">我的面试小屋 {{version}}</text>
              </view>
              <text v-if="checkingUpdate" class="menu-extra-text">检查中…</text>
              <text v-else class="menu-arrow">›</text>
            </view>
          </view>
        </view>

        <!-- 退出登录 -->
        <view class="logout-card" @click="onLogout" v-if="userStore.isLoggedIn">
          <image class="logout-icon" :src="ICONS['log-out']" mode="aspectFit" />
          <text class="logout-text">退出登录</text>
        </view>
        <view class="footer-space"></view>
      </template>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useUserStore } from '@/store/modules/user'
import { clearMyData, deleteAccount } from '@/api/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()
const version = '1.0.0'
const accentColor = '#1A1A1A'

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

const selectFontSize = (v) => {
  if (fontSize.value === v) return
  fontSize.value = v
  persist(STORAGE_KEYS.font, v)
  uni.showToast({ title: '字号已切换', icon: 'none' })
}

const calcCacheSize = () => {
  cacheLoading.value = true
  setTimeout(() => {
    try {
      const info = uni.getStorageInfoSync()
      const keys = info.keys || []
      let total = 0
      keys.forEach(k => {
        try {
          const v = uni.getStorageSync(k)
          const str = typeof v === 'string' ? v : JSON.stringify(v || '')
          total += str.length
        } catch (e) {}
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
        const safeKeys = ['token', 'userInfo', 'voiceBroadcast', 'haptic', 'fontSize', 'keepProgress', 'current_custom_questions', 'custom_questions', 'mianba_privacy_agreed', 'interview_progress', 'wxUserInfo', 'lastTtsVoice', 'medalSeen']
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

const showDataVisibility = () => {
  uni.showModal({
    title: '数据可见性',
    content: '你的面试记录、评分报告仅本人可见，不会公开给其他用户。\n\n清除缓存或退出登录不会删除云端数据；如需彻底删除，请使用「清空我的数据」。',
    showCancel: false
  })
}
/* 隐私政策从"弹窗里三行字"改为独立页面 ——
   合规要求完整条款，弹窗塞不下，也不该塞。 */
const goPrivacy = () => uni.navigateTo({ url: '/pages/privacy/index' })
const goAgreement = () => uni.navigateTo({ url: '/pages/agreement/index' })
const goHelp = () => uni.navigateTo({ url: '/pages/help/index' })

const checkUpdate = () => {
  if (checkingUpdate.value) return
  checkingUpdate.value = true

  const done = (msg) => {
    checkingUpdate.value = false
    if (msg) uni.showToast({ title: msg, icon: 'none' })
  }

  // #ifdef MP-WEIXIN
  /* 开发版/体验版（含开发者工具）里 getUpdateManager 把「每次重新编译/重新上传」
   * 都当作新版本：一点就弹「发现新版本」→ applyUpdate 重启小程序 → 页面骨架屏
   * 闪一下又恢复，看起来就像「页面结构显示、过一会又显示」。
   * 这不是线上行为——正式版只有上传新发布后才会有更新。
   * 非正式版一律跳过；getAccountInfoSync 不可用时也跳过（宁可不查，不乱重启）。 */
  let envVersion = 'release'
  let envKnown = false
  try {
    const account = uni.getAccountInfoSync()
    const v = account && account.miniProgram && account.miniProgram.envVersion
    if (v) { envVersion = v; envKnown = true }
  } catch (e) {}
  if (envVersion !== 'release' || !envKnown) {
    done('该功能将在正式版启用，当前版本无需检查更新')
    return
  }

  const um = uni.getUpdateManager()
  /* 这一版修的 bug：原实现是
   *     const timer = setTimeout(() => { done(); toast('已是最新') }, 3000)
   *     um.onCheckForUpdate(() => { clearTimeout(timer) })      // ← 只清了 timer
   *   onCheckForUpdate 的回调里没有 done()。而 um 的语义是：
   *     · 有新版本 → onCheckForUpdate(res.hasUpdate=true) 之后还会触发 onUpdateReady / onUpdateFailed
   *     · 已是最新 → **只**触发 onCheckForUpdate(res.hasUpdate=false)，另两个永远不来
   *   于是"已是最新版本"这条路径上：timer 被清掉、done() 没人调 →
   *   checkingUpdate 永久为 true → 按钮一直显示"检查中…"，用户点一下就像卡死了。
   *   这就是「点一下怎么加载那么久」的真正原因。
   */
  let settled = false
  const finish = (msg) => {
    if (settled) return
    settled = true
    clearTimeout(timer)
    done(msg)
  }
  // 兜底改成 8 秒且如实报告超时：原来的 3 秒会谎报"已是最新版本"
  const timer = setTimeout(() => finish('检查超时，请稍后再试'), 8000)

  um.onCheckForUpdate((res) => {
    // 有新版本时保持"检查中"，等下载结果（onUpdateReady / onUpdateFailed）
    if (res && res.hasUpdate) return
    finish('当前已是最新版本')
  })
  um.onUpdateReady(() => {
    if (settled) return
    settled = true
    clearTimeout(timer)
    done()
    uni.showModal({
      title: '发现新版本',
      content: '新版本已准备好，是否立即重启并应用？',
      success: (r) => { if (r.confirm) um.applyUpdate() }
    })
  })
  um.onUpdateFailed(() => finish('新版本下载失败，请稍后再试'))
  // #endif

  // #ifndef MP-WEIXIN
  setTimeout(() => done('当前已是最新版本'), 600)
  // #endif
}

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
    content: '将永久删除你在我的面试小屋的全部面试记录与评分报告，且不可恢复。确定继续吗？',
    confirmColor: '#1A1A1A',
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

// 注销账号：最高危操作，双重确认。成功后清本地账号数据并回首页
//（服务端账号已删除，下次冷启动会以新账号自动登录）
const deletingAccount = ref(false)
const onAccountDelete = () => {
  if (deletingAccount.value) return
  uni.showModal({
    title: '注销账号',
    content: '注销将删除你的账号与全部面试记录、评分报告及个人资料，操作不可恢复。确定继续吗？',
    confirmColor: '#B4453F',
    success: (res) => {
      if (!res.confirm) return
      uni.showModal({
        title: '最后确认',
        content: '再次确认：账号删除后无法找回，历史报告将一并清除。仍要注销吗？',
        confirmText: '确认注销',
        confirmColor: '#B4453F',
        success: async (r2) => {
          if (!r2.confirm) return
          deletingAccount.value = true
          try {
            uni.showLoading({ title: '正在注销…', mask: true })
            await deleteAccount()
            uni.hideLoading()
            userStore.accountDeleted()
            uni.showToast({ title: '账号已注销', icon: 'none' })
            setTimeout(() => uni.reLaunch({ url: '/pages/index/index' }), 600)
          } catch (e) {
            uni.hideLoading()
            uni.showToast({ title: e.message || '注销失败，请稍后重试', icon: 'none' })
          } finally {
            deletingAccount.value = false
          }
        }
      })
    }
  })
}

const loggingOut = ref(false)
const onLogout = () => {
  if (loggingOut.value) return
  uni.showModal({
    title: '退出登录',
    content: '确定退出当前账号吗？本机的面试进度与该账号的本地数据将一并清除，云端记录不受影响。',
    confirmColor: '#1A1A1A',
    success: (res) => {
      if (!res.confirm) return
      loggingOut.value = true
      try {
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

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

/* 自定义导航栏几何 */
const navMetrics = ref({ statusBar: 44, capsuleGap: 96 })
const initNavMetrics = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    const statusBar = win.statusBarHeight || 44
    let capsuleGap = 96
    // #ifdef MP-WEIXIN
    try {
      const rect = uni.getMenuButtonBoundingClientRect()
      if (rect && rect.width > 0) capsuleGap = win.windowWidth - rect.left + 14
    } catch (e) {}
    // #endif
    navMetrics.value = { statusBar, capsuleGap }
  } catch (e) {}
}
const navBarStyle = computed(() => ({
  paddingTop: navMetrics.value.statusBar + 'px',
  paddingRight: navMetrics.value.capsuleGap + 'px'
}))

onMounted(() => {
  initNavMetrics()
  loadSettings()
  calcCacheSize()
  setTimeout(() => { loading.value = false }, 150)
})
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: #FFFFFF;
  padding: 0 48rpx calc(48rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.page::before { display: none; }

/* 导航栏 */
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 0;
  padding-bottom: 16rpx;
  background: #FFFFFF;
  box-sizing: border-box;
  position: relative;
}
.nav-side {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  height: 64rpx;
}
.nav-left { justify-content: flex-start; padding-left: 0; }
.nav-right { width: 56rpx; flex-shrink: 0; }
.nav-back-icon { width: 44rpx; height: 44rpx; display: block; }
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

.content { padding: 8rpx 0 48rpx; }

/* 加载骨架 */
.skeleton-wrap { padding-top: 8rpx; }
.sk-group { margin-bottom: 32rpx; }
.sk-title { width: 160rpx; height: 22rpx; background: #EBEBEB; border-radius: $radius-xs; margin: 0 0 12rpx; }
.sk-card { background: $bg-card; border: 1rpx solid $border-glass;
  border-radius: $radius-xl; padding: 8rpx $sp-4; }
.sk-row { height: 40rpx; background: $bg-fill; border-radius: $radius-xs; margin: 20rpx 0; }

/* 分组 */
.menu-group { margin-bottom: 32rpx; }
.group-title {
  display: block;
  font-size: 22rpx;
  font-weight: 700;
  color: #888888;
  padding: 0 0 16rpx;
  letter-spacing: 0;
}
.menu-list {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  overflow: hidden;
}
.menu-item {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  align-items: center;
  padding: 28rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.menu-item:last-child { border-bottom: none; }
.menu-item:active { opacity: 0.6; }
.menu-item.column { flex-direction: column; align-items: stretch; }

.row-lead { display: flex; align-items: center; }
.row-icon { width: 40rpx; height: 40rpx; flex-shrink: 0; margin-right: 20rpx; }
.menu-text-wrap { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.menu-text { font-size: 28rpx; color: #1A1A1A; font-weight: 500; }
.menu-text.danger { color: #1A1A1A; font-weight: 700; }
.menu-desc { font-size: 22rpx; color: #888888; margin-top: 4rpx; line-height: 1.4; }
.menu-extra-text { font-size: 24rpx; color: #888888; flex-shrink: 0; }
.menu-arrow { font-size: 32rpx; color: #C8C8C8; flex-shrink: 0; font-weight: 300; }

/* 字号选择 */
.font-options { display: flex; gap: 16rpx; margin-top: 20rpx; }
.font-option {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 22rpx 0;
  border-radius: $radius-md;
  background: #FFFFFF;
  border: 1rpx solid #EBEBEB;
}
.font-option.active { background: #1A1A1A; border-color: #1A1A1A; }
.font-option.active .font-option-text,
.font-option.active .font-option-label { color: #FFFFFF; }
.font-option-text { color: #1A1A1A; font-weight: 600; line-height: 1.2; }
.sample-small { font-size: 26rpx; }
.sample-medium { font-size: 32rpx; }
.sample-large { font-size: 40rpx; }
.font-option-label { font-size: 22rpx; color: #888888; margin-top: 6rpx; }

/* 退出登录卡片 */
.logout-card {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  margin-top: 32rpx;
  height: 96rpx;
  border-radius: $radius-xl;
  background: $bg-card;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  border: 1rpx solid #EBEBEB;
}
.logout-card:active { opacity: 0.6; background: $bg-fill; }
.logout-icon { width: 36rpx; height: 36rpx; }
.logout-text {
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: 500;
}

.footer-space { height: 48rpx; }
</style>
