const axios = require('axios')
const config = require('../config')
const logger = require('../utils/logger')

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

const isConfigured = () => !!config.tts.apiKey // ASR 与 TTS 共用同一把百炼 key

const recognize = async (audioBase64, mime = 'audio/mp3') => {
  if (!isConfigured()) {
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
  // 兼容客户端直接传 Data URL 的情况
  const dataUri = b64.startsWith('data:') ? b64 : `data:${mime};base64,${b64}`
  if (dataUri.length > MAX_B64_CHARS) {
    const err = new Error('音频过大，请缩短录音时长')
    err.code = 'ASR_AUDIO_TOO_LARGE'
    throw err
  }

  const res = await axios.post(
    `${config.tts.baseUrl}/services/aigc/multimodal-generation/generation`,
    {
      model: 'qwen3-asr-flash',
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
        Authorization: `Bearer ${config.tts.apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    }
  )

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
