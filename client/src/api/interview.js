import http from './request'

// 创建面试
// 后端 create 内同步生成首题（AI 最长 60s），默认 15s 必超时 —— 「开始面试加载很久然后失败」的根因
export const createInterview = (data) => http.request({ url: '/interviews', method: 'POST', data, timeout: 60000 })

// 提交回答（流式）
export const submitAnswer = (id, data, onChunk) =>
  http.streamRequest({ url: `/interviews/${id}/answer`, method: 'POST', data, onChunk })

// 结束面试
// 后端在 complete 内同步生成报告（AI 30-60s），默认 15s 必超时，单独放宽到 60s
export const completeInterview = (id) => http.request({ url: `/interviews/${id}/complete`, method: 'POST', timeout: 60000 })

// 获取面试列表
export const getInterviewList = (params) => http.request({ url: '/interviews', data: params })

// ===== 面试详情：预取 + 消费 =====
// 场景：统计页日历弹窗点明细行跳详情。点击瞬间先发请求，与「行内转圈节拍 +
// 页面转场」并行跑，详情页 onLoad 消费时请求多半已回来 —— 首屏直接出内容。
// 一次性缓存：消费即清，不会读到旧数据；无人消费时静默吞 rejection；
// 预取失败时 getInterviewDetail 落回正常请求重发一次。
let detailPrefetch = { id: '', promise: null }

export const prefetchInterviewDetail = (id) => {
  if (!id) return
  if (detailPrefetch.id === id && detailPrefetch.promise) return
  const promise = http.request({ url: `/interviews/${id}` })
  promise.catch(() => {})
  detailPrefetch = { id, promise }
}

export const getInterviewDetail = async (id) => {
  if (detailPrefetch.id === id && detailPrefetch.promise) {
    const { promise } = detailPrefetch
    detailPrefetch = { id: '', promise: null }
    try {
      return await promise
    } catch (e) {
      // 预取失败（网络抖动等）：不把错误直接抛给详情页，走下方正常请求兜底
    }
  }
  return http.request({ url: `/interviews/${id}` })
}

// 删除面试记录
export const deleteInterview = (id) => http.request({ url: `/interviews/${id}`, method: 'DELETE' })

// 获取评分报告
// 报告由 AI 异步生成（30-60s），首次请求可能恰好在生成中，默认 15s 必超时
export const getInterviewReport = (id) => http.request({ url: `/interviews/${id}/report`, timeout: 60000 })

// 单题快速练习：提交回答获取点评
export const quickAnswer = (data) => http.request({ url: '/practice/quick-answer', method: 'POST', data })

// 单题快速练习：随机取一道题
export const getPracticeQuestion = (params) => http.request({ url: '/practice/question', data: params })
