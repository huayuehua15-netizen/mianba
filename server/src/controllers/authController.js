const axios = require('axios')
const jwt = require('jsonwebtoken')
const config = require('../config')
const User = require('../models/User')
const { success, error } = require('../utils/response')
const logger = require('../utils/logger')

/**
 * 微信小程序登录
 * 流程：前端 wx.login() 拿到 code → 后端用 code 调微信 jscode2session 换取 openid → 查找/创建用户 → 签发 JWT
 * 不再静默降级：真实密钥未配置时返回明确错误（除非显式开启 DEV_MOCK_LOGIN 仅供本地联调 UI）
 */
exports.login = async (req, res, next) => {
  try {
    const { code } = req.body
    if (!code) {
      return res.status(400).json(error(400, '缺少code参数'))
    }

    // 本地开发调试用：仅在显式开启 DEV_MOCK_LOGIN 时走模拟账号（非默认，避免静默降级）
    if (config.devMockLogin) {
      let user = await User.findOne({ openid: 'dev_openid' })
      if (!user) {
        user = await User.create({ openid: 'dev_openid', nickname: '开发者' })
      }
      // 修复 P1-3：JWT payload 带 tokenVersion，单点作废时让其失效
      const token = jwt.sign(
        { userId: user._id, openid: user.openid, tv: user.tokenVersion || 0 },
        config.jwt.secret,
        { expiresIn: config.jwt.expiresIn }
      )
      logger.warn('登录走 DEV_MOCK_LOGIN 模拟账号（非真实微信登录）')
      return res.json(success({
        token,
        user: { id: user._id, nickname: user.nickname, avatar_url: user.avatar_url },
        is_new_user: false
      }))
    }

    // 正式登录：必须配置真实的微信小程序 AppID 与 AppSecret
    if (!config.wx.appid || !config.wx.secret) {
      logger.error('微信登录未配置真实密钥', { hasAppid: !!config.wx.appid, hasSecret: !!config.wx.secret })
      return res.status(400).json(error(400, '微信登录未配置：请在服务端 .env 设置 WX_APPID 与 WX_SECRET'))
    }

    // 用 code 向微信换取 openid / session_key
    const wxRes = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
      params: {
        appid: config.wx.appid,
        secret: config.wx.secret,
        js_code: code,
        grant_type: 'authorization_code'
      }
    })

    const { openid, session_key, unionid, errcode, errmsg } = wxRes.data
    if (errcode) {
      logger.error('微信 code2session 失败', { errcode, errmsg })
      return res.status(400).json(error(400, `微信登录失败(${errcode})：${errmsg}`))
    }
    if (!openid) {
      return res.status(400).json(error(400, '微信登录失败：未返回 openid'))
    }

    // 查找或创建用户
    let user = await User.findOne({ openid })
    const isNewUser = !user
    if (!user) {
      user = await User.create({ openid, unionid })
    } else {
      if (unionid && !user.unionid) user.unionid = unionid
      user.last_login_at = Date.now()
      await user.save()
    }

    // 签发 JWT（包含 userId、openid、tokenVersion，供后续鉴权中间件校验）
    // 修复 P1-3：带 tokenVersion 后，"清空数据/改密码/退出登录"只需 tokenVersion++ 即可作废该用户全部历史 token
    const token = jwt.sign(
      { userId: user._id, openid, tv: user.tokenVersion || 0 },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    )

    res.json(success({
      token,
      user: {
        id: user._id,
        nickname: user.nickname,
        avatar_url: user.avatar_url
      },
      is_new_user: isNewUser
    }))
  } catch (err) {
    logger.error('登录异常', { message: err.message })
    next(err)
  }
}

/**
 * 服务端退出登录：tokenVersion++ 单点作废该用户全部 token（P1-3 语义）。
 * 客户端「退出登录」目前是纯本地清除（token 到期自然失效）；本接口供需要
 * 服务端立即吊销的场景调用（注销流程前置、账号安全兜底）。
 */
exports.logout = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.userId, { $inc: { tokenVersion: 1 } })
    res.json(success(null, '已退出登录'))
  } catch (err) {
    next(err)
  }
}
