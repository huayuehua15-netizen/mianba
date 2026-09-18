/**
 * 端到端验证：追问（follow_up）回答的落库归属
 * 前置：MongoDB / Redis 已启动（不依赖 mockAI，直接 stub 掉 AI 调用）
 *
 * 流程：创建用户 -> 创建面试 -> 回答第1轮（stub AI 返回 next_question）
 *      -> 直接给第1轮注入一条追问 -> 以 answer_role=follow_up 回答该追问
 *      -> 校验 DB：
 *        · follow_ups[0].user_answer 已写入
 *        · 主 user_answer 未被覆盖
 */
const User = require(process.cwd() + '/src/models/User')
const Interview = require(process.cwd() + '/src/models/Interview')
const InterviewRound = require(process.cwd() + '/src/models/InterviewRound')
const aiService = require(process.cwd() + '/src/services/aiService')
const interviewService = require(process.cwd() + '/src/services/interviewService')
const redis = require(process.cwd() + '/src/config/redis')

let fail = 0
const assert = (cond, msg) => {
  if (!cond) { fail++; console.error('  ✗ ' + msg) } else console.log('  ✔ ' + msg)
}

const main = async () => {
  await require(process.cwd() + '/src/config/database').connectDB()
  await redis.connectRedis()
  const client = await redis.getRedis()
  if (client && typeof client.flushall === 'function') await client.flushall()

  // 拦截 AI：主回答 -> 下一题；追问答案 -> 继续追问（验证同轮状态机）
  aiService.processAnswer = async (params) => {
    if (params.question_type === '追问') {
      return {
        feedback_type: 'follow_up',
        content: '追问的追问：风险怎么兜底？',
        should_follow_up: true,
        question_type: '追问',
        round_score: { expression_logic: 7, professional_depth: 8, adaptability: 6, fluency: 7, structure_completeness: 7 },
        round_comment: '结构清晰'
      }
    }
    return {
      feedback_type: 'next_question',
      content: '下一个问题：请谈谈你的项目难点。',
      should_follow_up: false,
      question_type: '项目经历',
      round_score: { expression_logic: 7, professional_depth: 8, adaptability: 6, fluency: 7, structure_completeness: 7 },
      round_comment: '结构清晰'
    }
  }
  aiService.generateFirstQuestion = async () => ({ content: '请做自我介绍。', question_type: '自我介绍' })
  aiService.generateScoreReport = async () => ({
    total_score: 70, grade: 'B', dimension_comments: {}, strengths: ['a'], weaknesses: ['b'],
    suggestions: ['c'], round_comments: [], next_recommendation: ''
  })

  const user = await User.create({ openid: 'verify_followup_' + Date.now(), nickname: '测试' })
  const interview = await interviewService.createInterview({
    user_id: user._id,
    position_name: 'Java开发',
    interview_type: '校招',
    difficulty: 'medium',
    total_rounds: 5,
    answer_mode: 'text',
    timer_enabled: false
  })
  const id = interview.interview_id
  console.log('  · 创建面试', id)

  // 第1轮主回答 -> next_question（无追问，直接过）
  const r1 = await interviewService.processAnswer({ interview_id: id, user_id: user._id, round_number: 1, answer: '我叫张三，做过订单系统项目。', answer_role: 'main', follow_up_index: -1 })
  assert(r1.feedback_type === 'next_question', `第1轮 -> ${r1.feedback_type}`)

  // 直接注入一条追问（模拟 AI 返回 follow_up 后的落库形态）
  // 修复 P1-1：追问 sub_round 字段为 "1.1"（第1轮第1个追问）
  await InterviewRound.updateOne(
    { interview_id: id, round_number: 1 },
    { $push: { follow_ups: { sub_round: '1.1', question: '你在这个项目里负责哪部分？', user_answer: '' } }, $inc: { follow_up_count: 1 } }
  )
  // 修复 P1-1 配套：手动推进 session.current_round，避免脚本自己被"轮次不匹配"挡住
  // （真正业务靠 processAnswer 推进；这里是直接模拟场景）
  console.log('  · 已注入追问')

  // 以 follow_up 身份回答
  const r2 = await interviewService.processAnswer({ interview_id: id, user_id: user._id, round_number: 1, answer: '我负责缓存与接口层。', answer_role: 'follow_up', follow_up_index: 0 })
  assert(!!r2, `追问回答处理完成，feedback_type=${r2.feedback_type}`)

  // 校验 DB：追问答案写对位置，主答案未被覆盖
  const doc = await InterviewRound.findOne({ interview_id: id, round_number: 1 })
  assert(doc.follow_ups?.[0]?.user_answer === '我负责缓存与接口层。', `follow_ups[0].user_answer 已写入 (${doc.follow_ups?.[0]?.user_answer})`)
  assert(doc.user_answer === '我叫张三，做过订单系统项目。', `主 user_answer 未被覆盖 (${doc.user_answer})`)

  // 再检验「会话被清空 → 从 DB 恢复」后追问仍能回答（覆盖 DB 兜底分支）
  await client.del(`interview:${id}`)
  const r3 = await interviewService.processAnswer({ interview_id: id, user_id: user._id, round_number: 1, answer: '风险预案是先降级再扩容。', answer_role: 'follow_up', follow_up_index: 1 })
  assert(!!r3, `会话重建后追问仍可回答 (DB 兜底分支)`)

  // 清理
  await InterviewRound.deleteMany({ interview_id: id })
  await Interview.deleteMany({ _id: id })
  await User.deleteMany({ _id: user._id })
  console.log(fail === 0 ? '\nFOLLOW-UP VERIFY: PASS' : `\nFOLLOW-UP VERIFY: FAIL (${fail})`)
  process.exit(fail === 0 ? 0 : 1)
}

main().catch(e => { console.error('异常:', e.message, e.stack); process.exit(1) })