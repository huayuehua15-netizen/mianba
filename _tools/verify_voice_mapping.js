/**
 * 直接验证「复刻音 → 默认音色」的映射是否发生在 textHash 之前。
 *
 * 为什么必须这么验：`e2e_voice_removal.js` 里"默认音色命中缓存"那条断言，
 * 在**本地无真实 TTS key** 时必然失败 —— 合成从未成功、结果永不入缓存，
 * 与映射逻辑无关。那是环境限制，不是产品缺陷。
 * 这里绕开上游：直接看 startJob 返回的 job_id 是否相同
 * （startJob 内部先 resolveVoice 再 textHash，job 表按 hash 索引）。
 */
const path = require('path')
const ROOT = __dirname
require(path.join(ROOT, '..', 'server', 'node_modules', 'dotenv')).config({ path: path.join(ROOT, '..', 'server', '.env') })

const tts = require(path.join(ROOT, '..', 'server', 'src', 'services', 'ttsService'))

const CLONE_V2 = 'cosyvoice-v3-flash-mianba-955358dc8f504f4295d34d760b090faf'
const CLONE_V1 = 'cosyvoice-v3-flash-mianba-129fe7f264e5478bbc541a8e85e11632'
const DEFAULT = process.env.TTS_VOICE || 'longanyang'

let fail = 0
const ok = (cond, msg) => { if (!cond) fail++; console.log(`  ${cond ? '✔' : '✗'} ${msg}`) }

console.log('\n=== 音色映射验证（绕开上游，只看 job 归属）===')
console.log(`  默认音色 = ${DEFAULT}\n`)

/* 用同一文本 + 不同音色连续 startJob，比对 job_id。
   startJob: useVoice = resolveVoice(voice) → hash = textHash(text, useVoice)
   → 若映射正确，三者的 hash 相同，第二次起必然复用同一个 job。 */
const TEXT = '映射验证文本-' + Date.now()

const a = tts.startJob(TEXT, CLONE_V2, 'probe_u')
const b = tts.startJob(TEXT, DEFAULT, 'probe_u')
const c = tts.startJob(TEXT, CLONE_V1, 'probe_u')

console.log(`  默认音色    → ${b.job_id ? b.job_id.slice(0, 8) + '…' : '(done/cache)'}`)
console.log(`  复刻音 v2   → ${a.job_id ? a.job_id.slice(0, 8) + '…' : '(done/cache)'}`)
console.log(`  复刻音 v1   → ${c.job_id ? c.job_id.slice(0, 8) + '…' : '(done/cache)'}\n`)

ok(!!b.job_id, '默认音色成功创建 job（说明参数合法）')
ok(a.job_id === b.job_id, '★ 复刻音 v2 与默认音色共用同一 job（映射生效，缓存键一致）')
ok(c.job_id === b.job_id, '★ 复刻音 v1 与默认音色共用同一 job')

console.log('\n=== 非法音色回落到默认 ===')
{
  const d = tts.startJob(TEXT, 'totally-not-a-voice', 'probe_u')
  ok(d.job_id === b.job_id, '★ 非法音色也归到同一 job（回落到默认，与既有行为一致）')
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : fail + ' 项失败'}\n`)
process.exit(fail === 0 ? 0 : 1)
