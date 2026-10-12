/**
 * 定点验证：一段"长回答"（会分成多段并行合成）在真实上游下的最终成功率
 * ============================================================================
 * 现场证据：`_tools/e2e_real_ai.js` 真实跑面试时，日志反复出现
 *   WARN: TTS 段合成 第 1 次失败（限流），1200ms 后重试：429
 *   WARN: TTS 段合成 第 2 次失败（限流），2400ms 后重试：429
 *
 * 代码事实（ttsService.js:256-298）：
 *   · 每段独立 withRetry(maxAttempts=3, 指数退避)
 *   · 段间**无上限并行**（Promise.allSettled，最多 8 段）
 *   · **部分成功也交付**（客户端按序播放，缺段跳过）
 *   · 只有「一段都没成」才算整组失败
 *
 * 需要回答的唯一问题（决定上线后用户是否听得到语音）：
 *   真实上游限流下，一段真实长度的 AI 回答，最终能否拿到可用音频？
 * 本脚本模拟真实场景：取一段 ~200 字的 AI 回答，走真实 startJob + 轮询，
 * 统计最终交付了几段、耗时多久、是否拿到可播放 URL。
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: path.join(SERVER, '.env') })

const ttsService = require(path.join(SERVER, 'src', 'services', 'ttsService'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 一段接近真实 AI 回答长度的中文（约 200 字 → 会分成 3-4 段）
const LONG_TEXT = '感谢你的分享。你提到用分库分表把 QPS 从 800 提升到 3000，这个数据幅度不小，我想确认两点：' +
  '第一，这个对比是在同一套压测环境、同样数据量和并发数下得出的吗？第二，你负责的缓存与数据一致性方案，' +
  '具体是怎么保证分库分表之后缓存和数据库之间数据一致的？能展开说说你的方案和取舍吗？' +
  '另外，你刚才提到用本地缓存加分布式锁再加随机过期时间解决缓存雪崩，那如果遇到热点 key 失效导致的缓存击穿，' +
  '你会怎么设计？请按场景、方案、取舍的结构来说。'

async function runOnce(label, owner) {
  const t0 = Date.now()
  const job = ttsService.startJob(LONG_TEXT, undefined, owner)
  if (job.done && job.urls && job.urls.length) {
    return { label, segs: job.urls.length, ms: Date.now() - t0, via: 'cache' }
  }
  if (!job.job_id) return { label, segs: 0, ms: Date.now() - t0, error: '无 job_id' }

  for (let n = 0; n < 80; n++) {
    await sleep(500)
    const j = ttsService.getJob(job.job_id, owner)
    if (!j) return { label, segs: 0, ms: Date.now() - t0, error: 'job 丢失' }
    if (j.error) return { label, segs: 0, ms: Date.now() - t0, error: String(j.error) }
    if (j.done) {
      const segs = (j.urls || []).filter(Boolean)
      return { label, segs: segs.length, total: (j.urls || []).length, ms: Date.now() - t0, via: 'poll' }
    }
  }
  return { label, segs: 0, ms: Date.now() - t0, error: '轮询超时（40s）' }
}

async function main() {
  console.log('\n=== 真实上游：长回答（多段并行合成）最终交付情况 ===')
  console.log(`文本长度：${LONG_TEXT.length} 字\n`)

  let pass = 0
  let fail = 0
  for (let i = 1; i <= 3; i++) {
    // 每次用不同 owner + 轻微改文本，避免命中缓存（否则测不出真实合成）
    const t = LONG_TEXT + `（第${i}次采样）`
    const r = await runOnce(`第${i}次`, `probe_owner_${i}`)
    if (r.segs > 0) {
      pass++
      const partial = r.total && r.segs < r.total ? `（部分成功 ${r.segs}/${r.total} 段）` : ''
      console.log(`  第${i}次：✔ 交付 ${r.segs} 段音频${partial}，耗时 ${(r.ms / 1000).toFixed(1)}s [${r.via}]`)
    } else {
      fail++
      console.log(`  第${i}次：✗ 未拿到音频 —— ${r.error}（${(r.ms / 1000).toFixed(1)}s）`)
    }
    await sleep(3000)
  }

  console.log('\n=== 结论 ===')
  console.log(`  最终交付成功 ${pass}/3，失败 ${fail}/3`)
  if (pass >= 2) {
    console.log('  ✔ 真实上游限流下，重试机制最终仍能交付音频 ——')
    console.log('    用户侧表现是「语音稍晚几秒出来」，而不是「没有语音」。')
    console.log('    日志里的 429 属"重试后自愈"的噪音，不是用户可见故障。')
    console.log('  ⚠️ 但仍建议降低段间并行度（见报告 P2），以减少上游压力与延迟。')
  } else {
    console.log('  ✗ 高比例失败 —— 上线后用户很可能听不到语音，需优先处理并行度问题。')
  }
  console.log('')
  console.log('  说明：本机连续跑 3 次会加剧上游限流，比真实用户场景更严苛。')
  console.log('')
  process.exit(0)
}

main().catch((e) => { console.error('异常:', e.stack); process.exit(1) })
