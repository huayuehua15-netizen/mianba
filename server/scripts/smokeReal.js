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

/* 内置模型通道在 config 里固定指向 DeepSeek 官方地址（生产只留这一条通道），
   不读 AI_BASE_URL / AI_MODEL 环境变量 —— 所以上面那几行 process.env 赋值
   并不会把请求带到 Mock。本脚本要验证的是「不花真实额度也能跑通全流程」，
   因此直接改配置对象，把通道显式指向本地 Mock（仅本进程生效，不落盘）。 */
const config = require('../src/config')
config.ai.baseUrl = `http://127.0.0.1:${process.env.MOCK_AI_PORT}/v1`
config.ai.model = 'mock-model'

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
  /* ⚠️ 轮次推进规则（2026-10-10 修正，此前本脚本在此**假失败**）：
     追问(follow_up)属于**同一轮**，round_number 不变；只有 next_question 才推进。
     这与前端 store/modules/interview.js 的 currentRound 行为一致
     （那里也是只有 next_question 分支才推进 currentRound）。
     旧写法每轮无条件 round++，第一轮恰好撞上 follow_up →
     第二次提交带 round_number=2，而 session.rounds 只有 1 项 →
     interviewService 抛 BadRequestError('轮次不存在')，脚本报 FAIL。
     **那是脚本的 bug，不是产品缺陷** —— 产品行为一直是对的。
     正确的推进口径与 scripts/apiSmoke.js:121 保持一致：
       仅当 feedback_type === 'next_question' 时才 currentRound++。 */
  let currentRound = 1
  let submitted = 0
  let lastFeedback = 'next_question'
  const maxSubmits = 12   // 防守：Mock AI 若异常反复追问，不要无限循环
  let sawFollowUp = false
  let sawNextQuestion = false
  // 下一次提交的归属：追问回填 followUps[i]，否则写本轮主回答（与前端 store 一致）
  let nextIsFollowUp = false
  let nextFollowUpIndex = -1

  while (submitted < maxSubmits && lastFeedback !== 'ending') {
    const r = await interviewService.processAnswer({
      interview_id: created.interview_id,
      user_id: user._id,
      round_number: currentRound,
      answer: '我在上家公司负责订单系统，用 Redis 缓存热点数据，QPS 从 800 提升到 3000，P99 从 200ms 降到 40ms。',
      answer_mode: 'text',
      answer_duration: 30,
      // 与前端一致的归属声明：追问回填 followUps[i]，否则写本轮主回答
      answer_role: nextIsFollowUp ? 'follow_up' : 'main',
      follow_up_index: nextIsFollowUp ? nextFollowUpIndex : -1
    })
    assert(['follow_up', 'next_question', 'ending'].includes(r.feedback_type), `第${submitted + 1}次作答 feedback_type 合法: ${r.feedback_type}`)
    if (r.round_score) {
      const vals = Object.values(r.round_score)
      assert(vals.every(v => v >= 1 && v <= 10), `分数在 1-10: ${JSON.stringify(r.round_score)}`)
    }
    lastFeedback = r.feedback_type
    if (lastFeedback === 'follow_up') {
      sawFollowUp = true
      nextIsFollowUp = true
      nextFollowUpIndex += 1
    } else {
      nextIsFollowUp = false
      nextFollowUpIndex = -1
    }
    if (lastFeedback === 'next_question') { sawNextQuestion = true; currentRound++ }
    console.log(`  · 第${submitted + 1}次作答(round=${currentRound}) -> ${lastFeedback} | ${String(r.content).slice(0, 30)}...`)
    submitted++
  }
  assert(sawFollowUp, '至少发生过一次追问（覆盖 follow_up 分支）')
  console.log(`  ✔ 共作答 ${submitted} 次，最终轮次=${currentRound}，追问分支已覆盖=${sawFollowUp}`)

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
  console.log(`SMOKE REAL: PASS | 作答题次=${submitted} 轮次=${currentRound - (lastFeedback === 'next_question' ? 1 : 0)} 总分=${report.total_score} 等级=${report.grade}`)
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
