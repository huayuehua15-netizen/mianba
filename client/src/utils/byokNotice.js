/**
 * BYOK（用户自己的模型）调用失败的统一提示（2026-12-28）
 * ============================================================================
 * 服务端约定：用户自己的模型调用失败时返回业务码 BYOK_FAILED + 一句可行动的中文
 * （见 server/src/utils/llmErrors.js），**不再静默使用兜底题 / 占位分**。
 * 这里统一用 modal 展示 —— toast 放不下整句，而且必须给出「去模型接入」的出口。
 */
export const isByokFailure = (e) => !!(e && e.code === 'BYOK_FAILED')

export const showByokFailureModal = (e, title = '你的模型调用失败') => {
  const content = (e && e.message) || '你接入的模型调用失败，请到「设置 → 模型接入」检查后重试'
  uni.showModal({
    title,
    content,
    confirmText: '去模型接入',
    cancelText: '暂不',
    success: (r) => {
      if (r.confirm) uni.navigateTo({ url: '/pages/llm-settings/index' })
    }
  })
}
