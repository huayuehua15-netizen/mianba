const crypto = require('crypto')
const config = require('../config')

/**
 * 设备身份（App 端匿名登录的身份锚点）
 * =====================================================================
 * 为什么需要它：小程序登录靠 wx.login() 换 code，再由服务端调微信
 * jscode2session 换 openid。App 端没有 wx.login()，拿不到 code，
 * 也就永远换不到 openid —— 整条登录链路在 App 上是不存在的。
 *
 * 为什么不直接用设备 ID 当 openid：
 *   · openid 在 User 模型里是 `required + unique + index`，直接塞设备号
 *     会和微信 openid 共处同一命名空间，理论上存在撞号可能；
 *   · 更实际的问题是**隐私**：设备标识（IMEI / Android ID / 自生成 UUID）
 *     属于个人标识符，明文入库后一旦 DB 泄露即可被用来跨应用关联用户。
 *
 * 方案：`openid = "device:" + HMAC-SHA256(device_id, secret)` 取前 32 位 hex
 *   · 带 `device:` 前缀 → 与微信 openid 天然分属两个命名空间。
 *     微信 openid 的字符集是 [A-Za-z0-9_-]，**不含冒号**，所以不可能撞号，
 *     且 User 模型不需要改字段、不需要迁移、unique 索引原样生效。
 *   · HMAC 用服务端密钥做单向散列 → DB 里没有设备号原文，
 *     无法反查，也无法用彩虹表批量还原（device_id 空间虽大但取值可猜，
 *     加盐 HMAC 后才能挡住）。
 *   · 确定性：同一台设备每次登录算出同一个值 → 能稳定找回同一账号。
 *
 * ⚠️ 密钥取自 jwt.secret（部署时已存在，不必新增环境变量）。
 *    这意味着**轮换 JWT_SECRET 会让所有 App 用户变成新账号**（数据留在旧账号里）。
 *    这是有意接受的取舍：本项目容器 env 是创建时烧进去的、事后改不了
 *    （见 config/index.js 里 TRUST_PROXY 那段说明），为登录单独引入一个新变量
 *    会让部署方必须重建容器，风险远大于收益。若将来要轮换密钥，
 *    必须先做一次「旧密钥算出的 openid → 新密钥算出的 openid」的账搬迁。
 */

// HMAC 输入里加一段固定用途标签，避免与其它用 jwt.secret 签名的场景
// （比如未来某个功能也拿 jwt.secret 做 HMAC）产生跨用途相同的摘要。
const HMAC_PURPOSE = 'mianba:device-login:v1'

// 设备号格式：前端生成的 32 位十六进制（16 字节随机）；放宽到 8~64 位十六进制，
// 兼容将来换用 UUID（去横线后 32 位 hex）或更短的实现。
const DEVICE_ID_RE = /^[a-f0-9]{8,64}$/i

/**
 * 校验前端上报的设备号格式。格式不合法的输入不进 HMAC，
 * 避免任意长度/编码的字符串进摘要函数（也防超长输入拖慢计算）。
 * @param {string} deviceId
 * @returns {boolean}
 */
const isValidDeviceId = (deviceId) =>
  typeof deviceId === 'string' && DEVICE_ID_RE.test(deviceId)

/**
 * 把设备号映射为 User.openid。
 * @param {string} deviceId 已通过 isValidDeviceId 校验的设备号
 * @returns {string} 形如 "device:9f2c..." 的命名空间化标识
 */
const deviceIdToOpenid = (deviceId) => {
  const digest = crypto
    .createHmac('sha256', config.jwt.secret)
    .update(HMAC_PURPOSE)
    .update(String(deviceId))
    .digest('hex')
  return `device:${digest.slice(0, 32)}`
}

module.exports = { isValidDeviceId, deviceIdToOpenid, HMAC_PURPOSE, DEVICE_ID_RE }
