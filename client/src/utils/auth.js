/**
 * 认证相关工具
 */
export const getToken = () => uni.getStorageSync('token') || ''
export const setToken = (token) => uni.setStorageSync('token', token)
export const removeToken = () => uni.removeStorageSync('token')

export const getUserInfo = () => uni.getStorageSync('userInfo') || null
export const setUserInfo = (info) => uni.setStorageSync('userInfo', info)
export const removeUserInfo = () => uni.removeStorageSync('userInfo')

export const isLoggedIn = () => !!getToken()

export const logout = () => {
  removeToken()
  removeUserInfo()
  uni.reLaunch({ url: '/pages/index/index' })
}
