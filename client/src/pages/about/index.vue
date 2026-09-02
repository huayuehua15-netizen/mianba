<template>
  <view class="page">
    <!-- 顶部导航 -->
    <view class="nav">
      <view class="nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <text class="nav-title">关于面霸AI</text>
      <view class="nav-right"></view>
    </view>

    <view class="content">
      <!-- 品牌区 -->
      <view class="brand glass-panel">
        <view class="brand-logo">
          <image class="brand-logo-img" src="/static/ip_mianba_smile.png" mode="aspectFit" />
        </view>
        <text class="brand-name">面霸AI</text>
        <text class="brand-slogan">AI 驱动的实时面试模拟 · 与 AI 共生</text>
        <view class="brand-version">
          <text class="version-text">v1.0.0</text>
          <text class="version-tag" v-if="userStore.isLoggedIn">已登录</text>
        </view>
      </view>

      <!-- 理念/说明 -->
      <view class="about-card glass-panel">
        <text class="about-title">我们是谁</text>
        <text class="about-text">
          面霸AI 是一款基于大语言模型的实时对话式 AI 面试模拟小程序。从岗位选取、模拟作答到五维评分报告，全流程由 AI 驱动，帮你随时随地进行面试练习，找到表达短板。
        </text>
      </view>

      <view class="about-card glass-panel">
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
        <text class="footer-text">@2026 面霸AI · 微信小程序开发大赛作品</text>
        <text class="footer-text">本应用为 AI 学习辅助工具</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { useUserStore } from '@/store/modules/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()

const dimensions = [
  { name: '表达逻辑', weight: 25, color: '#C8B6FF' },
  { name: '专业深度', weight: 30, color: '#A8D8FF' },
  { name: '应变能力', weight: 20, color: '#FFB5C5' },
  { name: '语言流畅度', weight: 15, color: '#B8E8D0' },
  { name: '结构完整性', weight: 10, color: '#FFE9C0' }
]

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}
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

/* 品牌区 */
.brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 56rpx 32rpx 40rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-lg;
}
.brand-logo {
  width: 160rpx;
  height: 160rpx;
  border-radius: 40rpx;
  background: $accent-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 24rpx;
}
.brand-logo-img { width: 120rpx; height: 120rpx; }
.brand-name { font-family: $font-serif; font-size: 44rpx; font-weight: $weight-black; color: $ink; letter-spacing: -0.5rpx; }
.brand-slogan { font-size: 22rpx; color: $text-3; margin-top: 10rpx; }
.brand-version { display: flex; align-items: center; gap: 12rpx; margin-top: 20rpx; }
.version-text { font-size: 22rpx; color: $text-3; background: $bg-muted; padding: 6rpx 20rpx; border-radius: $radius-pill; }
.version-tag { font-size: 22rpx; color: $accent; background: $accent-soft; padding: 6rpx 20rpx; border-radius: $radius-pill; }

/* 内容卡 */
.about-card { padding: 28rpx; margin-bottom: 24rpx; border-radius: $radius-lg; }
.about-title { font-size: 30rpx; font-weight: $weight-bold; color: $ink; display: block; margin-bottom: 16rpx; }
.about-text { font-size: 26rpx; color: $text-2; line-height: 1.8; }
.dim-row { display: flex; align-items: center; padding: 12rpx 0; }
.dim-dot { width: 16rpx; height: 16rpx; border-radius: 50%; margin-right: 16rpx; }
.dim-name { flex: 1; font-size: 26rpx; color: $ink; }
.dim-weight { font-size: 26rpx; color: $text-3; }

/* 页脚 */
.footer-info { display: flex; flex-direction: column; align-items: center; padding: 32rpx 0 8rpx; }
.footer-text { font-size: 20rpx; color: $text-4; line-height: 2; }
</style>