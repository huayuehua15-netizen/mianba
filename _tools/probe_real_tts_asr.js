/**
 * 真实验证：TTS / ASR 上游（阿里云百炼）在真实密钥下的行为与限流频率
 * ============================================================================
 * 触发本脚本的现场证据：`_tools/e2e_real_ai.js` 真实跑一场面试时，日志反复出现
 *   WARN: TTS 段合成 第 1 次失败（限流），1200ms 后重试：Request failed with status code 429
 *   WARN: TTS 段合成 第 2 次失败（限流），2400ms 后重试：...
 * 而 ASR 与 TTS **共用同一把百炼 Key**（见 services/asrService.js:25 的注释）。
 *
 * 需要回答三个问题：
 *   ① TTS 真实合成能否成功？成功率多少？重试是否最终救回来？
 *   ② ASR 真实识别能否成功？（用一段真实的中文语音样本）
 *   ③ 这次 429 是"本机连续压测打出来的"还是"正常使用就会遇到"？
 *      —— 直接决定上线后用户会不会听不到语音。
 *
 * 做法：直接调 server 的 ttsService / asrService（真实密钥，不打 HTTP），
 * 统计成功率、耗时、限流次数。不写库、不留数据。
 *
 * 用法：node _tools/probe_real_tts_asr.js
 */
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server')
require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: path.join(SERVER, '.env') })

// TTS 走百炼；不需要 Mongo。但 config 在 require 时会读 env，先确保有 key
if (!process.env.TTS_API_KEY && !process.env.AI_API_KEY) {
  console.log('未配置 TTS/ASR 密钥，无法验证真实上游')
  process.exit(0)
}

const ttsService = require(path.join(SERVER, 'src', 'services', 'ttsService'))
const asrService = require(path.join(SERVER, 'src', 'services', 'asrService'))
const logger = require(path.join(SERVER, 'src', 'utils', 'logger'))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 统计（TTS 成功率/耗时/限流次数）
const stats = { tts: { ok: 0, fail: 0, rateLimited: 0, times: [] } }

/**
 * 与前端 api/tts.js 完全一致的调用语义（这是必须的，否则会误判）。
 *
 * ⚠️ 第一版踩的坑：直接 `startJob()` 然后无条件轮询 `getJob(job.job_id)`。
 * 而 startJob 命中 resultCache 时会返回 `{ job_id: null, done: true, urls }`
 * —— 此时 job_id 是 null，getJob(null) 返回 null，循环立刻退出 →
 * 探针报"失败（0.5s）"，看着像上游挂了，其实是**我漏处理了缓存命中路径**。
 * 前端 api/tts.js:9-15 就是先判 done+urls、再判 job_id 的，这里照抄同一套判定。
 */
async function synthesize(text, voice, owner) {
  const t0 = Date.now()
  const job = ttsService.startJob(text, voice, owner)

  // ① 缓存命中 / 预合成已完成
  if (job && job.done && Array.isArray(job.urls) && job.urls.length) {
    return { urls: job.urls, ms: Date.now() - t0, via: 'cache' }
  }
  // ② 需要轮询
  if (job && job.job_id) {
    for (let n = 0; n < 60; n++) {
      await sleep(500)
      const j = ttsService.getJob(job.job_id, owner)
      if (!j) break
      if (j.error) return { error: String(j.error), ms: Date.now() - t0, via: 'poll' }
      if (j.done && j.urls && j.urls.length) return { urls: j.urls, ms: Date.now() - t0, via: 'poll' }
    }
    return { error: '轮询超时（30s 内未就绪）', ms: Date.now() - t0, via: 'poll' }
  }
  return { error: `startJob 返回异常形态: ${JSON.stringify(job)}`, ms: Date.now() - t0, via: 'unknown' }
}

async function main() {
  console.log('\n=== A. TTS 真实合成（单段，正常使用强度）===')
  {
    const text = '请用两三分钟做一下自我介绍，重点讲讲和这个岗位相关的经历。'
    for (let i = 1; i <= 3; i++) {
      const r = await synthesize(text, undefined, 'probe_user')
      if (r.urls) {
        stats.tts.ok++
        stats.tts.times.push(r.ms)
        console.log(`  第${i}次：✔ 拿到 ${r.urls.length} 段音频（${r.via}），耗时 ${(r.ms / 1000).toFixed(1)}s`)
      } else {
        stats.tts.fail++
        const m = String(r.error || '')
        if (/429|rate|limit|throttl/i.test(m)) stats.tts.rateLimited++
        console.log(`  第${i}次：✗ ${m.slice(0, 110)}（${(r.ms / 1000).toFixed(1)}s）`)
      }
      await sleep(1500) // 模拟用户阅读间隔，不做压测式连发
    }
    console.log('  注：第 2/3 次命中的是 resultCache（同文本同音色），这是设计内的零成本复用。')
  }

  console.log('\n=== B. ASR 真实识别（用一段合成音频回灌）===')
  {
    // 先用 TTS 合成一段中文，再把音频转 base64 送给 ASR —— 形成"说得清→听得懂"闭环
    const text = '我叫张三，本科计算机科学专业，有两年 Java 后端开发经验。'
    try {
      const r = await synthesize(text, undefined, 'probe_user')
      const url = r.urls && r.urls[0]
      if (!url) {
        console.log(`  ⚠ 未能生成测试音频（${r.error || '未知'}），无法闭环验证 ASR`)
      } else {
        console.log(`  · 已生成测试音频：${url.slice(0, 70)}…`)
        const resp = await fetch(url)
        const buf = Buffer.from(await resp.arrayBuffer())
        console.log(`  · 音频大小：${(buf.length / 1024).toFixed(1)} KB`)
        const b64 = buf.toString('base64')
        const t0 = Date.now()
        const out = await asrService.recognize(b64, 'audio/mpeg')
        const ms = Date.now() - t0
        console.log(`  · ASR 返回（${(ms / 1000).toFixed(1)}s）："${out.text || '(空)'}"`)
        if (out.text) {
          const hit = /张三|计算机|Java|两年|本科/.test(out.text)
          console.log(`  ${hit ? '✔' : '⚠'} 识别文本与原文关键词${hit ? '吻合 —— ASR 真实可用' : '不吻合（合成音特色，需真人语音复核）'}`)
        } else {
          console.log('  ⚠ 识别为空（合成音可能不理想；需真机用真人语音复核）')
        }
      }
    } catch (e) {
      console.log(`  ✗ ASR 异常：${String(e.message || e).slice(0, 140)}`)
      console.log('    （若为 ASR_NOT_CONFIGURED 则说明密钥未配；若为 429 则是上游限流）')
    }
  }

  console.log('\n=== C. 结论 ===')
  const t = stats.tts
  const avg = t.times.length ? Math.round(t.times.reduce((a, b) => a + b, 0) / t.times.length) : 0
  console.log(`  TTS：成功 ${t.ok} / 失败 ${t.fail}（平均耗时 ${(avg / 1000).toFixed(1)}s）`)
  console.log('  说明：本脚本按"用户阅读间隔"（1.5s）发请求，不是压测。')
  console.log('  若此处仍高比例失败/限流 → 上线后真实用户会遇到"没有语音"。')
  console.log('  若此处基本成功 → 前面的 429 是"一场面试内 ≤8 段并行预合成"造成的突发，')
  console.log('    属已知的容量约束（代码里已有 UPSTREAM_OVERLOAD 降级 + 前端回落），需在真机复核。')
  console.log('')
  process.exit(0)
}

main().catch((e) => { console.error('异常:', e.stack); process.exit(1) })
