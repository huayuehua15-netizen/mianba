// API 请求封装
//
// ===== 上线必读 =====
// 1) 生产环境走 PROD_BASE_URL。本项目采用「微信云托管」部署（详见 server/deploy/微信云托管部署指南.md），
//    部署后把下面占位符替换为云托管分配的「默认域名」+ /api/v1（形如
//    https://mianba-server-xxx.ap-shanghai.run.tcloudbase.com/api/v1）。
//    该域名已被微信自动加入 request 合法域名白名单，无需再手动配置、也无需自己买域名/备案。
// 2) 开发环境（npm run dev:mp-weixin）走 DEV_BASE_URL。
//    真机预览时把 DEV_BASE_URL 换成电脑局域网 IP（如 http://192.168.1.x:3100/api/v1），
//    并确认后端监听 0.0.0.0、Windows 防火墙放行 3100 入站、开发者工具勾选「不校验合法域名」。
// 3) 临时覆盖（联调用）：在任意页面执行
//    uni.setStorageSync('api_base_url', 'http://192.168.1.x:3100/api/v1')
//    下次请求即生效，无需改代码重新编译。上线前请执行 uni.removeStorageSync('api_base_url')。
// === 部署后请替换此处的云托管默认域名 ===
// 当前暂指本地后端（开发联调用）：build:mp-weixin 是生产构建，NODE_ENV=production 会走这里，
// 若保持占位符则请求全部 ERR_NAME_NOT_RESOLVED。后端已部署云托管后，把下面域名换成
// https://mianba-server-xxx.ap-shanghai.run.tcloudbase.com/api/v1 再重新构建。
const PROD_BASE_URL = 'http://127.0.0.1:3100/api/v1'
const DEV_BASE_URL = 'http://127.0.0.1:3100/api/v1'

const resolveBaseUrl = () => {
  // 运行时覆盖优先（联调利器）
  try {
    const override = uni.getStorageSync('api_base_url')
    if (override && typeof override === 'string' && override.trim()) return override.trim()
  } catch (e) { /* storage 异常时忽略，走编译期默认值 */ }
  return process.env.NODE_ENV === 'development' ? DEV_BASE_URL : PROD_BASE_URL
}

const BASE_URL = resolveBaseUrl()

// 默认超时 15s；AI 生成较慢，调用方可通过 options.timeout 覆盖
const DEFAULT_TIMEOUT = 15000
// AI 流式回答耗时较长，单独放宽
const STREAM_TIMEOUT = 60000

// 统一的登录态清理。
// 除清 storage 外必须通知 store 清内存态：401 后若 pinia 里的 token 还是旧值，
// isLoggedIn 仍为 true、wxLogin() 也会因「已有 token」直接返回，整场会话无法自愈，只能杀进程重进。
const clearAuth = () => {
  uni.removeStorageSync('token')
  uni.removeStorageSync('userInfo')
  uni.$emit('auth:invalid')
}

const request = (options) => {
  return new Promise((resolve, reject) => {
    const token = uni.getStorageSync('token')
    uni.request({
      url: BASE_URL + options.url,
      method: options.method || 'GET',
      data: options.data || {},
      timeout: options.timeout || DEFAULT_TIMEOUT,
      header: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : ''
      },
      success: (res) => {
        if (res.statusCode === 200) {
          if (res.data.code === 0) {
            resolve(res.data.data)
          } else {
            // 静默失败开关：部分接口（如拉取统计）失败时不希望弹 toast 打扰用户
            if (!options.silent) {
              uni.showToast({ title: res.data.message || '请求失败', icon: 'none' })
            }
            reject(res.data)
          }
        } else if (res.statusCode === 401) {
          // token 缺失/过期/无效：清掉本地登录态，下次启动自动重新登录。
          // 注意：HTTP 401 直接走这里，不能进上面的 200 分支（旧代码把 401 判断放在 200 里，导致过期 token 永远清不掉）
          clearAuth()
          reject(Object.assign({}, res.data, { statusCode: 401 }))
        } else {
          // 502/503/504 通常是后端未启动、端口被防火墙拦截或局域网 IP 失效导致，
          // 给出可操作的提示，避免开发者误以为是前端代码报错。
          const isGatewayError = [502, 503, 504].includes(res.statusCode)
          if (isGatewayError) {
            uni.showToast({
              title: '服务暂时不可用，请稍后重试',
              icon: 'none',
              duration: 2500
            })
            console.warn(
              `[request] 网关错误 ${res.statusCode}：请确认后端已运行在 ${BASE_URL}，` +
              `Windows 防火墙已放行对应端口，且局域网 IP 未变化。`
            )
          } else if (!options.silent) {
            uni.showToast({ title: '网络错误，请重试', icon: 'none' })
          }
          reject(res)
        }
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || ''
        // 超时单独提示，避免与断网混淆
        if (/timeout/i.test(msg)) {
          uni.showToast({ title: '请求超时，请检查网络', icon: 'none' })
        } else if (!options.silent) {
          uni.showToast({ title: '网络连接失败', icon: 'none' })
        }
        reject(err)
      }
    })
  })
}

// SSE 流式请求封装（用于AI对话）
const streamRequest = (options) => {
  // #ifdef MP-WEIXIN
  // 兼容性：微信基础库 <2.24 或部分模拟器环境无 TextDecoder，需降级 UTF-8 解码
  // 关键：必须用同一个 TextDecoder 实例跨 chunk 连续解码（stream 模式），
  // 否则中文多字节字符在 chunk 边界被拆散会输出 U+FFFD，导致 JSON.parse 失败、数据损坏。
  let utf8Decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { stream: true }) : null
  const decodeChunk = (buffer) => {
    if (utf8Decoder) {
      try { return utf8Decoder.decode(buffer, { stream: true }) } catch (e) { return utf8Decoder.decode(buffer) }
    }
    // 降级：逐字节解码 UTF-8（含多字节中文），不依赖全局 TextDecoder
    const bytes = new Uint8Array(buffer)
    let str = ''
    let i = 0
    while (i < bytes.length) {
      const b = bytes[i]
      if (b < 0x80) { str += String.fromCharCode(b); i += 1 }
      else if (b >= 0xc0 && b < 0xe0) { str += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f)); i += 2 }
      else if (b >= 0xe0 && b < 0xf0) { str += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f)); i += 3 }
      else if (b >= 0xf0) { str += String.fromCharCode(((b & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f)); i += 4 }
      else { i += 1 }
    }
    return str
  }

  return new Promise((resolve, reject) => {
    const token = uni.getStorageSync('token')
    let settled = false
    let timer = null
    const requestTask = uni.request({
      url: BASE_URL + options.url,
      method: options.method || 'POST',
      data: options.data || {},
      timeout: options.timeout || STREAM_TIMEOUT,
      header: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'Accept': 'text/event-stream'
      },
      // 流式响应必须用 arraybuffer 才能走 onChunkReceived 拿到二进制分块
      responseType: 'arraybuffer',
      enableChunked: true,
      success: (res) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        // 校验 HTTP 状态码：流式接口出错时（400/401/500）success 也会触发，不能当成功处理
        if (res.statusCode !== 200) {
          if (res.statusCode === 401) clearAuth()
          const msg = (res.data && res.data.message)
            ? res.data.message
            : (res.statusCode >= 500 ? '服务暂时不可用，请稍后重试' : '请求失败，请重试')
          if (!options.silent) uni.showToast({ title: msg, icon: 'none' })
          reject(Object.assign({}, res.data, { statusCode: res.statusCode, message: msg }))
          return
        }
        resolve(res)
      },
      fail: (err) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(err)
      }
    })

    // 兜底超时：AI 卡死时 onChunk 可能既不 success 也不 fail，
    // 必须主动 abort，否则页面 isLoading 永远为 true，用户彻底卡在「思考中」。
    // 关键：每收到一个 chunk 就重置计时——只要流还在推进，就不该因上游慢被掐断。
    const startTimeout = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (settled) return
        settled = true
        try { requestTask.abort && requestTask.abort() } catch (e) { /* 已结束时忽略 */ }
        reject(new Error('AI 响应超时，请重试'))
      }, options.timeout || STREAM_TIMEOUT)
    }

    // 监听流式数据
    requestTask.onChunkReceived && requestTask.onChunkReceived((res) => {
      const chunk = decodeChunk(res.data)
      if (options.onChunk) options.onChunk(chunk)
      startTimeout()
    })

    startTimeout()
  })
  // #endif
  // #ifndef MP-WEIXIN
  // H5等其他平台使用 fetch + ReadableStream
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = setTimeout(() => controller && controller.abort(), options.timeout || STREAM_TIMEOUT)
  return fetch(BASE_URL + options.url, {
    method: options.method || 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${uni.getStorageSync('token')}`
    },
    body: JSON.stringify(options.data || {}),
    signal: controller ? controller.signal : undefined
  }).then(async (res) => {
    const reader = res.body.getReader()
    // 跨 chunk 连续解码：中文多字节字符跨分片时不产生 U+FFFD
    const decoder = new TextDecoder('utf-8', { stream: true })
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      if (options.onChunk) options.onChunk(chunk)
    }
  }).finally(() => clearTimeout(timer))
  // #endif
}

// 同时提供默认导出与具名导出 http：
// 部分已编译产物以 require('./request').http 的方式访问，只有默认导出会导致 e.http 为 undefined
const http = { request, streamRequest, BASE_URL }
export default http
export { http }
