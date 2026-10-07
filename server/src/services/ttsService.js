const axios = require('axios')
const crypto = require('crypto')
const config = require('../config')
const logger = require('../utils/logger')

/**
 * TTS 服务：阿里云百炼 CosyVoice 非实时合成（REST，仅北京区域）
 * 官方文档（2026-09 核对 help.aliyun.com/zh/model-studio/cosyvoice-tts-http-api）：
 * POST {base}/services/audio/tts/SpeechSynthesizer
 * body: { model, input: { text, voice, format, sample_rate, language_hints } }
 * 非流式响应：output.audio.url（24h 有效）+ output.audio.expires_at（秒级）
 *
 * ============ 延迟优化演进（全部实测，2026-09-16） ============
 * 1) 整段非流式：125 字 = 17.5s（与长度成正比，非冷启动）→ 播报等 17s，不可用
 * 2) SSE 分块流式：首块 709ms，但微信 InnerAudioContext 对"无 Content-Length
 *    的 chunked 流"要攒 ~10s 缓冲才开播 → 仍不可用
 * 3) 【现行】分句并行 + 后端预合成：
 *    - 按Sentence 边界把文本切成 ≤60 字的段（实测 58 字 = 4.1s），各段并行合成，
 *      全部为"完整文件"（有 Content-Length，播放器秒开），总耗时 ≈ 最慢段 ≈ 4.5s
 *    - interviewService 在题目生成瞬间 fire-and-forget 预合成（此时文字还在往手机
 *      流式传输）→ 客户端渲染文字时音频往往已就绪，语音与文字几乎同步
 */

// 分段合成结果缓存：hash -> { urls, expiresAt }（按整段文本哈希）
const resultCache = new Map()
// 进行中的 job：hash -> job（去重：预合成与客户端请求命中同一 job，不重复计费）
const jobs = new Map()
const JOB_TTL_MS = 15 * 60 * 1000
const MAX_TEXT_CHARS = 600
const SEGMENT_MAX = 60
const MAX_SEGMENTS = 8

const isConfigured = () => !!config.tts.apiKey

// 音色白名单（cosyvoice-v3-flash 可用，来自官方音色列表 v3 段，普通话）
// 用户在面试配置页选择，随 interview 参数流转到预合成与播报
// 末项为声音复刻音色：由用户提供的参考音频经百炼 customization 接口注册得到的
// voice_id（target_model 必须与合成模型 cosyvoice-v3-flash 完全一致，否则合成失败）
const VOICES = [
  { value: 'longanyang', label: '阳光大男孩', trait: '清爽活力', gender: '男' },
  { value: 'longfei_v3', label: '热血磁性男', trait: '低沉磁性', gender: '男' },
  { value: 'longyingxun_v3', label: '年轻青涩男', trait: '温和谦逊', gender: '男' },
  { value: 'longanhuan', label: '欢脱元气女', trait: '明亮活泼', gender: '女' },
  { value: 'longyingjing_v3', label: '低调冷静女', trait: '知性沉稳', gender: '女' },
  // v2（2026-09-18）：参考音频经谱减法降噪 + 人声频段带通后重新注册。
  // v1 杂音根因：参考音频 SNR 仅 7.3dB（宽带底噪），CosyVoice 连底噪一起克隆了。
  // 清洗后 SNR 13.2dB、低频嗡声清零。新 voice_id 注册后旧的自然失效。
  { value: 'cosyvoice-v3-flash-mianba-955358dc8f504f4295d34d760b090faf', label: '专属复刻音', trait: '真人声音复刻', gender: '' }
]

// 旧版复刻音色 voice_id（降噪重做前）。进行中的旧面试会话仍带着它来请求合成，
// 直接回落默认音色会让用户「选了复刻音却听到别的声音」——重定向到新 ID。
const DEPRECATED_VOICES = {
  'cosyvoice-v3-flash-mianba-129fe7f264e5478bbc541a8e85e11632':
    'cosyvoice-v3-flash-mianba-955358dc8f504f4295d34d760b090faf'
}

const resolveVoice = (voice) => {
  if (voice && VOICES.some((v) => v.value === voice)) return voice
  if (voice && DEPRECATED_VOICES[voice]) return DEPRECATED_VOICES[voice]
  return config.tts.voice
}

const textHash = (safeText, voice) =>
  crypto.createHash('md5').update(`${safeText}|${voice}|${config.tts.model}`).digest('hex')

// 分段策略：**首段 = 第一句**（最短路径，~1.5-2.5s 即可开播），
// 其余句子贪心打包成 ≤60 字的段并行合成。
// 客户端渐进播放：首段就绪立即开口，后续段在首段语音时长内陆续就绪。
const splitSegments = (text) => {
  const sentences = []
  let buf = ''
  for (const ch of text) {
    buf += ch
    if ('。！？!?；;'.includes(ch)) { sentences.push(buf); buf = '' }
  }
  if (buf.trim()) sentences.push(buf)
  if (sentences.length === 0) return [text]

  const packRest = (arr) => {
    const segs = []
    let cur = ''
    for (const s of arr) {
      if ((cur + s).length <= SEGMENT_MAX) { cur += s; continue }
      if (cur) { segs.push(cur); cur = '' }
      if (s.length <= SEGMENT_MAX) { cur = s; continue }
      for (let i = 0; i < s.length; i += SEGMENT_MAX) segs.push(s.slice(i, i + SEGMENT_MAX))
    }
    if (cur) segs.push(cur)
    return segs
  }

  // 首段 = 第一句（超长首句硬切，先取前 60 字）
  const first = sentences[0].length <= SEGMENT_MAX
    ? sentences[0]
    : sentences[0].slice(0, SEGMENT_MAX)
  const restSource = sentences[0].length <= SEGMENT_MAX
    ? sentences.slice(1)
    : [sentences[0].slice(SEGMENT_MAX), ...sentences.slice(1)]

  const segs = [first, ...packRest(restSource)]
  // 段数超限：末段合并剩余
  if (segs.length > MAX_SEGMENTS) {
    const head = segs.slice(0, MAX_SEGMENTS - 1)
    head.push(segs.slice(MAX_SEGMENTS - 1).join(''))
    return head
  }
  return segs
}

// 单段合成（非流式，完整文件）。
// 可重试错误有两类，都必须重试，否则阿里云一次瞬时抖动就直接让整条播报失败：
//   - 429：百炼短窗频次限流（退避递增）
//   - 瞬时网络错误 / 5xx：超时(ECONNABORTED/ETIMEDOUT)、连接重置、网关错误等
//     ← 2026-09-19 实修：此前这类错误「立即 throw 不重试」，表现为面试中
//        「前几句播报正常，突然 toast 提示 timeout of 30000ms exceeded」。
//        单次抖动重试通常即恢复。
// 单次超时收到 20s（常态 58 字 ≈ 4.1s，留 5 倍余量）：超时往往意味着对端
// 已无响应，与其干等 30s 不如早点进入重试。
const isTransientError = (e) => {
  if (!e) return false
  if (e.response && e.response.status >= 500) return true
  if (e.response) return false
  const code = e.code || ''
  if (['ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET', 'ENETUNREACH', 'EAI_AGAIN'].includes(code)) return true
  return /timeout|network|socket hang up/i.test(e.message || '')
}

const synthesizeSegment = async (segText, voice) => {
  let lastErr = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await axios.post(
        `${config.tts.baseUrl}/services/audio/tts/SpeechSynthesizer`,
        {
          model: config.tts.model,
          input: { text: segText, voice, format: 'mp3', sample_rate: 24000, language_hints: ['zh'] }
        },
        {
          headers: { Authorization: `Bearer ${config.tts.apiKey}`, 'Content-Type': 'application/json' },
          timeout: 20000
        }
      )
      const audio = res.data?.output?.audio
      if (!audio?.url) {
        logger.error(`TTS 响应异常: ${JSON.stringify(res.data?.output || res.data).slice(0, 300)}`)
        const err = new Error('TTS 合成失败：响应缺少音频 URL')
        err.code = 'TTS_BAD_RESPONSE'
        throw err
      }
      // 百炼返回 http:// OSS 地址，强制 https（真机对 http 媒体可能静默失败）
      return {
        url: audio.url.replace(/^http:\/\//i, 'https://'),
        expiresAt: audio.expires_at ? audio.expires_at * 1000 : Date.now() + 23 * 3600 * 1000
      }
    } catch (e) {
      lastErr = e
      const is429 = e.response?.status === 429 || String(e.response?.data?.message || '').includes('rate limit')
      const retryable = is429 || isTransientError(e)
      if (retryable && attempt < 2) {
        // 429 按官方建议退避递增；瞬时错误短等即可（自愈型故障）
        const delay = is429 ? 1200 * (attempt + 1) : 600 * (attempt + 1)
        logger.warn(`TTS 段合成第 ${attempt + 1} 次失败（${is429 ? '限流' : '瞬时'}），${delay}ms 后重试：${(e.message || '').slice(0, 120)}`)
        await new Promise((r) => setTimeout(r, delay))
        continue
      }
      // 响应缺 URL（TTS_BAD_RESPONSE）等不可重试错误，直接抛出
      throw e
    }
  }
  throw lastErr
}

/**
 * 创建（或复用）分段合成 job
 * 返回 { job_id, done, urls?, error? }：
 * - 全部段已缓存/完成 → done:true + urls（客户端直接播，零等待）
 * - 否则 → job_id，客户端轮询 GET /tts/job/:id
 */
const startJob = (text, voice, owner = null) => {
  if (!isConfigured()) {
    const err = new Error('TTS 未配置')
    err.code = 'TTS_NOT_CONFIGURED'
    throw err
  }
  const clean = (text || '').trim()
  if (!clean) {
    const err = new Error('合成文本不能为空')
    err.code = 'TTS_EMPTY_TEXT'
    throw err
  }
  const safeText = clean.slice(0, MAX_TEXT_CHARS)
  const useVoice = resolveVoice(voice)
  const hash = textHash(safeText, useVoice)

  // 命中已完成结果 → 直接返回
  const hit = resultCache.get(hash)
  if (hit && hit.expiresAt > Date.now() + 60 * 1000) {
    return { job_id: null, done: true, urls: hit.urls, error: null }
  }
  // 命中进行中的 job（预合成已启动）→ 复用，不重复计费
  const running = jobs.get(hash)
  if (running && !running.done) return { job_id: running.id, done: false, urls: [], error: null }

  const segments = splitSegments(safeText)
  const id = crypto.randomUUID()
  const job = {
    id, hash, segments, urls: segments.map(() => null),
    done: false, error: null, createdAt: Date.now(),
    // 归属用户（路由层传入）：预合成的 job（服务端内部调用）无归属，保持可查；
    // 客户端发起的 job 轮询时校验归属，防止凭 UUID 越权取走他人音频
    owner
  }
  jobs.set(hash, job)
  const timer = setTimeout(() => jobs.delete(hash), JOB_TTL_MS)
  if (timer.unref) timer.unref()

  // 各段并行合成（125 字 → 3 段并行 ≈ 最慢段 4~5s 完成）
  Promise.allSettled(segments.map((seg, i) => synthesizeSegment(seg, useVoice).then((r) => { job.urls[i] = r.url })))
    .then((results) => {
      // 部分成功也交付：单段失败（哪怕只是首段）不应让整条播报作废——
      // 客户端按序播放，缺的段会自然跳过。只有「一段都没成」才算整组失败。
      const okCount = results.filter((r) => r.status === 'fulfilled').length
      if (okCount === 0) {
        const first = results.find((r) => r.status === 'rejected')
        job.error = first?.reason?.message || '分段合成失败'
        logger.warn(`TTS job ${id} 全部段失败: ${job.error}`)
      } else {
        if (okCount < segments.length) {
          logger.warn(`TTS job ${id} 部分段失败（${segments.length - okCount}/${segments.length}），交付已就绪段`)
        }
        // 仅在全部成功时缓存：部分成功的成果里带 null，缓存了反而让重试永远补不上缺的段
        if (okCount === segments.length) {
          resultCache.set(hash, { urls: job.urls.slice(), expiresAt: Date.now() + 23 * 3600 * 1000 })
          if (resultCache.size > 300) {
            const now = Date.now()
            for (const [k, v] of resultCache) if (v.expiresAt <= now) resultCache.delete(k)
          }
        }
      }
      job.done = true
    })

  return { job_id: id, done: false, urls: [], error: null }
}

const getJob = (id, userId = null) => {
  for (const job of jobs.values()) {
    if (job.id !== id) continue
    // 客户端发起的 job 校验归属；服务端预合成 job（owner=null）保持可查
    if (job.owner && userId && job.owner !== userId) return null
    return job
  }
  return null
}

// 预合成入口：题目生成时调用，fire-and-forget，任何错误不影响面试主流程
const prefetch = (text, voice) => {
  try { startJob(text, voice) } catch (e) { /* 未配置密钥等静默忽略 */ }
}

module.exports = { startJob, getJob, prefetch, isConfigured, VOICES }
