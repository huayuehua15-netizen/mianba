<template>
  <view class="page">
    <!-- 导航栏 -->
    <view class="nav" :style="navBarStyle">
      <view class="nav-side nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <view class="nav-center">
        <text class="nav-title">关于小程序</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <view class="content">
      <!-- 品牌区 -->
      <view class="brand">
        <image class="brand-logo" src="/static/ip_mianba_smile.png" mode="aspectFit" />
        <text class="brand-name">我的面试小屋</text>
        <text class="brand-slogan">AI 驱动的实时面试模拟</text>
        <view class="brand-version">
          <text class="version-text">v1.0.0</text>
          <text class="version-tag" v-if="userStore.isLoggedIn">已登录</text>
        </view>
      </view>

      <!-- 介绍卡 -->
      <view class="about-card">
        <text class="about-title">我们是谁</text>
        <text class="about-text">
          「我的面试小屋」是一款基于大语言模型的实时对话式 AI 面试模拟小程序。从岗位选取、模拟作答到五维评分报告，全流程由 AI 驱动，帮你随时随地进行面试练习，找到表达短板。
        </text>
      </view>

      <!-- 评分维度 -->
      <view class="about-card">
        <text class="about-title">评分维度</text>
        <view class="dim-list">
          <view v-for="(d, idx) in dimensions" :key="idx" class="dim-row">
            <text class="dim-dot" :style="{ background: d.color }"></text>
            <text class="dim-name">{{ d.name }}</text>
            <text class="dim-weight">{{ d.weight }}%</text>
          </view>
        </view>
      </view>

      <!-- 版权 -->
      <view class="footer-info">
        <text class="footer-text">@2026 我的面试小屋 · 微信小程序开发大赛作品</text>
        <text class="footer-text">本应用为 AI 学习辅助工具</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useUserStore } from '@/store/modules/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()

const dimensions = [
  { name: '表达逻辑', weight: 25, color: '#1A1A1A' },
  { name: '专业深度', weight: 30, color: '#3D3D3D' },
  { name: '应变能力', weight: 20, color: '#888888' },
  { name: '语言流畅度', weight: 15, color: '#C8C8C8' },
  { name: '结构完整性', weight: 10, color: '#EBEBEB' }
]

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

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
onMounted(initNavMetrics)
const navBarStyle = computed(() => ({
  paddingTop: navMetrics.value.statusBar + 'px',
  paddingRight: navMetrics.value.capsuleGap + 'px'
}))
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

/* 品牌区 */
.brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48rpx 32rpx 40rpx;
  margin-bottom: 24rpx;
}
.brand-logo {
  width: 180rpx;
  height: 180rpx;
  margin-bottom: 24rpx;
}
.brand-name {
  font-size: 56rpx;
  font-weight: 900;
  color: #1A1A1A;
  letter-spacing: -2rpx;
  line-height: 1.1;
}
.brand-slogan { font-size: 24rpx; color: #888888; margin-top: 12rpx; }
.brand-version { display: flex; align-items: center; gap: 12rpx; margin-top: 20rpx; }
.version-text { font-size: 22rpx; color: #888888; }
.version-tag {
  font-size: 22rpx;
  color: #1A1A1A;
  background: #F5F5F5;
  padding: 4rpx 14rpx;
  border-radius: $radius-pill;
  font-weight: 600;
}

/* 内容卡 */
.about-card {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 32rpx;
  margin-bottom: 20rpx;
}
.about-title {
  font-size: 32rpx;
  font-weight: 800;
  color: #1A1A1A;
  display: block;
  margin-bottom: 16rpx;
  letter-spacing: -1rpx;
  line-height: 1.2;
}
.about-text { font-size: 28rpx; color: #1A1A1A; line-height: 1.75; }

.dim-list { margin-top: 8rpx; }
.dim-row { display: flex; align-items: center; padding: 14rpx 0; }
.dim-dot { width: 16rpx; height: 16rpx; border-radius: 50%; margin-right: 16rpx; flex-shrink: 0; }
.dim-name { flex: 1; font-size: 28rpx; color: #1A1A1A; }
.dim-weight { font-size: 26rpx; color: #888888; font-variant-numeric: tabular-nums; font-weight: 600; }

/* 页脚 */
.footer-info { display: flex; flex-direction: column; align-items: center; padding: 40rpx 0 16rpx; }
.footer-text { font-size: 20rpx; color: #C8C8C8; line-height: 2; }

</style>
