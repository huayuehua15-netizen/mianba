/**
 * 隐私授权工具（微信小程序隐私合规）
 *
 * 为什么需要：
 *   本项目用到两个隐私接口 —— uni.chooseImage（更换头像，访问相册/相机）
 *   与录音（语音作答，访问麦克风）。微信要求调用前必须获得用户明确授权，
 *   否则接口会被直接拦截，且审核可能被拒（已在 manifest 开启 __usePrivacyCheck__）。
 *
 * 策略（稳健且解耦后端配置）：
 *   1) 已同意过（本地存储标记）→ 直接放行；
 *   2) 未同意 → 优先走微信官方隐私接口 wx.requirePrivacyAuthorize（需公众平台已配置《隐私保护指引》）；
 *   3) 官方接口不可用（后端未配置隐私指引）→ 降级为自定义授权弹窗，用户同意后放行并持久化标记。
 *
 * 同时提供 registerPrivacyInterceptor()，在 App 启动时挂 wx.onNeedPrivacyAuthorize，
 * 这样即便后续接入官方隐私指引，也始终走我们统一的授权弹窗。
 */

const PRIVACY_AGREED_KEY = 'mianba_privacy_agreed'

export const hasPrivacyAgreed = () => {
  try {
    return uni.getStorageSync(PRIVACY_AGREED_KEY) === true
  } catch (e) {
    return false
  }
}

export const markPrivacyAgreed = () => {
  try {
    uni.setStorageSync(PRIVACY_AGREED_KEY, true)
  } catch (e) { /* 存储异常忽略 */ }
}

// 自定义隐私授权弹窗（Promise 化）。resolve(true) = 用户同意
export const showPrivacyModal = () => new Promise((resolve) => {
  uni.showModal({
    title: '隐私授权说明',
    content:
      '为了给你更好的面试体验，面霸AI 需要访问你的相册/相机（用于设置头像）以及麦克风（用于语音作答）。\n\n' +
      '我们仅在你本地设备上处理这些素材，不会未经授权上传或挪作他用。你可以随时在「我的 → 设置」中清除本地数据。',
    confirmText: '同意并继续',
    cancelText: '暂不使用',
    success: (res) => {
      if (res.confirm) {
        markPrivacyAgreed()
        resolve(true)
      } else {
        resolve(false)
      }
    },
    fail: () => resolve(false)
  })
})

/**
 * 统一入口：调用隐私接口前 await 此方法。
 * @returns {Promise<boolean>} true = 已授权可继续
 */
export const ensurePrivacyAuthorize = async () => {
  if (hasPrivacyAgreed()) return true

  // 优先走微信官方隐私接口（需公众平台已配置隐私指引）
  // #ifdef MP-WEIXIN
  if (typeof wx !== 'undefined' && typeof wx.requirePrivacyAuthorize === 'function') {
    try {
      // 超时兜底：官方接口在《用户隐私保护指引》未配置时可能双不回调（不 success 不 fail），
      // 没有超时会永久挂起 → 用户看到「点了没反应」
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('官方隐私接口超时')), 3000)
        wx.requirePrivacyAuthorize({
          success: () => { clearTimeout(timer); resolve() },
          fail: () => { clearTimeout(timer); reject(new Error('官方隐私接口不可用')) }
        })
      })
      markPrivacyAgreed()
      return true
    } catch (e) {
      // 超时/失败降级到自定义弹窗
    }
  }
  // #endif

  return await showPrivacyModal()
}

/**
 * 全局注册隐私授权拦截器（App.onLaunch 调用一次即可）。
 * 兼容两种回调签名：旧版直接传 resolve 函数，新版传含 .resolve 的对象。
 */
export const registerPrivacyInterceptor = () => {
  // #ifdef MP-WEIXIN
  if (typeof wx === 'undefined' || typeof wx.onNeedPrivacyAuthorize !== 'function') return
  wx.onNeedPrivacyAuthorize((arg) => {
    // 统一取出 resolve 函数
    const resolve = typeof arg === 'function' ? arg : (arg && typeof arg.resolve === 'function' ? arg.resolve : null)
    if (!resolve) return
    if (hasPrivacyAgreed()) {
      resolve({ event: 'agree' })
      return
    }
    showPrivacyModal().then((ok) => resolve({ event: ok ? 'agree' : 'disagree' }))
  })
  // #endif
}
