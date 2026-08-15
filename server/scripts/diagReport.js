/** 一次性诊断：复现「报告生成后未捕获错误」，打印完整堆栈 */
process.env.PORT = '3107'
require('dotenv').config()
const mongoose = require('mongoose')
const { connectDB } = require('../src/config/database')
const interviewService = require('../src/services/interviewService')
const scoreService = require('../src/services/scoreService')
const User = require('../src/models/User')
const Interview = require('../src/models/Interview')
const InterviewRound = require('../src/models/InterviewRound')
const ScoreReport = require('../src/models/ScoreReport')

process.on('unhandledRejection', (r) => console.error('[unhandledRejection]', r && r.stack ? r.stack : r))
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e && e.stack ? e.stack : e))

const run = async () => {
  await connectDB()

  // 清理测试数据
  await ScoreReport.deleteMany({})
  await InterviewRound.deleteMany({})
  await Interview.deleteMany({})

  const user = await User.findOne({ openid: 'dev_openid' }) || await User.create({ openid: 'dev_openid', nickname: '开发者' })

  const created = await interviewService.createInterview({
    user_id: user._id,
    position_name: 'Java开发',
    interview_type: '校招',
    difficulty: 'medium',
    total_rounds: 3,
    answer_mode: 'text',
    timer_enabled: false
  })
  console.log('创建面试:', created.interview_id)

  // 走 3 轮（mockAI 总返回 next_question，最后一轮走强制 ending）
  const answers = ['A', 'B', 'C']
  for (let i = 0; i < 3; i++) {
    const r = await interviewService.processAnswer({
      interview_id: created.interview_id,
      user_id: user._id,
      round_number: i + 1,
      answer: answers[i],
      answer_mode: 'text',
      answer_duration: 10
    })
    console.log(`第${i + 1}轮 ->`, r.feedback_type)
  }

  console.log('--- 等 1s 后查报告 ---')
  await new Promise(r => setTimeout(r, 1000))
  const rep = await scoreService.getReport(created.interview_id, user._id)
  console.log('报告:', rep ? `score=${rep.total_score} grade=${rep.grade}` : 'null')
  await mongoose.connection.close()
  process.exit(0)
}

run().catch(async (e) => {
  console.error('FAIL ->', e && e.stack ? e.stack : e)
  try { await mongoose.connection.close() } catch (_) {}
  process.exit(1)
})