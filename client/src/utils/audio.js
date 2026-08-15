/**
 * 音频播放管理
 */
let innerAudioContext = null

export const playAudio = (url) => {
  if (!innerAudioContext) {
    innerAudioContext = uni.createInnerAudioContext()
  }
  innerAudioContext.src = url
  innerAudioContext.play()
  return innerAudioContext
}

export const stopAudio = () => {
  if (innerAudioContext) innerAudioContext.stop()
}

export const pauseAudio = () => {
  if (innerAudioContext) innerAudioContext.pause()
}

/**
 * 文本转语音（使用微信同声传译插件的TTS）
 */
export const textToSpeech = (text) => {
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => {
    try {
      const plugin = requirePlugin('WechatSI')
      plugin.textToSpeech({
        lang: 'zh_CN',
        tts: true,
        content: text,
        success: (res) => resolve(res.filename),
        fail: (err) => reject(err)
      })
    } catch (e) {
      // 插件未授权/未声明时降级：TTS 不可用
      reject(new Error('语音插件不可用'))
    }
  })
  // #endif
  // #ifndef MP-WEIXIN
  return Promise.reject(new Error('仅微信小程序支持TTS'))
  // #endif
}
