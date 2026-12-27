import http from './request'

// 微信登录（仅小程序：uni.login 拿 code → 后端换 openid）
export const login = (code) => http.request({ url: '/auth/login', method: 'POST', data: { code } })

/* App / H5 端匿名设备登录。
   与 login() 是两条互不影响的路径：小程序端永远不进这个函数，
   App 与 H5 因为没有 wx.login() 也永远进不了 login()。
   设备号由 store/modules/user.js 生成并持久化，这里只负责透传。

   条件编译包住整段：微信小程序构建时这个函数与它的 URL 常量会被彻底剥掉，
   小程序产物保持与改造前一致。导入方（store/modules/user.js）同样用
   相同的条件包住 import，两边必须同时存在或同时消失 ——
   只包一边会让 Rollup 报「xxx is not exported by」。

   2026-12-27 扩到 H5：H5 原先走的是前端自造的假 token（只为本地联调 UI），
   接真实后端必然 401，401 再触发静默重登形成循环 —— 与 App 端修过的
   「一打开就转圈」是同一个病根。现在 H5 与 App 共用服务端 /auth/device-login。 */
// #ifdef APP-PLUS || H5
export const deviceLogin = (deviceId) =>
  http.request({ url: '/auth/device-login', method: 'POST', data: { device_id: deviceId } })
// #endif

// 获取用户统计
export const getUserStats = () => http.request({ url: '/user/stats' })

// 更新用户档案
export const updateProfile = (data) => http.request({ url: '/user/profile', method: 'PUT', data })

// 清空我的全部面试数据（隐私合规）
export const clearMyData = () => http.request({ url: '/user/data', method: 'DELETE' })

// 注销账号：清空业务数据后删除账号本体（不可恢复）
export const deleteAccount = () => http.request({ url: '/user/account', method: 'DELETE' })
