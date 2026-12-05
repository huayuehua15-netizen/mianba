import http from './request'

// 获取评分报告
// 报告由 AI 异步生成（30-60s），首次请求可能恰好在生成中，
// 默认 15s 超时不够，统一放宽到 60s
export const getReport = (interviewId) =>
  http.request({ url: `/interviews/${interviewId}/report`, timeout: 60000 })

/* 举报 AI 生成内容
 *
 * Google Play「AI 生成内容」政策要求应用内可举报冒犯性内容，
 * 入口挂在面试页每题/每条点评旁（components/ai-flag-sheet）。
 * payload: { target_type, reason, round_number, sub_round, detail, excerpt }
 *   target_type: 'question' | 'feedback' | 'ending' | 'report'
 *   reason: 'offensive' | 'harmful' | 'inaccurate' | 'privacy' | 'other'
 * silent: true —— 失败时不由 request 层统一弹 toast，由举报弹层自己给出
 *   「提交失败，请稍后重试」并保留用户已填内容，避免输入白丢。
 */
export const flagContent = (interviewId, payload) =>
  http.request({
    url: `/interviews/${interviewId}/flag`,
    method: 'POST',
    data: payload,
    silent: true
  })
