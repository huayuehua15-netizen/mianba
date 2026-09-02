<template>
  <view
    class="voice-btn"
    :class="{ recording: isRecording, disabled }"
    hover-class="hover-press"
    @touchstart="onTouchStart"
    @touchend="onTouchEnd"
    @touchcancel="onTouchCancel"
  >
    <image class="icon" :src="isRecording ? ICONS['mic-white'] : ICONS.mic" mode="aspectFit" />
    <text class="text" :class="{ 'text-recording': isRecording }">{{ isRecording ? '松开结束' : '按住说话' }}</text>
  </view>
</template>

<script setup>
import { ref, onUnmounted } from 'vue'
import { ICONS } from '@/utils/svg-icons'

const props = defineProps({
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['result', 'start', 'end', 'recognizing', 'error'])

const isRecording = ref(false)
let plugin = null

const initPlugin = () => {
  // #ifdef MP-WEIXIN
  if (!plugin) {
    try {
      const wechatSI = requirePlugin('WechatSI')
      plugin = wechatSI.getRecordRecognitionManager()
      plugin.onRecognize = (res) => emit('recognizing', { text: res.result })
      plugin.onStop = (res) => emit('result', { text: res.result })
      plugin.onError = (err) => emit('error', err)
    } catch (e) {
      plugin = null
      emit('error', { errMsg: '语音插件未授权，请使用文字输入' })
    }
  }
  // #endif
}

const onTouchStart = async () => {
  if (props.disabled) return
  // #ifdef MP-WEIXIN
  // 隐私合规门禁：录音访问麦克风，必须先获得授权
  const { ensurePrivacyAuthorize } = await import('@/utils/privacy')
  const agreed = await ensurePrivacyAuthorize()
  if (!agreed) {
    emit('error', { errMsg: '需要授权麦克风才能语音作答' })
    return
  }
  initPlugin()
  if (!plugin) {
    emit('error', { errMsg: '语音插件未授权，请使用文字输入' })
    return
  }
  isRecording.value = true
  emit('start')
  // 震动跟随设置页「震动反馈」开关（默认开），关闭后不再打扰
  const hp = uni.getStorageSync('haptic')
  const hapticOn = (hp === '' || hp === null || hp === undefined) ? true : !!hp
  if (hapticOn) uni.vibrateShort({ type: 'light' })
  plugin.start({ duration: 60000, lang: 'zh_CN' })
  // #endif
  // #ifndef MP-WEIXIN
  isRecording.value = false
  emit('error', { errMsg: '当前环境不支持语音识别，请切换文字输入' })
  // #endif
}

const onTouchEnd = () => {
  if (!isRecording.value) return
  isRecording.value = false
  emit('end')
  // #ifdef MP-WEIXIN
  if (plugin) plugin.stop()
  // #endif
}

const onTouchCancel = () => {
  isRecording.value = false
  // #ifdef MP-WEIXIN
  if (plugin) plugin.stop()
  // #endif
}

onUnmounted(() => { isRecording.value = false })

defineExpose({ isRecording })
</script>

<style lang="scss" scoped>
/* 液态玻璃——淡紫半透明底 + 淡紫描边 + 无阴影；与输入栏 80rpx/26rpx 圆角方块语言统一；录音时转为柔和实色 */
.voice-btn {
  flex: 1;
  height: 80rpx;
  background: rgba(200, 182, 255, 0.18);
  border: 1.5rpx solid rgba(200, 182, 255, 0.4);
  color: #6E5FB8;
  border-radius: 26rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
  transition: background $motion-fast $ease-smooth,
              color $motion-fast $ease-smooth,
              transform 0.15s ease,
              border-color $motion-fast $ease-smooth;
  box-sizing: border-box;
}
.voice-btn:active {
  background: rgba(200, 182, 255, 0.32);
  transform: scale(0.98);
}
.voice-btn.recording {
  background: #C8B6FF;
  border-color: #C8B6FF;
  transform: scale(1.02);
}
.voice-btn.disabled {
  opacity: 0.4;
}
.voice-btn .icon {
  width: 32rpx;
  height: 32rpx;
  flex-shrink: 0;
  display: block;
}
.voice-btn .text {
  font-size: 28rpx;
  color: #6E5FB8;
  font-weight: $weight-semibold;
  letter-spacing: 4rpx;
  transition: color $motion-fast $ease-smooth;
}
.voice-btn .text.text-recording { color: #FFFFFF; }
</style>
