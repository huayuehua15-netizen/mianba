import { createSSRApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

export function createApp() {
  const app = createSSRApp(App)
  const pinia = createPinia()
  app.use(pinia)
  // #ifdef H5
  // uni-app H5 的 InnerAudioContext.play() 直接调用 HTMLAudioElement.play() 且不 catch 返回的 Promise。
  // 音频源加载失败时业务层已通过 ctx.onError 处理，但 play() 的 Promise 拒绝会变成 unhandledrejection 污染控制台；
  // 仅拦截媒体播放相关的拒绝（NotAllowedError 自动播放策略 / AbortError 被打断 / NotSupportedError 源不可用），
  // 其余任何 JS 异常照常抛出，不吞真实 bug。
  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason
      if (!r) return
      const name = r.name || ''
      const msg = String(r.message || '')
      const isMediaPlayRejection =
        (name === 'NotAllowedError' && /play\(\)|user.*interact|gesture/i.test(msg)) ||
        (name === 'AbortError' && /play\(\)|interrupted|fetching process|load request/i.test(msg)) ||
        (name === 'NotSupportedError' && /source was found|supported source|MEDIA_ERR_SRC_NOT_SUPPORTED/i.test(msg))
      if (isMediaPlayRejection) e.preventDefault()
    })
  }
  // #endif
  return { app }
}
