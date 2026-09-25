<template>
  <view
    class="voice-btn"
    :class="{ recording: isRecording, recognizing: isRecognizing, disabled }"
    hover-class="hover-press"
    @touchstart="onTouchStart"
    @touchend="onTouchEnd"
    @touchcancel="onTouchCancel"
  >
    <!-- 声波柱：语音输入的专属视觉符号（比通用麦克风图标更有辨识度，
         且在单色体系里同样成立）。录音/识别中逐柱跳动，走 transform 合成层动画 -->
    <view class="wave-bars">
      <view class="wave-bar"></view>
      <view class="wave-bar"></view>
      <view class="wave-bar"></view>
      <view class="wave-bar"></view>
      <view class="wave-bar"></view>
      <view class="wave-bar"></view>
      <view class="wave-bar"></view>
    </view>
    <text class="text">{{ statusText }}</text>
  </view>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { ensurePrivacyAuthorize } from '@/utils/privacy'
import { requestAsr } from '@/api/asr'

const props = defineProps({
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['result', 'start', 'end', 'recognizing', 'error'])

const isRecording = ref(false)
const isRecognizing = ref(false)
let recorder = null
let cancelled = false
// 录音计时：60s 上限的最后 10 秒给出倒计时，50s 时震动提醒一次，
// 避免用户说到一半被无预警掐断（60s 上限来自 ASR 上传体积约束）
const recordSeconds = ref(0)
let recordTicker = null
const stopRecordTicker = () => {
  if (recordTicker) { clearInterval(recordTicker); recordTicker = null }
}
const startRecordTicker = () => {
  stopRecordTicker()
  recordSeconds.value = 0
  recordTicker = setInterval(() => {
    recordSeconds.value += 1
    if (recordSeconds.value === 50) {
      const hp = uni.getStorageSync('haptic')
      const hapticOn = (hp === '' || hp === null || hp === undefined) ? true : !!hp
      if (hapticOn) uni.vibrateShort({ type: 'heavy' })
    }
  }, 1000)
}

const statusText = computed(() => {
  if (isRecognizing.value) return '识别中…'
  if (isRecording.value) {
    const remaining = 60 - recordSeconds.value
    if (remaining <= 10) return `${remaining} 秒后自动结束`
    return '松开结束'
  }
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
    stopRecordTicker()
    emit('end')
    // 手指滑出按钮取消：丢弃录音不发识别
    if (cancelled) { cancelled = false; return }
    const path = res?.tempFilePath
    if (!path) { emit('error', { errMsg: '录音失败，请重试' }); return }
    recognizeFile(path)
  })
  recorder.onError(() => {
    isRecording.value = false
    stopRecordTicker()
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
  const agreed = await ensurePrivacyAuthorize('record')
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
  startRecordTicker()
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
  stopRecordTicker()
  emit('end')
  // #ifdef MP-WEIXIN
  if (recorder) recorder.stop()
  // #endif
}

onUnmounted(() => {
  isRecording.value = false
  isRecognizing.value = false
  stopRecordTicker()
})

defineExpose({ isRecording })
</script>

<style lang="scss" scoped>
/* 语音按钮：凸起白键 + 墨黑声波柱（空闲）→ 黑键 + 白柱（录音）。
 * 设计取舍（多轮返工后定稿）：
 *  - 纯黑满宽 = "黑洞"，60% 是空黑，砸在白色输入栏里又重又闷（用户实锤丑）
 *  - 纯浅底 + 灰柱 = 对比不足，柱子像死的
 *  - 正解：空闲用白键渐变配**墨黑**声波柱——单色体系里墨对浅对比最足、
 *    又保持轻盈；录音/识别才反转黑键白柱，状态切换一眼可辨。
 * 白键材质（渐变 + 顶内亮边 + 贴地投影）与面试页模式钮/发送键同语言：
 * 输入栏里所有按键是「凸」的，字段是「凹」的。 */
.voice-btn {
  width: 100%;
  /* 与面试页 composer 的文本域/发送键同高（76rpx）：文字/语音模式切换时
     输入栏总高不变，左右按键高度一致，不会一边高一边矮 */
  height: 76rpx;
  background: linear-gradient(180deg, #FFFFFF 0%, #F4F4F4 100%);
  color: $ink;
  border: 1rpx solid rgba(26, 26, 26, 0.08);
  border-radius: $radius-md;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20rpx;
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 1),
    0 1rpx 3rpx rgba(26, 26, 26, 0.10),
    0 3rpx 10rpx rgba(26, 26, 26, 0.06);
  transition: background $motion-fast $ease-out,
              color $motion-fast $ease-out,
              transform $motion-fast $ease-out,
              border-color $motion-fast $ease-out,
              box-shadow $motion-fast $ease-out;
  box-sizing: border-box;
}
.voice-btn:active {
  transform: scale(0.985);
}
/* 录音/识别中：反转黑键 + 白柱白字 */
.voice-btn.recording,
.voice-btn.recognizing {
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  color: #FFFFFF;
  border-color: transparent;
  transform: scale(1.02);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 8rpx 20rpx rgba(26, 26, 26, 0.28);
}
.voice-btn.disabled {
  opacity: 0.4;
}

/* 声波柱：7 根竖条，宽度/间隔按按钮实际宽度配比；颜色跟随 currentColor
   （空闲墨黑、录音白），对称透明度模拟声波从中心扩散 */
.wave-bars {
  display: flex;
  align-items: center;
  gap: 8rpx;
  height: 44rpx;
  flex-shrink: 0;
}
.wave-bar {
  width: 14rpx;
  border-radius: $radius-pill;
  background: currentColor;
  transform-origin: center;
  animation: waveBreath 2.4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
.wave-bar:nth-child(1) { height: 14rpx; opacity: 0.45; animation-delay: 0s; }
.wave-bar:nth-child(2) { height: 24rpx; opacity: 0.60; animation-delay: 0.18s; }
.wave-bar:nth-child(3) { height: 34rpx; opacity: 0.80; animation-delay: 0.36s; }
.wave-bar:nth-child(4) { height: 44rpx; opacity: 1;    animation-delay: 0.54s; }
.wave-bar:nth-child(5) { height: 34rpx; opacity: 0.80; animation-delay: 0.36s; }
.wave-bar:nth-child(6) { height: 24rpx; opacity: 0.60; animation-delay: 0.18s; }
.wave-bar:nth-child(7) { height: 14rpx; opacity: 0.45; animation-delay: 0s; }

/* 录音/识别中：柱子提速、幅度拉满、透明度统一 */
.voice-btn.recording .wave-bar,
.voice-btn.recognizing .wave-bar {
  opacity: 1;
  animation: waveJump 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
.voice-btn.recording .wave-bar:nth-child(1),
.voice-btn.recognizing .wave-bar:nth-child(1) { animation-delay: 0s; }
.voice-btn.recording .wave-bar:nth-child(2),
.voice-btn.recognizing .wave-bar:nth-child(2) { animation-delay: 0.10s; }
.voice-btn.recording .wave-bar:nth-child(3),
.voice-btn.recognizing .wave-bar:nth-child(3) { animation-delay: 0.20s; }
.voice-btn.recording .wave-bar:nth-child(4),
.voice-btn.recognizing .wave-bar:nth-child(4) { animation-delay: 0.30s; }
.voice-btn.recording .wave-bar:nth-child(5),
.voice-btn.recognizing .wave-bar:nth-child(5) { animation-delay: 0.20s; }
.voice-btn.recording .wave-bar:nth-child(6),
.voice-btn.recognizing .wave-bar:nth-child(6) { animation-delay: 0.10s; }
.voice-btn.recording .wave-bar:nth-child(7),
.voice-btn.recognizing .wave-bar:nth-child(7) { animation-delay: 0s; }

.voice-btn .text {
  font-size: 28rpx;
  color: currentColor;
  font-weight: $weight-semibold;
  letter-spacing: 1rpx;
}

/* 空闲呼吸：慢节奏起伏，让按钮"活着" */
@keyframes waveBreath {
  0%, 100% { transform: scaleY(0.72); }
  50%      { transform: scaleY(1); }
}
/* 录音跳动：幅度大、节奏快 */
@keyframes waveJump {
  0%, 100% { transform: scaleY(0.3); }
  50%      { transform: scaleY(1); }
}
</style>
