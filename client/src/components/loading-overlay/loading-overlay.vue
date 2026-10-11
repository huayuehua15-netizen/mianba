<template>
  <view class="loading-overlay">
    <view class="loading-card">
      <image class="loading-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
      <view class="loading-dots">
        <view class="loading-dot"></view>
        <view class="loading-dot"></view>
        <view class="loading-dot"></view>
      </view>
      <text class="loading-title">{{ currentTitle }}</text>
      <text v-if="sub" class="loading-sub">{{ sub }}</text>
    </view>
  </view>
</template>

<script setup>
/**
 * 通用加载遮罩：IP 吉祥物浮动 + 进度点 + 分阶段文案。
 * 用于「面试开场等待」「生成报告等待」等长耗时场景，替代原生 uni.showLoading。
 *
 * ⚠️ 关键用法：页面跳转（redirectTo）前**不要**隐藏本遮罩——
 * 遮罩随页面销毁自动消失；提前 v-if=false 会在跳转动画期间露出底层页面，
 * 若此时恰好清了状态（如 resetInterview），还会闪一下空态。
 *
 * stages 分阶段文案：[[毫秒, 文案], ...]，到点自动换标题，
 * 让 10~30s 的等待「看起来在动」而不是像卡死。
 */
import { ref, onUnmounted } from 'vue'

const props = defineProps({
  title: { type: String, default: '加载中' },
  sub: { type: String, default: '' },
  stages: { type: Array, default: () => [] }
})

const currentTitle = ref(props.title)
const timers = []
if (props.stages && props.stages.length) {
  props.stages.forEach(([ms, text]) => {
    timers.push(setTimeout(() => { currentTitle.value = text }, ms))
  })
}
onUnmounted(() => timers.forEach(clearTimeout))
</script>

<style lang="scss" scoped>
/* 纯白不透明底：必须完全盖住底层页面（含被清空的对话区），
   半透明在页面切换瞬间会透出残影。
   ⚠️ 不要为了"退场淡出"把它改成半透明 —— 本组件的关键用法就是
   跳转（redirectTo）前不隐藏、随页面销毁消失，提前淡出会露出
   被 resetInterview 清空的底层页面，反而闪出空态。
   v31：给内容区加一层极缓的呼吸光晕，让 6~25s 的长等待
   不至于"完全静止"——但幅度必须小到用户说不出哪里在动。 */
.loading-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 999;
  background: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  /* 白屏不再瞬闪，纯淡入衔接 */
  animation: fadeIn $motion-fast $ease-out both;
}

.loading-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 80rpx;
}
/* 极缓的明度呼吸（8s 一个来回）。只在 opacity 上变化 —— 合成层，不掉帧。
   这不是装饰：报告生成要等 6~25s，此前这期间画面里只有吉祥物在上下浮动，
   缺少"系统仍在工作"的持续信号。 */

.loading-mascot {
  position: relative;
  width: 180rpx;
  height: 180rpx;
  /* 浮动幅度收窄（16 偏大易显晃），周期与圆点成 2:1 拍点 */
  animation: loadingFloat 2.4s ease-in-out infinite;
}
/* 呼吸光晕：绝对定位在吉祥物背后（z-index:-1 压在 image 之下），
   只动 opacity，不与 .loading-mascot 的 translateY 抢同一个 transform。
   v31：给 6~25s 的长等待一个持续的"仍在工作"信号。
   周期 3.2s 与浮动的 2.4s 不成整数比 → 两层动效不会同步重拍，
   视觉上才是"活的"而不是"循环播放的 GIF"。 */
.loading-mascot::before {
  content: '';
  position: absolute;
  inset: -20rpx;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(26, 26, 26, 0.07) 0%, rgba(26, 26, 26, 0) 70%);
  z-index: -1;
  animation: haloBreathe 3.2s ease-in-out infinite;
}

@keyframes loadingFloat {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-12rpx); }
}
@keyframes haloBreathe {
  0%, 100% { opacity: 0.55; transform: scale(0.94); }
  50%      { opacity: 1;    transform: scale(1.06); }
}

.loading-dots {
  display: flex;
  gap: 12rpx;
  margin-top: 36rpx;
}

.loading-dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #1A1A1A;
  animation: loadingBounce 1.4s infinite ease-in-out both;
}

.loading-dot:nth-child(1) { animation-delay: -0.32s; }
.loading-dot:nth-child(2) { animation-delay: -0.16s; }

@keyframes loadingBounce {
  0%, 80%, 100% { transform: scale(0.5); opacity: 0.4; }
  40%           { transform: scale(1);   opacity: 1; }
}

.loading-title {
  margin-top: 32rpx;
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: $text-1;
  /* v31：分阶段文案此前是硬切（currentTitle.value = text，无过渡），
     标题「啪」地换字比渐变更廉价。
     Vue 在 currentTitle 变化时会重跑该节点的 animation，
     所以只加 CSS 就够，不用改 JS。 */
  animation: titleIn 0.36s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}
@keyframes titleIn {
  from { opacity: 0; transform: translateY(8rpx); }
  to   { opacity: 1; transform: none; }
}

.loading-sub {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.6;
  text-align: center;
}
</style>
