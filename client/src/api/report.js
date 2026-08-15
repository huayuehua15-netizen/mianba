import http from './request'

// 获取评分报告
export const getReport = (interviewId) => http.request({ url: `/interviews/${interviewId}/report` })
