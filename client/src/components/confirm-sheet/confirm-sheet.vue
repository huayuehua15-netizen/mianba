<template>
  <!-- 危险操作确认抽屉：替代注销账号原来的「两个原生 showModal 连环弹」。
       原生弹窗的问题：①两弹连击、体验生硬；②一段长文字不可扫读；
       ③红色确认键与 app 黑白语言脱节。
       本组件用清单式列出「会删掉什么」+ 勾选确认 + 郑重的确认按钮。 -->
  <!-- catchtouchmove="noop"：挡住滚动穿透（P2 修复，2026-10-08）。
       使用方 settings 页是长列表且未锁页面滚动，抽屉只盖住视觉层；真机上下滑抽屉区域时
       touchmove 会穿透到背景页面（用户看到抽屉后面的列表在动）。
       同项目的 day-detail-sheet 与 profile-edit 遮罩都显式加了同样的防护并留了说明，
       本组件此前漏了。加在遮罩上安全（抽屉内部无滚动区域，
       且不能加到祖先上否则会连带禁掉内部滚动）。 -->
  <view v-if="visible" class="cs-mask" :class="{ light: isLight }" @click="onCancel" catchtouchmove="noop">
    <!-- 抽屉本体也挂 catchtouchmove：mask 是本节点的父级，手指落在面板内容上时
         touchmove 要冒泡到遮罩才被吞掉，而**页面滚动此时往往已经被启动**，
         事件拦截拦不住「已经在滚的页面」（真机实测同类问题，见 medal-detail）。
         这里在内容层再挡一次，与宿主页面的 page-meta 滚动锁构成双保险。 -->
    <view class="cs-sheet" :class="{ light: isLight }" catchtouchmove="noop" @click.stop>
      <view class="cs-handle"></view>

      <view class="cs-head">
        <text class="cs-title">{{ title }}</text>
        <text class="cs-desc">{{ desc }}</text>
      </view>

      <!-- 清单：把「会删什么」逐条列出，比一段长文字可扫读得多。
           light 模式下可选（轻量确认不强制清单） -->
      <view class="cs-list" v-if="items?.length">
        <view class="cs-item" v-for="(t, i) in items" :key="i">
          <text class="cs-dot"></text>
          <text class="cs-item-text">{{ t }}</text>
        </view>
      </view>

      <!-- 勾选确认：必须主动勾选才允许提交，是「确认键」之外的二次门槛。
           高危操作只用一个按钮确认太轻，连环弹窗又太烦——勾选是中间解。
           light 模式（轻量确认）不需要这层门槛：它用于「结束面试 / 删除一条记录」
           这类后果明确但不至于毁数据的操作，强上勾选只会让人烦躁。 -->
      <view class="cs-check" v-if="needCheck" hover-class="cs-check-press" @click="checked = !checked">
        <view class="cs-box" :class="{ on: checked }">
          <view class="cs-box-fill" v-if="checked"></view>
        </view>
        <text class="cs-check-text">{{ checkLabel }}</text>
      </view>

      <view class="cs-actions">
        <view class="cs-btn cs-btn-cancel" hover-class="hover-press" @click="onCancel">{{ cancelText }}</view>
        <view
          class="cs-btn cs-btn-danger"
          :class="{ ready: canConfirm, tone: dangerTone }"
          hover-class="hover-press"
          @click="onConfirm"
        >{{ confirmText }}</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  title: { type: String, default: '确认操作' },
  desc: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  checkLabel: { type: String, default: '我已了解后果' },
  confirmText: { type: String, default: '确认' },
  cancelText: { type: String, default: '取消' },
  /* variant: 'danger'（默认，重操作：清单+勾选+红色门槛） | 'light'（轻确认：无勾选门槛，一句话+两个按钮）
     为什么要两种：重操作（注销/清空数据）需要「勾选+清单」这种强门槛防止误触；
     但「结束面试 / 删除一条记录」这类后果明确、不至于毁数据的操作，
     强上勾选只会让人烦躁 —— 这是之前它们一直用原生弹窗的原因。
     light 模式让「视觉统一」与「不惹人烦」可以同时成立。 */
  variant: { type: String, default: 'danger' },
  /* dangerTone: light 模式下确认键的色 —— true=破坏性（红），false=中性（黑）。
     删除记录用 true（红色，与危险语义一致）；结束面试这种非破坏性操作用 false（黑）。 */
  dangerTone: { type: Boolean, default: true }
})
const emit = defineEmits(['confirm', 'cancel', 'update:visible'])

const isLight = computed(() => props.variant === 'light')
const needCheck = computed(() => !isLight.value)   // light 不需要勾选门槛
const canConfirm = computed(() => (needCheck.value ? checked.value : true))

const checked = ref(false)

// 每次打开都重置勾选：上次勾过不能带到这次，危险操作必须每次重新确认
watch(() => props.visible, (v) => { if (v) checked.value = false })

const onConfirm = () => {
  if (!canConfirm.value) return
  emit('confirm')
}
const onCancel = () => emit('update:visible', false)

/* catchtouchmove 需要一个事件处理函数才能生效（模板里绑定在遮罩上，用于挡滚动穿透）。
   空实现即可 —— 目的只是「吃掉」touchmove 事件不让它冒泡到背景页面。 */
const noop = () => {}
</script>

<style lang="scss" scoped>
/* 遮罩：盖住全页，点击空白处取消 */
.cs-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(26, 26, 26, 0.45);
  display: flex;
  align-items: flex-end;
  animation: csFade $motion-base $ease-out both;
}
@keyframes csFade {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* 抽屉：白底大圆角顶角，从底部滑入 */
.cs-sheet {
  width: 100%;
  background: #FFFFFF;
  border-radius: $radius-2xl $radius-2xl 0 0;
  padding: 20rpx 48rpx calc(40rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  box-shadow: $shadow-sheet;
  animation: csUp $motion-slow $ease-out both;
}
@keyframes csUp {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}
.cs-handle {
  width: 64rpx;
  height: 8rpx;
  border-radius: $radius-pill;
  background: #E0E0E0;
  margin: 0 auto 28rpx;
}

.cs-head { margin-bottom: 28rpx; }
.cs-title {
  display: block;
  font-size: 36rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1.2;
  letter-spacing: -1rpx;
  margin-bottom: 12rpx;
}
.cs-desc {
  display: block;
  font-size: 26rpx;
  color: #888888;
  line-height: 1.6;
}

/* 清单 */
.cs-list {
  background: $bg-fill;
  border-radius: $radius-md;
  padding: 24rpx 28rpx;
  margin-bottom: 28rpx;
}
.cs-item {
  display: flex;
  align-items: flex-start;
}
.cs-item + .cs-item { margin-top: 16rpx; }
.cs-dot {
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
  background: #1A1A1A;
  flex-shrink: 0;
  margin-right: 16rpx;
  margin-top: 12rpx;
}
.cs-item-text {
  flex: 1;
  font-size: 26rpx;
  color: #1A1A1A;
  line-height: 1.6;
}

/* 勾选确认 */
.cs-check {
  display: flex;
  align-items: flex-start;
  padding: 8rpx 0;
  margin-bottom: 28rpx;
}
.cs-check-press { opacity: $press-opacity; }
.cs-box {
  width: 40rpx;
  height: 40rpx;
  /* 圆角收进刻度（12 不在 8/16 刻度上） */
  border-radius: $radius-sm;
  border: 2rpx solid $ash;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: 16rpx;
  margin-top: 2rpx;
  box-sizing: border-box;
  transition: background-color $motion-fast $ease-out, border-color $motion-fast $ease-out;
}
.cs-box.on {
  background: #1A1A1A;
  border-color: #1A1A1A;
}
/* 对勾：两条边拼出 L 形 */
.cs-box-fill {
  width: 18rpx;
  height: 10rpx;
  border-left: 3rpx solid #FFFFFF;
  border-bottom: 3rpx solid #FFFFFF;
  transform: rotate(-45deg) translateY(-2rpx);
}
.cs-check-text {
  flex: 1;
  font-size: 26rpx;
  color: #1A1A1A;
  line-height: 1.6;
  font-weight: 500;
}

/* 操作按钮 */
.cs-actions {
  display: flex;
  gap: 20rpx;
}
.cs-btn {
  flex: 1;
  height: 96rpx;
  border-radius: $radius-btn;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 700;
  box-sizing: border-box;
}
.cs-btn-cancel {
  background: $bg-fill;
  color: #1A1A1A;
}
/* 危险确认：未勾选时是浅灰禁用态，勾选后才升黑——
   「变黑」本身就是「你刚授权了这个危险操作」的视觉确认 */
.cs-btn-danger {
  background: $bg-fill-strong;
  color: #888888;
  transition: background 0.25s $ease-out, color 0.25s $ease-out, box-shadow 0.25s $ease-out;
}
.cs-btn-danger.ready {
  background: $ink;
  color: #FFFFFF;
  /* v23：删唯一例外的按钮阴影——"升黑"本身已是确认，全站按钮无阴影口径统一 */
}
/* 破坏性确认键（dangerTone=true）：红色实心，明确「这一步不可逆」 */
.cs-btn-danger.ready.tone {
  background: $danger;
  color: #FFFFFF;
}

/* ===== light 变体（v25）=====
   轻量确认：给「结束面试 / 删除一条记录」这类后果明确但不至于毁数据的操作。
   与 danger 的差异只在「门槛」与「体量」，视觉语言完全一致（同一套单色 + 红/黑语义）。 */
.cs-mask.light { align-items: center; }        /* 轻量确认居中，更像 iOS 动作表 */
.cs-sheet.light {
  width: auto;
  margin: 0 64rpx;
  border-radius: $radius-2xl;
  padding: 48rpx 40rpx 40rpx;
  box-shadow: $shadow-pop;
  animation: csPop $motion-base $ease-out both;
}
@keyframes csPop {
  from { opacity: 0; transform: translateY(24rpx) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.cs-sheet.light .cs-handle { display: none; }
.cs-sheet.light .cs-title { font-size: 34rpx; margin-bottom: 10rpx; }
.cs-sheet.light .cs-btn { height: 88rpx; }
</style>
