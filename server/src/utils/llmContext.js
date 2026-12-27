/**
 * 按请求的大模型上下文（BYOK）
 * ============================================================================
 * 用户在「设置 → 模型接入」填的 key 存在**小程序本地**，每次请求通过
 * x-llm-config 头透传。服务端用 middleware/byok.js 解析校验后，
 * 把规范化配置放进 AsyncLocalStorage —— 调用链任何深度的 aiService.callChat
 * 都能读到当前请求的模型配置，无需改任何 service 函数签名。
 *
 * 为什么用 AsyncLocalStorage 而不是把 config 一路穿参：
 *   AI 调用方有 4 个 service / 3 个 controller（interviewService / scoreService /
 *   practiceController / aiSkillController），穿参要动十几个函数签名与调用点；
 *   且报告生成是异步任务链，参数透传极易漏。Node 20 的 ALS 正是为此而生，
 *   上下文随 await 链自动延续，等价于「请求作用域」。
 *
 * 语义：getStore() 为空 = 该请求未带 BYOK = 走服务端内置模型（消耗作者额度，
 * 受免费场次闸门限制）。
 */
const { AsyncLocalStorage } = require('async_hooks')

const storage = new AsyncLocalStorage()

/** 在指定模型配置的作用域内执行 fn（中间件与 /llm/test 控制器使用） */
const runWithLlmConfig = (config, fn) => storage.run(config, fn)

/** 读当前请求的模型配置；无则返回 null（= 内置模型通道） */
const getLlmConfig = () => storage.getStore() || null

module.exports = { runWithLlmConfig, getLlmConfig }
