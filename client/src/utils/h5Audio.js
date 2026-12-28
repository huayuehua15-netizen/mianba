/**
 * H5 浏览器音频工具（仅 H5 端引入，小程序 / App 产物不会打包本文件）
 * ============================================================================
 * 为什么不用 MediaRecorder 直接产出的 webm/opus 上传 ASR：
 *   阿里云百炼 qwen3-asr-flash 对 WAV / MP3 支持最明确，webm/opus 容器在部分
 *   浏览器（Firefox 默认 opus、iOS Safari 默认 mp4/aac）下容器不统一、上游可能拒识。
 * 所以统一在前端解码重采样为 **16kHz · 单声道 · 16-bit PCM WAV**：
 *   · 与小程序端 sampleRate:16000 的录音口径完全一致；
 *   · 16kHz 16bit 单声道 1 秒 = 32KB，60 秒原始 PCM ≈ 1.92MB，base64 后 ≈ 2.56MB，
 *     落在服务端 express.json({ limit: '3mb' }) 上限内（余量充足）。
 * ============================================================================
 */

/**
 * 浏览器端环境自检：返回 { ok, reason }
 * 注意：getUserMedia 只在安全上下文（HTTPS 或 localhost/127.0.0.1）可用；
 * 用局域网 IP + http:// 访问 H5 时浏览器会隐藏 mediaDevices，必须提前说清原因。
 */
export const checkH5MicSupport = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { ok: false, reason: '当前环境不支持语音作答，请切换文字输入' }
  }
  const hasMedia = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  const hasRecorder = typeof window.MediaRecorder !== 'undefined'
  const AC = window.AudioContext || window.webkitAudioContext
  if (!hasMedia || !hasRecorder || !AC) {
    if (window.isSecureContext === false) {
      return { ok: false, reason: '语音作答需要 HTTPS 安全连接，请用 HTTPS 打开或切换文字输入' }
    }
    return { ok: false, reason: '当前浏览器不支持麦克风录音，请切换文字输入' }
  }
  return { ok: true, reason: '' }
}

/** ArrayBuffer → 纯 base64 字符串（分块处理，避免 String.fromCharCode 栈溢出） */
export const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

/** 线性插值重采样到目标采样率 */
const resampleLinear = (input, fromRate, toRate) => {
  if (fromRate === toRate || !input.length) return input
  const outLen = Math.max(1, Math.round((input.length * toRate) / fromRate))
  const out = new Float32Array(outLen)
  const ratio = fromRate / toRate
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio
    const idx = Math.floor(pos)
    const frac = pos - idx
    const s0 = input[idx] || 0
    const s1 = input[Math.min(idx + 1, input.length - 1)] || 0
    out[i] = s0 + (s1 - s0) * frac
  }
  return out
}

/**
 * Float32Array PCM（-1~1）编码为标准 16-bit 单声道 WAV ArrayBuffer
 */
export const encodeWavPcm16 = (samples, sampleRate = 16000) => {
  const dataBytes = samples.length * 2
  const buffer = new ArrayBuffer(44 + dataBytes)
  const view = new DataView(buffer)
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)          // PCM fmt chunk 大小
  view.setUint16(20, 1, true)           // 1 = PCM 线性编码
  view.setUint16(22, 1, true)           // 单声道
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byte rate
  view.setUint16(32, 2, true)           // block align
  view.setUint16(34, 16, true)          // bits per sample
  writeStr(36, 'data')
  view.setUint32(40, dataBytes, true)
  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    offset += 2
  }
  return buffer
}

/**
 * MediaRecorder 产生的音频 Blob → { base64, mime }
 * 首选 Web Audio decodeAudioData 解码 → 混成单声道 → 重采样 16kHz → 封装 WAV；
 * 若浏览器解码器不支持该容器（极少数老旧实现），回退为直传原始 Blob（带原始 MIME）。
 */
export const blobToWavBase64 = async (blob) => {
  const AC = window.AudioContext || window.webkitAudioContext
  const rawBuffer = await blob.arrayBuffer()
  try {
    const ACtx = AC
    const tempCtx = new ACtx()
    let decoded
    try {
      decoded = await tempCtx.decodeAudioData(rawBuffer.slice(0))
    } finally {
      if (typeof tempCtx.close === 'function') tempCtx.close().catch(() => {})
    }
    const mono = new Float32Array(decoded.length)
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const data = decoded.getChannelData(ch)
      for (let i = 0; i < data.length; i++) mono[i] += data[i] / decoded.numberOfChannels
    }
    const targetRate = 16000
    const pcm = resampleLinear(mono, decoded.sampleRate, targetRate)
    const wavBuf = encodeWavPcm16(pcm, targetRate)
    return { base64: arrayBufferToBase64(wavBuf), mime: 'audio/wav' }
  } catch (e) {
    // 兜底：直接上传原始容器（交由百炼尝试解析），不静默伪造成功
    const type = (blob.type || 'audio/webm').split(';')[0]
    return { base64: arrayBufferToBase64(rawBuffer), mime: type }
  }
}
