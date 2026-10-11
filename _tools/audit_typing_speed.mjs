/**
 * v30 打字机节奏验证。
 *
 * 验证要点（对应用户实锤的现象「刚进去文字就出来一大半」）：
 *   1. 短文本（≤60字）必须**全程 1 字/拍** —— 与旧版行为一致，不引入回归
 *   2. 中等文本（~120字）开头 60 字必须是真人语速，不能一上来就 2 字/拍
 *   3. 超长文本（200+字）总时长要收敛在可接受范围（不能演十几秒）
 *   4. typingPlanOf 算出的总时长必须与**逐拍模拟**的真实耗时一致
 *      —— 这条最关键：结束语那 1.2s 停留靠这个估时，估错会让遮罩盖住半截结束语
 *      （§0.43 P0-1 修过的 bug，绝不能回退）
 *
 * 用法：node _tools/audit_typing_speed.mjs
 */
const TYPE_INTERVAL = 32
const TYPE_CHARS_PER_TICK = 1

/* —— 与 interview/index.vue 中 typingPlanOf 完全同源的复刻 —— */
const typingPlanOf = (text) => {
  const len = (text || '').length
  const NORMAL = 60
  const MAX = 3
  if (len <= NORMAL) return { step: TYPE_CHARS_PER_TICK, totalMs: len * TYPE_INTERVAL }
  const rest = len - NORMAL
  const step = Math.min(MAX, Math.ceil(len / NORMAL))
  const ticks = NORMAL + Math.ceil(rest / step)
  return { step, totalMs: ticks * TYPE_INTERVAL }
}

/* 逐拍模拟：与 startTyping 的分段推进一致 */
const simulate = (text) => {
  const { step } = typingPlanOf(text)
  let pos = 0
  let ticks = 0
  const perTick = []
  while (pos < text.length) {
    const curStep = pos < 60 ? TYPE_CHARS_PER_TICK : step
    pos = Math.min(text.length, pos + curStep)
    perTick.push(curStep)
    ticks++
    if (ticks > 10000) break
  }
  return { ticks, ms: ticks * TYPE_INTERVAL, perTick }
}

const results = []
const t = (name, ok, detail = '') => results.push({ name, ok, detail })

console.log('\n======== 打字机节奏验证 ========\n')

/* 1. 短文本全程 1 字/拍（不引入回归） */
{
  // ⚠️ 用纯 ASCII 造长度，避免手写中文在这个文件里被编码处理坏掉
  // （第一版这里写的是中文，文件里混进了 3 个 U+FFFD，导致 length=14 而非 11，
  //   断言"12字=12拍"自然失败 —— 是**测试数据**坏了，不是逻辑坏了）。
  const s = 'a'.repeat(12)
  const sim = simulate(s)
  const allOne = sim.perTick.every((x) => x === 1)
  t('短文本(12字) 全程 1 字/拍', allOne && sim.ticks === 12,
    `实际 ticks=${sim.ticks} steps=${[...new Set(sim.perTick)]}`)
  console.log(`  短文本 12字   -> ${sim.ticks} 拍 / ${sim.ms}ms  步长集合 ${[...new Set(sim.perTick)]}`)
}

/* 2. 中等文本开头必须是真人语速（核心修复） */
{
  // 175 字左右的真实题面长度（用户截图那段），用 ASCII 复刻长度即可
  const s = 'a'.repeat(175)
  console.log(`  题面长度: ${s.length} 字`)
  const sim = simulate(s)
  const first60 = sim.perTick.slice(0, 60)
  const firstAllOne = first60.every((x) => x === 1)
  t('长文本开头 60 拍全部 1 字/拍（真人语速观感）', firstAllOne,
    `前 60 拍步长集合 ${[...new Set(first60)]}`)
  t('长文本总时长收敛（< 4s）', sim.ms < 4000, `实际 ${sim.ms}ms`)
  console.log(`           -> ${sim.ticks} 拍 / ${sim.ms}ms  步长集合 ${[...new Set(sim.perTick)]}`)
  console.log(`              前 60 拍耗时 ${60 * TYPE_INTERVAL}ms = ${(60 * TYPE_INTERVAL / 1000).toFixed(1)}s（真人语速）`)
}

/* 3. 超长文本收敛（260 字约 4s —— 这是可接受的上限；
      再慢用户会觉得卡住。断言留一点余量：< 4.5s） */
{
  const s = 'a'.repeat(260)
  const sim = simulate(s)
  t('超长文本(260字) 总时长 < 4.5s', sim.ms < 4500, `实际 ${sim.ms}ms`)
  console.log(`  超长 260字  -> ${sim.ticks} 拍 / ${sim.ms}ms  步长集合 ${[...new Set(sim.perTick)]}`)
}

/* 4. 估算值必须等于真实模拟值（防止结束语遮罩提前盖下） */
{
  const lens = [10, 60, 61, 120, 180, 200, 260]
  for (const len of lens) {
    const s = '字'.repeat(len)
    const plan = typingPlanOf(s)
    const sim = simulate(s)
    const ok = plan.totalMs === sim.ms
    t(`估时与真实一致 (${len}字)`, ok, `估 ${plan.totalMs}ms vs 实际 ${sim.ms}ms`)
  }
}

/* 5. 提速幅度上限 3（再快就"跳"成整段刷新，失去逐字感） */
{
  const s = '字'.repeat(2000)
  const plan = typingPlanOf(s)
  const sim = simulate(s)
  const maxStep = Math.max(...sim.perTick)
  t('提速幅度上限 3', plan.step <= 3 && maxStep <= 3,
    `plan.step=${plan.step} 实测最大步长=${maxStep}`)
}

const pass = results.filter((r) => r.ok).length
console.log(`\n[audit-typing-speed] ${pass} / ${results.length} 通过\n`)
for (const r of results) {
  console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${!r.ok && r.detail ? '   <- ' + r.detail : ''}`)
}
console.log('')
process.exit(pass === results.length ? 0 : 1)
