<template>
  <!-- v32：内层 key 绑定到当前文案 —— 这是「分阶段文案切换」真正能播动画的关键。
       原实现只给 .loading-title 挂了 `animation: titleIn`，
       但 Vue 在同一个节点上改文本**不会重建节点**，CSS 动画因此不会重播：
       第一段文案进场时播一次，之后 stages 换字全是硬切。
       给节点换 key 让 Vue 销毁重建该 <text>，动画才会重新触发。
       代价极小（一个文字节点），且它本来就是每几秒才换一次。
       ⚠️ 只给文字节点加 key，不要给整个 .loading-overlay 加 ——
       那会让遮罩本身重播 fadeIn，长等待期间反复闪。 -->
  <view class="loading-overlay" catchtouchmove="noop">
    <view class="loading-card">
      <image class="loading-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
      <view class="loading-dots">
        <view class="loading-dot"></view>
        <view class="loading-dot"></view>
        <view class="loading-dot"></view>
      </view>
      <text class="loading-title" :key="currentTitle">{{ currentTitle }}</text>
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
 *
 * ===== v32 关于「闪一下」的核查结论（记录在案，避免重复排查）=====
 * 三个调用点的挂载窗口都足够长，**不需要**最小展示时长 / 延迟挂载：
 *   · interview 页 isGenerating —— 生成报告，实测 6~25s
 *   · interview-config 页 starting —— 同步生成首题，AI 最长 60s；
 *     且失败时 catch 里是 starting=false + toast，属于「已经等了很久才失败」，
 *     不存在「毫秒级成功/失败」的路径
 *   · report 页 showLoading —— 轮询期一直为真，直到报告就绪或轮询耗尽
 * 换言之本组件的调用方全是**长耗时**操作。真正会「闪」的是
 * settings 页那两个 uni.showLoading（清空数据 / 注销账号）——
 * 那不属于本组件，已在 settings 页就地替换为 confirm-sheet 的 busy 态。
 *
 * 退场仍刻意**不做**淡出：见下方样式块注释（跳转前不隐藏是本组件的核心契约，
 * 淡出会露出被清空的底层页面，那是比「硬消失」更糟的闪）。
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

/* catchtouchmove 需要一个事件处理函数才能生效。
   全屏遮罩期间底下的页面仍在，手指滑动会带动页面滚动（用户看到遮罩是静止的、
   背后内容却在动，观感是"卡住"）。本组件此前漏了这层防护，
   与 confirm-sheet / medal-detail / day-detail-sheet 的做法对齐。 */
const noop = () => {}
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
  background: $bg-page;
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
  top: -20rpx;
  left: -20rpx;
  right: -20rpx;
  bottom: -20rpx;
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
  background: $ink;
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
  font-size: $font-lg;
  font-weight: $weight-bold;
  color: $text-1;
  /* v31：分阶段文案此前是硬切（currentTitle.value = text，无过渡），
     标题「啪」地换字比渐变更廉价。
     ⚠️ v32 修正：原注释写「Vue 在 currentTitle 变化时会重跑该节点的 animation，
     所以只加 CSS 就够」—— 这是错的。同一个节点上改文本不会重建节点，
     动画不会重播（只有首次插入时播一次）。模板里已补 :key="currentTitle"
     强制重建该文字节点，所以这段 CSS 现在才真正生效。 */
  animation: titleIn $motion-slow $ease-out both;
}
@keyframes titleIn {
  from { opacity: 0; transform: translateY(8rpx); }
  to   { opacity: 1; transform: none; }
}

.loading-sub {
  margin-top: 12rpx;
  font-size: $font-sm;
  color: $text-3;
  line-height: 1.6;
  text-align: center;
}
</style>
