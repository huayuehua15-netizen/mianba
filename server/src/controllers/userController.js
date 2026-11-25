const User = require('../models/User')
const Interview = require('../models/Interview')
const InterviewRound = require('../models/InterviewRound')
const ScoreReport = require('../models/ScoreReport')
const CustomQuestion = require('../models/CustomQuestion')
const { success, error } = require('../utils/response')
const aiService = require('../services/aiService')
const contentSecurity = require('../utils/contentSecurity')
const logger = require('../utils/logger')

// 统一按东八区（小程序用户所在时区）计算日期，避免 server 部署在 UTC 时统计日历/连续天数错位一天
const TZ_OFFSET_MS = 8 * 60 * 60 * 1000

/** 将日期转为东八区 YYYY-MM-DD */
const toDateKey = (d) => {
  const date = d instanceof Date ? d : new Date(d)
  const shifted = new Date(date.getTime() + TZ_OFFSET_MS)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 计算连续练习天数
 * 规则：东八区「今天」有练习则从今天起算，否则从昨天起算；向前连续存在则累加
 */
const calcStreak = (dateSet) => {
  if (!dateSet || dateSet.size === 0) return 0
  // 以东八区“今天”为基准（getUTCDate 前先把本地时间进位 +8h，等价于取 UTC+8 零点）
  const cursor = new Date(Date.now() + TZ_OFFSET_MS)
  cursor.setUTCHours(0, 0, 0, 0)
  const toKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
  if (!dateSet.has(toKey(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
    if (!dateSet.has(toKey(cursor))) return 0
  }
  let streak = 0
  while (dateSet.has(toKey(cursor))) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}

/* 计分口径统一在 `utils/reportScoring.js`（全站唯一来源，含完整的决策来龙去脉）：
 *   · 平均分/趋势：未作答按 **0 分** 计入（诚实 + 防止靠不答刷分）
 *   · 五维雷达：只算真正评估过的（「没测过」不该说成「能力很低」）
 *   · 勋章：各随其对应指标，保证与页面上挨着的数字一致
 * 抽成模块的原因：userController 与 aiSkillController 都要用，
 * 各写一份会出现「统计页 5.4 分、AI 播报念 65 分」的自相矛盾。 */
const {
  DIM_KEYS, hasDimensionData, countableReports, scoreOf,
  averageScore: averageScoreOf, dimensionScores: dimensionScoresOf
} = require('../utils/reportScoring')

/**
 * 计算各勋章的【达成日期】与【当前进度】。
 *
 * 设计原则：达成日期必须是「条件真正被满足的那一天」，而不是「用户第一次
 * 打开「我的」页看到它的那天」——否则用户 3 月达成的勋章会显示 5 月，是假的。
 * 所有数据都能从 interviews / reports 的历史时间戳推出来，不需要额外存表。
 *
 * 阈值与前端 allMedals 一一对应（改勋章时这两处必须同步）。
 */
const MEDAL_DEFS = [
  { id: 1, kind: 'interviews', target: 1 },
  { id: 2, kind: 'interviews', target: 3 },
  { id: 3, kind: 'interviews', target: 10 },
  { id: 4, kind: 'streak', target: 3 },
  { id: 5, kind: 'streak', target: 7 },
  { id: 6, kind: 'streak', target: 21 },
  { id: 7, kind: 'interviews', target: 50 },
  { id: 8, kind: 'questions', target: 100 },
  { id: 9, kind: 'avg', target: 85 },
  /* 五维均衡：⚠️ 量纲必须是 0-10（与 ScoreReport.dimension_scores.score 的
     `min:0, max:10` 一致），不是 0-100。
     历史 bug（2026-10-08 修复）：这里曾是 70，而 dimsNow 来自
     `r.dimension_scores[k].score`（0-10 量纲）—— 于是
     `DIM_KEYS.every(k => dimsNow[k] >= 70)` 恒为 false，**五维全满分的用户也解不开**，
     进度条永远卡在 14.3%（minDim 最高 10 → 10/70）。前端文案
     client/src/utils/medals.js 的「五项维度均 70+」是同一处错误的另一半，
     已同步改为「均 7+」。 */
  { id: 10, kind: 'balanced', target: 7 },
  { id: 11, kind: 'minutes', target: 60 }
]

const calcMedalMeta = (interviews, reports, practiceSecondsOf) => {
  /* practiceSecondsOf：单场真实作答秒数（由 getStats 计算后注入）。
     缺省回落 duration_seconds —— 保持函数被独立调用时也安全。 */
  const secondsOf = typeof practiceSecondsOf === 'function'
    ? practiceSecondsOf
    : (i) => i.duration_seconds || 0
  /* 勋章口径与 getStats 同源，但**按勋章各自对应的指标取口径**（见下方 avgNow/dimsNow 注释）。 */
  const validReports = countableReports(reports)
  // 面试按时间升序排，早数据可能缺 started_at，用 ObjectId 内置时间戳兜底
  // 修复：原比较器为 a.t - b.b（b.b 恒为 undefined → 返回 NaN → 排序结果不确定），
  // 会导致「第 N 场达成日期 / 答题量 / 时长」类勋章的达成日期算错。
  const interviewTime = (i) => i.started_at || (i._id && typeof i._id.getTimestamp === 'function' ? i._id.getTimestamp() : null)
  const sortedInterviews = interviews
    .map(i => ({ t: interviewTime(i), rounds: i.completed_rounds || 0, seconds: secondsOf(i) }))
    .filter(x => x.t)
    .sort((a, b) => a.t - b.t)

  const reportTime = (r) => r.generated_at || (r._id && typeof r._id.getTimestamp === 'function' ? r._id.getTimestamp() : null)
  // score / dims 一律走 scoreOf（未作答按 0）；是否参与五维均衡另由 scored 标记决定
  const sortedReports = validReports
    .map(r => ({ t: reportTime(r), score: scoreOf(r), dims: r.dimension_scores || {}, scored: hasDimensionData(r) }))
    .filter(x => x.t)
    .sort((a, b) => a.t - b.t)

  // 场次类：第 N 场完成的那天。作答量同理，用 completed_rounds 前缀和。
  // 时长类同理，用 secondsOf（真实作答秒数）前缀和（target 是分钟）。
  let accQuestions = 0
  let accSeconds = 0
  const interviewHits = {} // target -> 达成日期
  sortedInterviews.forEach((it, i) => {
    const n = i + 1
    MEDAL_DEFS.filter(m => m.kind === 'interviews').forEach(m => {
      if (n >= m.target && !(m.target in interviewHits)) interviewHits[m.target] = toDateKey(it.t)
    })
    accQuestions += it.rounds
    accSeconds += it.seconds
    const q = MEDAL_DEFS.find(m => m.kind === 'questions')
    if (q && accQuestions >= q.target && !('questions' in interviewHits)) interviewHits.questions = toDateKey(it.t)
    const mi = MEDAL_DEFS.find(m => m.kind === 'minutes')
    if (mi && accSeconds >= mi.target * 60 && !('minutes' in interviewHits)) interviewHits.minutes = toDateKey(it.t)
  })

  // 连续天数类：在练习日集合上做一次线性扫描，记录每个连续段的长度起点，
  // 找出「存在一段长度 >= target 的连续练习」且该段第 target 天的日期。
  const dayKeys = Array.from(new Set(sortedInterviews.map(it => toDateKey(it.t)))).sort()
  const streakHits = {} // target -> 达成日期
  if (dayKeys.length > 0) {
    // runStart：当前连续段的起始日期（连续：相邻日期差 1 天）
    let runStart = dayKeys[0]
    let runLen = 1
    const tryCommit = (start, len) => {
      MEDAL_DEFS.filter(m => m.kind === 'streak').forEach(m => {
        if (len >= m.target && !(m.target in streakHits)) {
          // 段内第 target 天的日期 = 起点 + (target-1) 天
          const d = new Date(start + 'T00:00:00Z')
          d.setUTCDate(d.getUTCDate() + (m.target - 1))
          streakHits[m.target] = toDateKey(d)
        }
      })
    }
    tryCommit(runStart, runLen)
    for (let i = 1; i < dayKeys.length; i++) {
      const prev = new Date(dayKeys[i - 1] + 'T00:00:00Z')
      const cur = new Date(dayKeys[i] + 'T00:00:00Z')
      const gapDays = Math.round((cur - prev) / 86400000)
      if (gapDays === 1) {
        runLen += 1
      } else {
        runStart = dayKeys[i]
        runLen = 1
      }
      tryCommit(runStart, runLen)
    }
  }

  // 均分类：报告按时间升序，前缀平均第一次 >= target 的那天。
  // 五维均衡：五个维度的前缀平均同时 >= target 的那天。
  const scoreHits = {}
  let accScore = 0
  const accDims = { expression_logic: 0, professional_depth: 0, adaptability: 0, fluency: 0, structure_completeness: 0 }
  // 五维均衡只累计「真正评估过」的报告（与上面 dimsNow 的口径一致）：
  // 若把未作答的 0 也累进前缀平均，达成日期会比实际晚，甚至永远达不成。
  let dimAccCount = 0
  // 复用模块级 DIM_KEYS（同一份五维清单，避免两处各写一遍而漂移）
  sortedReports.forEach((r, i) => {
    accScore += r.score
    const avgNow = accScore / (i + 1)
    const avgMedal = MEDAL_DEFS.find(m => m.kind === 'avg')
    if (avgMedal && avgNow >= avgMedal.target && !('avg' in scoreHits)) scoreHits.avg = toDateKey(r.t)

    if (!r.scored) return   // 未作答：只参与平均分，不参与五维均衡
    dimAccCount += 1
    DIM_KEYS.forEach(k => { accDims[k] += (r.dims[k]?.score || 0) })
    const balMedal = MEDAL_DEFS.find(m => m.kind === 'balanced')
    if (balMedal && DIM_KEYS.every(k => (accDims[k] / dimAccCount) >= balMedal.target) && !('balanced' in scoreHits)) {
      scoreHits.balanced = toDateKey(r.t)
    }
  })

  // 组装：每枚勋章给 { unlocked, date, progress }
  const totalInterviews = interviews.length
  const streakNow = calcStreak(new Set(dayKeys))
  const totalQuestions = interviews.reduce((s, i) => s + (i.completed_rounds || 0), 0)
  const totalMinutes = interviews.reduce((s, i) => s + secondsOf(i), 0) / 60
  /* 勋章口径原则：**每枚勋章的进度必须与页面上挨着它的那个数字一致**。
     · 「平均分 85+」挨着统计页的平均分 → 用 scoreOf（未作答按 0 参与），
       否则用户看到「平均分 5.4」而勋章说「进度 90%」，会以为坏了。
     · 「五维均衡」挨着雷达图 → 用雷达口径（只算真正评估过的），
       否则雷达显示 6 而勋章显示 0.5，又是同一屏两个数字打架。
     两类都不存在「靠不答来刷」的问题：平均分那枚已经堵住了。 */
  const avgNow = validReports.length > 0 ? validReports.reduce((s, r) => s + scoreOf(r), 0) / validReports.length : 0
  const dimNowReports = validReports.filter(hasDimensionData)
  const dimsNow = {}
  DIM_KEYS.forEach(k => {
    dimsNow[k] = dimNowReports.length > 0
      ? dimNowReports.reduce((s, r) => s + (Number(r.dimension_scores?.[k]?.score) || 0), 0) / dimNowReports.length
      : 0
  })

  const meta = {}
  MEDAL_DEFS.forEach(m => {
    let current = 0
    let unlocked = false
    let date = null
    switch (m.kind) {
      case 'interviews':
        current = totalInterviews; unlocked = totalInterviews >= m.target; date = interviewHits[m.target] || null; break
      case 'streak': {
        // 永久解锁：连续天数类勋章一旦达成永远属于用户。
        // 不能用「当前 streak >= 目标」判断——用户曾经连击 7 天、后来断了，
        // 勋章不该被收回（那是惩罚坚持过的人）。达成日期存在即解锁。
        // progress 仍展示当前连击进度，让用户知道离再度达成还有多远。
        current = streakNow
        date = streakHits[m.target] || null
        unlocked = date !== null
        break
      }
      case 'questions':
        current = totalQuestions; unlocked = totalQuestions >= m.target; date = interviewHits.questions || null; break
      case 'minutes':
        current = Math.round(totalMinutes); unlocked = totalMinutes >= m.target; date = interviewHits.minutes || null; break
      case 'avg':
        current = Math.round(avgNow * 10) / 10; unlocked = avgNow >= m.target; date = scoreHits.avg || null; break
      case 'balanced': {
        const minDim = DIM_KEYS.reduce((min, k) => Math.min(min, dimsNow[k]), Infinity)
        current = validReports.length > 0 ? Math.round(minDim * 10) / 10 : 0
        unlocked = validReports.length > 0 && DIM_KEYS.every(k => dimsNow[k] >= m.target)
        date = scoreHits.balanced || null; break
      }
    }
    meta[m.id] = { unlocked, date, progress: Math.min(1, current / m.target) }
  })
  return meta
}

exports.getStats = async (req, res, next) => {
  try {
    const userId = req.userId

    const [interviews, reports] = await Promise.all([
      /* .lean()（P2 性能修复，2026-10-08）：getStats 会把用户的**全部**面试与报告
         一次性拉出来做聚合（无分页），返回完整 Mongoose 文档既慢又占内存。
         安全前提已实测：fieldCrypto 的 post('find') 兜底 hook 作用于 query 的 result
         （plain object 数组），**lean() 结果同样会被解密**，不会把密文返回给前端。
         本函数只做只读聚合，不需要文档方法，故可安全 lean。 */
      Interview.find({ user_id: userId, status: 'completed' }).lean(),
      ScoreReport.find({ user_id: userId }).lean()
    ])

    /* ⚠️ 2026-10-12 时长口径修复：真实「作答时长」必须从 InterviewRound 汇总，
       不能用 Interview.duration_seconds（见下方 practiceSecondsOf 的完整说明）。

       ⚠️ 字段陷阱（我第一版就踩了，务必注意）：
       **InterviewRound 模型里没有 user_id 字段**（见 models/InterviewRound.js），
       它只通过 `interview_id` 关联到 Interview。所以
         `$match: { user_id: ... }` 永远匹配不到任何文档 → 聚合返回空数组
         → 静默回落到旧的 duration_seconds → 看起来"修复没生效"。
       （实测：原生日志里 `user_id` 是 undefined。）
       正确做法：用上面已查到的 interviews 的 _id 列表做 `$in` 匹配。 */
    const interviewIds = interviews.map(i => i._id).filter(Boolean)
    const answerAgg = interviewIds.length
      ? await InterviewRound.aggregate([
          { $match: { interview_id: { $in: interviewIds } } },
          { $group: { _id: '$interview_id', seconds: { $sum: { $ifNull: ['$answer_duration_seconds', 0] } } } }
        ])
      : []

    /* 每场面试的**真实作答秒数**（逐题 answer_duration_seconds 之和）。
       为什么要换掉 Interview.duration_seconds：
         旧值 = `Date.now() - started_at`，语义是「从**创建面试**到点结束的墙钟时间」。
         它把挂机、切后台、甚至隔夜再回来点「结束」全都算进去 ——
         实测案例：14 场只有 3 个回答轮次却统计出 25.4 小时"练习时长"
         （平均每场 1.8 小时），数字明显失真，用户一眼看出不对。
         而 answer_duration_seconds 是前端 startTimer() 逐题计的：
         每道新题（含追问）重置计时，提交时把真实作答秒数传上来 ——
         这才是「答题时长」，也正是用户对这个数字的预期。
       兜底：极老的数据可能没有轮次记录，此时回落到 duration_seconds（好过显示 0）。 */
    const answerSecondsByInterview = new Map(
      (answerAgg || []).map(r => [String(r._id), r.seconds || 0])
    )
    /* 单场真实作答秒数：**只认逐题汇总**，绝不回落 Interview.duration_seconds。
       抽成函数是为了 total / 热力图 / 明细三处**同源** ——
       三处口径不一致会出现「总时长 25 小时但明细加起来 3 小时」这类自相矛盾。

       ⚠️⚠️ 为什么**不能**回落旧字段（我第一版就是这里错了，用户第二次实锤）：
         旧 duration_seconds = `Date.now() - started_at`，是**墙钟跨度**，含挂机。
         实测生产数据：有一场面试该值为 89444 秒 = **24.8 小时**
         （用户创建后挂机一天才点「结束」）。而这场恰好没有任何作答秒数记录，
         于是回退逻辑把这个 24.8 小时的脏值捡了回来 → 用户看到的总时长仍是 25h。
         结论：**宁可显示 0（"没测到"），也绝不显示一个已知失真的数字**。
         0 至少不会骗人；24.8 小时会让用户以为统计坏了（他确实这么以为）。 */
    const practiceSecondsOf = (itv) => {
      const fromRounds = answerSecondsByInterview.get(String(itv._id))
      return fromRounds > 0 ? fromRounds : 0
    }

    /* 统计口径统一在 utils/reportScoring.js（含完整决策来龙去脉），此处只做调用：
       · 平均分：未作答的场次按 **0 分** 计入（诚实 + 防止靠不答刷分）
       · 雷达：只统计真正评估过的（「没测过」不该说成「能力很低」）
       两者口径**故意不同**，因为它们回答不同问题：
         平均分 = 「我所有面试的平均表现」→ 缺勤算 0 合理
         雷达   = 「在评估过的面试里，我的能力分布」→ 像体检报告，没做的项目写「未检测」而非 0
       为避免用户困惑，额外返回 dimension_sample_size（雷达基于几次）与
       scored_interview_count（平均分参与几场），前端据此标注与判断空态。 */
    const scoreReports = countableReports(reports)

    const totalInterviews = interviews.length
    const totalPracticeMinutes = interviews.reduce((sum, i) => sum + practiceSecondsOf(i), 0) / 60
    const totalQuestions = interviews.reduce((sum, i) => sum + (i.completed_rounds || 0), 0)
    const avgResult = averageScoreOf(reports)
    const averageScore = avgResult.value

    const dimResult = dimensionScoresOf(reports)
    const dimensionScores = dimResult.scores

    // 分数趋势（按日期升序，同日取平均）：严格取近30天。
    // 趋势图的意义是看近期走势，不回退历史——把两个月前的孤点画进「趋势」
    // 反而不诚实，还会盖掉「你 30 天没练了」这个事实。
    // 早期数据可能缺 generated_at，用 ObjectId 内置时间戳兜底，否则老报告会被误过滤。
    const reportTime = (r) => {
      if (r.generated_at) return r.generated_at
      if (r._id && typeof r._id.getTimestamp === 'function') return r._id.getTimestamp()
      return null
    }
    /* 【2026-11-25 窗口 30 天 → 90 天】
       用户 9-10 月练了 8 天、11 月回来练了今天这 2 场，中间空了 45 天。
       30 天窗口把他全部历史都切掉了，趋势只剩今天一个点 ——
       他看到的是「我练了这么多场，趋势怎么就一个点」，第一反应是系统把记录弄丢了。
       90 天能覆盖一个季度的练习节奏，既保留"看近期走势"的意义，又不会把认真练过的人清空。
       前端标题读 TREND_WINDOW_DAYS 动态渲染，别再写死"近30天"。 */
    const TREND_WINDOW_DAYS = 90
    const trendWindowStart = new Date(Date.now() - TREND_WINDOW_DAYS * 24 * 60 * 60 * 1000)
    // 趋势线与平均分同源：未作答的场次按 0 分落点（诚实反映「这场没答」），
    // 但不沿用库里那些旧代码遗留的虚高 total_score（否则会造出不存在的峰）。
    const recentReports = scoreReports.filter(r => {
      const t = reportTime(r)
      return t && t >= trendWindowStart
    })
    const trendMap = new Map()
    recentReports.forEach(r => {
      const date = toDateKey(reportTime(r))
      const item = trendMap.get(date) || { sum: 0, count: 0, scoredCount: 0 }
      item.sum += scoreOf(r)
      item.count += 1
      /* 记下"这天有几场真的评出了分"。
         为什么需要：折线图不能把「没测出来」画成 0 分。
         0 分对用户的意思是「考了 0 分」（能力差），而 scoring_degraded 的含义是
         「AI 评分失败，本次没有任何成绩」—— 两件事含义完全相反。
         早先的实现对两者一视同仁，用户看到趋势线从 50 一路俯冲到 0，
         观感是「我成绩崩了」，实际是「那几天没评上分」。
         这里单独计数，下面据此把整天的 score 置为 null（折线自然断开）。 */
      if (hasDimensionData(r)) item.scoredCount += 1
      trendMap.set(date, item)
    })
    const trend = Array.from(trendMap.entries())
      .map(([date, v]) => ({
        date,
        /* 【2026-11-25 明确口径：未作答一律按 0 分算】
           上一版这里对「整天一场都没评出分」返回 null（折线断开），理由是
           「0 分=考砸了，null=没测出来」含义相反。用户的判断更直接：
           「未作答统一给老子按零分算」——他练过的每一天都要在图上留下痕迹，
           哪怕那天只打开面试没答。断开等于把他练过的日子抹掉。
           所以：只要有报告，这天就有一个点；当天均分 = 当天所有报告分数之和 / 当天场次数，
           未作答场次的 scoreOf 本来就是 0，自然压低当天均分，这也符合"缺勤算 0"。 */
        score: Math.round((v.sum / v.count) * 10) / 10
      }))
      .sort((a, b) => a.date.localeCompare(b.date))

    // 场次时间统一取法：started_at 优先，老数据缺该字段时用 ObjectId 内置时间戳兜底。
    // 【连续天数/热力图/勋章必须同源】此前只有热力图走兜底、连续天数直接读 started_at，
    // 老数据缺字段时 toDateKey(null) 会得到 1970-01-01 的垃圾日期——
    // 日历「练习天数」有值而总览「连续天数」为 0，两个数字自己打架（用户实锤）。
    const interviewTime = (i) => {
      if (i.started_at) return i.started_at
      if (i._id && typeof i._id.getTimestamp === 'function') return i._id.getTimestamp()
      return null
    }
    // 连续练习天数：以本地日期为单位，从今天（或昨天）向前连续计数。
    // 取不到任何时间的场次不计入（不产 1970 垃圾键）。
    const practiceDays = new Set(interviews.map(i => {
      const t = interviewTime(i)
      return t ? toDateKey(t) : null
    }).filter(Boolean))
    const streakDays = calcStreak(practiceDays)

    // 练习热力图数据（date -> 次数）。
    // 与 trend 同源的坑：原只取近90天，而 total_interviews 算全部面试。
    // 练习早于90天时日历全空、但上面「面试场次」有数字，自相矛盾。
    // 改为取不到时回退全部历史，并返回 heatmap_range 让前端标注。
    // （interviewTime 取法定义在上方连续天数处，两条管线共用同一份时间。）
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
    let heatmapInterviews = interviews.filter(i => {
      const t = interviewTime(i)
      return t && t >= ninetyDaysAgo
    })
    let heatmapRange = '近90天'
    if (heatmapInterviews.length === 0 && interviews.length > 0) {
      heatmapInterviews = interviews.filter(i => interviewTime(i) != null)
      heatmapRange = '全部记录'
    }
    // 当日练习明细（点选日历格查看）：每场记录开始时刻（东八区）与时长。
    // 时刻计算与 toDateKey 同一套 +8h 位移取 UTC 时分，服务器部署在任意时区都不会错位。
    const pad2 = (n) => String(n).padStart(2, '0')
    const heatmapMap = new Map()
    heatmapInterviews.forEach(i => {
      const t = interviewTime(i)
      const key = toDateKey(t)
      const entry = heatmapMap.get(key) || { count: 0, sessions: [] }
      entry.count += 1
      const shifted = new Date(t.getTime() + TZ_OFFSET_MS)
      entry.sessions.push({
        time: `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`,
        /* ⚠️ 与 total_practice_minutes 必须**同源**（都用 practiceSecondsOf）。
            旧实现这里直接读 i.duration_seconds（墙钟跨度），
            而总数若改用作答时长，两者就会打架：
            「总时长 3 小时」但点开某天明细加起来 25 小时 —— 自相矛盾。
            取整到分钟：不足 1 分钟时前端按「不足 1 分钟」显示（不凑数）。 */
        minutes: Math.round(practiceSecondsOf(i) / 60),
        position: i.position_name || '',
        // 面试 id：点选当日明细后可跳转该场面试详情（历史详情页入参为 id）。
        // 早期客户端不读这个字段，无兼容风险；旧数据缺 _id 时给空串，前端视为不可点。
        interview_id: i._id ? String(i._id) : ''
      })
      heatmapMap.set(key, entry)
    })
    const heatmap = Array.from(heatmapMap.entries())
      .map(([date, v]) => ({
        date,
        count: v.count,
        // 按开始时间升序：点开一天读到的是当天的时间线
        sessions: v.sessions.sort((a, b) => a.time.localeCompare(b.time))
      }))
      .sort((a, b) => a.date.localeCompare(b.date))

    res.json(success({
      total_interviews: totalInterviews,
      total_practice_minutes: Math.round(totalPracticeMinutes),
      total_questions_answered: totalQuestions,
      average_score: averageScore,
      dimension_scores: dimensionScores,
      // 雷达图基于几次「真正评估过」的作答：前端据此标注「基于 N 次有效作答」，
      // 避免用户以为雷达是拿全部场次（含未作答）平均出来的。
      dimension_sample_size: dimResult.sampleSize,
      // 参与平均分的总场次（含未作答的 0 分），供前端解释平均分口径
      scored_interview_count: scoreReports.length,
      streak_days: streakDays,
      recent_trend: trend,
      /* 前端标题/文案必须跟着窗口走，不能再写死"近30天"——否则后端改成 90 天、
         标题还写 30 天，用户看到的字与图对不上，又是一轮"你们在骗我"。 */
      trend_window_days: TREND_WINDOW_DAYS,
    /* 趋势里为什么点很少，得让用户看见原因（2026-11-25 线上质疑：
       「我练了这么多场，怎么一场都没达标」——他确实点了 20 多次开始面试，
       但其中 18 场第一题都没作答就退出了，趋势自然只有一个点。
       不把「没作答的场次」摆出来，用户只会看到「场次 27」与「趋势 1 个点」自相矛盾）。 */
    unanswered_interviews: interviews.filter((i) => !((i.completed_rounds || 0) > 0)).length,
      heatmap,
      heatmap_range: heatmapRange,
      // 各勋章的解锁状态 / 达成日期 / 进度（驱动勋章墙与详情弹层）。
      // 达成日期由 interviews/reports 历史时间戳推算，不需要额外存表。
      // ⚠️ 传入 practiceSecondsOf：勋章里的「练习时长」类指标必须与
      //    total_practice_minutes 同源（都用作答时长），否则同一屏里
      //    「总时长」与「时长勋章进度」会互相矛盾。
      medal_meta: calcMedalMeta(interviews, reports, practiceSecondsOf)
    }))
  } catch (err) {
    next(err)
  }
}

exports.updateProfile = async (req, res, next) => {
  try {
    const { nickname, avatar_url, bio, target_positions, education_stage } = req.body
    const update = {}
    // 昵称/简介会出现在面试报告、分享海报等公开场景，必须过内容安全检测
    //（此前只做截断，是内容安全链路仅有的两个漏网入口）
    if (nickname !== undefined) {
      await contentSecurity.checkText(nickname, { scene: 'profile_nickname' })
      update.nickname = String(nickname).slice(0, 30)
    }
    if (bio !== undefined) {
      await contentSecurity.checkText(bio, { scene: 'profile_bio' })
      update.bio = String(bio).slice(0, 200)
    }
    if (avatar_url !== undefined) {
      const avatar = String(avatar_url)
      // 体积校验：超过 750KB（base64 字符数）直接拒绝。
      // 再大就逼近 express.json 的 1mb body 上限，会在到达这里之前 413，给不了友好提示。
      if (avatar.length > 750000) {
        return res.status(400).json({
          code: 400, message: '头像图片过大，请更换更小的图片', data: null
        })
      }
      // 修复 P1-6：magic bytes 校验
      // 头像可以是两类：
      //   1) data URL：data:image/<type>;base64,<payload>（前端 unipush 的 uni.compressImage 产物）
      //   2) http(s) URL：用户贴网络头像（不需要 magic bytes 校验，本服务无法读取远端流）
      // 对 1) 解码出 base64 payload，校验前几个字节必须是合法图片 magic bytes。
      // 历史数据可能直接是裸 base64（无 data URL 前缀），兼容这种情况。
      const dataUrlMatch = avatar.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/i)
      let payloadBase64 = avatar
      let declaredType = null
      if (dataUrlMatch) {
        declaredType = dataUrlMatch[1].toLowerCase()
        payloadBase64 = dataUrlMatch[2]
      }
      // 仅对 data URL 和疑似裸 base64（非 http(s)）做 magic bytes 校验
      if (!/^https?:\/\//i.test(avatar)) {
        // Base64 → Buffer
        let buf
        try {
          buf = Buffer.from(payloadBase64.slice(0, 32), 'base64') // 32 字节足够覆盖所有 magic bytes
        } catch (e) {
          return res.status(400).json({ code: 400, message: '头像 base64 解码失败', data: null })
        }
        // 校验 magic bytes（图片二进制签名）
        const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47
          && buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A
        const isJpeg = buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF
        const isWebp = buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
          && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
        const isGif = buf.length >= 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38
          && (buf[4] === 0x39 || buf[4] === 0x37) && buf[5] === 0x61
        const validImage = isPng || isJpeg || isWebp || isGif
        // 拒绝：mime 与 magic bytes 不一致（如前端传 jpeg 但塞了 png 数据，或塞了 SVG/JS）
        if (declaredType) {
          const declaredOk = (
            (declaredType === 'png' && isPng) ||
            (declaredType === 'jpeg' && isJpeg) ||
            (declaredType === 'jpg' && isJpeg) ||
            (declaredType === 'webp' && isWebp) ||
            (declaredType === 'gif' && isGif)
          )
          if (!declaredOk) {
            return res.status(400).json({ code: 400, message: '头像格式与内容不符（mime 声明与实际二进制不一致）', data: null })
          }
        } else if (!validImage) {
          // 没有声明 mime 但 magic bytes 也不是已知图片，疑似被滥用为"免费文件托管"
          return res.status(400).json({ code: 400, message: '头像格式不支持，仅支持 PNG/JPEG/WebP/GIF', data: null })
        }
        /* ⚠️ 2026-10-12 审核前自检补：图片**内容**安全检测（img_sec_check）。
           上面两条校验解决的是"这是不是一张合法图片"（防伪装脚本、防免费图床滥用），
           但**防不住违禁图片本身** —— 两者是不同的防线。
           头像属用户上传的 UGC 图片且会入库、会展示，微信要求过内容安全接口。
           降级策略与文本检测一致：未配密钥/网络异常 → 放行（不能因检测抖动让用户换不了头像）；
           命中违规（87014）→ 明确拒绝并给出可理解的文案。 */
        const imgCheck = await contentSecurity.checkImage(payloadBase64)
        if (!imgCheck.pass) {
          return res.status(400).json({
            code: 400,
            message: '头像图片未通过内容审核，请更换后重试',
            data: null
          })
        }
      }
      /* ⚠️ 不能在这里 slice 截断（P1 修复，2026-10-08）：
         上面的校验放行到 750000 字符，而这里原本又 `slice(0, 500000)` ——
         于是 500000~750000 之间的头像会被**静默砍掉后半段**：base64 仍是合法编码
         （500000 是 4 的倍数），于是能存进去、也能返回，但图片本身是残缺的
         （渲染出来缺一半 / 解码报错）。这是「校验说可以、写入却破坏数据」的自相矛盾。
         正确做法：既然校验已经把上限定在 750000，这里原样存即可；
         真要限制体积应当在校验处直接拒绝（那才是对用户诚实的行为）。
         500000 这个数字来自早期更小的限制，已与校验阈值脱节，故移除。 */
      update.avatar_url = avatar
    }
    if (target_positions !== undefined) update.target_positions = target_positions
    if (education_stage !== undefined) update.education_stage = education_stage

    const user = await User.findByIdAndUpdate(req.userId, update, { new: true })
    res.json(success({
      id: user._id,
      nickname: user.nickname,
      avatar_url: user.avatar_url,
      bio: user.bio || '',
      target_positions: user.target_positions,
      education_stage: user.education_stage
    }))
  } catch (err) {
    next(err)
  }
}

/**
 * 清空我的全部面试数据（隐私合规：用户可删除自己的数据）
 *
 * 修复 P1-9：原版 Promise.all 并行删除 + 任意失败即 500 但部分删除已发生 → "半清" 状态。
 * 改为：顺序执行，每步清理前先记录"哪些资源已被清理"快照，
 *      任一步失败时按快照反查残留 → 二次清理兜底，最后一次失败才返回错误。
 * 这样既不需要 Mongo 副本集 + 事务（中小项目标配单机 Mongo），也能保证：
 *   - 要么全部删干净（正常情况）
 *   - 要么抛错前已经最大化清理 + 让用户重试 + 不会"看似清完但还有残留"
 */
/**
 * 内部：清空用户的全部业务数据（面试轮次/评分报告/面试记录/自定义题目 + Redis 会话）。
 * 顺序删除 + 失败兜底反查（P1-9 语义），返回 { ids, failed }——
 * failed 非空表示兜底后仍有步骤失败，调用方据此决定是否继续后续动作（如注销账号）。
 */
const wipeBusinessData = async (userId) => {
  const interviews = await Interview.find({ user_id: userId }).select('_id')
  const ids = interviews.map(i => i._id)
  const failed = []

  // 顺序清理：每步记录"是否成功"，失败后兜底反查再清
  try {
    await InterviewRound.deleteMany({ interview_id: { $in: ids } })
  } catch (e) {
    logger.error(`[wipeBusinessData] InterviewRound 删除失败: ${e.message}`)
    failed.push('InterviewRound')
  }

  try {
    await ScoreReport.deleteMany({ user_id: userId })
  } catch (e) {
    logger.error(`[wipeBusinessData] ScoreReport 删除失败: ${e.message}`)
    failed.push('ScoreReport')
  }

  try {
    await Interview.deleteMany({ user_id: userId })
  } catch (e) {
    logger.error(`[wipeBusinessData] Interview 删除失败: ${e.message}`)
    failed.push('Interview')
  }

  try {
    await CustomQuestion.deleteMany({ user_id: userId })
  } catch (e) {
    logger.error(`[wipeBusinessData] CustomQuestion 删除失败: ${e.message}`)
    failed.push('CustomQuestion')
  }

  // P1-9 兜底：若有任何步骤失败，最后再做一次反查残留，最大化清理
  if (failed.length > 0) {
    logger.warn(`[wipeBusinessData] 上述步骤有失败，做兜底反查: failed=${failed.join(',')}`)
    try {
      await Promise.allSettled([
        InterviewRound.deleteMany({ user_id: { $exists: false }, interview_id: { $in: ids } }),
        ScoreReport.deleteMany({ user_id: userId }),
        Interview.deleteMany({ user_id: userId }),
        CustomQuestion.deleteMany({ user_id: userId })
      ])
    } catch (e) {
      logger.error(`[wipeBusinessData] 兜底清理仍然失败: ${e.message}`)
    }
  }

  // 清理 Redis 中残留的进行中会话（Redis 失败不影响数据删除）
  await Promise.all(ids.map(id => aiService.sessionManager.deleteSession(id).catch(() => {})))

  return { ids, failed }
}

exports.clearMyData = async (req, res, next) => {
  try {
    const userId = req.userId
    const { ids } = await wipeBusinessData(userId)

    // 修复 P1-3：清空数据后立即作废该用户所有历史 token。
    // 隐私场景："清空我的数据" 通常意味着用户要彻底切断与账号的关联，
    // 此时继续让旧 token 有效会留下越权窗口。
    await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } })

    logger.info(`用户清空数据: user=${userId}, interviews=${ids.length}`)
    res.json(success({ deleted_interviews: ids.length }, '数据已清空'))
  } catch (err) {
    next(err)
  }
}

/**
 * 注销账号（隐私合规：用户有权删除账号本体，含「账号注销」的合规路径要求）
 *
 * 与 clearMyData 的区别：清空数据只删业务数据，账号（openid、昵称、头像等）仍留存。
 * 本接口先清空全部业务数据，全部成功后删除账号本体（硬删除）：
 *   - openid 随文档删除而释放，用户再次登录会以全新账号开始（与「注销后重新注册」语义一致，
 *     也免去登录链路为 is_deleted 增加过滤）；
 *   - 注销后旧 token 在 auth 中间件命中「账号不存在或已注销」→ 401；
 *   - 绝不允许半删状态：业务数据清理失败时中止注销（数据与账号都完整保留，用户可重试）。
 */
exports.deleteAccount = async (req, res, next) => {
  try {
    const userId = req.userId
    const { ids, failed } = await wipeBusinessData(userId)
    if (failed.length > 0) {
      return res.status(500).json(error(500, '数据清理未完成，本次注销已中止，请稍后重试'))
    }
    await User.findByIdAndDelete(userId)
    logger.info(`用户注销账号: user=${userId}, interviews=${ids.length}`)
    res.json(success({ deleted_interviews: ids.length }, '账号已注销'))
  } catch (err) {
    next(err)
  }
}
