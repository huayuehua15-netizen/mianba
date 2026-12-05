<template>
  <!-- ===== AI 内容举报抽屉 =====
       为什么必须存在（不是产品加分项）：
       Google Play「AI 生成内容」政策要求，使用 AI 生成内容的应用**必须提供应用内
       举报/标记机制，让用户无需退出应用即可向开发者举报冒犯性内容**。
       本产品每一道题、每一条追问、每段点评、每份报告都由大模型实时生成，
       没有这个入口，提审会被以「缺少 AI 内容举报机制」驳回。

       为什么做成独立的底部抽屉而不是塞进 confirm-sheet：
       ① confirm-sheet 是「确认/取消」二值语义（confirm 事件不带数据），
          而举报需要携带 reason + 补充说明；
       ② 举报是「多选一 + 可选文字」的表单，不是一句话确认。
       但进出场动画、遮罩、触控行为刻意与 confirm-sheet 完全对齐 ——
       同一个应用里两个抽屉长得不一样，比多写 200 行更糟。 -->
  <view
    v-if="mounted"
    class="fs-mask"
    :class="{ 'fs-in': active }"
    @click="requestClose"
    catchtouchmove="noop"
  >
    <view class="fs-sheet" :class="{ 'fs-sheet-in': active }" catchtouchmove="noop" @click.stop>
      <view class="fs-handle"></view>

      <view class="fs-head">
        <text class="fs-title">举报这条内容</text>
        <text class="fs-desc">AI 生成的内容可能出错或不当。你的反馈会用于改进内容质量，不会影响你的面试成绩。</text>
      </view>

      <!-- 被举报内容的摘录：让用户确认「我举报的到底是哪一句」。
           长文本截断到 3 行，避免抽屉被一条长点评撑满。 -->
      <view class="fs-quote" v-if="quote">
        <text class="fs-quote-text">{{ quote }}</text>
      </view>

      <!-- 举报理由：单选。5 个选项对应后端 ContentFlag.REASONS -->
      <view class="fs-reasons">
        <view
          v-for="opt in REASON_OPTIONS"
          :key="opt.value"
          class="fs-reason"
          :class="{ on: reason === opt.value }"
          hover-class="fs-reason-press"
          @click="reason = opt.value"
        >
          <view class="fs-radio" :class="{ on: reason === opt.value }">
            <view class="fs-radio-dot" v-if="reason === opt.value"></view>
          </view>
          <view class="fs-reason-body">
            <text class="fs-reason-label">{{ opt.label }}</text>
            <text class="fs-reason-hint">{{ opt.hint }}</text>
          </view>
        </view>
      </view>

      <!-- 补充说明：选填。不设必填，避免「举报还要写作文」把用户劝退 -->
      <view class="fs-field">
        <textarea
          class="fs-textarea"
          v-model="detail"
          :maxlength="MAX_DETAIL"
          placeholder="补充说明（选填）"
          placeholder-class="fs-placeholder"
          :disabled="submitting"
          auto-height
          :show-confirm-bar="false"
          :cursor-spacing="24"
        />
        <text class="fs-counter">{{ detail.length }}/{{ MAX_DETAIL }}</text>
      </view>

      <view class="fs-actions">
        <view class="fs-btn fs-btn-cancel" hover-class="hover-press" @click="requestClose">取消</view>
        <view
          class="fs-btn fs-btn-submit"
          :class="{ ready: !!reason, busy: submitting }"
          hover-class="hover-press"
          @click="onSubmit"
        >
          <view v-if="submitting" class="fs-spin"></view>
          <text class="fs-btn-text">{{ submitting ? '提交中…' : '提交举报' }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch, onUnmounted } from 'vue'
import { flagContent } from '@/api/report'

/* payload 由调用方给定：
   { interviewId, targetType, roundNumber, subRound, quote }
   targetType: 'question' | 'feedback' | 'ending' | 'report'
   roundNumber: 1-based 题号；subRound: 主问题 -1，追问 0/1
   quote: 用于展示与被举报内容一致的摘录（后端也会自己从库里取，这个是给用户看的） */
const props = defineProps({
  visible: { type: Boolean, default: false },
  payload: { type: Object, default: null }
})
const emit = defineEmits(['update:visible', 'done'])

const MAX_DETAIL = 200

/* 理由选项：与 server/src/models/ContentFlag.js 的 REASONS 一一对应。
   hint 用一句人话解释「这条理由到底指什么」——
   「不实信息」单独四个字，用户不知道是「AI 说错了我的经历」还是「AI 给了错误知识」，
   解释清楚能显著减少误报（误报会让真正的问题淹没在噪声里）。 */
const REASON_OPTIONS = [
  { value: 'offensive', label: '冒犯或歧视', hint: '包含侮辱、贬损、歧视性表述' },
  { value: 'harmful', label: '有害或危险', hint: '鼓励自伤、违法或危险行为' },
  { value: 'inaccurate', label: '事实错误', hint: '专业知识讲错，或对我的回答判断失实' },
  { value: 'privacy', label: '涉及个人隐私', hint: '编造或泄露了我的个人信息' },
  { value: 'other', label: '其他问题', hint: '以上都不符合，我在下面说明' }
]

const REASON_VALUES = REASON_OPTIONS.map((o) => o.value)

const mounted = ref(false)
const active = ref(false)
const reason = ref('')
const detail = ref('')
const submitting = ref(false)
let enterTimer = null
let exitTimer = null
// 与 confirm-sheet 同一组常量：等一帧让初态上屏，退场等过渡播完再卸
const ENTER_NEXT_FRAME_MS = 20
const CLOSE_MS = 360

const clearEnter = () => { if (enterTimer) { clearTimeout(enterTimer); enterTimer = null } }
const clearExit = () => { if (exitTimer) { clearTimeout(exitTimer); exitTimer = null } }

const openSheet = () => {
  clearEnter()
  clearExit()
  mounted.value = true
  active.value = false
  enterTimer = setTimeout(() => { enterTimer = null; active.value = true }, ENTER_NEXT_FRAME_MS)
}

const finishExit = () => {
  clearEnter()
  clearExit()
  mounted.value = false
  active.value = false
}

const requestClose = () => {
  if (!mounted.value || submitting.value) return
  clearEnter()
  active.value = false
  emit('update:visible', false)
  clearExit()
  exitTimer = setTimeout(finishExit, CLOSE_MS + 20)
}

watch(
  () => props.visible,
  (v) => {
    if (v) {
      /* 每次打开都重置表单。上一次举报的 reason 留着会让「这次点了什么」变得含糊，
         而且用户很容易直接点提交、把上一次的理由又报一遍。 */
      reason.value = ''
      detail.value = ''
      submitting.value = false
      openSheet()
    } else if (mounted.value) {
      active.value = false
      clearExit()
      exitTimer = setTimeout(finishExit, CLOSE_MS + 20)
    }
  },
  { immediate: true }
)

const onSubmit = async () => {
  if (!reason.value || submitting.value) return
  if (!REASON_VALUES.includes(reason.value)) return

  const p = props.payload
  if (!p || !p.interviewId) {
    // 没有面试上下文时不该出现这个抽屉；真出现也不要静默失败
    uni.showToast({ title: '会话信息缺失，请返回重试', icon: 'none' })
    return
  }

  submitting.value = true
  try {
    await flagContent(p.interviewId, {
      target_type: p.targetType,
      reason: reason.value,
      round_number: p.roundNumber,
      sub_round: p.subRound,
      detail: detail.value.trim(),
      excerpt: p.quote || ''
    })
    // 提交成功 → 关闭并通知调用方（用于把入口标记成「已反馈」）
    emit('update:visible', false)
    emit('done')
    uni.showToast({ title: '已收到，感谢反馈', icon: 'none' })
    clearExit()
    exitTimer = setTimeout(finishExit, CLOSE_MS + 20)
  } catch (e) {
    /* 失败时**不关闭**、不清空 —— 用户已经打的字必须留着。
       这也是 api 层用 silent:true 的原因：统一 toast 会把抽屉顶掉。 */
    uni.showToast({ title: e?.message || '提交失败，请稍后重试', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

// catchtouchmove 需要一个处理函数才生效（与 confirm-sheet 同一做法）
const noop = () => {}

onUnmounted(() => {
  clearEnter()
  clearExit()
})
</script>

<style lang="scss" scoped>
/* 遮罩与抽屉：时长/缓动与 confirm-sheet 完全一致（$motion-slow / $ease-out），
   两个抽屉在不同页面出现时手感应当一样。 */
.fs-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1000;
  background: rgba(26, 26, 26, 0.45);
  display: flex;
  align-items: flex-end;
  opacity: 0;
  transition: opacity $motion-slow $ease-out;
}
.fs-mask.fs-in { opacity: 1; }

.fs-sheet {
  width: 100%;
  background: $paper-card;
  border-radius: $radius-2xl $radius-2xl 0 0;
  padding: 20rpx 48rpx calc(40rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  box-shadow: $shadow-sheet;
  transform: translateY(100%);
  transition: transform $motion-slow $ease-out;
}
.fs-sheet.fs-sheet-in { transform: translateY(0); }

.fs-handle {
  width: 64rpx;
  height: 8rpx;
  border-radius: $radius-sm;
  background: $track;
  margin: 0 auto 28rpx;
}

.fs-head { margin-bottom: 24rpx; }
.fs-title {
  display: block;
  font-size: 36rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.2;
  letter-spacing: -1rpx;
  margin-bottom: 12rpx;
}
.fs-desc {
  display: block;
  font-size: 26rpx;
  color: $text-3;
  line-height: 1.6;
}

/* 被举报内容摘录：左侧朱砂立边 + 浅纸底，与全站「引文/批注」同一语法，
   不另造一种引用样式。3 行截断（-webkit-line-clamp 在小程序与 App 的
   webview 里都可用；不支持时退化成自然换行，也不会破版）。 */
.fs-quote {
  border-left: 6rpx solid $verm-line;
  background: $paper-sunken;
  border-radius: 0 $radius-md $radius-md 0;
  padding: 20rpx 24rpx;
  margin-bottom: 28rpx;
}
.fs-quote-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  font-size: 26rpx;
  color: $text-2;
  line-height: 1.6;
}

/* 理由列表：整行可点（短边 ≥ 88rpx，满足 44pt 触控底线），
   选中态用朱砂描边 + 实心圆点，不铺满底色 —— 一次只选一个，
   满屏朱砂底会把「已选」这件事说三遍。 */
.fs-reasons { margin-bottom: 24rpx; }
.fs-reason {
  display: flex;
  align-items: flex-start;
  padding: 20rpx 20rpx;
  border-radius: $radius-md;
  border: 2rpx solid transparent;
  transition: border-color $motion-fast $ease-out, background-color $motion-fast $ease-out;
}
.fs-reason + .fs-reason { margin-top: 8rpx; }
.fs-reason.on {
  border-color: $verm-line;
  background: $verm-soft;
}
.fs-reason-press { opacity: $press-opacity; }

/* 单选圆点用 50% 而不是 $radius-pill：v35 的胶囊令牌语义是「可切换的
   多选 chip」，这里是一颗真圆，登记进 PILL_OK 反而会把白名单撑松。 */
.fs-radio {
  width: 36rpx;
  height: 36rpx;
  border-radius: 50%;
  border: 2rpx solid $ash;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: 20rpx;
  margin-top: 4rpx;
  transition: border-color $motion-fast $ease-out;
}
.fs-radio.on { border-color: $verm; }
.fs-radio-dot {
  width: 18rpx;
  height: 18rpx;
  border-radius: 50%;
  background: $verm;
}

.fs-reason-body { flex: 1; }
.fs-reason-label {
  display: block;
  font-size: 28rpx;
  font-weight: $weight-semibold;
  color: $text-1;
  line-height: 1.35;
}
.fs-reason-hint {
  display: block;
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.5;
  margin-top: 4rpx;
}

/* 补充说明输入区 */
.fs-field {
  position: relative;
  background: $paper-sunken;
  border-radius: $radius-md;
  padding: 20rpx 24rpx 44rpx;
  margin-bottom: 28rpx;
}
.fs-textarea {
  width: 100%;
  min-height: 96rpx;
  font-size: 26rpx;
  color: $text-1;
  line-height: 1.6;
  box-sizing: border-box;
}
.fs-placeholder { color: $ash; }
.fs-counter {
  position: absolute;
  right: 24rpx;
  bottom: 16rpx;
  font-size: 22rpx;
  color: $text-4;
  font-variant-numeric: tabular-nums;
}

/* 按钮：与 confirm-sheet 的 .cs-btn 同规格（186rpx 高的一半、圆角 16rpx） */
.fs-actions {
  display: flex;
  gap: 24rpx;
}
.fs-btn {
  flex: 1;
  height: 92rpx;
  border-radius: $radius-btn;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: $weight-bold;
}
.fs-btn-cancel {
  background: $paper-sunken;
  color: $text-2;
}
.fs-btn-submit {
  background: $hint;
  color: $text-4;
  transition: background-color $motion-fast $ease-out, color $motion-fast $ease-out;
}
.fs-btn-submit.ready {
  background: $ink;
  color: $text-on-accent;
}
.fs-btn-submit.busy { opacity: $press-opacity-strong; }
.fs-btn-text { line-height: 1; }

/* 进行中的旋转点：与 confirm-sheet 的 .cs-spin 同一形态，
   让「请求已经发出去了」这件事在两种抽屉里表现一致。 */
.fs-spin {
  width: 20rpx;
  height: 20rpx;
  border-radius: 50%;
  border: 3rpx solid rgba(255, 255, 255, 0.32);
  border-top-color: $text-on-accent;
  margin-right: 12rpx;
  animation: fsSpin 0.8s linear infinite;
}
@keyframes fsSpin {
  to { transform: rotate(360deg); }
}
</style>
