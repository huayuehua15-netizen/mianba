/**
 * 面试会话本地缓存管理
 */
const INTERVIEW_PROGRESS_KEY = 'interview_progress'

export const saveInterviewProgress = (data) => {
  uni.setStorageSync(INTERVIEW_PROGRESS_KEY, JSON.stringify(data))
}

export const getInterviewProgress = () => {
  const data = uni.getStorageSync(INTERVIEW_PROGRESS_KEY)
  if (!data) return null
  // 兼容两种存储形态：早期直接存对象、统一工具会 stringify 后再存
  return typeof data === 'string' ? JSON.parse(data) : data
}

export const clearInterviewProgress = () => {
  uni.removeStorageSync(INTERVIEW_PROGRESS_KEY)
}

export const hasInterviewProgress = () => {
  return !!uni.getStorageSync(INTERVIEW_PROGRESS_KEY)
}
