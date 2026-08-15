/**
 * 内容安全检测（开发文档 §7.7）
 *
 * 检测链路：
 *   1) 本地敏感词快速过滤（兜底，无需网络）
 *   2) 微信 security.msgSecCheck 云端检测（需 WX_APPID / WX_SECRET）
 *
 * 设计原则：
 *   - 检测服务不可用时「降级放行」，不阻塞主流程（面试体验优先）
 *   - 明确命中违规时抛出 ContentRiskError（code=1002）
 */
const config = require('../config')
const logger = require('./logger')
const { getRedis } = require('../config/redis')
const { ContentRiskError } = require('./errors')

const ACCESS_TOKEN_KEY = 'wx:access_token'
const MSG_SEC_CHECK_URL = 'https://api.weixin.qq.com/wxa/msg_sec_check?access_token='
const TOKEN_URL = 'https://api.weixin.qq.com/cgi-bin/token'

// 内存级 token 缓存（Redis 不可用时的兜底）
let memoryToken = { value: '', expireAt: 0 }

/**
 * 本地敏感词表（最小可用集，可按运营需要扩充）
 * 说明：仅做粗筛，真正的合规判定依赖微信云端接口
 */
const LOCAL_BLOCKLIST = [
  '赌博', '博彩', '色情', '毒品', '枪支', '办证', '代考', '刷单',
  '恐怖袭击', '暴恐', '传销'
]

/**
 * 获取微信 access_token（带缓存）
 */
const getAccessToken = async () => {
  const { appid, secret } = config.wx
  if (!appid || !secret) return null

  // 1. Redis 缓存
  const redis = getRedis()
  if (redis) {
    try {
      const cached = await redis.get(ACCESS_TOKEN_KEY)
      if (cached) return cached
    } catch (e) {
      logger.warn(`读取 access_token 缓存失败: ${e.message}`)
    }
  }

  // 2. 内存缓存
  if (memoryToken.value && Date.now() < memoryToken.expireAt) {
    return memoryToken.value
  }

  // 3. 远程获取
  const url = `${TOKEN_URL}?grant_type=client_credential&appid=${appid}&secret=${secret}`
  const resp = await fetch(url)
  const data = await resp.json()

  if (!data.access_token) {
    logger.warn(`获取微信 access_token 失败: ${JSON.stringify(data)}`)
    return null
  }

  // 官方有效期 7200s，提前 300s 过期
  const ttl = Math.max(60, (data.expires_in || 7200) - 300)
  memoryToken = { value: data.access_token, expireAt: Date.now() + ttl * 1000 }
  if (redis) {
    try {
      await redis.setex(ACCESS_TOKEN_KEY, ttl, data.access_token)
    } catch (e) {
      logger.warn(`写入 access_token 缓存失败: ${e.message}`)
    }
  }
  return data.access_token
}

/**
 * 本地敏感词检测
 * @returns {{ risky: boolean, word?: string }}
 */
const localCheck = (text) => {
  if (!text) return { risky: false }
  const lower = String(text)
  for (const word of LOCAL_BLOCKLIST) {
    if (lower.includes(word)) return { risky: true, word }
  }
  return { risky: false }
}

/**
 * 文本内容安全检测
 * @param {string} text 待检测文本
 * @param {Object} options
 * @param {string} options.scene 场景标识，仅用于日志（如 'user_answer' / 'ai_output' / 'custom_question'）
 * @param {boolean} options.throwOnRisk 命中违规时是否抛错，默认 true
 * @returns {Promise<{ pass: boolean, reason?: string, degraded?: boolean }>}
 */
const checkText = async (text, options = {}) => {
  const { scene = 'unknown', throwOnRisk = true } = options
  const content = (text || '').trim()
  if (!content) return { pass: true }

  // 1) 本地粗筛
  const local = localCheck(content)
  if (local.risky) {
    logger.warn(`内容安全本地命中[${scene}]: ${local.word}`)
    if (throwOnRisk) throw new ContentRiskError('内容包含违规信息，请修改后重试')
    return { pass: false, reason: `本地敏感词命中: ${local.word}` }
  }

  // 2) 云端检测（未开启或未配置时降级放行）
  if (!config.wx.msgSecCheckEnabled) return { pass: true, degraded: true }
  if (!config.wx.appid || !config.wx.secret) {
    logger.debug(`内容安全未配置 appid/secret，跳过云端检测[${scene}]`)
    return { pass: true, degraded: true }
  }

  try {
    const token = await getAccessToken()
    if (!token) return { pass: true, degraded: true }

    // msg_sec_check 单次限制 500 字符，超长分片检测
    const chunks = []
    for (let i = 0; i < content.length; i += 500) {
      chunks.push(content.slice(i, i + 500))
    }

    for (const chunk of chunks) {
      const resp = await fetch(MSG_SEC_CHECK_URL + token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: chunk })
      })
      const data = await resp.json()

      // errcode 87014 = 内容含有违法违规内容
      if (data.errcode === 87014) {
        logger.warn(`内容安全云端命中[${scene}]`)
        if (throwOnRisk) throw new ContentRiskError('内容包含违规信息，请修改后重试')
        return { pass: false, reason: '微信内容安全检测未通过' }
      }
      if (data.errcode !== 0) {
        logger.warn(`内容安全接口异常[${scene}]: ${JSON.stringify(data)}`)
        return { pass: true, degraded: true }
      }
    }

    return { pass: true }
  } catch (err) {
    if (err instanceof ContentRiskError) throw err
    // 网络/接口异常 → 降级放行，仅记录日志
    logger.warn(`内容安全检测异常，降级放行[${scene}]: ${err.message}`)
    return { pass: true, degraded: true }
  }
}

/**
 * AI 输出安全检测：不抛错，仅返回是否安全，由调用方决定替换文案
 */
const checkAIOutput = async (text) => {
  const result = await checkText(text, { scene: 'ai_output', throwOnRisk: false })
  return result.pass
}

module.exports = {
  checkText,
  checkAIOutput,
  localCheck,
  getAccessToken
}
