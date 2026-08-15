const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const ScoreReport = require('../models/ScoreReport')
const Position = require('../models/Position')
const aiService = require('./aiService')
const scoreService = require('./scoreService')
const logger = require('../utils/logger')
const contentSecurity = require('../utils/contentSecurity')
const { NotFoundError, ForbiddenError, BadRequestError } = require('../utils/errors')

/**
 * 创建面试会话
 */
exports.createInterview = async (params) => {
  const {
    user_id, position_id, position_name, interview_type, difficulty,
    total_rounds, answer_mode, timer_enabled, custom_questions
  } = params

  // 获取岗位信息（面试官人设）
  let interviewer_persona = ''
  if (position_id) {
    const position = await Position.findById(position_id)
    if (position) interviewer_persona = position.interviewer_persona || ''
  }

  // 自定义题目内容安全检测（文档 §7.7）
  let cleanCustomQuestions = []
  if (Array.isArray(custom_questions) && custom_questions.length > 0) {
    cleanCustomQuestions = custom_questions
      .map(q => (typeof q === 'string' ? q : q?.question || ''))
      .map(q => q.trim())
      .filter(Boolean)
      .slice(0, 20)
    for (const q of cleanCustomQuestions) {
      await contentSecurity.checkText(q, { scene: 'custom_question' })
    }
  }

  // 创建面试记录
  const interview = await Interview.create({
    user_id,
    position_id,
    position_name,
    interview_type,
    difficulty,
    total_rounds,
    answer_mode,
    timer_enabled,
    interviewer_persona,
    status: 'in_progress'
  })

  // 生成第一题
  const firstQuestion = await aiService.generateFirstQuestion({
    position_name,
    interview_type,
    difficulty,
    total_rounds,
    interviewer_persona
  })

  // 保存第一轮
  await InterviewRound.create({
    interview_id: interview._id,
    round_number: 1,
    question: firstQuestion.content,
    question_type: firstQuestion.question_type || '自我介绍'
  })

  // 保存会话到Redis（含自定义题目队列，供后续轮次优先使用）
  await aiService.sessionManager.saveSession(interview._id, {
    interview_id: interview._id,
    user_id,
    current_round: 1,
    rounds: [{ question: firstQuestion.content, question_type: firstQuestion.question_type }],
    custom_questions: cleanCustomQuestions,
    history_summary: ''
  })

  return {
    interview_id: interview._id,
    status: interview.status,
    first_question: firstQuestion.content
  }
}

/**
 * 处理用户回答
 */
exports.processAnswer = async (params) => {
  const { interview_id, user_id, round_number, answer, answer_mode, answer_duration, onChunk } = params

  // 获取面试信息
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问此面试')
  if (interview.status === 'completed') throw new BadRequestError('该面试已结束，无法继续作答')

  // 用户回答内容安全检测（文档 §7.7）
  await contentSecurity.checkText(answer, { scene: 'user_answer' })

  // 获取会话
  let session = await aiService.sessionManager.getSession(interview_id)
  if (!session) {
    // 从数据库恢复会话
    const rounds = await InterviewRound.find({ interview_id }).sort({ round_number: 1 })
    session = {
      interview_id,
      user_id,
      current_round: rounds.length,
      rounds: rounds.map(r => ({
        question: r.question,
        question_type: r.question_type,
        user_answer: r.user_answer,
        follow_up_count: r.follow_up_count || 0
      })),
      custom_questions: [],
      history_summary: ''
    }
  }

  const currentRoundData = session.rounds[round_number - 1]
  if (!currentRoundData) throw new BadRequestError('轮次不存在')

  // 调用AI处理回答
  const aiResult = await aiService.processAnswer({
    interview_id,
    current_round: round_number,
    total_rounds: interview.total_rounds,
    position_name: interview.position_name,
    interview_type: interview.interview_type,
    difficulty: interview.difficulty,
    interviewer_persona: interview.interviewer_persona,
    question: currentRoundData.question,
    question_type: currentRoundData.question_type,
    user_answer: answer,
    answer_duration,
    follow_up_count: currentRoundData.follow_up_count || 0,
    history_summary: session.history_summary
  })

  // AI 输出内容安全检测：命中风险则替换为安全文案（不中断面试）
  const aiOutputSafe = await contentSecurity.checkAIOutput(aiResult.content)
  if (!aiOutputSafe) {
    logger.warn(`AI输出命中内容安全，已替换: interview=${interview_id}, round=${round_number}`)
    aiResult.content = '我们换一个问题：请谈谈你在过去经历中最有成就感的一件事，以及它带来的具体结果。'
    aiResult.feedback_type = round_number >= interview.total_rounds ? 'ending' : 'next_question'
    aiResult.should_follow_up = false
  }

  // 若配置了自定义题目，且本轮进入下一题，则优先使用自定义题目
  if (aiResult.feedback_type === 'next_question' && Array.isArray(session.custom_questions) && session.custom_questions.length > 0) {
    aiResult.content = session.custom_questions.shift()
    aiResult.question_type = '自定义'
  }

  // 更新当前轮次
  await InterviewRound.findOneAndUpdate(
    { interview_id, round_number },
    {
      user_answer: answer,
      answer_duration_seconds: answer_duration,
      ai_feedback: aiResult.content,
      round_score: aiResult.round_score,
      round_comment: aiResult.round_comment
    }
  )
  currentRoundData.user_answer = answer

  // 流式推送结果
  if (onChunk) {
    onChunk({ type: aiResult.feedback_type, content: aiResult.content, round_number })
  }

  // 根据反馈类型处理
  if (aiResult.feedback_type === 'follow_up' && aiResult.should_follow_up) {
    // 追问：添加到当前轮次的追问列表
    currentRoundData.follow_up_count = (currentRoundData.follow_up_count || 0) + 1
    currentRoundData.follow_ups = currentRoundData.follow_ups || []
    currentRoundData.follow_ups.push({ question: aiResult.content })

    await InterviewRound.findOneAndUpdate(
      { interview_id, round_number },
      {
        $push: { follow_ups: { question: aiResult.content } },
        $inc: { follow_up_count: 1 }
      }
    )
  } else if (aiResult.feedback_type === 'next_question') {
    // 轮次上限保护（文档 §7.2 状态机）：达到设定总轮次后，无论 AI 输出什么，都强制进入结束流程。
    // 防止大模型异常输出（反复返回 next_question）导致轮次无限扩展。
    if (round_number >= interview.total_rounds) {
      logger.warn(`轮次已达上限，强制结束: interview=${interview_id}, round=${round_number}/${interview.total_rounds}`)
      aiResult.feedback_type = 'ending'
      aiResult.content = aiResult.content || '好的，今天的面试到此结束。感谢你的回答，请稍候查看你的面试报告。'
      await Interview.findByIdAndUpdate(interview_id, {
        status: 'completed',
        completed_rounds: round_number,
        completed_at: new Date(),
        duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
      })
      // 异步生成评分报告
      scoreService.generateReport(interview_id, user_id).catch(err => logger.error('生成报告失败', err))
    } else {
      // 下一题：创建新一轮
      const nextRound = round_number + 1
      session.current_round = nextRound
      session.rounds.push({
        question: aiResult.content,
        question_type: aiResult.question_type,
        follow_up_count: 0
      })

      await InterviewRound.create({
        interview_id,
        round_number: nextRound,
        question: aiResult.content,
        question_type: aiResult.question_type
      })

      await Interview.findByIdAndUpdate(interview_id, { completed_rounds: round_number })
    }
  } else if (aiResult.feedback_type === 'ending') {
    // 结束面试
    await Interview.findByIdAndUpdate(interview_id, {
      status: 'completed',
      completed_rounds: round_number,
      completed_at: new Date(),
      duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
    })
    // 异步生成评分报告
    scoreService.generateReport(interview_id, user_id).catch(err => logger.error('生成报告失败', err))
  }

  // 更新历史摘要（简化：保留最近3轮问答）
  const recentRounds = session.rounds.slice(-3)
  session.history_summary = recentRounds.map(r => `Q:${r.question}\nA:${r.user_answer || '(未回答)'}`).join('\n---\n')

  // 保存会话
  await aiService.sessionManager.saveSession(interview_id, session)

  return aiResult
}

/**
 * 结束面试（用户主动结束）
 */
exports.completeInterview = async (interview_id, user_id) => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问')

  if (interview.status === 'in_progress') {
    await Interview.findByIdAndUpdate(interview_id, {
      status: 'completed',
      completed_at: new Date(),
      duration_seconds: Math.floor((Date.now() - interview.started_at.getTime()) / 1000)
    })
  }

  // 生成报告
  const report = await scoreService.generateReport(interview_id, user_id)
  await aiService.sessionManager.deleteSession(interview_id)

  return { interview_id, report_id: report._id, status: 'completed' }
}

/**
 * 获取面试列表
 */
exports.getInterviewList = async (user_id, page, page_size) => {
  const skip = (page - 1) * page_size
  const [list, total] = await Promise.all([
    Interview.find({ user_id })
      .sort({ started_at: -1 })
      .skip(skip)
      .limit(page_size)
      .select('_id position_name interview_type difficulty total_rounds completed_rounds status started_at duration_seconds total_score grade'),
    Interview.countDocuments({ user_id })
  ])
  return { list, total, page, page_size }
}

/**
 * 获取面试详情（含所有轮次）
 */
exports.getInterviewDetail = async (interview_id, user_id) => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问')

  const rounds = await InterviewRound.find({ interview_id }).sort({ round_number: 1 })
  const report = await ScoreReport.findOne({ interview_id })
  return { ...interview.toObject(), rounds, report: report || null }
}

/**
 * 删除面试记录（含轮次与报告，满足数据可删除要求）
 */
exports.deleteInterview = async (interview_id, user_id) => {
  const interview = await Interview.findById(interview_id)
  if (!interview) throw new NotFoundError('面试不存在')
  if (interview.user_id.toString() !== user_id.toString()) throw new ForbiddenError('无权访问')

  await Promise.all([
    InterviewRound.deleteMany({ interview_id }),
    ScoreReport.deleteOne({ interview_id }),
    Interview.deleteOne({ _id: interview_id })
  ])
  await aiService.sessionManager.deleteSession(interview_id)
  return { interview_id, deleted: true }
}
