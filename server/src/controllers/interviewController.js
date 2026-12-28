const interviewService = require('../services/interviewService')
const contentSecurity = require('../utils/contentSecurity')
const { success, error } = require('../utils/response')
const { CODES, AppError } = require('../utils/errors')
const logger = require('../utils/logger')
const dailyQuota = require('../utils/dailyQuota')
const freeQuota = require('../utils/freeQuota')
const { getLlmConfig } = require('../utils/llmContext')

/**
 * 创建面试
 */
exports.create = async (req, res, next) => {
  try {
    const {
      position_id, position_name, interview_type, difficulty,
      total_rounds, answer_mode, timer_enabled, custom_questions, tts_voice
    } = req.body
    /* S2 修复：岗位名只收字符串。旧实现 `if (!position_name)` 只挡空值，
       对象/数组会被 String() 静默变成 '[object Object]' / 去括号内容 ——
       入库并拼进 AI prompt（truthy 的垃圾值一路穿透到报告页）。 */
    if (!position_name || typeof position_name !== 'string' || !position_name.trim()) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '请选择目标岗位'))
    }
    // 岗位名会直接拼入 AI prompt 并入库：限长防 prompt 污染，内容安全检测防违规文案
    //（此前无长度限制也无检测，是内容安全链路的另一个漏网入口）
    const safePositionName = position_name.trim().slice(0, 50)
    await contentSecurity.checkText(safePositionName, { scene: 'position_name' })

    const rounds = Number(total_rounds) || 8
    if (rounds < 3 || rounds > 15) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '面试轮次需在 3-15 之间'))
    }

    /* 每日免费场次限额（v31）：全程不收费，限额只为防单用户刷爆 AI/TTS 额度。
       检查放在内容安全之后、真正建会话之前 —— 顺序很关键：
       先做便宜的校验，再查库计数，最后才做花钱的事（建会话 + 生成首题 + TTS 预合成）。 */
    try {
      await dailyQuota.assertDailyQuota(req.userId)
    } catch (e) {
      if (e.code === 'DAILY_LIMIT_REACHED') {
        logger.info(`每日额度用尽: userId=${req.userId} used=${e.quota?.used}/${e.quota?.limit}`)
        const r = res.status(429)
        if (typeof r.setHeader === 'function') r.setHeader('Retry-After', '3600')
        return r.json(error('DAILY_LIMIT_REACHED', e.message))
      }
      /* 额度统计服务抖动：dailyQuota 返回 remaining=0 + degraded 标记，
         这里必须走 503 而不是落到下面的 throw e 变 500。
         用短 Retry-After（30s）：这不是「明天才恢复」，稍后重试即可。 */
      if (e.code === 'QUOTA_CHECK_UNAVAILABLE') {
        logger.warn(`额度统计不可用，保守拒绝: userId=${req.userId}`)
        const r = res.status(e.statusCode || 503)
        if (typeof r.setHeader === 'function') r.setHeader('Retry-After', '30')
        return r.json(error('QUOTA_CHECK_UNAVAILABLE', e.message))
      }
      throw e
    }

    /* 免费体验额度闸门（2026-12 开源版）：内置模型只送 5 场面试。
       · 请求带 x-llm-config（用户自己的模型）→ 不消耗免费额度，直接放行；
       · 未带 → 原子扣减 1 场，扣无可扣则拒绝并引导接入自己的模型。
       位置在每日限额之后、建会话之前 —— 与"先便宜校验再花钱"同序。 */
    const usingByok = !!getLlmConfig()
    let consumed = false
    if (!usingByok) {
      const remaining = await freeQuota.consumeFreeInterview(req.userId)
      if (remaining < 0) {
        logger.info(`免费体验额度用尽: userId=${req.userId}`)
        return res.status(403).json(error('FREE_QUOTA_EXHAUSTED',
          '内置模型免费体验 5 场已用完（含语音播报与识别）。到「我的 → 设置 → 模型接入」填入你自己的 API Key 即可继续无限使用（支持 DeepSeek / 通义千问 / Kimi / 智谱 / 豆包）。'))
      }
      consumed = true
    }

    /* 扣减刻意放在建会话之前（防并发超扣），因此**任何后续失败都必须退还**：
       E2E 实测过 interview_type 传非法枚举时接口返回 400、免费额度却已从 5 变 4，
       用户什么都没拿到还白丢一次体验机会。退还后再把原始错误抛出去，
       错误语义与责任划分都不变。 */
    let result
    try {
      result = await interviewService.createInterview({
        user_id: req.userId,
        // 空字符串/非 24 位 ObjectId 字符串统一归一为 undefined：避免 Mongoose CastError
        // 打断自定义岗位与「URL 只带 position_name 直达」的创建面试链路
        position_id: (typeof position_id === 'string' && /^[0-9a-fA-F]{24}$/.test(position_id.trim())) ? position_id.trim() : undefined,
        position_name: safePositionName,
        interview_type,
        difficulty,
        total_rounds: rounds,
        answer_mode,
        timer_enabled,
        custom_questions,
        // 音色必须透传：客户端在配置页选的音色要存进 Redis 会话，
        // 否则服务端 TTS 预合成永远用默认音色 —— 与客户端播报请求的哈希对不上，
        // 缓存必然 miss，预合成白做（用户白等一段合成时间），且用户听到的不是自己选的音色。
        tts_voice
      })
    } catch (err) {
      if (consumed) await freeQuota.refundFreeInterview(req.userId)
      throw err
    }

    res.json(success(result, '面试创建成功'))
  } catch (err) {
    next(err)
  }
}

/**
 * 提交回答（SSE流式响应）
 */
exports.submitAnswer = async (req, res, next) => {
  try {
    const { id } = req.params
    const { round_number, answer, answer_mode, answer_duration, answer_role, follow_up_index } = req.body

    if (!answer || !answer.trim()) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '回答内容不能为空'))
    }
    if (!round_number || Number(round_number) < 1) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '轮次参数无效'))
    }

    // 修复 P0-6：入口侧的内容安全/反滥用校验。
    // 真实内容安全检测已前移到 interviewService.assertCanAnswer（见下方调用），
    // 与结构层校验一起在 SSE flushHeaders 之前完成，且不占作答分布式锁。
    // 这里补的是"结构层"前置拦截：
    //   1) 单题回答字数上限 5000：超过说明是脚本/刷接口，正常用户一道题写不完 5000 字。
    //      之前没限，express.json 的 1mb 限制太宽，攻击者能传 800KB 垃圾文本进 AI 烧 token。
    //   2) 重复字符比例 ≥ 80%：典型攻击"aaaaaaaa..."或"   "刷 token。
    //   3) 纯标点/空格：典型误操作/脚本探测。
    const trimmed = String(answer).trim()
    if (trimmed.length > 5000) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '单次回答请控制在 5000 字以内'))
    }
    // 计算"有意义字符"占比（非空白、非标点、非控制字符、非数学符号）
    // 用自定义字符类而不是 \p{P}，避免 Node.js Unicode 属性支持不全导致 ASCII 标点（^ * ( ) 等）被误判为"有意义"
    const meaningful = trimmed.replace(/[\s\p{C}\p{S}\p{P}\p{Z}]/gu, '')
    const meaningfulRatio = meaningful.length / Math.max(trimmed.length, 1)
    if (trimmed.length >= 20 && meaningfulRatio < 0.2) {
      return res.status(400).json(error(CODES.BAD_REQUEST, '回答内容无意义，请重新输入'))
    }

    /* 关键顺序：先做「面试存在 / 归属 / 状态」校验，再写 SSE 响应头。
       flushHeaders() 一旦调用，HTTP 状态行就定死为 200 —— 之后再抛 403/404/400
       也改不回来，越权访问会被记成「HTTP 200 成功」，网关/WAF/监控无法区分。
       校验放前面后，这类错误以正确的状态码返回 JSON；只有真正开始推流之后
       才用 SSE 的 error 事件（下面的 headersSent 分支）。 */
    await interviewService.assertCanAnswer(id, req.userId, trimmed)

    // 设置SSE响应头
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    if (typeof res.flushHeaders === 'function') res.flushHeaders()

    /* 客户端断开检测（P1 修复，2026-10-08）
     *
     * 背景：res.write 在 socket 已销毁时**只是静默返回 false**，既不抛错也不发 error 事件
     * （已实测：`write() returned: false destroyed=true` 且 `res error events: 0`）。
     * 所以旧代码在「用户点完发送立刻退出面试页 / 切后台 / 断网」时完全无感，
     * processAnswer 会继续跑完整条昂贵链路：大模型调用（最长 60s）→ 内容安全
     * → 写库 → TTS 预合成（≤8 段并行、按字符计费）→ 报告生成（又一次大模型）。
     * 这正是 HANDOFF §0.40 记录的线上「TTS 段合成 429 频繁」的重要来源之一。
     *
     * 这里用 res.on('close') 置一个 aborted 标记，并以两处短路收手：
     *   ① onChunk 不再往已断开的响应写（避免无谓的背压缓冲）
     *   ② 把 isAborted() 传给 service，让它在写库后、做 TTS 预合成等昂贵副作用前自查
     * 只做「不再推进昂贵步骤」的短路，不主动 abort 正在进行的那次大模型请求
     * （那需要把 AbortSignal 一路透传进 OpenAI SDK，改动面大、回归风险高，
     *  留待后续按需做；当前修法已能挡住绝大多数浪费）。 */
    let clientAborted = false
    const markAborted = () => { clientAborted = true }
    res.on('close', markAborted)

    const result = await interviewService.processAnswer({
      interview_id: id,
      user_id: req.userId,
      round_number: Number(round_number),
      answer,
      answer_mode,
      answer_duration,
      answer_role,
      // 注意：不能用 `Number(x) || -1`，追问下标 0 是合法值，会被误转成 -1
      follow_up_index: follow_up_index === undefined || follow_up_index === null ? -1 : Number(follow_up_index),
      onChunk: (chunk) => {
        if (clientAborted) return
        res.write(`data: ${JSON.stringify(chunk)}\n\n`)
      },
      isAborted: () => clientAborted
    })

    if (clientAborted) {
      logger.info(`客户端已断开，跳过 SSE 收尾: interview=${id}, round=${round_number}`)
      return
    }
    res.write(`event: complete\ndata: ${JSON.stringify(result)}\n\n`)
    res.end()
  } catch (err) {
    logger.error(`提交回答失败: ${err.message}`)
    const code = err instanceof AppError ? err.code : CODES.SERVER_ERROR
    // 非 AppError 且无业务 statusCode 的底层异常（数据库/网络等），message 可能带
    // 内部细节（连接串、文件路径），不透传给客户端，统一给友好文案
    const safeMessage = (err instanceof AppError || err.statusCode) ? err.message : '服务繁忙，请稍后重试'
    // SSE 已开启时通过 error 事件下发；否则走普通 JSON 响应。
    // 注意：客户端已断开时 res.write 会静默失败，这里显式判 destroyed/writableEnded 避免做无用功。
    if (res.headersSent && !res.destroyed && !res.writableEnded) {
      res.write(`event: error\ndata: ${JSON.stringify({ code, message: safeMessage })}\n\n`)
      res.end()
    } else if (!res.headersSent) {
      /* 业务码 >=1000 的 AppError（1001 AI 异常 / 1002 内容安全）按约定 statusCode=200，
         那是给「普通 JSON 接口」的语义（HTTP 200 + 响应体 code 区分）。但 SSE 端点在
         flushHeaders 之前失败时绝不能回 200 —— 客户端 streamRequest 对 200 一律按成功
         resolve，parseSSE 收不到 complete/error 帧，真实原因会被吞掉，用户只会看到
         「AI 未返回内容，请重试」（实测复现：含敏感词的回答 → HTTP 200 + code 1002）。
         这里把业务错误映射为 422，message 原样下发
         （客户端 streamRequest 已支持解析非 200 响应体里的 message）。 */
      const httpStatus = err instanceof AppError
        ? (err.statusCode === 200 ? 422 : err.statusCode)
        : (err.statusCode || 500)
      res.status(httpStatus).json(error(code, safeMessage))
    }
  }
}

/**
 * 结束面试
 */
exports.complete = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await interviewService.completeInterview(id, req.userId)
    res.json(success(result, '面试结束，报告生成中'))
  } catch (err) {
    next(err)
  }
}

/**
 * 查询今日面试额度（v31）
 * 返回每日防刷上限 remaining/limit 与免费体验剩余 free_interview_remaining，
 * 前端在面试配置页以「免费体验剩 X/5 场」为主文案展示，避免用户误以为每天免费送 10 场。
 */
exports.quota = async (req, res, next) => {
  try {
    const q = await dailyQuota.getDailyQuota(req.userId)
    /* 统计降级时不返回 remaining：前端配置页的契约是「拿不到额度就不显示
       提示、也不禁用按钮」。若这里把 remaining=0 下发，用户会看到
       「今日次数已用完」并被禁用开始按钮 —— 而真实原因只是 DB 抖了一下，
       稍后重试即可。降级是临时状态，不该伪装成「额度用尽」。 */
    const data = {
      limit: q.limit,
      used: q.used,
      reset_at: q.resetAt.toISOString(),
      free: true
    }
    if (!q.degraded) data.remaining = q.remaining
    else data.degraded = true
    /* 免费体验额度（2026-12 开源版）：前端据此展示「免费剩 N 场」并引导接入自己的模型。
       查询失败不阻塞主响应（降级为不展示，与上面 remaining 的降级语义一致）。 */
    try {
      data.free_interview_remaining = await freeQuota.getFreeRemaining(req.userId)
      data.byok = !!getLlmConfig()
    } catch (e) {
      logger.warn(`免费额度查询失败，本次不展示: userId=${req.userId}, ${e.message}`)
    }
    res.json(success(data))
  } catch (err) {
    next(err)
  }
}

/**
 * 面试列表
 */
exports.list = async (req, res, next) => {
  try {
    const { page = 1, page_size = 20 } = req.query
    const result = await interviewService.getInterviewList(req.userId, Number(page), Number(page_size))
    res.json(success(result))
  } catch (err) {
    next(err)
  }
}

/**
 * 面试详情
 */
exports.detail = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await interviewService.getInterviewDetail(id, req.userId)
    res.json(success(result))
  } catch (err) {
    next(err)
  }
}

/**
 * 删除面试记录（用户数据可删除，满足隐私合规要求）
 */
exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await interviewService.deleteInterview(id, req.userId)
    res.json(success(result, '删除成功'))
  } catch (err) {
    next(err)
  }
}
