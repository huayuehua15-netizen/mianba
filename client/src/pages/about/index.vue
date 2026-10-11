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
      <!-- 品牌区：出版物封面式 —— 深色卡 + 居中徽标 + 大字号 + 溢出同心圆，
           与「我的」页的深色锚点呼应，让关于页有自己的视觉记忆点 -->
      <view class="brand">
        <view class="brand-ring r1"></view>
        <view class="brand-ring r2"></view>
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
        <view class="about-head">
          <text class="about-index">01</text>
          <text class="about-title">我们是谁</text>
        </view>
        <text class="about-text">
          「我的面试小屋」是一款基于大语言模型的实时对话式 AI 面试模拟小程序。从岗位选取、模拟作答到五维评分报告，全流程由 AI 驱动，帮你随时随地进行面试练习，找到表达短板。
        </text>
      </view>

      <!-- 评分维度 -->
      <view class="about-card">
        <view class="about-head">
          <text class="about-index">02</text>
          <text class="about-title">评分维度</text>
        </view>
        <view class="dim-list">
          <view v-for="(d, idx) in dimensions" :key="idx" class="dim-row">
            <text class="dim-dot" :style="{ background: d.color }"></text>
            <text class="dim-name">{{ d.name }}</text>
            <view class="dim-bar">
              <view class="dim-bar-fill" :style="{ width: d.weight + '%' }"></view>
            </view>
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
import { ref, computed } from 'vue'
import { useUserStore } from '@/store/modules/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()

const dimensions = [
  /* v30：色阶收进「可见区间」。
     原第 5 档是 #EBEBEB —— 它就是 .dim-bar 轨道的底色，落在白卡($bg-card:#FFFFFF)上
     对比度只有 **1.10:1**，16rpx 的圆点**肉眼完全看不见**：
     5 行「评分维度」里只有 4 行有视觉标记，第 5 行（结构完整性）看起来像漏渲染。
     整套色阶是「权重越高颜色越深」的有意设计，但最浅一档不能浅到与底色同色。
     改为 #DCDCDC（$border-strong 刻度，1.43:1）—— 仍是全组最浅、仍读作"最轻的维度"，
     但已经能看见。四档之间的明度差（1.43 / 1.67 / 3.54 / 9.4 / 16.7）依然单调递增。 */
  { name: '表达逻辑', weight: 25, color: '#1A1A1A' },
  { name: '专业深度', weight: 30, color: '#3D3D3D' },
  { name: '应变能力', weight: 20, color: '#888888' },
  { name: '语言流畅度', weight: 15, color: '#C8C8C8' },
  { name: '结构完整性', weight: 10, color: '#DCDCDC' }
]

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

/* v30：初始化必须**模块级同步执行**，不能放 onMounted。
 *
 * 这是首页那个 bug 的同族问题（用户实锤：从首页进详情页再点继续，
 * 转场瞬间顶部露出错位内容）：`onMounted` 里才测几何 →
 * 首帧用兜底 44/96 渲染 → 挂载后再跳成真值 → 整页"跳一下"，
 * 并在转场时留下错位残影。
 *
 * 面试页的注释早就写明这条规则，这里与它对齐：
 *   「几何必须在首帧就是真实值：初始化在模块级同步执行，而不是丢到 onMounted。」
 *
 * 保留 initNavMetrics 供 onShow 等场景复用（几何可能因旋转/分屏变化）。 */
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
initNavMetrics()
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
  /* v30：热区 64→88rpx（32pt→44pt，微信可点元素建议值）。
     只放大热区，.nav-back-icon 仍是 44rpx —— 视觉零变化，纯可用性修复。 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  height: 88rpx;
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

/* 品牌区：深色封面卡。满底圆角 + 受光内亮边 + 落影，与「我的」页 Hero 同材质。
   这里是关于页唯一的深色块，徽标与名字落在其上，第一眼就是品牌。 */
.brand {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 56rpx 32rpx 48rpx;
  margin-bottom: 32rpx;
  border-radius: $radius-xl;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 16rpx 40rpx rgba(26, 26, 26, 0.26);
}
/* 溢出的同心圆：被 overflow 裁切，给纯色底加空间纵深 */
.brand-ring {
  position: absolute;
  border-radius: 50%;
  border: 1rpx solid rgba(255, 255, 255, 0.10);
  pointer-events: none;
}
.brand-ring.r1 { width: 480rpx; height: 480rpx; left: -180rpx; top: -220rpx; }
.brand-ring.r2 { width: 680rpx; height: 680rpx; right: -280rpx; bottom: -380rpx; border-color: rgba(255, 255, 255, 0.05); }
.brand-logo {
  width: 180rpx;
  height: 180rpx;
  margin-bottom: 28rpx;
  position: relative;
  z-index: 1;
}
.brand-name {
  font-size: 56rpx;
  font-weight: 900;
  color: #FFFFFF;
  letter-spacing: -2rpx;
  line-height: 1.1;
  position: relative;
  z-index: 1;
}
.brand-slogan { font-size: 24rpx; color: rgba(255, 255, 255, 0.55); margin-top: 14rpx; position: relative; z-index: 1; }
.brand-version { display: flex; align-items: center; gap: 12rpx; margin-top: 26rpx; position: relative; z-index: 1; }
.version-text { font-size: 22rpx; color: rgba(255, 255, 255, 0.5); }
.version-tag {
  font-size: 22rpx;
  color: #1A1A1A;
  background: #FFFFFF;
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
/* 卡片标题：mono 编号 + 标题，与设置页/帮助页的眉标同语言 */
.about-head {
  display: flex;
  align-items: baseline;
  gap: 14rpx;
  margin-bottom: 18rpx;
}
.about-index {
  @include mono-index;
}
.about-title {
  font-size: 32rpx;
  font-weight: 800;
  color: #1A1A1A;
  letter-spacing: -1rpx;
  line-height: 1.2;
}
.about-text { font-size: 28rpx; color: #1A1A1A; line-height: 1.75; }

/* 评分维度：圆点 + 条形 + 数字，把权重从「干列表」变成「数据图」 */
.dim-list { margin-top: 4rpx; }
.dim-row { display: flex; align-items: center; padding: 16rpx 0; }
.dim-dot { width: 16rpx; height: 16rpx; border-radius: 50%; margin-right: 16rpx; flex-shrink: 0; }
.dim-name { font-size: 28rpx; color: #1A1A1A; width: 144rpx; flex-shrink: 0; }
.dim-bar {
  flex: 1;
  height: 8rpx;
  border-radius: $radius-pill;
  background: #EBEBEB;
  overflow: hidden;
  margin: 0 20rpx;
}
.dim-bar-fill {
  height: 100%;
  border-radius: $radius-pill;
  background: #1A1A1A;
  transition: width 0.8s $ease-smooth;
}
.dim-weight { font-size: 26rpx; color: #888888; font-variant-numeric: tabular-nums; font-weight: 600; width: 64rpx; text-align: right; }

/* 页脚 */
.footer-info { display: flex; flex-direction: column; align-items: center; padding: 40rpx 0 16rpx; }
.footer-text { font-size: 20rpx; color: #C8C8C8; line-height: 2; }

</style>
