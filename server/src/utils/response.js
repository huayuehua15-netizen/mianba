/**
 * 统一响应格式
 */
const success = (data = null, message = 'success') => ({
  code: 0,
  message,
  data
})

const error = (code = 500, message = 'error', data = null) => ({
  code,
  message,
  data
})

module.exports = { success, error }
