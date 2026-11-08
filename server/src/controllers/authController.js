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

    /* 查找或创建用户 —— 用原子 upsert 而非 findOne + create。
       原实现在多端同时用同一 code 首次登录（或网络重发）时，两个请求都查到
       「用户不存在」，随后 create 撞 openid 唯一索引 E11000 → 首登直接返回
       400「数据已存在」。findOneAndUpdate + upsert 在 MongoDB 层原子完成：
       并发时第二个请求只会命中同一条文档做 $set，不会重复插入。

       · $setOnInsert 只在真正插入时写入 openid / unionid（不覆盖已有 unionid）；
       · mongoose 8 用 includeResultMetadata 拿驱动层的 ModifyResult，
         其 lastErrorObject.upserted 精确给出「本次是否新建」
         （rawResult 是 mongoose 6/7 旧名，8 已废弃），用于 is_new_user
         —— 并发下只有一个请求会拿到 true。 */
    const raw = await User.findOneAndUpdate(
      { openid },
      {
        $set: { last_login_at: Date.now() },
        $setOnInsert: { openid, ...(unionid ? { unionid } : {}) }
      },
      { new: true, upsert: true, includeResultMetadata: true, setDefaultsOnInsert: true }
    )
    const user = raw.value
    const isNewUser = !!(raw.lastErrorObject && raw.lastErrorObject.upserted)
    // 老用户原本没有 unionid、这次微信补发了：补写一次（与旧行为一致）
    if (!isNewUser && unionid && !user.unionid) {
      await User.updateOne({ _id: user._id }, { $set: { unionid } })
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
      is_new_user: isNewUser,
      /* 微信身份指纹（v6，用于向用户证明「这是真实微信登录」）
       * ------------------------------------------------------------------
       * 为什么返回它：用户看不到任何"微信"的痕迹时，会怀疑登录是前端写死的
       * mock。openid 是微信服务器（jscode2session）签发并返回的，前端无法伪造，
       * 展示它的脱敏片段能给出可验证的证据。
       *
       * ⚠️ 只给脱敏指纹，绝不下发完整 openid / session_key：
       *   · openid 属于用户标识符，完整暴露会带来被撞号/关联风险；
       *   · session_key 是解密用户数据的密钥，任何情况下都不能出服务端。
       * 指纹格式：前 4 位 + 后 4 位 + 中间省略，用户可对照微信侧记录。
       */
      wx_identity: openid ? {
        fingerprint: `${openid.slice(0, 4)}****${openid.slice(-4)}`,
        length: openid.length,
        // 换到 openid 说明确实走通了微信官方 jscode2session
        verified_at: new Date().toISOString()
      } : null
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
