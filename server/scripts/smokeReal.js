/**
 * 真实数据层 + 全流程冒烟（使用 mongodb-memory-server + 本地 Mock AI）
 * 验证：
 *   1) 种子数据导入（每岗题量 ≥20）
 *   2) 创建面试 -> 首题生成
 *   3) 多轮回答 -> AI 反馈装配 + 轮次归档
 *   4) 结束面试 -> 评分报告生成（dimension_scores 结构 + 加权总分 + 等级）
 *
 * 注意：直接在脚本内 mongoose.connect(uri)，避免 config 在加载时固化 MONGODB_URI。
 */
// 收尾阶段 mockServer/mongod 的异步句柄可能在 process.exit 后触发无害异常，
// 这里全局兜底，保证脚本以预期退出码结束（不影响功能断言）。
process.on('uncaughtException', (e) => { console.error('[uncaught, ignored]', e && e.message) })
process.on('unhandledRejection', (e) => { console.error('[unhandled, ignored]', e && e.message) })

process.env.MOCK_AI_PORT = process.env.MOCK_AI_PORT || '8899'
process.env.AI_BASE_URL = `http://127.0.0.1:${process.env.MOCK_AI_PORT}/v1`
process.env.AI_API_KEY = 'smoke-dummy-key'
process.env.AI_MODEL = 'mock-model'

const { MongoMemoryServer } = require('mongodb-memory-server')
const mongoose = require('mongoose')

const Position = require('../src/models/Position')
const PositionQuestion = require('../src/models/PositionQuestion')
const Interview = require('../src/models/Interview')
const InterviewRound = require('../src/models/InterviewRound')
const ScoreReport = require('../src/models/ScoreReport')
const User = require('../src/models/User')

const positionsSeed = require('../src/data/seed/positions')
const { buildQuestionsForPosition } = require('../src/data/seed/positionQuestions')
const interviewService = require('../src/services/interviewService')
const scoreService = require('../src/services/scoreService')

const mockServer = require('./mockAI')

let mongod = null
const assert = (cond, msg) => {
  if (!cond) { console.error('  ✗ ' + msg); throw new Error(msg) }
  console.log('  ✔ ' + msg)
}

const run = async () => {
  console.log('\n=== 1. 启动内存 MongoDB ===')
  mongod = await MongoMemoryServer.create()
  const uri = mongod.getUri()
  await mongoose.connect(uri)
  console.log('  ✔ MongoDB 已连接:', uri)

  console.log('\n=== 2. 导入种子数据 ===')
  await Position.deleteMany({})
  await PositionQuestion.deleteMany({})
  const inserted = await Position.insertMany(positionsSeed)
  let totalQ = 0
  for (const p of inserted) {
    const qs = buildQuestionsForPosition(p.name).map(q => ({ ...q, position_id: p._id }))
    await PositionQuestion.insertMany(qs)
    await Position.findByIdAndUpdate(p._id, { question_count: qs.length })
    totalQ += qs.length
    assert(qs.length >= 20, `岗位「${p.name}」题量 ≥20: ${qs.length}`)
  }
  console.log(`  ✔ 岗位 ${inserted.length} 个，题库 ${totalQ} 道，每岗均 ≥20 题`)

  console.log('\n=== 3. 创建面试（首题生成）===')
  const user = await User.create({ openid: 'smoke_openid', nickname: '冒烟用户' })
  const created = await interviewService.createInterview({
    user_id: user._id,
    position_name: 'Java开发',
    interview_type: '校招',
    difficulty: 'medium',
    total_rounds: 4,
    answer_mode: 'text',
    timer_enabled: false
  })
  assert(created.interview_id, '返回 interview_id')
  assert(typeof created.first_question === 'string' && created.first_question.length > 0, '首题非空')
  const firstRound = await InterviewRound.findOne({ interview_id: created.interview_id, round_number: 1 })
  assert(firstRound && firstRound.question === created.first_question, '首轮已归档')

  console.log('\n=== 4. 多轮回答（走 Mock AI）===')
  let round = 1
  let lastFeedback = 'next_question'
  while (round <= 4 && lastFeedback !== 'ending') {
    const r = await interviewService.processAnswer({
      interview_id: created.interview_id,
      user_id: user._id,
      round_number: round,
      answer: '我在上家公司负责订单系统，用 Redis 缓存热点数据，QPS 从 800 提升到 3000，P99 从 200ms 降到 40ms。',
      answer_mode: 'text',
      answer_duration: 30
    })
    assert(['follow_up', 'next_question', 'ending'].includes(r.feedback_type), `第${round}轮 feedback_type 合法: ${r.feedback_type}`)
    if (r.round_score) {
      const vals = Object.values(r.round_score)
      assert(vals.every(v => v >= 1 && v <= 10), `第${round}轮分数在 1-10: ${JSON.stringify(r.round_score)}`)
    }
    lastFeedback = r.feedback_type
    console.log(`  · 第${round}轮 -> ${r.feedback_type} | 内容: ${String(r.content).slice(0, 30)}...`)
    round++
  }

  console.log('\n=== 5. 结束面试 + 评分报告 ===')
  const completed = await interviewService.completeInterview(created.interview_id, user._id)
  assert(completed.status === 'completed', '面试状态为 completed')

  const rounds = await InterviewRound.find({ interview_id: created.interview_id })
  const report = await scoreService.getReport(created.interview_id, user._id)
  assert(report, '报告已生成')
  assert(report.dimension_scores && report.dimension_scores.expression_logic, 'dimension_scores 含五维')
  assert(typeof report.dimension_scores.expression_logic.score === 'number', 'dimension_scores 结构为 {score, comment}')
  assert(report.total_score >= 0 && report.total_score <= 100, `总分在 0-100: ${report.total_score}`)
  assert(['S', 'A', 'B', 'C', 'D'].includes(report.grade), `等级合法: ${report.grade}`)

  const interview = await Interview.findById(created.interview_id)
  assert(interview.total_score === report.total_score, '面试记录已回写总分')
  assert(interview.grade === report.grade, '面试记录已回写等级')

  console.log('\n=== 6. 隐私合规：删除面试 ===')
  await interviewService.deleteInterview(created.interview_id, user._id)
  const after = await Interview.findById(created.interview_id)
  assert(!after, '面试主记录已删除')
  const roundsAfter = await InterviewRound.find({ interview_id: created.interview_id })
  const reportsAfter = await ScoreReport.find({ interview_id: created.interview_id })
  assert(roundsAfter.length === 0 && reportsAfter.length === 0, '轮次与报告级联删除')

  console.log(`\n=== 结论 ===`)
  console.log(`SMOKE REAL: PASS | 回答轮次=${round - 1} 总分=${report.total_score} 等级=${report.grade}`)
  // 收尾清理（容错，避免无害异常影响退出码）
  try { await mongoose.connection.close() } catch (_) {}
  try { if (mongod) await mongod.stop() } catch (_) {}
  try { if (mockServer && mockServer.close) mockServer.close() } catch (_) {}
  process.exit(0)
}

run().catch(async (e) => {
  console.error('\nSMOKE REAL: FAIL ->', e.message)
  try { if (mongod) await mongod.stop() } catch (_) {}
  try { if (mockServer) mockServer.close() } catch (_) {}
  process.exit(1)
})
