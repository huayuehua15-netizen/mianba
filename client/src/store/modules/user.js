import { defineStore } from 'pinia'
import { login as apiLogin, getUserStats, updateProfile } from '@/api/user'

// 并发去重：多个页面同时触发登录时，共享同一次请求，避免重复 wx.login / 重复建号
let loginPromise = null

// 「已退出登录」标记：设置后不再静默自动登录（微信 openid 无感重登会让「退出登录」形同虚设），
// 直到用户显式登录（wxLogin(true)）才会清除标记重新建档
const LOGGED_OUT_KEY = 'mianba_logged_out'
const isLoggedOutMarked = () => uni.getStorageSync(LOGGED_OUT_KEY) === '1'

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
    async fetchStats() {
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
    },

    // 保存用户资料（昵称 / 头像 / 目标岗位等）
    async saveProfile(data) {
      const updated = await updateProfile(data)
      this.userInfo = { ...this.userInfo, ...updated }
      uni.setStorageSync('userInfo', this.userInfo)
      return updated
    },

    // 退出登录
    logout() {
      this.token = ''
      this.userInfo = null
      this.stats = null
      uni.removeStorageSync('token')
      uni.removeStorageSync('userInfo')
      // 标记退出：本次会话内（App 未冷启动）不再无感自动登录，除非用户显式登录
      uni.setStorageSync(LOGGED_OUT_KEY, '1')
    }
  }
})
