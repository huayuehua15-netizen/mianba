/**
 * 一键跑全部检查（前端门禁 + 后端门禁 + 行为测试 + E2E）
 * ============================================================================
 * 用法：
 *   node run-all-checks.js            # 全部
 *   node run-all-checks.js --fast     # 跳过耗时的 E2E 与 smokeReal
 *
 * 为什么需要总入口：项目里有 30+ 个脚本散落在 _tools/ 与 scripts/，
 * 「该跑哪些」全靠人记 —— 而实测证明，漏跑一个守卫的代价就是问题上线
 * （本轮就发现 check-release-artifact 与 check_deploy_manifest 各能拦住一类事故）。
 */
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

/* ⚠️ 本文件在 _tools/ 下，仓库根是它的上一级。
   第一版写成 `const ROOT = __dirname` → 所有相对路径都拼成 _tools/_tools/xxx，
   结果 33 项全报「文件不存在」。这类"路径错了但错误信息像是在说文件没了"的坑，
   在交付脚本里代价很高（会被误读成"文件丢了"），所以这里显式上一级。 */
const ROOT = path.resolve(__dirname, '..')
const FAST = process.argv.includes('--fast')
const WITH_REAL = process.argv.includes('--with-real')

/** 前端静态门禁（快） */
const FRONTEND = [
  '_tools/check_ui_polish.mjs',
  '_tools/check_ui_polish_dist.mjs',
  '_tools/check_touch_target.mjs',
  '_tools/check_icon_refs2.mjs',
  '_tools/check_init_lock.mjs',
  '_tools/check_dead_end.mjs',
  '_tools/audit_static_refs.mjs',
  '_tools/check_first_frame_geometry.mjs',
  '_tools/verify_v30.mjs',
  '_tools/verify_interview_layout.mjs',
  '_tools/verify_voice_button.mjs',
  '_tools/audit_typing_speed.mjs',
  '_tools/check_routes.mjs',
  '_tools/check_contract.mjs',
  '_tools/audit_timers.mjs',
  '_tools/check_async_lifecycle.mjs'
]

/** 后端/交付门禁（快） */
const BACKEND = [
  'scripts/check-server.js',
  'scripts/check-dist.js',
  'scripts/check-style.js',
  'scripts/check-vue-script.js',
  'scripts/check-stats-shaping.js',
  'scripts/check-script.js',
  'scripts/check-seed.js',
  'scripts/check-scoring.js',
  'scripts/check-release-artifact.js',
  'scripts/check-ai-output-safety.js',
  '_tools/check_deploy_manifest.js',
  /* 日历格子几何：v30/v31 两次因宽高不一致出问题，v32 靠"宽高同源"根治。
     必须常跑，否则一次改版就能悄悄退回长方形。 */
  '_tools/check_calendar_geometry.js',
  /* 转场设计：曾因误判"开发者工具里的闪现"是设计导致，把 v31 的转场预设全删了。
     真机实测不闪 —— 那是模拟器渲染差异。此守卫确保设计在产物里真实存在。 */
  '_tools/check_nav_transitions.js',
  /* 标识符漏 require：practiceController 在内容安全兜底分支用了未 require 的 logger，
     只在"真的命中风险"时才暴露（返回 500），平时测不出来。 */
  '_tools/check_undefined_globals.js'
]

/** 行为测试（中等） */
const TESTS = [
  '_tools/test_report_sanitize.js',
  '_tools/test_ai_output_batch.js',
  '_tools/verify_error_contract.js'
]

/** 端到端（慢：起内存 Mongo + 真实 HTTP） */
const E2E = [
  '_tools/e2e_real_http.js',
  '_tools/e2e_dangerous_paths.js',
  '_tools/e2e_voice_removal.js',
  '_tools/e2e_trend_null.js',
  /* 练习时长口径：曾把"创建面试→点结束的墙钟时间"当作答时长，
     14 场只有 3 个回答却统计出 25.4 小时。此测试造"挂机 3 小时"场景守住口径。 */
  '_tools/e2e_practice_duration.js',
  /* 出题提速：曾因"无岗位名就跳过题库分支"导致每次必走 AI（900~17900ms）。
     此测试断言无岗位名也能命中题库（毫秒级），且题库为空时仍能兜底。 */
  '_tools/e2e_question_speed.js',
  /* 每日额度跨天重置：曾只在 onMounted 拉一次，而页面实例常驻 → 第二天不刷新。
     用"注入 now"做时间穿越验证（含北京时间 0-8 点不能被算成前一天的时区边界）。 */
  '_tools/e2e_daily_quota_reset.js',
  /* 存量昵称更名：代码默认值改了但库里老数据没改（用户看到的仍是旧名）。
     验证迁移脚本只改"恰好等于旧默认值"的，不误伤用户自定义昵称（如「面霸小王子」）。 */
  '_tools/e2e_nickname_rename.js',
  'server/scripts/smokeReal.js'
]

/* 视觉/结构沙箱（离线可跑，不需要微信开发者工具）
 *
 * ⚠️ 必须是 `shots.mjs`（批量入口）而不是 `render.mjs`：
 *    裸跑 `render.mjs` 只打印用法、什么都不渲染、退出码 0 ——
 *    接进套件就是一个"永远绿"的假守卫（我第一版正是这么写的，136ms 露的马脚）。
 *    `shots.mjs` 会跑完 recipes/ 全部作业并对契约断言判失败。 */
const VISUAL = [
  { rel: '_preview/shots.mjs', args: [] }   // 不传 --only → 跑全部作业
]

/**
 * 真实上游（需要 server/.env 的真实密钥；未配置时脚本自行跳过并 EXIT=0）
 * 独立成组：它们会消耗真实 AI/百炼额度，不适合每次提交都跑，
 * 但**上线前必须跑**（`node _tools/run-all-checks.js --with-real`）。
 */
const REAL_UPSTREAM = [
  '_tools/e2e_real_ai.js',
  '_tools/verify_ai_tone.js',
  '_tools/probe_real_tts_asr.js'
]

/** 守卫自测（验证守卫本身有效） */
const GUARD_SELFTEST = ['_tools/_selftest_geom_guard.mjs']

const run = (list, title) => {
  console.log(`\n──────── ${title} ────────`)
  const failed = []
  for (const item of list) {
    // 允许两种形态：字符串路径，或 { rel, args }（需要传参的脚本）
    const rel = typeof item === 'string' ? item : item.rel
    const args = typeof item === 'string' ? [] : (item.args || [])
    const abs = path.join(ROOT, rel)
    if (!fs.existsSync(abs)) {
      console.log(`  SKIP  ${rel}（文件不存在）`)
      failed.push(rel + '（缺失）')
      continue
    }
    const t0 = Date.now()
    let code = 0
    try {
      execFileSync(process.execPath, [abs, ...args], {
        cwd: rel.startsWith('server/') ? path.join(ROOT, 'server') : ROOT,
        stdio: 'pipe',
        env: { ...process.env }
      })
    } catch (e) {
      code = e.status || 1
    }
    const ms = Date.now() - t0
    console.log(`  ${code === 0 ? 'PASS' : 'FAIL'}  ${rel.padEnd(44)} ${String(ms).padStart(6)}ms`)
    if (code !== 0) failed.push(rel)
  }
  return failed
}

const all = []
all.push(...run(GUARD_SELFTEST, '守卫自测（确保守卫真的能抓到问题）'))
all.push(...run(FRONTEND, '前端门禁'))
all.push(...run(BACKEND, '后端 / 交付门禁'))
all.push(...run(TESTS, '行为测试'))
/* 视觉沙箱：真编译 + 真 SSR，产出结构快照与几何。
   这是本项目**唯一能"看到"渲染结果**的手段（沙箱内无法截图），
   所以必须常态化跑 —— 本轮"日历被纵向拉长"就是它抓到的。 */
all.push(...run(VISUAL, '视觉/结构沙箱（真编译 + 真 SSR）'))
if (!FAST) all.push(...run(E2E, '端到端（真实 HTTP + 内存 DB）'))
else console.log('\n──────── 端到端 ────────\n  SKIP（--fast）')

/* 真实上游：默认跳过（耗额度），--with-real 时执行。上线前必跑。 */
if (WITH_REAL) {
  all.push(...run(REAL_UPSTREAM, '真实上游（真实大模型 / 真实百炼 / 语气）'))
} else {
  console.log('\n──────── 真实上游 ────────')
  console.log('  SKIP（默认跳过，会消耗真实额度）')
  console.log('  上线前请执行：node _tools/run-all-checks.js --with-real')
}

console.log('\n════════ 汇总 ════════')
if (all.length === 0) {
  console.log('  全部通过 ✅')
} else {
  console.log(`  ${all.length} 项失败：`)
  for (const f of all) console.log('    ✗ ' + f)
}
console.log('')
process.exit(all.length === 0 ? 0 : 1)
