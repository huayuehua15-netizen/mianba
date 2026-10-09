/**
 * 报告计分口径（全站唯一来源）
 *
 * ⚠️ 为什么单独抽成一个模块：这个口径被三个地方消费
 *   · `controllers/userController.js`（统计页 getStats + 勋章 calcMedalMeta）
 *   · `controllers/aiSkillController.js`（微信 AI 语音播报）
 *   · 将来的任何报告聚合
 * 如果各写一份，就会出现「统计页显示 5.4 分、AI 播报念 65 分」这种自相矛盾。
 *
 * ===== 口径的由来（2026-10-08 真机反馈 → 两轮修正，别改回去）=====
 *
 * 起因：用户真机看到五维显示 0.6 / 0.5，问「这是什么意思」。
 * 查线上 12 份报告，发现**只有 1 份有真实五维数据**，其余 11 份都没有：
 *   · 6 份 `total=35~45` 但 0 个作答轮、五维全 0
 *     → 旧代码「无评分轮次时回退 AI total_score」分支的产物
 *       （该分支已从 scoreService 移除，注释见其 §7.5.2）——**分数虚高且毫无依据**
 *   · 5 份 `total=0`、五维全 0 → 只答了自我介绍 / 未作答
 * 原实现把它们全部计入聚合：五维 `(7+0×11)/12 = 0.583 → 显示 0.6`（真实值被摊薄），
 * 且平均分 25.4 与五维加权和 5.5 对不上（同一屏两个数字打架）。
 *
 * 第一版修法（只统计有真实五维的）让平均分从 25.4 跳到 65 —— 用户随即质疑：
 *   **「如果用户这次面试就是答了 0 分呢？比如故意，或者进去不想答了直接结束」**
 * 这个质疑是对的：跳过坏场次就能保住高分，等于**刷分漏洞**。
 *
 * 决定性事实（`services/aiService.js` 的 `Math.max(1, Math.min(10, ...))`）：
 *   **只要用户答了题，单轮最低 1 分**，五维各 ≥1 → 加权总分最低约 10 分。
 *   所以「故意乱答」本来就计入平均、逃不掉；真正为 0 的只有「一个字都没答」。
 *
 * ===== 最终口径（两个指标故意不同，因为它们回答不同问题）=====
 *
 * | 指标 | 口径 | 理由 |
 * |---|---|---|
 * | 平均分 / 趋势 | 未作答按 **0 分** 计入 | 问的是「我所有面试的平均表现」，没答就是 0；且防止靠不答刷分 |
 * | 五维雷达 | 只算**真正评估过**的 | 问的是「在评估过的面试里我的能力分布」；用 N 个「没测过」稀释 1 个「测过」，等于把「没测到」说成「能力很低」 |
 * | 勋章进度 | 各随其对应指标 | 「平均分 85+」跟着平均分、「五维均衡」跟着雷达，保证与页面上挨着的数字一致 |
 *
 * 类比：平均分像出勤率（缺勤算 0 合理），雷达像体检报告（没做的项目应写「未检测」而非 0）。
 *
 * 两类都**排除 `scoring_degraded`**（AI 故障导致没评上分）——那是我们的错，不能让用户背。
 */

/** 五个能力维度（与 ScoreReport.dimension_scores 的 key、前端标签一一对应） */
const DIM_KEYS = ['expression_logic', 'professional_depth', 'adaptability', 'fluency', 'structure_completeness']

/**
 * 该报告是否有真实评估结果。
 *
 * 判据：`scoreService.calcDimensionAverages` 只有在**没有任何可计分轮次**时才返回全 0
 * （单轮最低 1 分，真有评分不可能五维全 0）→「五维全 0」==「这份报告没有真实评估」。
 */
const hasDimensionData = (r) => {
  const ds = r && r.dimension_scores
  if (!ds) return false
  return DIM_KEYS.some(k => Number(ds[k] && ds[k].score) > 0)
}

/** 计入统计的报告：只排除「AI 故障导致没评上分」的降级报告 */
const countableReports = (reports) => (reports || []).filter(r => !r.scoring_degraded)

/**
 * 单份报告的**计分值**（用于平均分/趋势/勋章）。
 * 没有真实评估的一律算 0 —— 不沿用库里那些旧代码遗留的虚高 `total_score`。
 */
const scoreOf = (r) => (hasDimensionData(r) ? (r.total_score || 0) : 0)

/** 单份报告的**维度分**（用于雷达/五维均衡勋章）：没有真实评估的返回 null（不进分母） */
const dimOf = (r, key) => {
  if (!hasDimensionData(r)) return null
  const v = Number(r.dimension_scores && r.dimension_scores[key] && r.dimension_scores[key].score)
  return Number.isFinite(v) ? v : null
}

/**
 * 平均分：分母 = 所有非降级报告（未作答按 0 参与）。
 * @returns {{ value: number, count: number }} count 用于前端判断「有没有数据」
 *   —— 注意 count 是**参与统计的场次**，不能用 `value > 0` 代替：
 *   真的考 0 分与一场都没考，value 都是 0，但前者应该如实显示 0 分。
 */
const averageScore = (reports) => {
  const list = countableReports(reports)
  if (list.length === 0) return { value: 0, count: 0 }
  const sum = list.reduce((s, r) => s + scoreOf(r), 0)
  return { value: Math.round((sum / list.length) * 10) / 10, count: list.length }
}

/**
 * 五维雷达：分母只含真正评估过的报告（未作答的**不进分母**）。
 * @returns {{ scores: Record<string, number>, sampleSize: number }}
 *   sampleSize 应展示给用户（「基于 N 次有效作答」），否则用户会以为
 *   雷达是拿全部场次平均的，与平均分对不上就又是 bug。
 */
const dimensionScores = (reports) => {
  const list = countableReports(reports).filter(hasDimensionData)
  const scores = {}
  DIM_KEYS.forEach((dim) => {
    if (list.length === 0) { scores[dim] = 0; return }
    const sum = list.reduce((s, r) => s + (Number(r.dimension_scores && r.dimension_scores[dim] && r.dimension_scores[dim].score) || 0), 0)
    scores[dim] = Math.round((sum / list.length) * 10) / 10
  })
  return { scores, sampleSize: list.length }
}

module.exports = {
  DIM_KEYS,
  hasDimensionData,
  countableReports,
  scoreOf,
  dimOf,
  averageScore,
  dimensionScores
}
