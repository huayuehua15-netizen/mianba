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
   半透明在页面切换瞬间会透出残影 */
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
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 80rpx;
}

.loading-mascot {
  width: 180rpx;
  height: 180rpx;
  /* 浮动幅度收窄（16 偏大易显晃），周期与圆点成 2:1 拍点 */
  animation: loadingFloat 2.4s ease-in-out infinite;
}

@keyframes loadingFloat {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-12rpx); }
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
}

.loading-sub {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.6;
  text-align: center;
}
</style>
