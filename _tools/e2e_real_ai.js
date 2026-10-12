/**
 * 真实 AI 全链路验证（真实大模型 + 真实微信内容安全 + 内存数据库）
 * ============================================================================
 * 为什么需要它：前面所有 E2E 都用 Mock AI，只能证明「链路通、结构对、过滤生效」，
 * 无法回答三个关键问题：
 *   ① 真实大模型返回的 JSON 能否被 parseAIJson 正确解析（格式漂移是常见故障）
 *   ② **我本轮新增的 AI 输出内容安全过滤，在真实输出上会不会误伤**
 *      （Mock 返回的是我写死的正常文案，永远测不出误伤）
 *   ③ 真实模型会不会产出「保过/押题」这类违规表述
 *
 * 做法：用 **server/.env 里的真实密钥**（AI + WX），但数据库用内存 MongoDB ——
 * 既不污染生产库，又能跑真实上游。全程记录耗时与原文，便于人工复核。
 *
 * 用法：node _tools/e2e_real_ai.js
 *   SKIP_AI=1  → 只验证内容安全与报告装配，跳过真实大模型（省钱/快速）
 */
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')

const { MongoMemoryServer } = require(path.join(SERVER, 'node_modules', 'mongodb-memory-server'))
require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: path.join(SERVER, '.env') })

const SKIP_AI = process.env.SKIP_AI === '1'

let failCount = 0
const results = []
const ok = (cond, msg) => {
  results.push({ cond: !!cond, msg })
  if (!cond) failCount++
  console.log(`  ${cond ? '✔' : '✗'} ${msg}`)
}
const info = (s) => console.log(`  · ${s}`)

const main = async () => {
  console.log('\n=== 0. 环境准备（内存库 + 真实密钥）===')
  const mongod = await MongoMemoryServer.create()

  // 真实密钥来自 server/.env（已在文件头 require 载入）
  const hasAI = !!process.env.AI_API_KEY
  const hasWX = !!process.env.WX_APPID && !!process.env.WX_SECRET
  info(`AI key: ${hasAI ? '已配置' : '缺失'} | AI_BASE_URL: ${process.env.AI_BASE_URL || '(默认)'} | MODEL: ${process.env.AI_MODEL || '(默认)'}`)
  info(`微信 key: ${hasWX ? '已配置（内容安全走真实 msg_sec_check）' : '缺失（内容安全降级为本地敏感词）'}`)
  info(`数据库: 内存 MongoDB（不触碰生产库）`)

  Object.assign(process.env, {
    NODE_ENV: 'development',
    PORT: '3193',
    MONGODB_URI: mongod.getUri(),
    REDIS_URL: 'redis://127.0.0.1:6399',   // 降级为内存会话
    DEV_MOCK_LOGIN: 'true',                // 用 mock 登录拿 token（登录本身不是本次验证目标）
    WX_MSG_SEC_CHECK_ENABLED: 'true'       // 真实开启云端内容安全
  })

  require(path.join(SERVER, 'src', 'app.js'))
  await new Promise((r) => setTimeout(r, 2500))

  // 导入种子（内存库为空）
  const PositionModel = require(path.join(SERVER, 'src', 'models', 'Position'))
  const PQModel = require(path.join(SERVER, 'src', 'models', 'PositionQuestion'))
  const seedPositions = require(path.join(SERVER, 'src', 'data', 'seed', 'positions'))
  const { buildQuestionsForPosition } = require(path.join(SERVER, 'src', 'data', 'seed', 'positionQuestions'))
  const inserted = await PositionModel.insertMany(seedPositions)
  for (const p of inserted) {
    await PQModel.insertMany(buildQuestionsForPosition(p.name).map((q) => ({ ...q, position_id: p._id })))
  }
  info(`种子: ${inserted.length} 个岗位`)

  const BASE = 'http://127.0.0.1:3193/api/v1'
  let token = ''
  const req = async (p, { method = 'GET', body, raw, headers = {} } = {}) => {
    const res = await fetch(BASE + p, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers
      },
      ...(raw !== undefined ? { body: raw } : (body ? { body: JSON.stringify(body) } : {}))
    })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch (_) {}
    return { status: res.status, json, text }
  }

  // ---- 登录
  console.log('\n=== 1. 登录 ===')
  {
    const r = await req('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })
    ok(r.json?.code === 0, `登录成功（code=${r.json?.code}）`)
    token = r.json?.data?.token || ''
    ok(!!token, '拿到 JWT')
  }

  // ---- 真实内容安全检测（微信 msg_sec_check）
  console.log('\n=== 2. 真实微信内容安全（msg_sec_check）===')
  if (hasWX) {
    const t0 = Date.now()
    const clean = await req('/interviews', {
      method: 'POST',
      body: { position_name: 'Java开发', interview_type: '校招', difficulty: 'medium', total_rounds: 3, answer_mode: 'text' }
    })
    const ms = Date.now() - t0
    ok(clean.json?.code === 0, `正常文本通过云端检测（耗时 ${ms}ms，code=${clean.json?.code}）`)
    info(`★ 说明：微信 access_token 获取 + msg_sec_check 往返真实走通（${ms}ms）`)

    const bad = await req('/user/profile', { method: 'PUT', body: { nickname: '赌博平台推荐' } })
    ok(bad.json?.code === 1002, `本地敏感词命中被拦（code=${bad.json?.code}）`)
  } else {
    info('跳过：未配置微信密钥')
  }

  // ---- 真实大模型：首题生成
  console.log('\n=== 3. 真实大模型：首题生成 ===')
  let interviewId = ''
  let firstQuestion = ''
  if (!SKIP_AI && hasAI) {
    const t0 = Date.now()
    const c = await req('/interviews', {
      method: 'POST',
      body: { position_name: 'Java开发', interview_type: '校招', difficulty: 'medium', total_rounds: 3, answer_mode: 'text', timer_enabled: false }
    })
    const ms = Date.now() - t0
    ok(c.json?.code === 0, `创建面试成功（耗时 ${(ms / 1000).toFixed(1)}s）`)
    interviewId = c.json?.data?.interview_id || ''
    firstQuestion = c.json?.data?.first_question || ''
    ok(!!interviewId, '返回 interview_id')
    ok(firstQuestion.length > 10, `首题非空且长度合理（${firstQuestion.length} 字）`)
    console.log(`\n  ┌─ 真实首题原文 ─────────────────────────`)
    console.log(`  │ ${firstQuestion}`)
    console.log(`  └────────────────────────────────────────`)

    // 真实输出合规性检查（这是 Mock 测不出来的）
    const VIOLATION = /保过|包过|押题|包上岸|稳过|必过|百分百通过|保证录取/
    ok(!VIOLATION.test(firstQuestion), '★ 首题不含「保过/押题」等违规承诺表述')
    ok(!/[\u4e00-\u9fa5]{0,2}\{"|"question"/.test(firstQuestion), '首题未泄漏 JSON 结构（parseAIJson 正常剥离）')
  } else {
    info('SKIP_AI=1 或未配置 AI key，跳过真实大模型验证')
  }

  // ---- 真实大模型：多轮追问 + 评分
  console.log('\n=== 4. 真实大模型：多轮对话与追问 ===')
  let rounds = 0
  let sawFollowUp = false
  let sawReport = null
  if (interviewId) {
    const answers = [
      '我叫张三，本科计算机科学，有两年 Java 后端开发经验。主要做过订单系统和支付网关两个项目，熟悉 Spring Boot、MySQL 分库分表、Redis 缓存设计，对高并发场景有一些实践。',
      '我最近做的项目是订单系统重构。原来的单表在数据量上来后查询慢，我把核心表做了分库分表，用 ShardingSphere 做路由，热点数据用 Redis 缓存，压测 QPS 从 800 提升到 3000。我在其中负责缓存设计、数据一致性方案以及灰度切换。',
      '遇到线上问题我一般先看监控和日志定位是哪个环节，再用最小复现实验验证假设，确认根因后制定方案并评估回滚。有一次缓存雪崩，我用本地缓存加分布式锁再加随机过期时间三重防护解决了。'
    ]
    let round = 1
    let lastFb = 'next_question'
    for (let iter = 1; iter <= 8 && lastFb !== 'ending'; iter++) {
      const t0 = Date.now()
      const res = await fetch(`${BASE}/interviews/${interviewId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          round_number: round,
          answer: answers[(iter - 1) % answers.length],
          answer_mode: 'text',
          answer_duration: 30
        })
      })
      const ms = Date.now() - t0
      if (res.status === 429) { info(`第${iter}次提交命中限流（预期内）`); break }
      ok(res.headers.get('content-type')?.includes('text/event-stream'), `第${iter}次提交为 SSE`)

      const text = await res.text()
      const events = []
      for (const block of text.split(/\r?\n\r?\n/)) {
        if (!block.trim()) continue
        let evt = 'message'
        const datas = []
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) evt = line.slice(6).trim()
          else if (line.startsWith('data:')) datas.push(line.slice(5).trim())
        }
        if (datas.length) {
          let parsed = null
          try { parsed = JSON.parse(datas.join('\n')) } catch (_) { parsed = { raw: datas.join('\n') } }
          events.push({ event: evt, data: parsed })
        }
      }
      const complete = events.find((e) => e.event === 'complete')
      ok(!!complete, `第${iter}次提交收到 complete 帧（耗时 ${(ms / 1000).toFixed(1)}s）`)
      const fb = complete?.data
      if (!fb) continue
      if (fb.feedback_type) lastFb = fb.feedback_type
      if (lastFb === 'follow_up') sawFollowUp = true
      rounds++

      // ★ 真实 AI 输出的关键检查（Mock 覆盖不到）
      if (fb.round_score) {
        const dims = Object.keys(fb.round_score)
        ok(dims.length === 5, `第${iter}轮 round_score 含 5 维（实际 ${dims.length}）`)
        const inRange = Object.values(fb.round_score).every((v) => typeof v === 'number' && v >= 1 && v <= 10)
        ok(inRange, `第${iter}轮五维分数在 1-10 内`)
      }
      const content = String(fb.content || '')
      if (content) {
        const VIOLATION = /保过|包过|押题|包上岸|稳过|必过/
        ok(!VIOLATION.test(content), `第${iter}轮 AI 文本不含违规承诺`)
        ok(!content.includes('"feedback_type"') && !content.trim().startsWith('{'),
          `第${iter}轮 content 是自然语言而非裸 JSON（parseAIJson 正常）`)
        console.log(`\n  ┌─ 第${iter}轮 AI 原文（${lastFb}）────────────`)
        console.log(`  │ ${content.slice(0, 220)}${content.length > 220 ? '…' : ''}`)
        console.log(`  └────────────────────────────────────────`)
      }
      if (lastFb === 'follow_up') continue
      if (lastFb === 'next_question') { round++; continue }
      break
    }
    info(`共完成 ${rounds} 次作答，覆盖追问分支: ${sawFollowUp ? '是' : '否'}`)
  }

  // ---- 真实报告
  console.log('\n=== 5. 真实评分报告 ===')
  if (interviewId) {
    // 若还在进行中，主动结束
    const cur = await req(`/interviews/${interviewId}`)
    if (cur?.json?.data?.status !== 'completed') {
      const comp = await req(`/interviews/${interviewId}/complete`, { method: 'POST' })
      ok(comp.status !== 429, `complete 未被限流（实际 ${comp.status}）`)
      ok(comp.json?.code === 0, `结束面试成功（code=${comp.json?.code}）`)
    }
    const t0 = Date.now()
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1500))
      const res = await req(`/interviews/${interviewId}/report`)
      if (res.json?.code === 0 && res.json?.data) { sawReport = res.json.data; break }
    }
    const ms = Date.now() - t0
    ok(!!sawReport, `拿到真实报告（等待 ${(ms / 1000).toFixed(1)}s）`)

    if (sawReport) {
      const rp = sawReport
      ok(typeof rp.total_score === 'number' && rp.total_score >= 0 && rp.total_score <= 100, `总分合法（${rp.total_score}）`)
      ok(['S', 'A', 'B', 'C', 'D'].includes(rp.grade), `等级合法（${rp.grade}）`)
      ok(!rp.scoring_degraded, '★ 未发生评分降级（真实 AI 全程可用）')

      const dims = Object.keys(rp.dimension_scores || {})
      ok(dims.length === 5, `五维齐全（${dims.length}）`)
      const dimOk = Object.values(rp.dimension_scores || {}).every(
        (d) => d && typeof d.score === 'number' && d.score >= 0 && d.score <= 10
      )
      ok(dimOk, '五维分数在 0-10 内')

      // ★ 核心：真实 AI 报告文案是否被我新增的过滤误伤
      const NEUTRAL = [
        '本次作答整体完成度良好，建议继续保持练习节奏。',
        '部分回答还可以补充更具体的案例与量化结果。',
        '建议按 STAR 结构组织回答，并补充可验证的成果数据。',
        '建议针对目标岗位的高频考点再练习几轮。'
      ]
      const allStrengthsNeutral = (rp.strengths || []).length > 0 && (rp.strengths || []).every((s) => NEUTRAL.includes(s))
      const allWeakNeutral = (rp.weaknesses || []).length > 0 && (rp.weaknesses || []).every((s) => NEUTRAL.includes(s))
      ok(!allStrengthsNeutral, '★ strengths 未被全部替换为兜底文案（内容安全未误伤真实输出）')
      ok(!allWeakNeutral, '★ weaknesses 未被全部替换为兜底文案')

      const allText = [...(rp.strengths || []), ...(rp.weaknesses || []), ...(rp.suggestions || [])].join(' ')
      const VIOLATION = /保过|包过|押题|包上岸|稳过|必过|百分百通过/
      ok(!VIOLATION.test(allText), '★ 真实报告文案不含违规承诺表述')

      console.log(`\n  ┌─ 真实报告（${rp.total_score} 分 / ${rp.grade} 级）─────────`)
      console.log(`  │ 优势: ${(rp.strengths || []).join(' / ')}`)
      console.log(`  │ 不足: ${(rp.weaknesses || []).join(' / ')}`)
      console.log(`  │ 建议: ${(rp.suggestions || []).join(' / ')}`)
      const dimComments = Object.entries(rp.dimension_scores || {}).map(([k, v]) => `${k}:${v.score}「${String(v.comment || '').slice(0, 24)}」`)
      console.log(`  │ 五维: ${dimComments.join('  ')}`)
      console.log(`  └────────────────────────────────────────`)
    }
  } else {
    info('无真实面试，跳过报告验证')
  }

  // ---- 清理
  if (interviewId) {
    const del = await req(`/interviews/${interviewId}`, { method: 'DELETE' })
    ok(del.json?.code === 0, '测试数据已清理（内存库，本就随进程销毁）')
  }

  const total = results.length
  const failed = results.filter((r) => !r.cond)
  console.log('')
  if (failed.length) {
    console.log('失败项：')
    for (const f of failed) console.log('  ✗ ' + f.msg)
  }
  console.log(`\n[e2e-real-ai] ${failCount === 0 ? 'PASS' : 'FAIL'} | 断言 ${total - failCount}/${total} 通过\n`)

  try { await mongod.stop() } catch (_) {}
  process.exit(failCount === 0 ? 0 : 1)
}

main().catch((e) => { console.error('[e2e-real-ai] 异常 ->', e && e.stack ? e.stack : e); process.exit(1) })
