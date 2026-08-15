import http from './request'

// 创建面试
export const createInterview = (data) => http.request({ url: '/interviews', method: 'POST', data })

// 提交回答（流式）
export const submitAnswer = (id, data, onChunk) =>
  http.streamRequest({ url: `/interviews/${id}/answer`, method: 'POST', data, onChunk })

// 结束面试
export const completeInterview = (id) => http.request({ url: `/interviews/${id}/complete`, method: 'POST' })

// 获取面试列表
export const getInterviewList = (params) => http.request({ url: '/interviews', data: params })

// 获取面试详情
export const getInterviewDetail = (id) => http.request({ url: `/interviews/${id}` })

// 删除面试记录
export const deleteInterview = (id) => http.request({ url: `/interviews/${id}`, method: 'DELETE' })

// 获取评分报告
export const getInterviewReport = (id) => http.request({ url: `/interviews/${id}/report` })

// 单题快速练习：提交回答获取点评
export const quickAnswer = (data) => http.request({ url: '/practice/quick-answer', method: 'POST', data })

// 单题快速练习：随机取一道题
export const getPracticeQuestion = (params) => http.request({ url: '/practice/question', data: params })
