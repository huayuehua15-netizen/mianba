<template>
  <!-- 成就解锁仪式：全屏遮罩 + 中央徽章弹出 + 粒子爆发。
       遮罩常驻、class 切换（不用 v-if），出入场才有连续过渡。
       支持队列：一次达成多枚勋章时逐枚播放， tap 跳到下一枚。 -->
  <view class="ceremony-mask" :class="{ show: visible }" @click="onTap">
    <view class="ceremony-stage" :class="{ show: visible }">
      <!-- 光环：两圈错时扩散，呼应徽章落定的一刻 -->
      <view class="halo halo-1" :class="{ pop: visible }"></view>
      <view class="halo halo-2" :class="{ pop: visible }"></view>

      <!-- 粒子爆发：12 颗向四周飞散，角度预先抖动好，避免机械对称 -->
      <view class="burst">
        <view
          v-for="(p, i) in particles"
          :key="i"
          class="burst-particle"
          :style="visible ? (p.style + p.fly) : p.style"
        ></view>
      </view>

      <!-- 徽章本体：黑材质圆 + 白色图标，落定时回弹 -->
      <view class="medal-badge" :class="{ pop: visible }">
        <view class="medal-badge-inner">
          <image class="medal-icon" :src="ICONS[current.iconWhite] || ICONS[current.icon]" mode="aspectFit" />
        </view>
        <view class="medal-shine"></view>
      </view>

      <!-- 文案：标签 → 名称 → 解锁条件，三行错时浮入 -->
      <view class="ceremony-words" :class="{ show: visible }">
        <text class="ceremony-eyebrow">成就解锁</text>
        <text class="ceremony-name">{{ current.name }}</text>
        <text class="ceremony-desc">{{ current.desc }}</text>
      </view>

      <!-- 计数（队列里还有几枚）+ 操作提示 -->
      <view class="ceremony-foot" :class="{ show: visible }">
        <text v-if="queue.length > 1" class="ceremony-count">{{ queueIndex + 1 }} / {{ queue.length }}</text>
        <text v-else class="ceremony-count-space"></text>
        <text class="ceremony-tap">{{ queue.length > 1 ? '轻点屏幕，看下一枚' : '轻点屏幕，继续练习' }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { onBackPress } from '@dcloudio/uni-app'
import { ICONS } from '@/utils/svg-icons'

const props = defineProps({
  // 队列：[{ name, desc, icon, iconWhite }]，逐枚播放
  queue: { type: Array, default: () => [] }
})
const emit = defineEmits(['finish'])

const visible = ref(false)
const queueIndex = ref(0)
let showTimer = null

const current = computed(() => props.queue[queueIndex.value] || {})

/* 12 颗粒子，角度均布 + 确定性抖动（sin/i 种子），飞散自然而不像打印机。
   style 只写尺寸；终态位移通过 :style 在 .pop 时绑定，避免小程序对
   CSS 自定义属性（--tx）支持不稳导致粒子不动。 */
const particles = computed(() => {
  const n = 12
  return Array.from({ length: n }, (_, i) => {
    const base = (Math.PI * 2 * i) / n
    const jitter = Math.sin(i * 17.3) * 0.4
    const angle = base + jitter
    const dist = 92 + (Math.cos(i * 9.7) * 0.5 + 0.5) * 48
    const x = Math.cos(angle) * dist
    const y = Math.sin(angle) * dist
    const size = 8 + (i % 3) * 5
    // 错时飞出（0~90ms），避免 12 颗同时出发像打印机；收起时无延迟，退场干净
    const delay = (i % 4) * 0.03
    return {
      style: `width: ${size}rpx; height: ${size}rpx;`,
      fly: `transform: translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${i % 2 ? 0.7 : 1}); opacity: ${i % 3 ? 0.9 : 0.65}; transition-delay: ${delay}s;`
    }
  })
})

const play = (index = 0) => {
  if (index >= props.queue.length) {
    visible.value = false
    emit('finish')
    return
  }
  queueIndex.value = index
  // 下一枚先复位再出场，回弹动画才会重新触发（class 必须经历一次 false→true）
  visible.value = false
  clearTimeout(showTimer)
  showTimer = setTimeout(() => { visible.value = true }, 40)
}

const onTap = () => {
  const next = queueIndex.value + 1
  if (next < props.queue.length) {
    play(next)
  } else {
    visible.value = false
    emit('finish')
  }
}

/* 仪式中按返回键不应直接退页：吃掉返回手势，等同轻点（推进到下一枚或关闭）。 */
onBackPress(() => {
  if (!visible.value) return false
  onTap()
  return true
})

defineExpose({ play, visible })
onUnmounted(() => clearTimeout(showTimer))
</script>

<style lang="scss" scoped>
.ceremony-mask {
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(26, 26, 26, 0);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.24s $ease-out, background-color 0.24s $ease-out, visibility 0.24s;
  z-index: 200;
}
.ceremony-mask.show {
  opacity: 1;
  visibility: visible;
  background: rgba(26, 26, 26, 0.42);
}

.ceremony-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 560rpx;
  padding: 72rpx 0 40rpx;
  opacity: 0;
  transform: scale(0.86);
  transition: opacity 0.28s $ease-out, transform 0.36s $ease-smooth;
}
.ceremony-stage.show {
  opacity: 1;
  transform: scale(1);
}

/* ===== 徽章：黑材质圆，落定带回弹 ===== */
.medal-badge {
  position: relative;
  width: 200rpx;
  height: 200rpx;
  border-radius: 50%;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.14),
    inset 0 3rpx 0 rgba(255, 255, 255, 0.32),
    0 24rpx 56rpx rgba(0, 0, 0, 0.34);
  display: flex;
  align-items: center;
  justify-content: center;
  transform: scale(0.2);
  opacity: 0;
  transition: transform 0.44s $ease-bounce, opacity 0.2s $ease-out;
}
.medal-badge.pop {
  transform: scale(1);
  opacity: 1;
}
.medal-badge-inner {
  width: 132rpx;
  height: 132rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.medal-icon { width: 96rpx; height: 96rpx; }
/* 顶光：一道斜向高光扫过黑面，是「金属质感」的来源。
   用径向渐变做边缘柔化，不用 filter:blur（小程序支持不稳）。 */
.medal-shine {
  position: absolute;
  left: 22rpx; top: 18rpx;
  width: 88rpx; height: 44rpx;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.10) 55%, rgba(255, 255, 255, 0) 100%);
  transform: rotate(-28deg);
  pointer-events: none;
}

/* ===== 光环：两圈错时扩散 ===== */
.halo {
  position: absolute;
  top: 72rpx;
  width: 200rpx;
  height: 200rpx;
  border-radius: 50%;
  border: 2rpx solid rgba(255, 255, 255, 0);
  opacity: 0;
  pointer-events: none;
}
.halo.pop {
  animation: haloOut 1s $ease-out forwards;
}
.halo-2.pop { animation-delay: 0.14s; }
@keyframes haloOut {
  0%   { transform: scale(0.55); opacity: 0; border-color: rgba(255, 255, 255, 0.55); }
  18%  { opacity: 1; }
  100% { transform: scale(1.9); opacity: 0; border-color: rgba(255, 255, 255, 0); }
}

/* ===== 粒子爆发 =====
   基础态在 CSS 里（opacity:0、缩小到 0.4）；终态位移/透明度由 :style 内联绑定，
   切换 visible 即触发 transition。不使用 CSS 自定义属性（小程序支持不稳）。 */
.burst {
  position: absolute;
  top: 72rpx;
  width: 200rpx;
  height: 200rpx;
  pointer-events: none;
}
.burst-particle {
  position: absolute;
  left: 50%; top: 50%;
  margin-left: -6rpx;
  margin-top: -6rpx;
  border-radius: 50%;
  /* 仪式底色是深色遮罩，粒子必须是浅色才看得见 */
  background: #FFFFFF;
  opacity: 0;
  transform: translate(0, 0) scale(0.4);
  transition: transform 0.62s $ease-out, opacity 0.62s $ease-out;
}

/* ===== 文案：错时浮入 ===== */
.ceremony-words {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 44rpx;
  opacity: 0;
  transform: translateY(16rpx);
  transition: opacity 0.3s 0.18s $ease-out, transform 0.3s 0.18s $ease-out;
}
.ceremony-words.show { opacity: 1; transform: translateY(0); }

.ceremony-eyebrow {
  font-size: 24rpx;
  font-weight: $weight-semibold;
  color: rgba(255, 255, 255, 0.62);
  letter-spacing: 6rpx;
  text-indent: 6rpx;
}
.ceremony-name {
  margin-top: 16rpx;
  font-size: 48rpx;
  font-weight: $weight-heavy;
  color: #FFFFFF;
  letter-spacing: -0.5rpx;
}
.ceremony-desc {
  margin-top: 12rpx;
  font-size: 26rpx;
  color: rgba(255, 255, 255, 0.66);
  font-weight: $weight-medium;
}

.ceremony-foot {
  margin-top: 48rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14rpx;
  opacity: 0;
  transition: opacity 0.3s 0.34s $ease-out;
}
.ceremony-foot.show { opacity: 1; }
.ceremony-count {
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.5);
  font-variant-numeric: tabular-nums;
}
/* 占位：单枚时没有计数行，但保持纵向间距不跳变 */
.ceremony-count-space { height: 1rpx; }
.ceremony-tap {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.44);
}
</style>
