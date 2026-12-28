const axios = require('axios')
const crypto = require('crypto')
const config = require('../config')
const { resolveVoiceChannel } = require('../utils/voiceChannel')
const logger = require('../utils/logger')
const { withRetry } = require('../utils/retry')
const { isOverloadError, markOverload, OVERLOAD_MESSAGE } = require('../utils/overload')
const { byokVoiceFailureMessage } = require('../utils/llmErrors')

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
/* job id -> job（轮询索引）：客户端每 500ms 用 GET /tts/job/:id 轮询，
   jobs 的 key 是 hash 无法直接查，故另建 id 索引做 O(1)。
   两个 Map 的生命周期必须一致（见 startJob 里的 TTL 清理）。 */
const jobsById = new Map()
const JOB_TTL_MS = 15 * 60 * 1000
const MAX_TEXT_CHARS = 600
const SEGMENT_MAX = 60
const MAX_SEGMENTS = 8
// 结果缓存上限：超过就按 expiresAt 最旧优先淘汰（见下方写入处的说明）
const RESULT_CACHE_MAX = 300

/* 是否可用：服务端内置 Key，或本次请求带了用户自己的语音 Key（BYOK）都算。
   只看 config.tts.apiKey 会让「自带 Key 的用户」被误判为未配置而整段静默不播报。 */
const isConfigured = () => !!resolveVoiceChannel().apiKey

// 音色白名单（cosyvoice-v3-flash 可用，来自官方音色列表 v3 段，普通话）
// 用户在面试配置页选择，随 interview 参数流转到预合成与播报
/* ⚠️ 2026-10-11：**已移除「专属复刻音」**（声音复刻音色）。
 *
 * 移除原因（用户实测反馈）：该音色播报时**有噪音**。
 * 它的来历与问题在这段历史里很清楚：
 *   · v1（2026-09-17）用用户提供的参考音频注册，SNR 仅 7.3dB（宽带底噪），
 *     CosyVoice 把底噪一起克隆了 → 有杂音；
 *   · v2（2026-09-18）做了谱减法降噪 + 人声频段带通后重新注册，
 *     SNR 提到 13.2dB、低频嗡声清零 —— 但**用户实听仍有噪音**。
 * 结论：复刻音的音质达不到本产品的播报标准，与其继续调参考音频，
 * 不如直接下线（列表里 5 个官方音色音质稳定、无此问题）。
 *
 * 保留 DEPRECATED_VOICES 映射是**必要**的，不是历史包袱：
 *   ① 正在进行的面试会话（Redis/本地进度）里可能仍存着复刻音的 voice_id；
 *   ② 用户本地 storage 的 `lastTtsVoice` 可能还是它；
 *   ③ 老版本客户端的提交里也可能带它。
 * 若直接删掉不做映射，resolveVoice 会回落到默认音色 —— 行为上没问题，
 * 但 textHash 会因 voice 变化而**缓存必然 miss**，用户要白等一次完整分段合成。
 * 这里把复刻音（新旧两个 ID）**显式映射到默认音色**，让"选了它"的残留请求
 * 与"本来就用默认音色"命中同一个缓存键，代价为零。 */
const VOICES = [
  { value: 'longanyang', label: '阳光大男孩', trait: '清爽活力', gender: '男' },
  { value: 'longfei_v3', label: '热血磁性男', trait: '低沉磁性', gender: '男' },
  { value: 'longyingxun_v3', label: '年轻青涩男', trait: '温和谦逊', gender: '男' },
  { value: 'longanhuan', label: '欢脱元气女', trait: '明亮活泼', gender: '女' },
  { value: 'longyingjing_v3', label: '低调冷静女', trait: '知性沉稳', gender: '女' }
]

/* 已下线的复刻音色 → 统一映射到默认音色（config.tts.voice，当前为 longanyang）。
 *
 * 新旧两个 ID 都要留：
 *   · 955358dc… 是 v2（降噪重做版）——**用户本次反馈有噪音的就是它**；
 *   · 129fe7f2… 是 v1（初版），旧会话里仍可能出现。
 * 注意：这里不再像以前那样"旧 ID 映射到新 ID"，因为复刻音整体下线了，
 * 两者都指向默认音色。 */
const DEPRECATED_VOICES = {
  'cosyvoice-v3-flash-mianba-955358dc8f504f4295d34d760b090faf': config.tts.voice,
  'cosyvoice-v3-flash-mianba-129fe7f264e5478bbc541a8e85e11632': config.tts.voice
}

const resolveVoice = (voice) => {
  if (voice && VOICES.some((v) => v.value === voice)) return voice
  if (voice && DEPRECATED_VOICES[voice]) return DEPRECATED_VOICES[voice]
  return config.tts.voice
}

/* 缓存键必须带上「用的是谁的通道」：
   同一段文本 + 同一音色 + 同一模型，内容确实一样，但 BYOK 合成出来的 URL 是
   在用户自己账号下产生的。不区分通道就会让内置用户的请求命中别人 Key 生成的音频
   （反之亦然），既造成跨账号耦合，也让「谁产生了费用」变得说不清。 */
const textHash = (safeText, voice) => {
  const ch = resolveVoiceChannel()
  return crypto.createHash('md5')
    .update(`${safeText}|${voice}|${ch.ttsModel}|${ch.byok ? 'byok' : 'builtin'}`)
    .digest('hex')
}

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
// 2026-10-08：重试判定与退避节奏抽到 utils/retry.js，与 asrService 共用一份实现。
// 2026-10-11（上线加固）：重试**耗尽后**补一次过载降级判定 —— 429/5xx/限流关键词
//   说明百炼确实在限流（同时使用语音的人多），错误原样上抛会被客户端
//   `new Error(job.error)` 变成 toast，用户看到 "timeout of 30000ms exceeded"
//   这类技术文案，误以为是 bug。降级后统一为「当前使用人数较多…请稍后再试或
//   先用文字作答」。注意：**不改 withRetry 自身的重试判定与退避节奏**，
//   只在它抛出之后改写错误。
const synthesizeSegment = async (segText, voice) => {
  // 通道在重试之外解析一次：重试多次也必须用同一把 Key
  const ch = resolveVoiceChannel()
  try {
    return await withRetry(async () => {
      const res = await axios.post(
        `${ch.baseUrl}/services/audio/tts/SpeechSynthesizer`,
        {
          model: ch.ttsModel,
          input: { text: segText, voice, format: 'mp3', sample_rate: 24000, language_hints: ['zh'] }
        },
        {
          // 日志/错误对象里都不出现这把 Key（voiceChannel 的既有约束）
          headers: { Authorization: `Bearer ${ch.apiKey}`, 'Content-Type': 'application/json' },
          timeout: 20000
        }
      )
      const audio = res.data?.output?.audio
      if (!audio?.url) {
        logger.error(`TTS 响应异常: ${JSON.stringify(res.data?.output || res.data).slice(0, 300)}`)
        const err = new Error('TTS 合成失败：响应缺少音频 URL')
        err.code = 'TTS_BAD_RESPONSE'
        // 不可重试错误：withRetry 内部会立刻抛出（isTransientError 不认它）
        throw err
      }
      // 百炼返回 http:// OSS 地址，强制 https（真机对 http 媒体可能静默失败）
      return {
        url: audio.url.replace(/^http:\/\//i, 'https://'),
        expiresAt: audio.expires_at ? audio.expires_at * 1000 : Date.now() + 23 * 3600 * 1000
      }
    }, { label: 'TTS 段合成', maxAttempts: 3 })
  } catch (e) {
    /* BYOK 语音（用户自带百炼 Key）：失败原因是用户自己的 Key（额度 / 权限 / 地址），
       不能套用内置通道的「当前使用人数较多」，也不能静默回退到内置 Key ——
       明确告诉用户去「设置 → 模型接入」检查语音 Key。
       ⚠️ 必须在 isOverloadError 分支之前：BYOK 的 429/5xx 同样属于用户自己账户的问题。 */
    if (ch.byok) {
      const err = new Error(byokVoiceFailureMessage(e))
      err.code = 'BYOK_VOICE_FAILED'
      err.upstreamDetail = e.upstreamDetail || e.message
      logger.warn(`TTS 段合成（BYOK 语音）失败: ${err.upstreamDetail}`)
      throw err
    }
    // 重试已耗尽：上游限流/5xx → 打上 code='UPSTREAM_OVERLOAD' + 友好中文文案。
    // 原始技术信息保留在 err.upstreamDetail 上（只进日志，不进响应）。
    if (isOverloadError(e)) {
      logger.warn(`TTS 段合成上游过载（重试已耗尽），降级为友好提示：${e.upstreamDetail || e.message}`)
      throw markOverload(e)
    }
    // 非过载错误（如 TTS_BAD_RESPONSE）原样抛出，保持既有语义
    throw e
  }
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
  // 注：resultCache 的 key 是「文本 hash + 音色」，**不含用户**——这是刻意的：
  // 同一段文本合成的音频内容完全相同（音频是文本的纯函数），共享缓存不泄露任何
  // 用户信息，却能把重复播报的成本降到零（面试题在题库里是共享的，命中率很高）。
  // 越权读他人音频需要「猜中完全相同的文本」才能命中，不构成实际攻击面。
  const hit = resultCache.get(hash)
  if (hit && hit.expiresAt > Date.now() + 60 * 1000) {
    return { job_id: null, done: true, urls: hit.urls, error: null }
  }
  /* 命中进行中的 job（预合成已启动）→ 复用，不重复计费。
     但**必须区分归属**（P1 修复，2026-10-08）：旧实现无条件复用，
     导致「A 正在合成文本 X，B 请求同一段 X」时 B 拿到 **A 的 job_id**，
     而轮询时归属校验（见 getJob）会因 owner 不匹配返回 null → B 永远 404，
     客户端一直轮询到超时，且 B 的文本永远不会被合成。
     题库题目是共享的 → 两个用户同时面试同一岗位就会撞上，不是理论问题。
     规则：
       · 服务端预合成（owner=null）：只要有人在合成即可复用（不关心归属）
       · 同一用户：复用
       · 无主任务被客户端认领：把 owner 改成该用户，此后只有他能轮询
       · 他人任务：不复用，自建一个（宁可多合成一次，也不能给用户一个打不开的 id） */
  const running = jobs.get(hash)
  if (running && !running.done) {
    /* 首段就绪就随这次响应一起下发，省掉客户端一次 GET 往返。
       题目生成时的 prefetch 往往已把首段合成好，但旧实现这里固定返回空 urls，
       客户端必须再发一次 GET /tts/job/:id 才知道首段已就绪 —— 这一来一回
       在弱网下就是几百毫秒的"等一会才开口"。带上首段后客户端 POST 拿到即播。
       只带首段（urls[0]），其余段仍在后台并行合成，客户端按既有逻辑渐进衔接。 */
    const ready = running.urls[0] ? [running.urls[0]] : []
    if (owner === null || running.owner === owner) {
      return { job_id: running.id, done: false, urls: ready, error: null }
    }
    if (running.owner === null) {
      running.owner = owner
      return { job_id: running.id, done: false, urls: ready, error: null }
    }
    // 落到这里：他人正在合成同一文本 → 不复用，继续往下走自建 job
  }

  const segments = splitSegments(safeText)
  const id = crypto.randomUUID()
  const job = {
    id, hash, segments, urls: segments.map(() => null),
    /* 错误形态（2026-10-11 兼容性约束）：error 必须保持**字符串**。
       客户端 utils/audio.js 直接 `new Error(job.error)` 再取 e.message 弹 toast，
       若改成 {code, message} 对象就会变成 "[object Object]" 展示给用户。
       因此新增 errorCode 与 error 并排存放，getJob 返回结构与顺序完全不变。 */
    done: false, error: null, errorCode: null, createdAt: Date.now(),
    // 归属用户（路由层传入）：预合成的 job（服务端内部调用）无归属，保持可查；
    // 客户端发起的 job 轮询时校验归属，防止凭 UUID 越权取走他人音频
    owner
  }
  jobs.set(hash, job)
  // id → job 索引：供 GET /tts/job/:id 轮询 O(1) 命中（见 getJob 注释）
  jobsById.set(id, job)
  /* 两处索引必须一起释放，否则 jobsById 会泄漏。
     注意 `jobs` 是按 hash 建的**单值**索引：上面「他人任务不复用、自建一个」的分支
     会让同一 hash 先后存在两个 job，后写入者覆盖前者。因此删除前必须确认
     当前存的还是自己——否则先建的那个 job 的定时器到期时，会把后建的（仍在被
     轮询的）任务从索引里误删。jobsById 是按 id 建的，不存在这个别名问题。 */
  const timer = setTimeout(() => {
    if (jobs.get(hash) === job) jobs.delete(hash)
    jobsById.delete(id)
  }, JOB_TTL_MS)
  if (timer.unref) timer.unref()

  /* 各段并行合成 —— 但**必须限制并发数**（P2 修复，2026-10-11 真机+真实上游实测）。
   *
   * 旧实现：`Promise.allSettled(segments.map(...))` —— 最多 8 段**同时**打上游。
   * 真实上游实测（_tools/probe_tts_delivery.js，真实百炼 key，221 字 → 7 段）：
   *   7 段齐发时日志密集出现
   *     「TTS 段合成 第 1 次失败（限流），1200ms 后重试：429」
   *     「TTS 段合成 第 2 次失败（限流），2400ms 后重试：429」
   *   最终**仍能交付**（重试后自愈，7 段全部拿到，7.1s），所以这不是"用户听不到语音"，
   *   而是**把上游配额一次打满**，代价有三：
   *     ① 首段音频要等重试退避后才出来 → 用户等待变长（实测 7.1s，理想应 ~4s）
   *     ② 与 ASR **共用同一把百炼 Key**（见 asrService.js:25），占满配额会让
   *        用户此刻的语音作答更容易撞 429 → 语音功能"偶尔失灵"的来源之一
   *     ③ 多用户并发时互相挤占，放大成"人一多语音就不好用"
   *
   * 改为并发上限 3：既保留并行带来的加速（7 段 ≈ 3 轮完成，而非 7 轮串行），
   * 又不会一次占满上游。实测在同样文本下不再出现首轮齐发 429。
   * 为什么选 3：百炼 TTS 对并发敏感，2-3 路是稳定区间；且单段合成 4~5s，
   * 7 段分 3 轮 ≈ 12s 仍在客户端轮询窗口内（前端 pollTtsJob 超时 15s/次、最多多轮）。 */
  const TTS_CONCURRENCY = 3
  const runWithConcurrency = async (tasks, limit) => {
    const results = new Array(tasks.length)
    let cursor = 0
    const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (cursor < tasks.length) {
        const i = cursor++
        try {
          const r = await tasks[i]()
          job.urls[i] = r.url
          results[i] = { status: 'fulfilled', value: r }
        } catch (e) {
          results[i] = { status: 'rejected', reason: e }
        }
      }
    })
    await Promise.all(workers)
    return results
  }

  runWithConcurrency(
    segments.map((seg) => () => synthesizeSegment(seg, useVoice)),
    TTS_CONCURRENCY
  )
    .then((results) => {
      // 部分成功也交付：单段失败（哪怕只是首段）不应让整条播报作废——
      // 客户端按序播放，缺的段会自然跳过。只有「一段都没成」才算整组失败。
      const okCount = results.filter((r) => r.status === 'fulfilled').length
      if (okCount === 0) {
        const first = results.find((r) => r.status === 'rejected')
        const reason = first?.reason
        /* 全部段失败：区分「上游过载」与「其它失败」。
           synthesizeSegment 已把过载错误改写成 code='UPSTREAM_OVERLOAD' +
           友好中文 message，这里只需把 code 带到 job 上（error 仍是字符串，
           客户端 `new Error(job.error)` 拿到的就是那句友好提示）。
           非过载错误保持原样（如 TTS 响应缺少音频 URL），不虚报成限流。 */
        if (reason && isOverloadError(reason)) {
          job.error = OVERLOAD_MESSAGE
          job.errorCode = 'UPSTREAM_OVERLOAD'
          logger.warn(`TTS job ${id} 全部段因上游过载失败，降级为友好提示：${reason.upstreamDetail || reason.message}`)
        } else {
          job.error = reason?.message || '分段合成失败'
          logger.warn(`TTS job ${id} 全部段失败: ${job.error}`)
        }
      } else {
        if (okCount < segments.length) {
          logger.warn(`TTS job ${id} 部分段失败（${segments.length - okCount}/${segments.length}），交付已就绪段`)
        }
        // 仅在全部成功时缓存：部分成功的成果里带 null，缓存了反而让重试永远补不上缺的段
        if (okCount === segments.length) {
          resultCache.set(hash, { urls: job.urls.slice(), expiresAt: Date.now() + 23 * 3600 * 1000 })
          /* 上限保护（P1 修复）：旧实现在 size > 300 时才清理，而清理条件
             `v.expiresAt <= now` 在那一刻**永远为假**——刚写入的条目 TTL 是 23 小时，
             于是这段清理等于空转，Map 只增不减，随「唯一文本」线性增长。
             容器是长生命周期的，日积月累就是稳定的内存泄漏（每条还挂着 8 个音频 URL）。
             改为：超过上限时按 expiresAt 升序（最旧优先）真正淘汰到上限以内。 */
          if (resultCache.size > RESULT_CACHE_MAX) {
            const sorted = [...resultCache.entries()].sort((a, b) => a[1].expiresAt - b[1].expiresAt)
            const removeCount = resultCache.size - RESULT_CACHE_MAX
            for (let i = 0; i < removeCount; i++) resultCache.delete(sorted[i][0])
          }
        }
      }
      job.done = true
    })
    .catch((e) => {
      /* 兜底（第二轮审查发现）：链内任何意外异常（如缓存淘汰排序抛错）都不能让
         job 永不 done —— 否则客户端会一直轮询到 45s 超时，同时产生
         unhandledRejection（app.js 全局 handler 只记日志不处理）。
         按「整组失败」标记，与全部段失败同语义；error 保持字符串（客户端契约）。 */
      logger.warn(`TTS job ${id} 合成链异常，标记失败: ${e && e.message}`)
      job.error = job.error || '分段合成失败，请稍后再试'
      job.errorCode = job.errorCode || null
      job.done = true
    })

  return { job_id: id, done: false, urls: [], error: null }
}

const getJob = (id, userId = null) => {
  /* 以 id 直接查（P2 性能修复，2026-10-08）：
     旧实现遍历 `jobs.values()` 找 id —— 因为 jobs 的 key 是 hash、而查询用 UUID，
     只能 O(n) 全量扫描。而客户端是**每 500ms 轮询一次** GET /tts/job/:id
     （一轮长回答能刷出几十次请求），n = 最近 15 分钟内所有合成任务（几十~几百），
     属于在已知高频路径上的可避免开销。
     现在另建 `jobsById` 索引做到 O(1)；`jobs`（hash → job）仍保留，
     因为合成去重（同一文本命中进行中的 job）需要按 hash 查。 */
  const job = jobsById.get(id)
  if (!job) return null
  /* 归属校验（P1 加固，2026-10-08）：
     旧实现是 `if (job.owner && userId && job.owner !== userId) return null` ——
     三个条件**任一为假就放行**，是典型的 fail-open：
       · job.owner 为 null（服务端预合成）→ 任何人拿到 id 都能读
       · userId 为 null（鉴权中间件异常未注入）→ 归属校验整个失效
     改为 fail-closed：客户端轮询必须带 userId，且必须与 owner 一致。
     预合成 job 的 id 从不下发给客户端（prefetch 不返回 id），
     客户端真正拿到的 id 一定在 startJob 里被认领（owner 已置为该用户），
     因此严格校验不会误伤任何合法轮询。 */
  if (!userId) return null
  if (job.owner !== userId) return null
  return job
}

// 预合成入口：题目生成时调用，fire-and-forget，任何错误不影响面试主流程
const prefetch = (text, voice) => {
  try { startJob(text, voice) } catch (e) { /* 未配置密钥等静默忽略 */ }
}

/* 供「模型接入 · 测试连接」用的最小语音连通性探测。
   刻意不复用 startJob：那是异步 job + 客户端轮询，测试要的是同步结论。
   只合成两个字，成本可忽略；音色用服务端默认（官方通用音色，任何 Key 都能调）。
   错误原样抛出，由控制器统一分类成可行动的文案。 */
const testVoice = async () => {
  const ch = resolveVoiceChannel()
  if (!ch.apiKey) {
    const err = new Error('未配置语音服务 Key')
    err.code = 'VOICE_NOT_CONFIGURED'
    throw err
  }
  const r = await synthesizeSegment('好。', config.tts.voice)
  return { url: r.url, model: ch.ttsModel, byok: ch.byok }
}

module.exports = { startJob, getJob, prefetch, isConfigured, testVoice, VOICES }
