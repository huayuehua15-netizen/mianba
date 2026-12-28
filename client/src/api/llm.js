import http from './request'

/* ===== 模型接入（BYOK，2026-12 开源版） =====
 * 用户自己的模型配置存小程序本地，请求头 x-llm-config 透传；
 * 这里唯一的后端接口是「连接测试」—— 保存前用 1 次 token 验证 key 可用。
 * 测试时配置走请求体（保存前还没有本地配置，不能靠请求头），
 * 服务端校验与中间件同一套规则（utils/llmPresets.validateLlmConfig）。
 * silent：测试结果由页面自己弹（成功/失败文案不同），request 层别再 toast。 */
export const testLlmConfig = (data) => http.request({ url: '/llm/test', method: 'POST', data, silent: true, noByok: true })
