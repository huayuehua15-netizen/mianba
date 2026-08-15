import { defineStore } from 'pinia'
import { login as apiLogin, getUserStats } from '@/api/user'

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
    // 检查登录状态
    checkLogin() {
      const token = uni.getStorageSync('token')
      const userInfo = uni.getStorageSync('userInfo')
      if (token && userInfo) {
        this.token = token
        this.userInfo = userInfo
      }
    },

    // 微信登录
    async wxLogin() {
      // #ifdef MP-WEIXIN
      const { code } = await uni.login({ provider: 'weixin' })
      const res = await apiLogin(code)
      this.token = res.token
      this.userInfo = res.user
      uni.setStorageSync('token', res.token)
      uni.setStorageSync('userInfo', res.user)
      return res
      // #endif
      // #ifndef MP-WEIXIN
      // H5开发环境模拟登录
      const mockRes = { token: 'dev_token', user: { id: '1', nickname: '开发者', is_new_user: false } }
      this.token = mockRes.token
      this.userInfo = mockRes.user
      return mockRes
      // #endif
    },

    // 获取统计数据
    async fetchStats() {
      this.stats = await getUserStats()
      return this.stats
    },

    // 退出登录
    logout() {
      this.token = ''
      this.userInfo = null
      this.stats = null
      uni.removeStorageSync('token')
      uni.removeStorageSync('userInfo')
    }
  }
})
