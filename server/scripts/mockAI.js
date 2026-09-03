/**
 * 极简 Mock OpenAI 兼容服务（仅用于本地冒烟测试 / scripts/apiSmoke.js）
 * 监听指定端口，对 /v1/chat/completions 返回可解析的合法 JSON，
 * 用于验证 aiService.callChat -> openai SDK -> JSON 解析 -> 业务装配 的完整链路，
 * 不替换任何业务逻辑（prompts 中的真实逻辑由大模型在生产环境执行）。
 *
 * 本地启动后端指向它：AI_BASE_URL=http://127.0.0.1:8899/v1 npm run dev
 */
const http = require('http')

const buildResponse = (messages) => {
  const last = messages[messages.length - 1]?.content || ''
  const dims = () => ({
    expression_logic: 7,
    professional_depth: 8,
    adaptability: 6,
    fluency: 7,
    structure_completeness: 7
  })

  // 评分报告
  if (last.includes('评分报告') || last.includes('五维') || last.includes('报告')) {
    return {
      total_score: 72,
      grade: 'B',
      dimension_comments: {
        expression_logic: '表达较清晰，逻辑通顺。',
        professional_depth: '专业内容扎实，有具体案例。',
        adaptability: '应对追问稍弱，可加强。',
        fluency: '语言流畅，语速适中。',
        structure_completeness: '结构基本完整。'
      },
      strengths: ['专业基础扎实', '案例具体'],
      weaknesses: ['追问应对可加强'],
      suggestions: ['用 STAR 结构组织回答'],
      round_comments: [],
      next_recommendation: '建议针对专业深度再做专项练习。'
    }
  }

  // 回答处理：根据当前问题判定 next_question / ending / follow_up
  if (last.includes('追问：')) {
    // 用户在回答追问：返回 follow_up，验证「追问同轮」状态机
    return {
      feedback_type: 'follow_up',
      content: '不错，那如果再追问一层：这个方案的风险点和应急预案是什么？',
      should_follow_up: true,
      question_type: '追问',
      round_score: dims(),
      round_comment: '回答完整，可再补充风险预案。'
    }
  }
  if (last.includes('技术难点')) {
    // 第2轮（技术难点题）：结束面试
    return {
      feedback_type: 'ending',
      content: '好的，今天的面试就到这里。感谢你的时间，我们会尽快给你反馈。',
      should_follow_up: false,
      question_type: '结束语',
      round_score: dims(),
      round_comment: '回答结构清晰。'
    }
  }
  // 其他（第1轮自我介绍等）：进入下一题
  return {
    feedback_type: 'next_question',
    content: '好的，接下来请谈谈你解决过的一个具体技术难点，以及你采取的措施和最终结果。',
    should_follow_up: false,
    question_type: '项目经历',
    round_score: dims(),
    round_comment: '回答结构清晰，建议补充量化结果。'
  }

  // 默认：首题
  return {
    feedback_type: 'next_question',
    content: '你好，欢迎参加本次模拟面试。请先用两三分钟做一下自我介绍，重点讲讲和这个岗位相关的经历。',
    question_type: '自我介绍'
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.includes('/chat/completions')) {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      let messages = []
      try { messages = JSON.parse(body).messages || [] } catch (_) {}
      const payload = { choices: [{ message: { role: 'assistant', content: JSON.stringify(buildResponse(messages)) } }] }
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(payload))
    })
    return
  }
  res.statusCode = 404
  res.end('not found')
})

const PORT = process.env.MOCK_AI_PORT || 8899
server.listen(PORT, () => console.log(`[mockAI] listening on ${PORT}`))
module.exports = server
