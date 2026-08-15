const axios = require('axios')
const config = require('../config')
const logger = require('../utils/logger')

/**
 * 微信内容安全检测
 * 文档：https://developers.weixin.qq.com/miniprogram/dev/OpenApiDoc/sec-center/sec-check/msgSecCheck.html
 */

let accessToken = ''
let tokenExpireTime = 0

// 获取微信access_token
const getAccessToken = async () => {
  if (accessToken && Date.now() < tokenExpireTime) return accessToken

  try {
    const res = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
      params: {
        grant_type: 'client_credential',
        appid: config.wx.appid,
        secret: config.wx.secret
      }
    })
    if (res.data.access_token) {
      accessToken = res.data.access_token
      tokenExpireTime = Date.now() + (res.data.expires_in - 300) * 1000 // 提前5分钟过期
      return accessToken
    }
    logger.error('获取access_token失败', res.data)
    return null
  } catch (err) {
    logger.error('获取access_token异常', err.message)
    return null
  }
}

/**
 * 文本内容安全检测
 * @param {string} content - 待检测文本
 * @returns {boolean} - 是否通过检测
 */
exports.checkText = async (content) => {
  if (!content || !content.trim()) return true

  // 开发环境跳过检测
  if (config.nodeEnv === 'development') return true

  const token = await getAccessToken()
  if (!token) {
    logger.warn('无法获取access_token，跳过内容检测')
    return true // 获取token失败时放行，避免影响用户体验
  }

  try {
    const res = await axios.post(
      `https://api.weixin.qq.com/wxa/msg_sec_check?access_token=${token}`,
      { content, version: 2, scene: 1 }
    )
    if (res.data.errcode === 0) return true
    logger.warn('内容检测未通过', { errcode: res.data.errcode, errmsg: res.data.errmsg })
    return false
  } catch (err) {
    logger.error('内容检测异常', err.message)
    return true // 检测异常时放行
  }
}

/**
 * 批量检测文本
 */
exports.checkTexts = async (texts) => {
  for (const text of texts) {
    const passed = await exports.checkText(text)
    if (!passed) return false
  }
  return true
}
