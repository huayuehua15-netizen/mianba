const axios = require('axios')
const jwt = require('jsonwebtoken')
const config = require('../config')
const User = require('../models/User')
const { success, error } = require('../utils/response')
const logger = require('../utils/logger')

/**
 * 微信登录
 */
exports.login = async (req, res, next) => {
  try {
    const { code } = req.body
    if (!code) {
      return res.status(400).json(error(400, '缺少code参数'))
    }

    // 开发环境：模拟登录
    if (config.nodeEnv === 'development' && code === 'dev_mock') {
      let user = await User.findOne({ openid: 'dev_openid' })
      if (!user) {
        user = await User.create({ openid: 'dev_openid', nickname: '开发者' })
      }
      const token = jwt.sign({ userId: user._id, openid: user.openid }, config.jwt.secret, { expiresIn: config.jwt.expiresIn })
      return res.json(success({ token, user: { id: user._id, nickname: user.nickname, avatar_url: user.avatar_url }, is_new_user: false }))
    }

    // 调用微信接口换取openid
    const wxRes = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
      params: {
        appid: config.wx.appid,
        secret: config.wx.secret,
        js_code: code,
        grant_type: 'authorization_code'
      }
    })

    const { openid, session_key, errcode, errmsg } = wxRes.data
    if (errcode) {
      logger.error('微信登录失败', { errcode, errmsg })
      return res.status(400).json(error(400, `微信登录失败: ${errmsg}`))
    }

    // 查找或创建用户
    let user = await User.findOne({ openid })
    const isNewUser = !user
    if (!user) {
      user = await User.create({ openid })
    } else {
      user.last_login_at = Date.now()
      await user.save()
    }

    // 生成JWT
    const token = jwt.sign({ userId: user._id, openid }, config.jwt.secret, { expiresIn: config.jwt.expiresIn })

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
    next(err)
  }
}
