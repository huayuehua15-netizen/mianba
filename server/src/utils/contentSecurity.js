/**
 * 内容安全检测（开发文档 §7.7）
 *
 * 检测链路：
 *   1) 本地敏感词快速过滤（兜底，无需网络）
 *   2) 微信 security.msgSecCheck 云端检测（需 WX_APPID / WX_SECRET）
 *
 * 设计原则：
 *   - 检测服务不可用时「降级放行」，不阻塞主流程（面试体验优先）
 *   - 明确命中违规时抛出 ContentRiskError（code=1002）
 */
const config = require('../config')
const logger = require('./logger')
const { getRedis } = require('../config/redis')
const { ContentRiskError, BadRequestError } = require('./errors')

const ACCESS_TOKEN_KEY = 'wx:access_token'
const MSG_SEC_CHECK_URL = 'https://api.weixin.qq.com/wxa/msg_sec_check?access_token='
const IMG_SEC_CHECK_URL = 'https://api.weixin.qq.com/wxa/img_sec_check?access_token='
const TOKEN_URL = 'https://api.weixin.qq.com/cgi-bin/token'

// 内存级 token 缓存（Redis 不可用时的兜底）
let memoryToken = { value: '', expireAt: 0 }

/* 带超时的 fetch。
 * 为什么必须自己加：Node 的 fetch（undici）默认 headersTimeout 是 300 秒 ——
 * 上游「连得上但不回数据」时（微信接口抖动、网络半开），await fetch() 会一直挂着。
 * 而 checkText 被串在面试关键路径上（创建面试 / 每轮提交回答 / TTS / 快速练习），
 * 一挂就是几分钟：用户看到「面试官思考中」转不停，SSE 也一直不结束。
 * 这与本文件头声明的「检测服务不可用时降级放行，不阻塞主流程」直接矛盾，
 * 实测用「只接受连接不响应」的服务复现（3 秒内不返回）。
 * 超时后按网络异常处理 → 走 catch 里的降级放行，主流程照常继续。 */
const FETCH_TIMEOUT_MS = 3000
/* 单次检测的文本上限。业务侧真实入库/合成的文本都远小于它
   （回答 ≤5000 字、TTS ≤600 字、自定义题目 ≤500 字、岗位名 ≤50 字），
   因此截断不会漏检「实际会被使用的内容」，但能挡住「超长文本放大上游调用」。 */
const MAX_CHECK_CHARS = 5000
const fetchWithTimeout = async (url, options = {}) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 本地敏感词表（最小可用集，可按运营需要扩充）
 * 说明：仅做粗筛，真正的合规判定依赖微信云端接口
 */
const LOCAL_BLOCKLIST = [
  '赌博', '博彩', '色情', '毒品', '枪支', '办证', '代考', '刷单',
  '恐怖袭击', '暴恐', '传销'
]

/**
 * 获取微信 access_token（带缓存）
 */
const getAccessToken = async () => {
  const { appid, secret } = config.wx
  if (!appid || !secret) return null

  // 1. Redis 缓存
  const redis = getRedis()
  if (redis) {
    try {
      const cached = await redis.get(ACCESS_TOKEN_KEY)
      if (cached) return cached
    } catch (e) {
      logger.warn(`读取 access_token 缓存失败: ${e.message}`)
    }
  }

  // 2. 内存缓存
  if (memoryToken.value && Date.now() < memoryToken.expireAt) {
    return memoryToken.value
  }

  // 3. 远程获取
  const url = `${TOKEN_URL}?grant_type=client_credential&appid=${appid}&secret=${secret}`
  const resp = await fetchWithTimeout(url)
  const data = await resp.json()

  if (!data.access_token) {
    logger.warn(`获取微信 access_token 失败: ${JSON.stringify(data)}`)
    return null
  }

  // 官方有效期 7200s，提前 300s 过期
  const ttl = Math.max(60, (data.expires_in || 7200) - 300)
  memoryToken = { value: data.access_token, expireAt: Date.now() + ttl * 1000 }
  if (redis) {
    try {
      await redis.setex(ACCESS_TOKEN_KEY, ttl, data.access_token)
    } catch (e) {
      logger.warn(`写入 access_token 缓存失败: ${e.message}`)
    }
  }
  return data.access_token
}

/**
 * 本地敏感词检测
 * @returns {{ risky: boolean, word?: string }}
 */
const localCheck = (text) => {
  if (!text) return { risky: false }
  const lower = String(text)
  for (const word of LOCAL_BLOCKLIST) {
    if (lower.includes(word)) return { risky: true, word }
  }
  return { risky: false }
}

/**
 * 文本内容安全检测
 * @param {string} text 待检测文本
 * @param {Object} options
 * @param {string} options.scene 场景标识，仅用于日志（如 'user_answer' / 'ai_output' / 'custom_question'）
 * @param {boolean} options.throwOnRisk 命中违规时是否抛错，默认 true
 * @returns {Promise<{ pass: boolean, reason?: string, degraded?: boolean }>}
 */
const checkText = async (text, options = {}) => {
  const { scene = 'unknown', throwOnRisk = true } = options
  /* ===== P0 修复（2026-10-10）：非字符串入参必须**拒绝**，不能静默放行 =====
     历史（P1 修复，2026-10-08）为修「数字/对象走到 .trim 上抛 TypeError -> 500」，
     改成 `typeof text === 'string' ? text.trim() : ''` —— 修好了 500，
     却开了一个**绕过口子**：
       调用方 userController.js:391 检测 `nickname`，392 却存 `String(nickname)`。
       传数组 `['赌博平台推荐']` 时：
         · checkText 见非字符串 -> content = '' -> `return { pass: true }`（放行）
         · String(['赌博平台推荐']) = '赌博平台推荐' -> **真实违规文本入库并对外展示**
       实测（本次审计）：localCheck 对该数组判定 risky=true（命中"赌博"），
       但 checkText 返回 pass:true。

     正确做法：非字符串不是「空」，而是**类型错误**。显式抛 400，
     让调用方在写库前失败，而不是把「检测不到」当成「检测通过」。
     不影响正常路径 —— 客户端 JSON 里 nickname/bio 本就是字符串。 */
  if (text !== undefined && text !== null && typeof text !== 'string') {
    logger.warn(`内容安全收到非字符串入参[${scene}]: typeof=${typeof text}`)
    throw new BadRequestError('文本内容格式不正确')
  }
  const content = typeof text === 'string' ? text.trim() : ''
  if (!content) return { pass: true }

  // 1) 本地粗筛
  const local = localCheck(content)
  if (local.risky) {
    logger.warn(`内容安全本地命中[${scene}]: ${local.word}`)
    if (throwOnRisk) throw new ContentRiskError('内容包含违规信息，请修改后重试')
    return { pass: false, reason: `本地敏感词命中: ${local.word}` }
  }

  // 2) 云端检测（未开启或未配置时降级放行）
  if (!config.wx.msgSecCheckEnabled) return { pass: true, degraded: true }
  if (!config.wx.appid || !config.wx.secret) {
    logger.debug(`内容安全未配置 appid/secret，跳过云端检测[${scene}]`)
    return { pass: true, degraded: true }
  }

  try {
    const token = await getAccessToken()
    if (!token) return { pass: true, degraded: true }

    /* msg_sec_check 单次限制 500 字符，超长分片检测。
       上限保护（P0 修复，2026-10-08）：旧实现分片数 = ceil(len/500) **无任何上限**，
       而调用方普遍是「先检测、后截断」（如 routes/tts.js 先 checkText 全文，
       ttsService.startJob 里才 slice(0,600)），加上 app.js 的 body 上限 3MB，
       单个认证请求最多可放大出 ~2000 次串行上游调用（每次最长 3s）。
       ttsLimiter 是 20 次/分钟 → 一个用户一分钟能放大出数万次上游调用，
       足以打爆微信 access_token 配额并把 event loop 拖满。
       现在：只检测前 MAX_CHECK_CHARS 字符，并对分片数封顶。
       业务侧真正入库/合成的文本本就远小于此（回答限 5000 字、TTS 截 600 字、
       题目限 500 字），因此不会漏检实际会被使用的内容。 */
    const checked = content.slice(0, MAX_CHECK_CHARS)
    if (content.length > MAX_CHECK_CHARS) {
      logger.warn(`内容安全检测文本超长，已截断检测[${scene}]: ${content.length} → ${MAX_CHECK_CHARS}`)
    }
    const chunks = []
    for (let i = 0; i < checked.length; i += 500) {
      chunks.push(checked.slice(i, i + 500))
    }

    for (const chunk of chunks) {
      const resp = await fetchWithTimeout(MSG_SEC_CHECK_URL + token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: chunk })
      })
      const data = await resp.json()

      // errcode 87014 = 内容含有违法违规内容
      if (data.errcode === 87014) {
        logger.warn(`内容安全云端命中[${scene}]`)
        if (throwOnRisk) throw new ContentRiskError('内容包含违规信息，请修改后重试')
        return { pass: false, reason: '微信内容安全检测未通过' }
      }
      if (data.errcode !== 0) {
        logger.warn(`内容安全接口异常[${scene}]: ${JSON.stringify(data)}`)
        return { pass: true, degraded: true }
      }
    }

    return { pass: true }
  } catch (err) {
    if (err instanceof ContentRiskError) throw err
    // 网络/接口异常 → 降级放行，仅记录日志
    logger.warn(`内容安全检测异常，降级放行[${scene}]: ${err.message}`)
    return { pass: true, degraded: true }
  }
}

/**
 * AI 输出安全检测：不抛错，仅返回是否安全，由调用方决定替换文案
 */
const checkAIOutput = async (text) => {
  const result = await checkText(text, { scene: 'ai_output', throwOnRisk: false })
  return result.pass
}

/**
 * 批量检测多个文本，返回每一条是否安全（顺序与入参一致）。
 *
 * 为什么需要它（v31，2026-10-11）：
 *   报告生成要检测约 20 条 AI 文案（五维点评 + 优势/不足/建议/推荐，每条多个）。
 *   若逐条调用 checkAIOutput，**正常路径**也会串行发起最多 20 次微信云端往返 ——
 *   而报告生成整体就在 60s 超时边缘（前端 completeInterview timeout=60000），
 *   再叠 20 次串行网络调用是把"上线后偶发超时"直接焊死在代码里。
 *
 * 做法：**先合并成一次检测**（几条文案拼起来送检，总长仍受 MAX_CHECK_CHARS 约束）。
 *   · 合并通过  → 全部安全，只花 1 次网络往返（这是绝大多数情况）
 *   · 合并不通过 → 才逐条定位，只为"确实有问题"的那一次付出额外往返
 *   这样既保住了覆盖，又把正常路径的成本压到 1 次调用。
 *
 * 注意：合并检测**只用于 AI 输出**这种"允许整批替换"的场景；
 * 用户输入的检测仍必须逐条（需要精确报错定位，且不能互相污染）。
 *
 * @param {string[]} texts
 * @returns {Promise<boolean[]>} 与入参等长，true = 安全
 */
const checkAIOutputBatch = async (texts) => {
  const list = Array.isArray(texts) ? texts : []
  const result = list.map(() => true)
  const idx = []
  const parts = []
  list.forEach((t, i) => {
    if (typeof t === 'string' && t.trim()) {
      idx.push(i)
      parts.push(t)
    }
  })
  if (idx.length === 0) return result

  // 快速路径：合并一次送检
  const joined = parts.join('\n')
  const allSafe = await checkAIOutput(joined)
  if (allSafe) return result

  // 慢路径：命中风险，逐条定位到底哪几条有问题
  for (let k = 0; k < idx.length; k++) {
    result[idx[k]] = await checkAIOutput(parts[k])
  }
  return result
}

/**
 * 图片内容安全检测（img_sec_check）—— 2026-10-12 审核前自检新增
 *
 * 为什么需要：头像属**用户上传的 UGC 图片**，会入库、会展示给本人与他人。
 * 此前只校验了体积与 magic bytes（"是不是图片"），**没有校验"图片内容是否违规"**。
 * magic bytes 防的是伪装成图片的脚本，防不住违禁图片本身 —— 两者是不同的防线。
 *
 * 接口限制：img_sec_check 仅支持 ≤1MB 的图片，且需要**二进制**表单上传（非 base64）。
 * 因此这里接收 base64 payload（去掉 data URL 前缀后的部分），自行转 Buffer。
 *
 * 降级策略与文本检测一致：未配置密钥 / 网络异常 / 超时 → **放行**
 * （宁可漏检一次，也不能因为检测服务抖动让用户换不了头像）。
 * 但**命中违规时明确拒绝**（返回 pass:false），由调用方决定文案。
 *
 * @param {string} base64Payload 纯 base64（不含 data:image/...;base64, 前缀）
 * @returns {Promise<{pass: boolean, degraded?: boolean, reason?: string}>}
 */
const checkImage = async (base64Payload) => {
  try {
    if (!base64Payload || typeof base64Payload !== 'string') {
      return { pass: false, reason: '图片数据为空' }
    }
    // 云端未开启时直接放行（与文本检测同口径）
    if (!config.wx.msgSecCheckEnabled) return { pass: true, degraded: true }
    if (!config.wx.appid || !config.wx.secret) {
      logger.debug('内容安全未配置 appid/secret，跳过图片检测')
      return { pass: true, degraded: true }
    }

    const buf = Buffer.from(base64Payload, 'base64')
    // img_sec_check 限制 1MB；超限直接放行（体积上限已在控制器里拦过 750KB base64）
    if (!buf.length || buf.length > 1024 * 1024) return { pass: true, degraded: true }

    const token = await getAccessToken()
    if (!token) return { pass: true, degraded: true }

    /* multipart/form-data 手工拼装：微信该接口只接受表单文件上传。
       不引入 form-data 依赖（仅为这一个接口加依赖不划算）。 */
    const boundary = '----mianbaImgSec' + Date.now().toString(36)
    const head = Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="media"; filename="a.png"\r\n` +
      `Content-Type: image/png\r\n\r\n`
    )
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`)
    const body = Buffer.concat([head, buf, tail])

    const res = await fetchWithTimeout(IMG_SEC_CHECK_URL + token, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(body.length)
      },
      body
    })
    const data = await res.json()
    // errcode 0 = 通过；87014 = 内容含违规
    if (data.errcode === 0) return { pass: true }
    if (data.errcode === 87014) {
      logger.warn('图片内容安全命中违规（87014）')
      return { pass: false, reason: '图片包含违规内容' }
    }
    // 其他错误码（如 40001 token 失效、41001 缺参数）按服务异常处理 → 放行
    logger.warn(`图片内容安全检测异常，放行: ${JSON.stringify(data)}`)
    return { pass: true, degraded: true }
  } catch (e) {
    logger.warn(`图片内容安全检测失败，放行: ${e.message}`)
    return { pass: true, degraded: true }
  }
}

module.exports = {
  checkText,
  checkAIOutput,
  checkAIOutputBatch,
  checkImage,
  localCheck,
  getAccessToken
}
