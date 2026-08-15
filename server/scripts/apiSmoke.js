/**
 * API 级全链路冒烟（真实 HTTP + Docker MongoDB + Mock AI）
 * 验证控制器/路由/服务/DB 全栈，而非仅 service 层。
 *
 * 前置：
 *   1. Docker mongo/redis 已起（server 下 docker compose up -d）
 *   2. 后端已启动（npm start，端口 3100，AI_API_KEY 指向 mockAI 8899）
 *   3. mockAI 已启动（node scripts/mockAI.js）
 *
 * 用法：node scripts/apiSmoke.js
 * 环境变量：API_BASE（默认 http://localhost:3100/api/v1）
 */
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const API_BASE = process.env.API_BASE || 'http://localhost:3100/api/v1'

let token = ''
let failCount = 0
const assert = (cond, msg) => {
  if (!cond) { failCount++; console.error('  ✗ ' + msg) }
  else console.log('  ✔ ' + msg)
}

const request = async (path, { method = 'GET', body, headers = {} } = {}) => {
  const res = await fetch(API_BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch (_) { /* SSE 或非 JSON */ }
  return { status: res.status, json, text }
}

const main = async () => {
  console.log('=== 1. 登录（dev_mock）===')
  const login = await request('/auth/login', { method: 'POST', body: { code: 'dev_mock' } })
  assert(login.json?.code === 0, `登录成功 code=0，实际=${login.json?.code} msg=${login.json?.message}`)
  token = login.json?.data?.token || ''
  assert(token, '拿到 JWT')

  console.log('\n=== 2. 岗位列表 ===')
  const pos = await request('/positions')
  assert(pos.json?.code === 0 && pos.json?.data?.length === 15, `岗位数=15，实际=${pos.json?.data?.length}`)
  const javaPos = (pos.json?.data || []).find(p => p.name === 'Java开发')
  assert(javaPos, '找到 Java 开发岗位')

  console.log('\n=== 3. 创建面试（3轮）===')
  const create = await request('/interviews', {
    method: 'POST',
    body: {
      position_name: 'Java开发',
      interview_type: '校招',
      difficulty: 'medium',
      total_rounds: 3,
      answer_mode: 'text',
      timer_enabled: false
    }
  })
  assert(create.json?.code === 0, `创建面试 code=0，实际=${create.json?.code} msg=${create.json?.message}`)
  const interviewId = create.json?.data?.interview_id
  assert(interviewId, '返回 interview_id')
  assert(typeof create.json?.data?.first_question === 'string' && create.json.data.first_question.length > 0, '返回首题 first_question')

  console.log('\n=== 4. 多轮回答（SSE 流式）===')
  const answers = [
    '我叫张三，本科计算机科学，有过两年 Java 后端开发经验，主要做过订单系统、支付网关两个项目，对高并发和缓存有实践。',
    '我最近的项目是订单系统重构，把核心表从单机 MySQL 迁到分库分表，用 Redis 做热点缓存，压测 QPS 从 800 提到 3000。我在其中负责缓存设计与数据一致性方案。',
    '我认为遇到难题要先拆解问题定位瓶颈，我一般会先看监控指标，再结合代码走查，必要时做最小复现实验验证假设。'
  ]
  let lastFeedback = 'next_question'
  for (let i = 0; i < answers.length && lastFeedback !== 'ending'; i++) {
    const round = i + 1
    const res = await fetch(`${API_BASE}/interviews/${interviewId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ round_number: round, answer: answers[i], answer_mode: 'text', answer_duration: 25 })
    })
    const text = await res.text()
    assert(res.headers.get('content-type')?.includes('text/event-stream'), `第${round}轮响应为 SSE (${res.headers.get('content-type')})`)
    // 标准 SSE 解析：按空行分隔事件块，每块内取 event:（可缺省）与 data:（可能多行）配对
    const events = []
    for (const block of text.split(/\r?\n\r?\n/)) {
      if (!block.trim()) continue
      let evt = 'message'
      const datas = []
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('event:')) evt = line.slice(6).trim()
        else if (line.startsWith('data:')) datas.push(line.slice(5).trim())
      }
      if (datas.length > 0) {
        const payload = datas.join('\n')
        let parsed = null
        try { parsed = JSON.parse(payload) } catch (_) { parsed = { raw: payload } }
        events.push({ event: evt, data: parsed })
      }
    }
    assert(events.length > 0, `第${round}轮收到 SSE 事件，数量=${events.length}`)
    const completeEvent = events.find(e => e.event === 'complete')
    assert(!!completeEvent, `第${round}轮收到 complete 事件`)
    const fb = completeEvent?.data
    if (fb?.feedback_type) lastFeedback = fb.feedback_type
    console.log(`  · 第${round}轮 -> ${fb?.feedback_type ?? '?'} | ${String(fb?.content || JSON.stringify(fb) || '').slice(0, 40)}...`)
  }
  assert(lastFeedback === 'ending', `末轮 feedback_type=ending，实际=${lastFeedback}`)

  console.log('\n=== 5. 结束面试 + 报告 ===')
  // 最后一轮回答返回 ending 时，后端已自动结束面试并异步生成报告（无需再调 complete）。
  // complete 接口用于「中途主动结束」，仅当面试仍 in_progress 时调用。
  if (lastFeedback !== 'ending') {
    const complete = await request(`/interviews/${interviewId}/complete`, { method: 'POST' })
    assert(complete.json?.code === 0, `结束面试 code=0，实际=${complete.json?.code}`)
    assert(complete.json?.data?.status === 'completed', `面试状态 completed，实际=${complete.json?.data?.status}`)
  } else {
    console.log('  ✔ 末轮返回 ending，面试已由后端自动结束（跳过手动 complete）')
  }

  // 轮询等待报告生成（自动结束/主动结束都会异步生成）
  let reportJson = null
  for (let i = 0; i < 10; i++) {
    await new Promise(r => setTimeout(r, 500))
    const res = await request(`/interviews/${interviewId}/report`)
    if (res.json?.code === 0 && res.json?.data) { reportJson = res.json; break }
  }
  assert(reportJson?.code === 0, `获取报告 code=0，实际=${reportJson?.code}`)
  const data = reportJson?.data
  assert(typeof data?.total_score === 'number' && data.total_score >= 0 && data.total_score <= 100, `总分 0-100: ${data?.total_score}`)
  assert(['S', 'A', 'B', 'C', 'D'].includes(data?.grade), `等级合法: ${data?.grade}`)
  assert(data?.dimension_scores?.expression_logic, 'dimension_scores 含五维')
  assert(Array.isArray(data?.strengths) && data.strengths.length > 0, `strengths 非空: ${data?.strengths?.length}`)
  assert(Array.isArray(data?.weaknesses) && data.weaknesses.length > 0, `weaknesses 非空`)
  assert(Array.isArray(data?.suggestions) && data.suggestions.length > 0, `suggestions 非空`)

  console.log('\n=== 6. 面试历史 + 详情 ===')
  const list = await request('/interviews')
  assert(list.json?.code === 0 && list.json?.data?.total >= 1, `历史列表 total>=1，实际=${list.json?.data?.total}`)
  const detail = await request(`/interviews/${interviewId}`)
  assert(detail.json?.code === 0 && detail.json?.data?.rounds?.length >= 1, `详情含轮次，实际=${detail.json?.data?.rounds?.length}`)

  console.log('\n=== 7. 删除面试（隐私合规）===')
  const del = await request(`/interviews/${interviewId}`, { method: 'DELETE' })
  assert(del.json?.code === 0 && del.json?.data?.deleted === true, '删除成功')

  console.log(`\n=== 结论 ===`)
  if (failCount > 0) {
    console.log(`API SMOKE: FAIL (${failCount} 项断言失败)`)
    process.exit(1)
  } else {
    console.log('API SMOKE: PASS')
    process.exit(0)
  }
}

main().catch(e => {
  console.error('API SMOKE: 异常 ->', e.message)
  process.exit(1)
})