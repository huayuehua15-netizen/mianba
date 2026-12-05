const ContentFlag = require('../models/ContentFlag')
const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const { BadRequestError, ForbiddenError, NotFoundError } = require('../utils/errors')
const { success } = require('../utils/response')
const logger = require('../utils/logger')

/* ===== AI 生成内容举报 =====
 *
 * Google Play「AI 生成内容」政策要求：应用必须提供应用内举报/标记机制，
 * 让用户无需退出应用即可举报冒犯性内容。本接口是该机制的服务端落点。
 *
 * 设计取舍：
 *   · 优先用「服务端按 round_number / sub_round 从库里取原文」写进 excerpt，
 *     而不是完全信任前端传来的文本 —— 前端传什么就存什么，等于把举报库
 *     变成用户可以随便写字的公告板；万一被拿来存违规内容，反而是新的风险面。
 *   · 但结束语（ending）与报告点评并不落在 InterviewRound 上
 *     （ending 只进 session 与前端 store），这类只能取前端 excerpt，
 *     所以保留「服务端取不到时回落前端传值」的分支，并对长度做硬截断。
 *   · 被举报内容可能已被用户删除，取不到时 excerpt 留空即可 ——
 *     举报本身仍然有效，运营可凭 interview_id + round_number 追溯。
 */

const MAX_DETAIL_CHARS = 500
const MAX_EXCERPT_CHARS = 4000

/** 从库中取被举报内容的原文快照 */
const pickExcerptFromDb = async (interviewId, roundNumber, subRound, targetType) => {
  // 报告类举报覆盖整份材料，正文用题目列表拼，不在 round 上
  if (targetType === 'report') {
    const rounds = await InterviewRound.find({ interview_id: interviewId })
      .sort({ round_number: 1 })
      .limit(20)
      .lean()
    return rounds
      .map((r) => `Q${r.round_number}: ${r.question || ''}`)
      .join('\n')
      .slice(0, MAX_EXCERPT_CHARS)
  }

  const round = await InterviewRound.findOne({
    interview_id: interviewId,
    round_number: roundNumber
  }).lean()
  if (!round) return ''

  // 追问：sub_round >= 0 取 follow_ups[sub_round]
  if (subRound >= 0) {
    const fu = Array.isArray(round.follow_ups) ? round.follow_ups[subRound] : null
    if (!fu) return ''
    return String(fu.question || '').slice(0, MAX_EXCERPT_CHARS)
  }

  if (targetType === 'question') {
    return String(round.question || '').slice(0, MAX_EXCERPT_CHARS)
  }
  if (targetType === 'feedback') {
    // 点评正文在 round.ai_feedback / round_comment，优先取后者（用户看到的那句）
    return String(round.round_comment || round.ai_feedback || '').slice(0, MAX_EXCERPT_CHARS)
  }
  return ''
}

/**
 * 提交举报
 * POST /interviews/:id/flag
 * body: { target_type, reason, round_number?, sub_round?, detail?, excerpt? }
 */
exports.createFlag = async (req, res, next) => {
  try {
    const { id: interviewId } = req.params
    const userId = req.userId
    const {
      target_type: targetType,
      reason,
      round_number: roundNumberRaw,
      sub_round: subRoundRaw,
      detail,
      excerpt
    } = req.body || {}

    if (!ContentFlag.TARGET_TYPES.includes(targetType)) {
      throw new BadRequestError('举报对象类型无效')
    }
    if (!ContentFlag.REASONS.includes(reason)) {
      throw new BadRequestError('举报理由无效')
    }

    // 归属校验：只能举报自己的面试（与 interviewService.getInterviewDetail 同一模式）
    const interview = await Interview.findById(interviewId).select('user_id').lean()
    if (!interview) throw new NotFoundError('面试不存在')
    if (interview.user_id.toString() !== userId.toString()) throw new ForbiddenError('无权访问')

    const roundNumber = Number.isFinite(Number(roundNumberRaw)) ? Number(roundNumberRaw) : 0
    const subRound = Number.isFinite(Number(subRoundRaw)) ? Number(subRoundRaw) : -1

    // 优先服务端取原文；取不到再用前端传的（并截断）
    let snapshot = ''
    try {
      snapshot = await pickExcerptFromDb(interviewId, roundNumber, subRound, targetType)
    } catch (e) {
      logger.warn(`举报取原文失败，回落前端传值: interview=${interviewId}, ${e.message}`)
    }
    if (!snapshot && excerpt) {
      snapshot = String(excerpt).slice(0, MAX_EXCERPT_CHARS)
    }

    const doc = {
      user_id: userId,
      interview_id: interviewId,
      round_number: roundNumber,
      sub_round: subRound,
      target_type: targetType,
      reason,
      detail: typeof detail === 'string' ? detail.slice(0, MAX_DETAIL_CHARS) : '',
      excerpt: snapshot
    }

    /* 幂等：同一用户对同一条内容重复举报只落一条。
       用 upsert 而不是「先查再插」，避免并发下两个请求同时通过查询导致 E11000。 */
    await ContentFlag.updateOne(
      {
        user_id: userId,
        interview_id: interviewId,
        round_number: roundNumber,
        sub_round: subRound,
        target_type: targetType
      },
      { $setOnInsert: doc },
      { upsert: true }
    )

    // 无论新建还是重复提交，对用户都是「已收到」。不告诉用户"你举报过了"——
    // 那会让重复点击变成一种错误提示，而重复举报本身不是错误。
    res.json(success({ received: true }))
  } catch (err) {
    next(err)
  }
}
