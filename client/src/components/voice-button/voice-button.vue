<template>
  <view
    class="voice-btn"
    :class="{ recording: isRecording, disabled }"
    @touchstart="onTouchStart"
    @touchend="onTouchEnd"
    @touchcancel="onTouchCancel"
  >
    <text class="icon">{{ isRecording ? '🔴' : '🎤' }}</text>
    <text class="text">{{ isRecording ? '松开结束' : '按住说话' }}</text>
  </view>
</template>

<script setup>
import { ref, onUnmounted } from 'vue'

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
      // 插件未授权/未声明时降级：语音不可用，由上层提示切换文字输入
      plugin = null
      emit('error', { errMsg: '语音插件未授权，请使用文字输入' })
    }
  }
  // #endif
}

const onTouchStart = () => {
  if (props.disabled) return
  // #ifdef MP-WEIXIN
  initPlugin()
  isRecording.value = true
  emit('start')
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
.voice-btn {
  flex: 1;
  height: 80rpx;
  background: #f5f6fa;
  border-radius: 40rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
}
.voice-btn.recording { background: #ffebee; }
.voice-btn.disabled { opacity: 0.5; }
.icon { font-size: 32rpx; }
.text { font-size: 28rpx; color: #666; }
</style>
