// API 请求封装
// 本地开发默认指向后端服务（npm run dev 默认 3100 端口，3000 被本机其他项目占用）
// 部署时请替换为你的真实域名，例如 https://api.mianba-ai.com/api/v1
const BASE_URL = 'http://localhost:3100/api/v1'

const request = (options) => {
  return new Promise((resolve, reject) => {
    const token = uni.getStorageSync('token')
    uni.request({
      url: BASE_URL + options.url,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : ''
      },
      success: (res) => {
        if (res.statusCode === 200) {
          if (res.data.code === 0) {
            resolve(res.data.data)
          } else if (res.data.code === 401) {
            // token过期，清除并跳转登录
            uni.removeStorageSync('token')
            uni.removeStorageSync('userInfo')
            reject(res.data)
          } else {
            uni.showToast({ title: res.data.message || '请求失败', icon: 'none' })
            reject(res.data)
          }
        } else {
          uni.showToast({ title: '网络错误', icon: 'none' })
          reject(res)
        }
      },
      fail: (err) => {
        uni.showToast({ title: '网络连接失败', icon: 'none' })
        reject(err)
      }
    })
  })
}

// SSE 流式请求封装（用于AI对话）
const streamRequest = (options) => {
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => {
    const token = uni.getStorageSync('token')
    const requestTask = uni.request({
      url: BASE_URL + options.url,
      method: options.method || 'POST',
      data: options.data || {},
      header: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'Accept': 'text/event-stream'
      },
      responseType: 'text',
      enableChunked: true,
      success: (res) => resolve(res),
      fail: (err) => reject(err)
    })

    // 监听流式数据
    requestTask.onChunkReceived((res) => {
      const decoder = new TextDecoder('utf-8')
      const chunk = decoder.decode(res.data)
      if (options.onChunk) options.onChunk(chunk)
    })

    return requestTask
  })
  // #endif
  // #ifndef MP-WEIXIN
  // H5等其他平台使用 fetch + ReadableStream
  return fetch(BASE_URL + options.url, {
    method: options.method || 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${uni.getStorageSync('token')}`
    },
    body: JSON.stringify(options.data || {})
  }).then(async (res) => {
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value)
      if (options.onChunk) options.onChunk(chunk)
    }
  })
  // #endif
}

export default { request, streamRequest, BASE_URL }
