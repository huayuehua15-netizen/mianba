/**
 * 音频播放管理
 *
 * 播放器策略（2026-09-16 重构）：
 * - 每次播放新建 InnerAudioContext，结束/打断即销毁——旧实现复用单实例但从不销毁，
 *   换源播放时状态残留、onEnded 监听器越积越多
 * - 支持 播放/暂停/继续/停止 四态，供面试页「播报 ↔ 暂停」按钮切换
 * - onEnded/onError 回调由调用方注入，播放态 UI 不再靠 setTimeout 猜时长
 */
import { textToSpeechApi, pollTtsJob } from '@/api/tts'

let currentCtx = null
let currentKey = null
let paused = false

const destroyCurrent = () => {
  if (currentCtx) {
    try { currentCtx.stop(); currentCtx.destroy() } catch (e) { /* 已销毁时忽略 */ }
    currentCtx = null
    currentKey = null
    paused = false
  }
}

/**
 * 播放音频（自动打断上一次播放）
 * @param {string} url 音频地址
 * @param {object} opts { onEnded, onError } 播放结束/出错回调（可选）
 */
export const playAudio = (url, opts = {}) => {
  destroyCurrent()
  const ctx = uni.createInnerAudioContext()
  ctx.src = url
  if (typeof opts.onEnded === 'function') ctx.onEnded(() => opts.onEnded())
  if (typeof opts.onError === 'function') ctx.onError((e) => opts.onError(e))
  currentCtx = ctx
  currentKey = url
  paused = false
  ctx.play()
  return ctx
}

export const stopAudio = () => { destroyCurrent() }

/**
 * 顺序播放音频列表（分段合成的多段 mp3 无缝衔接）
 * 暂停/继续作用于当前段；换新的播放列表自动打断旧的
 */
export const playPlaylist = (urls, opts = {}) => {
  destroyCurrent()
  if (!Array.isArray(urls) || urls.length === 0) return
  let idx = 0
  const playNext = () => {
    if (idx >= urls.length) { if (typeof opts.onEnded === 'function') opts.onEnded(); return }
    const url = urls[idx++]
    const ctx = uni.createInnerAudioContext()
    ctx.src = url
    ctx.onEnded(() => playNext())
    if (typeof opts.onError === 'function') ctx.onError((e) => opts.onError(e))
    currentCtx = ctx
    currentKey = url
    paused = false
    ctx.play()
  }
  playNext()
}

export const pauseAudio = () => {
  if (currentCtx && !paused) { currentCtx.pause(); paused = true }
}

export const resumeAudio = () => {
  if (currentCtx && paused) { currentCtx.play(); paused = false }
}

// 当前播放是否处于暂停态（供 UI 判断「继续/暂停」文案）
export const isPaused = () => paused
// 当前是否有实例在播（含暂停态）
export const hasActiveAudio = () => !!currentCtx
// 当前播放的 key（url），供页面判断"按的是不是同一条"
export const currentAudioKey = () => currentKey

/**
 * 文本转语音并播放（首段就绪即开口，后续段渐进衔接）
 * 实现"实时感"：首段 = 第一句，最短路径 ~2s 出声；后续段在首段语音时长内陆续就绪。
 * 与后端预合成叠加：题目生成时已启动 TTS，文字渲染到屏幕时首段往往已就绪 → 开口几乎与文字同步。
 *
 * @param {string} text 待合成文本
 * @param {object} opts { isCancelled, onEnded, onError }
 *   - isCancelled: ()=>boolean，返回 true 时中止播放（页面切到别条时调用方返回 true）
 *   - onEnded: 全部段播放完回调
 *   - onError: 失败回调（兜底也失败时）
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const playTts = async (text, opts = {}) => {
  // 创建（或复用）合成 job；后端重启会丢内存 job，轮询 404 时自动重建一次
  const openJob = async () => {
    const post = await textToSpeechApi(text, opts.voice)
    if (post.urls) return { jobId: null, urls: post.urls, done: true, error: null }
    if (!post.jobId) throw new Error('TTS 响应异常')
    return { jobId: post.jobId, urls: [], done: false, error: null }
  }

  let job = await openJob()
  let rebuilt = false

  const fetchState = async () => {
    if (!job.jobId) return job
    try {
      const j = await pollTtsJob(job.jobId)
      job = { jobId: job.jobId, urls: j.urls || [], done: !!j.done, error: j.error }
    } catch (e) {
      // 404 = 后端重启导致 job 丢失 → 重建一次（否则永久卡在轮询里无声无息）
      const notFound = e?.code === 'TTS_JOB_NOT_FOUND' || e?.statusCode === 404
      if (notFound && !rebuilt) { rebuilt = true; job = await openJob(); return job }
      throw e
    }
    return job
  }

  // 等首段就绪（首段 ~2s；预合成命中时一次轮询即就绪）
  await fetchState()
  while (!job.urls[0]) {
    if (opts.isCancelled && opts.isCancelled()) { stopAudio(); return }
    if (job.done) {
      throw new Error(job.error || 'TTS 首段缺失')
    }
    await sleep(500)
    await fetchState()
  }

  // 逐段播放：当前段就绪 → 播 → onEnded → 下一段（未就绪则等）
  let i = 0
  while (true) {
    if (opts.isCancelled && opts.isCancelled()) { stopAudio(); return }
    while (!job.urls[i]) {
      if (job.done) {
        if (job.error) throw new Error(job.error)
        if (typeof opts.onEnded === 'function') opts.onEnded()
        return
      }
      if (opts.isCancelled && opts.isCancelled()) { stopAudio(); return }
      await sleep(500)
      await fetchState()
    }
    await new Promise((resolve, reject) => {
      const ctx = uni.createInnerAudioContext()
      ctx.src = job.urls[i]
      ctx.onEnded(() => resolve())
      ctx.onError((e) => reject(new Error((e && (e.errMsg || e.errCode)) || '音频播放失败')))
      currentCtx = ctx
      currentKey = job.urls[i]
      paused = false
      ctx.play()
    })
    i++
    await fetchState()
    if (job.done && i >= job.urls.length) {
      if (typeof opts.onEnded === 'function') opts.onEnded()
      return
    }
  }
}

// 兼容旧调用方：返回 url 列表（已不推荐，新代码用 playTts）
export const textToSpeech = async (text) => {
  const post = await textToSpeechApi(text)
  if (post.urls) return post.urls
  for (let i = 0; i < 60; i++) {
    await sleep(500)
    const job = await pollTtsJob(post.jobId)
    if (job.done && Array.isArray(job.urls) && job.urls.length) return job.urls
    if (job.done && job.error) throw new Error(job.error)
  }
  throw new Error('TTS 轮询超时')
}
