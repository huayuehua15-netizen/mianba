/**
 * 面试会话本地缓存管理
 */
const INTERVIEW_PROGRESS_KEY = 'interview_progress'

export const saveInterviewProgress = (data) => {
  uni.setStorageSync(INTERVIEW_PROGRESS_KEY, JSON.stringify(data))
}

export const getInterviewProgress = () => {
  const data = uni.getStorageSync(INTERVIEW_PROGRESS_KEY)
  return data ? JSON.parse(data) : null
}

export const clearInterviewProgress = () => {
  uni.removeStorageSync(INTERVIEW_PROGRESS_KEY)
}

export const hasInterviewProgress = () => {
  return !!uni.getStorageSync(INTERVIEW_PROGRESS_KEY)
}
