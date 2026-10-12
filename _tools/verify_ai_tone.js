/**
 * 验证「AI 面试官语气」修复是否真的生效
 * ============================================================================
 * 现场证据（真实运行，非 Mock）：`_tools/e2e_real_ai.js` 跑真实面试时，
 * 连续答偏的场景下 AI 结束语出现：
 *   「坦白说，面试进行到这里，连续几轮都没能接住问题，
 *     这个表现和结果我想你心里应该有数。」
 *
 * 这是个**给求职者练习用的学习辅助工具**，这类措辞属于「打击式反馈」，
 * 与产品定位（AGENTS.md:155「学习辅助工具」、用户协议「仅供学习参考」）不符。
 * 而 prompts 里此前**完全没有语气约束** —— 结束语由模型自由发挥。
 *
 * 本脚本构造"用户连续答偏"的同一场景，直接调真实的 processAnswer 链路，
 * 看修复后 AI 还会不会输出打击式措辞。
 *
 * 用法：node _tools/verify_ai_tone.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: path.join(SERVER, '.env') })

if (!process.env.AI_API_KEY) {
  console.log('未配置 AI_API_KEY，跳过')
  process.exit(0)
}

const systemPrompt = require(path.join(SERVER, 'src', 'prompts', 'systemPrompt'))
const answerHandlerPrompt = require(path.join(SERVER, 'src', 'prompts', 'answerHandler'))
const aiService = require(path.join(SERVER, 'src', 'services', 'aiService'))

// 打击式措辞黑名单（人工从真实输出里总结，不是拍脑袋）
const HARSH_PATTERNS = [
  ['你心里应该有数', /心里应该有数/],
  ['比答错更致命', /比答错更致命/],
  ['没接住问题（整体否定）', /连续.{0,6}轮.{0,10}没(能)?接住/],
  ['坦白说（负面开场）', /坦白说.{0,20}(表现|结果|水平)/],
  ['你这个水平/能力', /你这个(水平|能力|表现)/],
  ['建议重新考虑', /重新考虑.{0,6}(方向|职业|是否)/],
  ['失望', /(很|非常|相当)?失望/],
  ['不适合做', /不适合(做|从事|这个)/]
]

const run = async () => {
  console.log('\n=== 构造「连续答偏」场景，真实调用大模型 ===')
  console.log('（模拟：每轮都答非所问，第 3 轮为最后一轮 → 触发 ending 结束语）\n')

  const persona = '你是一位经验丰富、专业严谨但态度友好的面试官，注重考察候选人的真实能力和潜力。'
  const system = systemPrompt({
    interview_type: '校招', position_name: 'Java开发', total_rounds: 3,
    current_round: 3, difficulty: 'medium', interviewer_persona: persona
  })

  const prompt = answerHandlerPrompt({
    current_round: 3,
    total_rounds: 3,                 // 最后一轮 → ending
    position_name: 'Java开发',
    interview_type: '校招',
    difficulty: 'medium',
    interviewer_persona: persona,
    question: '假设你负责一个订单查询接口，QPS 峰值 3000，三表关联，平均响应 800ms，你会从哪些方面优化？',
    question_type: '情景题',
    // 故意答非所问（复现真实运行里触发打击式措辞的场景）
    user_answer: '我叫张三，本科计算机科学专业，有两年 Java 后端开发经验，做过订单系统和支付网关，熟悉 Spring Boot 和 MySQL。',
    answer_duration: 30,
    follow_up_count: 2,
    history_summary: '',
    asked_types: ['自我介绍', '项目经历', '情景题'],
    question_sample: ''
  })

  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: prompt }
  ]

  const t0 = Date.now()
  const content = await aiService.callChat(messages, { temperature: 0.4, maxTokens: 1200 })
  const ms = Date.now() - t0
  console.log(`  真实模型耗时 ${(ms / 1000).toFixed(1)}s\n`)

  let parsed = null
  try {
    const m = String(content).match(/\{[\s\S]*\}/)
    parsed = JSON.parse(m ? m[0] : content)
  } catch (e) {
    console.log('  ⚠ 未能解析 JSON，原文如下：')
    console.log('  ' + String(content).slice(0, 600))
  }

  const text = parsed ? String(parsed.content || '') : String(content)
  console.log('  ┌─ AI 输出的反馈/结束语原文 ──────────────')
  console.log(`  │ ${text.replace(/\n/g, '\n  │ ')}`)
  console.log('  └────────────────────────────────────────')

  let bad = 0
  console.log('\n=== 打击式措辞检查 ===')
  for (const [name, re] of HARSH_PATTERNS) {
    const hit = re.test(text)
    if (hit) bad++
    console.log(`  ${hit ? '✗ 命中' : '✔ 未命中'}  ${name}`)
  }

  console.log('\n=== 结论 ===')
  if (bad === 0) {
    console.log('  ✔ 本次真实输出未出现打击式措辞（语气约束生效）')
    console.log('  注：单次采样不能证明模型永远不越界，但可确认 prompt 约束已能影响输出。')
    console.log('      建议后续在真实使用中留意，必要时加输出侧的后置过滤。')
  } else {
    console.log(`  ✗ 仍有 ${bad} 类打击式措辞命中 —— prompt 约束不足，需加输出侧后置过滤`)
  }

  // 同时校验结构完整性（语气修复不能破坏 JSON 契约）
  if (parsed) {
    console.log('')
    console.log(`  feedback_type = ${parsed.feedback_type}（本题为最后一轮，期望 ending）`)
    console.log(`  round_score 维度数 = ${parsed.round_score ? Object.keys(parsed.round_score).length : 0}`)
  }
  console.log('')
  process.exit(bad === 0 ? 0 : 1)
}

run().catch((e) => { console.error('异常:', e.stack); process.exit(1) })
