const axios = require('axios')
const config = require('../config')
const { resolveVoiceChannel } = require('../utils/voiceChannel')
const logger = require('../utils/logger')
const { withRetry } = require('../utils/retry')
const { isOverloadError, markOverload } = require('../utils/overload')
const { byokVoiceFailureMessage } = require('../utils/llmErrors')

/**
 * ASR 服务：阿里云百炼 qwen3-asr-flash（同步 REST，支持 base64 音频直传）
 *
 * 官方文档（2026-09 核对）：
 * POST {base}/services/aigc/multimodal-generation/generation
 * body: { model, input: { messages: [{ role:'user', content:[{ type:'input_audio',
 *         input_audio: { data: 'data:audio/mpeg;base64,...' } }] }] },
 *         parameters: { asr_options: { language: 'zh' } } }
 * 响应：output.choices[0].message.content[].text
 *
 * 为什么用它：个人主体小程序加不了微信同声传译插件（仅企业主体开放），
 * 语音输入改为「原生录音 → base64 上传 → 服务端 ASR」，与 TTS 同一把百炼 key。
 * 音频限制：base64 后 ≤10MB（60s mp3 ~1.3MB，充裕）。
 */

// base64 体积上限（对应原始音频约 7MB，60s 录音远达不到）
const MAX_B64_CHARS = 10 * 1024 * 1024

/* 本次请求实际使用的语音通道：优先用户自带的百炼 Key（BYOK），否则服务端内置。
   ASR 与 TTS 共用同一把 DashScope Key，所以与 ttsService 复用同一个解析器。 */
const isConfigured = () => !!resolveVoiceChannel().apiKey

const recognize = async (audioBase64, mime = 'audio/mpeg') => {
  /* 通道只解析一次并复用：重试会多次进入 axios 回调，若每次再读 ALS，
     一旦将来有人在重试间 await 了别的作用域，就可能拿到不同的 Key（隐性错乱）。 */
  const ch = resolveVoiceChannel()
  if (!ch.apiKey) {
    const err = new Error('ASR 未配置')
    err.code = 'ASR_NOT_CONFIGURED'
    throw err
  }
  const b64 = (audioBase64 || '').trim()
  if (!b64) {
    const err = new Error('音频数据为空')
    err.code = 'ASR_EMPTY_AUDIO'
    throw err
  }
  // 兼容客户端直接传 Data URL 的情况。
  // MIME 统一成 audio/mpeg：DashScope 官方示例一律用 audio/mpeg，
  // 客户端早先传的 audio/mp3 是非标准写法（会被上游接受但不规范）。
  const safeMime = (!mime || /mp3|mpeg/i.test(mime)) ? 'audio/mpeg' : mime
  const dataUri = b64.startsWith('data:') ? b64 : `data:${safeMime};base64,${b64}`
  if (dataUri.length > MAX_B64_CHARS) {
    const err = new Error('音频过大，请缩短录音时长')
    err.code = 'ASR_AUDIO_TOO_LARGE'
    throw err
  }

  /* 必须重试：ASR 与 TTS 共用同一把百炼 key，而每轮 AI 回答后 TTS 会 ≤8 段并行
     预合成，短窗突发限流经常正好落在用户下一次语音作答的时刻。TTS 侧一直有退避
     重试所以自愈，ASR 侧此前是单次 axios —— 一次瞬时 429 就 502 到前端，表现为
     「语音识别突然不可用」（2026-10-08 真机排查确认）。

     2026-10-11（上线加固）：重试**耗尽后**补一次过载降级判定。并发用户多时上游
     会持续 429/5xx，重试 3 次仍失败；旧实现把原始错误交给路由层，路由层看到
     e.response 就回 502 + `语音识别失败: Requests rate limit exceeded`，用户读到
     的是技术文案。这里改写成 code='UPSTREAM_OVERLOAD' + 友好中文提示，
     由 routes/asr.js 映射成 503。
     注意：这里**不改 withRetry 自身的重试判定与退避节奏**，只在它抛出之后改写。 */
  let res
  try {
    res = await withRetry(
      () => axios.post(
        `${ch.baseUrl}/services/aigc/multimodal-generation/generation`,
        {
          model: ch.asrModel,
          input: {
            messages: [
              {
                role: 'user',
                // 北京站 DashScope 同步格式：content 元素用 { audio } 键
                // （input_audio 是国际站/OpenAI 兼容模式的格式， mainland 会 400）
                content: [{ audio: dataUri }]
              }
            ]
          },
          parameters: { asr_options: { language: 'zh' } }
        },
        {
          headers: {
            // 日志与错误里都不出现这把 Key（见 utils/voiceChannel.js 的约束）
            Authorization: `Bearer ${ch.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      ),
      { label: 'ASR 识别', maxAttempts: 3 }
    )
  } catch (e) {
    /* BYOK 语音：明确报「你接入的语音服务」失败（见 ttsService 同款说明） */
    if (ch.byok) {
      const err = new Error(byokVoiceFailureMessage(e))
      err.code = 'BYOK_VOICE_FAILED'
      err.upstreamDetail = e.upstreamDetail || e.message
      logger.warn(`ASR 识别（BYOK 语音）失败: ${err.upstreamDetail}`)
      throw err
    }
    // 重试已耗尽：上游限流/5xx → code='UPSTREAM_OVERLOAD' + 友好中文文案。
    // 原始技术信息保留在 err.upstreamDetail（只进日志）。非过载错误原样抛出，
    // 由路由层维持既有的 400（参数类）/ 502（其它上游错误）分支。
    if (isOverloadError(e)) {
      logger.warn(`ASR 识别上游过载（重试已耗尽），降级为友好提示：${e.upstreamDetail || e.message}`)
      throw markOverload(e)
    }
    throw e
  }

  const content = res.data?.output?.choices?.[0]?.message?.content
  const text = Array.isArray(content)
    ? content.map((c) => c?.text || '').join('').trim()
    : (typeof content === 'string' ? content.trim() : '')

  if (!text) {
    // 未识别到语音内容（静音/纯噪声）不算错误，返回空串由前端提示
    logger.warn('ASR 未识别到内容')
    return { text: '' }
  }
  return { text }
}

module.exports = { recognize, isConfigured }
