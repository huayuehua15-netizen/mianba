/**
 * 后端改动冒烟校验（不连 DB / 不调 AI）：
 * 1. 所有改动的模块能被 require（语法正确）
 * 2. 三个 prompt 函数在新参数下能正常渲染字符串
 * 3. interviewService 导出未变（路由层调用不受影响）
 */
const path = require('path')
const root = path.join(__dirname, '..', 'server', 'src')

let fails = 0
const check = (name, fn) => {
  try { fn(); console.log('  ✓', name) } catch (e) { fails++; console.log('  ✗', name, '->', e.message) }
}

console.log('模块加载检查:')
check('positions 种子数据', () => {
  const p = require(path.join(root, 'data/seed/positions'))
  if (!Array.isArray(p) || p.length < 20) throw new Error(`岗位数异常: ${p.length}`)
})
check('positionQuestions 种子数据', () => {
  const q = require(path.join(root, 'data/seed/positionQuestions'))
  if (Object.keys(q.SPECIFIC).length < 20) throw new Error('题库岗位数异常')
})
check('interviewService', () => {
  const s = require(path.join(root, 'services/interviewService'))
  ;['createInterview', 'processAnswer', 'completeInterview'].forEach(k => {
    if (typeof s[k] !== 'function') throw new Error(`缺少导出 ${k}`)
  })
})
check('aiService', () => {
  const s = require(path.join(root, 'services/aiService'))
  ;['generateFirstQuestion', 'processAnswer', 'generateScoreReport', 'sessionManager'].forEach(k => {
    if (typeof s[k] !== 'function' && typeof s[k] !== 'object') throw new Error(`缺少导出 ${k}`)
  })
})
check('scoreService', () => {
  const s = require(path.join(root, 'services/scoreService'))
  if (typeof s.generateReport !== 'function') throw new Error('缺少 generateReport')
})
check('positionController', () => {
  const c = require(path.join(root, 'controllers/positionController'))
  ;['list', 'getQuestions'].forEach(k => { if (typeof c[k] !== 'function') throw new Error(`缺少导出 ${k}`) })
})
check('practiceController', () => {
  const c = require(path.join(root, 'controllers/practiceController'))
  ;['quickAnswer', 'getQuestion'].forEach(k => { if (typeof c[k] !== 'function') throw new Error(`缺少导出 ${k}`) })
})

console.log('Prompt 渲染检查（新参数）:')
check('firstQuestionPrompt 含题库样本', () => {
  const fn = require(path.join(root, 'prompts/firstQuestion'))
  const out = fn({ position_name: 'AI Agent开发', interview_type: '技术', difficulty: 'hard', total_rounds: 8, interviewer_persona: '你是Agent面试官', question_sample: '请讲讲 ReAct 模式的核心思想。' })
  if (typeof out !== 'string' || !out.includes('ReAct')) throw new Error('未注入题库样本')
})
check('firstQuestionPrompt 无样本（兼容旧调用）', () => {
  const fn = require(path.join(root, 'prompts/firstQuestion'))
  const out = fn({ position_name: 'Java开发', interview_type: '技术', difficulty: 'medium', total_rounds: 5 })
  if (!out.includes('自我介绍')) throw new Error('无样本时首题要求异常')
})
check('answerHandlerPrompt 含样本与已问题型', () => {
  const fn = require(path.join(root, 'prompts/answerHandler'))
  const out = fn({
    current_round: 2, total_rounds: 8, position_name: 'AI全栈工程师', interview_type: '技术',
    difficulty: 'medium', question: '什么是RAG？', question_type: '专业知识',
    user_answer: 'RAG是检索增强生成', answer_duration: 30, follow_up_count: 0,
    history_summary: '', asked_types: ['自我介绍', '专业知识'], question_sample: 'Prompt工程有哪些技巧？'
  })
  if (!out.includes('Prompt工程有哪些技巧')) throw new Error('未注入下一题参考')
  if (!out.includes('自我介绍')) throw new Error('未注入已问题型')
})
check('answerHandlerPrompt 无样本（兼容旧调用）', () => {
  const fn = require(path.join(root, 'prompts/answerHandler'))
  const out = fn({ current_round: 1, total_rounds: 5, position_name: '前端开发', interview_type: '技术', difficulty: 'easy', question: 'Q', question_type: 'HR问题', user_answer: 'A', answer_duration: 10, follow_up_count: 0 })
  if (!out.includes('决策规则')) throw new Error('基础渲染异常')
})
check('scoreReportPrompt 自我介绍口径', () => {
  const fn = require(path.join(root, 'prompts/scoreReport'))
  const out = fn({ position_name: 'Go开发', interview_type: '技术', total_rounds: 5, difficulty: 'medium', round_scores: [{ round_number: 2 }], full_conversation: '【第1轮 - 自我介绍】' })
  if (!out.includes('该轮不计入评分')) throw new Error('未加入自我介绍口径说明')
})

console.log('难度链路检查:')
check('difficultyMeta 三个等级都有中文标签与描述', () => {
  const m = require(path.join(root, 'prompts/difficultyMeta'))
  for (const d of ['easy', 'medium', 'hard']) {
    if (!m.difficultyLabel(d) || m.difficultyLabel(d) === '中等' && d !== 'medium') {
      throw new Error(`${d} 标签异常: ${m.difficultyLabel(d)}`)
    }
    if (!m.difficultyDesc(d) || m.difficultyDesc(d).length < 20) throw new Error(`${d} 描述过短`)
  }
  if (m.difficultyLabel('easy') !== '简单') throw new Error('easy 未映射为「简单」')
  if (m.difficultyLabel('hard') !== '困难') throw new Error('hard 未映射为「困难」')
})
check('difficultyMeta 未知难度回落中等', () => {
  const m = require(path.join(root, 'prompts/difficultyMeta'))
  if (m.difficultyLabel('nonsense') !== '中等') throw new Error('未知难度未回落 medium')
})
check('systemPrompt 输出中文难度 + 行为差异（不再是英文枚举）', () => {
  const fn = require(path.join(root, 'prompts/systemPrompt'))
  const hard = fn({ interview_type: '技术', position_name: 'Java开发', total_rounds: 5, current_round: 1, difficulty: 'hard' })
  if (!hard.includes('困难')) throw new Error('未输出中文难度标签')
  if (hard.includes('难度等级：hard')) throw new Error('仍是英文枚举')
  if (!hard.includes('压力面')) throw new Error('hard 缺少压力面行为描述')
  const easy = fn({ interview_type: '技术', position_name: 'Java开发', total_rounds: 5, current_round: 1, difficulty: 'easy' })
  if (!easy.includes('简单')) throw new Error('easy 未输出中文标签')
  if (easy === hard) throw new Error('不同难度产出相同 prompt')
})
check('answerHandlerPrompt 含难度行为约束', () => {
  const fn = require(path.join(root, 'prompts/answerHandler'))
  const out = fn({ current_round: 2, total_rounds: 8, position_name: 'Go开发', interview_type: '技术', difficulty: 'hard', question: 'Q', question_type: '专业知识', user_answer: 'A', answer_duration: 10, follow_up_count: 0 })
  if (!out.includes('困难')) throw new Error('未含中文难度')
  if (!out.includes('难度符合设定')) throw new Error('未含难度约束行')
})
check('firstQuestionPrompt / scoreReportPrompt 难度已中文化', () => {
  const fq = require(path.join(root, 'prompts/firstQuestion'))
  const sr = require(path.join(root, 'prompts/scoreReport'))
  const a = fq({ position_name: 'Java开发', interview_type: '技术', difficulty: 'easy', total_rounds: 5 })
  const b = sr({ position_name: 'Java开发', interview_type: '技术', total_rounds: 5, difficulty: 'hard', round_scores: [], full_conversation: '' })
  if (!a.includes('简单')) throw new Error('首题 prompt 未中文化')
  if (!b.includes('困难')) throw new Error('报告 prompt 未中文化')
})
check('interviewService 选题器已接收难度参数', () => {
  const src = require('fs').readFileSync(path.join(root, 'services/interviewService.js'), 'utf8')
  if (!/pickQuestionFromBank\s*=\s*async\s*\([^)]*difficulty/.test(src)) {
    throw new Error('pickQuestionFromBank 未接收 difficulty 参数')
  }
  if (!/q\.difficulty === difficulty/.test(src)) {
    throw new Error('未按难度过滤题目')
  }
  // 两个调用点都要传难度（定义行是 `pickQuestionFromBank = async (` 不含左括号紧邻，故不计入）
  const calls = src.match(/pickQuestionFromBank\(/g) || []
  const withDiff = src.match(/pickQuestionFromBank\([\s\S]{0,220}?difficulty\s*\)/g) || []
  if (calls.length !== 2) throw new Error(`pickQuestionFromBank 调用点数量异常: ${calls.length}（应为 2）`)
  if (withDiff.length !== 2) throw new Error(`只有 ${withDiff.length} 个调用点传了难度，应为 2`)
})

console.log('兜底分防污染链路检查:')
check('rescoreRoundsPrompt 渲染正常且含评分维度', () => {
  const fn = require(path.join(root, 'prompts/rescoreRounds'))
  const out = fn({
    position_name: 'Java开发', difficulty: 'hard',
    rounds: [{ round_number: 2, question: '什么是 JVM？', answer: 'JVM 是虚拟机' }]
  })
  if (typeof out !== 'string') throw new Error('未返回字符串')
  for (const d of ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']) {
    if (!out.includes(d)) throw new Error(`缺少维度 ${d}`)
  }
  if (!out.includes('scores')) throw new Error('缺少输出格式说明')
  if (!out.includes('第2轮')) throw new Error('未注入轮次内容')
})
check('rescoreRoundsPrompt 空轮次列表也能渲染', () => {
  const fn = require(path.join(root, 'prompts/rescoreRounds'))
  const out = fn({ position_name: 'Go开发', difficulty: 'easy', rounds: [] })
  if (typeof out !== 'string' || !out.includes('scores')) throw new Error('空列表渲染异常')
})
check('aiService 导出 rescoreRounds 且失败返回 null（不造假分）', () => {
  const s = require(path.join(root, 'services/aiService'))
  if (typeof s.rescoreRounds !== 'function') throw new Error('未导出 rescoreRounds')
  const src = require('fs').readFileSync(path.join(root, 'services/aiService.js'), 'utf8')
  // 锚点必须带 `= async`：只写 `const rescoreRounds` 会先匹配到顶部的
  // `const rescoreRoundsPrompt = require(...)` 那行，切片会横跨到 buildFallbackAnswerResult
  const start = src.indexOf('const rescoreRounds = async')
  // 结尾锚点只用中文短语：文件是 CRLF，带 \n 的锚点匹配不上
  const end = src.indexOf('单题快速点评')
  if (start < 0 || end < 0 || start > end) throw new Error('无法定位 rescoreRounds 函数体')
  const body = src.slice(start, end)
  // 关键约束：补评失败必须是 return null，绝不能返回兜底分（否则又把假数据灌回统计）
  const nullReturns = (body.match(/return null/g) || []).length
  if (nullReturns < 3) throw new Error(`rescoreRounds 的失败分支应返回 null（找到 ${nullReturns} 处）`)
  if (/fallback:\s*true/.test(body)) throw new Error('rescoreRounds 内不应出现兜底分')
  if (!/Math\.max\(1,\s*Math\.min\(10/.test(body)) throw new Error('补评分未做 1-10 钳制')
})
check('InterviewRound 模型有 score_fallback 字段', () => {
  const src = require('fs').readFileSync(path.join(root, 'models/InterviewRound.js'), 'utf8')
  if (!/score_fallback:\s*\{\s*type:\s*Boolean/.test(src)) throw new Error('缺少 score_fallback 字段')
})
check('processAnswer 落库时标记兜底分', () => {
  const src = require('fs').readFileSync(path.join(root, 'services/interviewService.js'), 'utf8')
  if (!/score_fallback:\s*!!aiResult\.fallback/.test(src)) throw new Error('未写入 score_fallback')
})
check('scoreService 补评 + 剔除 + 降级标记齐备', () => {
  const src = require('fs').readFileSync(path.join(root, 'services/scoreService.js'), 'utf8')
  if (!/aiService\.rescoreRounds\(/.test(src)) throw new Error('未调用补评')
  if (!/!r\.score_fallback/.test(src)) throw new Error('scoredRounds 未排除兜底轮')
  if (!/scoringDegraded/.test(src)) throw new Error('缺少降级判定')
  if (!/scoring_degraded:\s*scoringDegraded/.test(src)) throw new Error('未落库 scoring_degraded')
  if (!/unscored_rounds:/.test(src)) throw new Error('未落库 unscored_rounds')
  // 补评必须在计算 scoredRounds 之前执行，否则补回来的分不参与本轮统计
  const iRescore = src.indexOf('aiService.rescoreRounds(')
  /* 字面量不能钉死 `const scoredRounds = rounds.filter`：
     「仅自我介绍轮」的回填分支把声明改成了 let（后面还有一次赋值），
     顺序契约没变，钉死关键字会让守卫在正确的代码上长红。
     这里只认「第一次声明 scoredRounds」这个位置，const / let 都接受。 */
  const mScored = src.match(/(?:const|let)\s+scoredRounds\s*=\s*/)
  const iScored = mScored ? mScored.index : -1
  if (iRescore < 0 || iScored < 0 || iRescore > iScored) {
    throw new Error(`补评必须早于 scoredRounds 计算（rescore@${iRescore} scored@${iScored}）`)
  }
})
check('ScoreReport 模型有降级字段', () => {
  const src = require('fs').readFileSync(path.join(root, 'models/ScoreReport.js'), 'utf8')
  if (!/scoring_degraded:\s*\{\s*type:\s*Boolean/.test(src)) throw new Error('缺少 scoring_degraded')
  if (!/unscored_rounds:\s*\{\s*type:\s*Number/.test(src)) throw new Error('缺少 unscored_rounds')
})

console.log('防回归静态断言（额度 / 锁 / 错误码）:')
check('每日额度统计失败时不得 fail-open', () => {
  const src = require('fs').readFileSync(path.join(root, 'utils/dailyQuota.js'), 'utf8')
  // catch 分支必须返回 remaining: 0 + degraded 标记，不能把 limit 当 remaining 放行
  const catchBody = src.slice(src.indexOf('catch (e)'), src.indexOf('const remaining = Math.max'))
  if (!/remaining:\s*0/.test(catchBody)) throw new Error('count 失败时未返回 remaining:0（限流会失效）')
  if (!/degraded:\s*true/.test(catchBody)) throw new Error('降级未标记 degraded，前端会误显示「次数已用完」')
  if (/remaining:\s*DAILY_INTERVIEW_LIMIT/.test(catchBody)) throw new Error('检测到 fail-open 写法')
})
check('作答锁 TTL 与报告锁一致（300s）', () => {
  const src = require('fs').readFileSync(path.join(root, 'services/interviewService.js'), 'utf8')
  const seg = src.slice(src.indexOf('exports.processAnswer'), src.indexOf('const _processAnswer'))
  // 最坏链路 = 首次 callChat 120s + JSON 解析失败重试 callChat 120s + 内容安全，180s 不够
  if (!/withLock\(/.test(seg)) throw new Error('processAnswer 未使用分布式锁')
  if (!/300000/.test(seg)) throw new Error('作答锁 TTL 未对齐 300000（锁会提前释放导致并发写库）')
})
check('额度降级的错误码有对应的响应分支', () => {
  const src = require('fs').readFileSync(path.join(root, 'controllers/interviewController.js'), 'utf8')
  if (!/QUOTA_CHECK_UNAVAILABLE/.test(src)) throw new Error('未处理降级码，会落到 500')
  // quota 查询接口在降级时不能下发 remaining=0（否则前端禁用开始按钮）
  if (!/if \(!q\.degraded\) data\.remaining = q\.remaining/.test(src)) {
    throw new Error('quota 接口降级时仍下发 remaining=0')
  }
})
check('history_summary 包含追问答案', () => {
  const src = require('fs').readFileSync(path.join(root, 'services/interviewService.js'), 'utf8')
  if (!/追问Q:/.test(src) || !/r\.follow_ups/.test(src)) {
    throw new Error('历史摘要未拼入 follow_ups，AI 会误判追问轮「未回答」')
  }
})

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`)
process.exit(fails === 0 ? 0 : 1)
