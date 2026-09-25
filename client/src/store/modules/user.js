import { defineStore } from 'pinia'
import { login as apiLogin, getUserStats, updateProfile } from '@/api/user'

// 并发去重：多个页面同时触发登录时，共享同一次请求，避免重复 wx.login / 重复建号
let loginPromise = null

// 「已退出登录」标记：设置后不再静默自动登录（微信 openid 无感重登会让「退出登录」形同虚设），
// 直到用户显式登录（wxLogin(true)）才会清除标记重新建档
const LOGGED_OUT_KEY = 'mianba_logged_out'
const isLoggedOutMarked = () => uni.getStorageSync(LOGGED_OUT_KEY) === '1'

// 账号级本地数据：换账号/退出/注销时必须清理，
// 否则新账号会看到上一账号的面试进度、勋章已读标记与自定义题目
const ACCOUNT_KEYS = ['interview_progress', 'medalSeen', 'current_custom_questions', 'custom_questions', 'lastTtsVoice', 'quick_position']
const purgeAccountKeys = () => {
  ACCOUNT_KEYS.forEach((k) => {
    try { uni.removeStorageSync(k) } catch (e) { /* 忽略单个 key 清理失败 */ }
  })
}

export const useUserStore = defineStore('user', {
  state: () => ({
    userInfo: null,
    token: '',
    stats: null
  }),

  getters: {
    isLoggedIn: (state) => !!state.token
  },

  actions: {
    // 从本地存储恢复登录态
    checkLogin() {
      const token = uni.getStorageSync('token')
      const userInfo = uni.getStorageSync('userInfo')
      if (token && userInfo) {
        this.token = token
        this.userInfo = userInfo
      }
    },

    // 微信登录（真机/开发者工具：wx.login 拿 code → 后端换 openid → 拿 JWT）
    // force=true 表示「用户显式操作登录」：清除退出标记，重新走登录流程
    async wxLogin(force = false) {
      if (this.token) return { token: this.token, user: this.userInfo }
      if (loginPromise) return loginPromise

      // 用户手动退出后：未显式操作前，不再无感自动登录（force 由登录按钮/取消退出跳转触发）
      if (!force && isLoggedOutMarked()) return null

      // 真机调试/弱网下常见 ERR_NETWORK_CHANGED / request:fail，仅对网络类错误自动重试（最多 3 次、指数退避）
      const isNetworkError = (err) => {
        const msg = (err && (err.errMsg || err.message)) || ''
        return err && (err.errno === 3 || /ERR_NETWORK_CHANGED|request:fail|timeout|socket/i.test(msg))
      }
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

      loginPromise = (async () => {
        const MAX_RETRY = 3
        let lastErr = null
        for (let attempt = 1; attempt <= MAX_RETRY; attempt++) {
          try {
            let res
            // #ifdef MP-WEIXIN
            // 修复 P1-5：wx.login() 自身失败也走指数退避重试（之前只有 apiLogin 重试，
            // wx.login() 拿不到 code 时直接抛错，用户没感）。最多 3 次仍失败则提示用户。
            const { code } = await uni.login().catch((e) => {
              throw new Error(`微信登录失败: ${e?.errMsg || e?.message || '未知错误'}`)
            })
            if (!code) {
              if (attempt < MAX_RETRY) {
                await sleep(800 * attempt)
                continue
              }
              throw new Error('获取微信登录 code 失败')
            }
            res = await apiLogin(code)
            // #endif
            // #ifndef MP-WEIXIN
            // 非微信环境（H5 / 本地浏览器预览）模拟登录，便于联调 UI
            res = {
              token: 'dev_token',
              user: { id: '1', nickname: '开发者', avatar_url: '', is_new_user: false }
            }
            // #endif

            this.token = res.token
            this.userInfo = res.user
            uni.setStorageSync('token', res.token)
            uni.setStorageSync('userInfo', res.user)
            uni.removeStorageSync(LOGGED_OUT_KEY) // 登录成功即清除「已退出」标记
            return res
          } catch (err) {
            lastErr = err
            if (attempt < MAX_RETRY && isNetworkError(err)) {
              await sleep(800 * attempt)
              continue
            }
            throw err
          }
        }
        throw lastErr
      })()

      try {
        return await loginPromise
      } finally {
        loginPromise = null
      }
    },

    // 获取统计数据（401 时自动清登录态，触发上层重新登录）
    // 短时去重：首页/统计/我的三个 tab 的 onShow 都会调它，快速切 tab 时
    // 2 秒内会重复发 3~4 个一模一样的请求，把微信的 10 并发上限挤满、
    // 拖慢所有后续请求。同一窗口内直接返回同一次结果，逻辑完全不变。
    async fetchStats(force = false) {
      const now = Date.now()
      if (!force && this._statsPromise && now < (this._statsExpireAt || 0)) {
        return this._statsPromise
      }
      this._statsExpireAt = now + 2000
      const p = (async () => {
        try {
          this.stats = await getUserStats()
        } catch (e) {
          // 401：token 无效/过期，清掉登录态；下次 onLaunch 会重新走 wxLogin
          if (e && (e.code === 401 || e.statusCode === 401)) {
            this.token = ''
            this.userInfo = null
            uni.removeStorageSync('token')
            uni.removeStorageSync('userInfo')
          }
        }
        return this.stats
      })()
      this._statsPromise = p
      // 失败也让窗口尽快到期，别卡住下一次正常重试
      p.catch(() => {}).finally(() => {
        if (this._statsPromise === p) this._statsPromise = null
      })
      return p
    },

    // 保存用户资料（昵称 / 头像 / 目标岗位等）
    async saveProfile(data) {
      const updated = await updateProfile(data)
      this.userInfo = { ...this.userInfo, ...updated }
      uni.setStorageSync('userInfo', this.userInfo)
      return updated
    },

    // 系统级清除登录态（token 过期/被顶号 401 时由 request 层触发）：
    // 与 logout 的区别是【不写「已退出」标记】——否则过期 token 会把用户锁死在
    // 「永不重登」状态（401 → logout → 标记 → wxLogin 被拒 → 死循环）。
    // 清完后 wxLogin(false) 即可正常静默重登。
    clearSession() {
      this.token = ''
      this.userInfo = null
      this.stats = null
      uni.removeStorageSync('token')
      uni.removeStorageSync('userInfo')
    },

    // 用户主动退出登录：清登录态 + 账号级本地数据 + 写「已退出」标记
    //（标记存在期间 wxLogin(false) 拒绝静默重登，直到用户显式点击登录 wxLogin(true)）
    logout() {
      this.clearSession()
      purgeAccountKeys()
      // 标记退出：本次会话内（App 未冷启动）不再无感自动登录，除非用户显式登录
      uni.setStorageSync(LOGGED_OUT_KEY, '1')
    },

    // 注销账号成功后调用：清登录态与账号级本地数据，但不写「已退出」标记——
    // 服务端账号已删除，下次冷启动会以新账号自动登录（openid 相同、数据全新）
    accountDeleted() {
      this.clearSession()
      purgeAccountKeys()
    }
  }
})
