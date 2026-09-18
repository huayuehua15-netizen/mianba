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
    <text class="text" :class="{ 'text-recording': isRecording }">{{ statusText }}</text>
  </view>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { ensurePrivacyAuthorize } from '@/utils/privacy'
import { requestAsr } from '@/api/asr'
import { ICONS } from '@/utils/svg-icons'

const props = defineProps({
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['result', 'start', 'end', 'recognizing', 'error'])

const isRecording = ref(false)
const isRecognizing = ref(false)
let recorder = null
let cancelled = false

const statusText = computed(() => {
  if (isRecognizing.value) return '识别中…'
  if (isRecording.value) return '松开结束'
  return '按住说话'
})

/* ===== 语音输入：原生录音 → base64 → 服务端百炼 qwen3-asr-flash 识别 =====
 * 为什么不用微信同声传译插件：该插件仅对企业主体开放，个人主体在插件管理
 * 添加时直接被拒（「主体类型不符合要求」），连提审都会被驳回。
 * 原生 getRecorderManager 无主体限制；录音 mp3 ≤60s（base64 后 ≤1.3MB），
 * 服务端密钥体系与 TTS 相同。 */

const getRecorder = () => {
  if (recorder) return recorder
  recorder = uni.getRecorderManager()
  recorder.onStop((res) => {
    isRecording.value = false
    emit('end')
    // 手指滑出按钮取消：丢弃录音不发识别
    if (cancelled) { cancelled = false; return }
    const path = res?.tempFilePath
    if (!path) { emit('error', { errMsg: '录音失败，请重试' }); return }
    recognizeFile(path)
  })
  recorder.onError(() => {
    isRecording.value = false
    emit('error', { errMsg: '录音失败，请检查麦克风权限' })
  })
  return recorder
}

// 麦克风 scope 授权：未授权时申请，曾被拒则引导去设置页开启
const ensureRecordScope = () => new Promise((resolve) => {
  uni.getSetting({
    success: (res) => {
      const auth = res.authSetting && res.authSetting['scope.record']
      if (auth === true) { resolve(true); return }
      if (auth === false) {
        uni.showModal({
          title: '需要麦克风权限',
          content: '语音作答需要使用麦克风，请在设置中开启',
          confirmText: '去设置',
          success: (r) => { if (r.confirm) uni.openSetting({}) }
        })
        resolve(false)
        return
      }
      uni.authorize({
        scope: 'scope.record',
        success: () => resolve(true),
        fail: () => { resolve(false) }
      })
    },
    fail: () => resolve(false)
  })
})

const recognizeFile = (filePath) => {
  isRecognizing.value = true
  uni.getFileSystemManager().readFile({
    filePath,
    encoding: 'base64',
    success: async (fsRes) => {
      try {
        const res = await requestAsr(fsRes.data, 'audio/mp3')
        isRecognizing.value = false
        if (res && res.text) {
          emit('result', { text: res.text })
        } else {
          emit('error', { errMsg: '没有听清你说的话，请再试一次' })
        }
      } catch (e) {
        isRecognizing.value = false
        emit('error', { errMsg: e?.message || '语音识别失败，请重试' })
      }
    },
    fail: () => {
      isRecognizing.value = false
      emit('error', { errMsg: '录音文件读取失败' })
    }
  })
}

const onTouchStart = async () => {
  if (props.disabled || isRecognizing.value) return
  // #ifdef MP-WEIXIN
  // 隐私合规门禁（隐私协议弹窗）+ 麦克风 scope 授权，两者都过才开始录音
  const agreed = await ensurePrivacyAuthorize()
  if (!agreed) return
  const scoped = await ensureRecordScope()
  if (!scoped) {
    emit('error', { errMsg: '需要授权麦克风才能语音作答' })
    return
  }
  cancelled = false
  isRecording.value = true
  emit('start')
  // 震动跟随设置页「震动反馈」开关（默认开）
  const hp = uni.getStorageSync('haptic')
  const hapticOn = (hp === '' || hp === null || hp === undefined) ? true : !!hp
  if (hapticOn) uni.vibrateShort({ type: 'light' })
  getRecorder().start({ duration: 60000, format: 'mp3', sampleRate: 16000, encodeBitRate: 96000 })
  // #endif
  // #ifndef MP-WEIXIN
  isRecording.value = false
  emit('error', { errMsg: '当前环境不支持语音作答，请切换文字输入' })
  // #endif
}

const onTouchEnd = () => {
  if (!isRecording.value) return
  // #ifdef MP-WEIXIN
  if (recorder) recorder.stop()
  // #endif
}

const onTouchCancel = () => {
  if (!isRecording.value) return
  cancelled = true
  isRecording.value = false
  emit('end')
  // #ifdef MP-WEIXIN
  if (recorder) recorder.stop()
  // #endif
}

onUnmounted(() => {
  isRecording.value = false
  isRecognizing.value = false
})

defineExpose({ isRecording })
</script>

<style lang="scss" scoped>
/* 语音按钮：单色体系。默认浅填充无描边（与输入栏圆角语言统一），录音中转为纯黑实底 → 状态一眼可辨。 */
.voice-btn {
  flex: 1;
  height: 80rpx;
  background: $bg-fill;
  color: $ink;
  border-radius: $radius-md;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
  transition: background-color $motion-fast $ease-out,
              color $motion-fast $ease-out,
              transform $motion-fast $ease-out;
  box-sizing: border-box;
}
.voice-btn:active {
  background: $bg-fill-strong;
  transform: scale(0.985);
}
.voice-btn.recording {
  background: $ink;
  transform: scale(1.015);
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
  color: $ink;
  font-weight: $weight-semibold;
  letter-spacing: 0;
  transition: color $motion-fast $ease-out;
}
.voice-btn .text.text-recording { color: #FFFFFF; }
.voice-btn.recording .icon { filter: none; }
</style>
