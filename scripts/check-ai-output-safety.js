/**
 * AI 输出内容安全覆盖守卫（v31 新增，2026-10-11）
 * ============================================================================
 * 防的 bug 类：**新增了一条"AI 生成 → 直接给用户看"的路径，但忘了过内容安全。**
 *
 * 为什么这条对"提交审核"尤其致命（这是本守卫存在的真正理由）：
 *   本产品定位是「学习辅助工具」，明令禁止「保过 / 押题 / 包上岸」这类承诺表述。
 *   而 prompt 里带着**用户自定义的岗位名**，模型完全可能顺着用户措辞产出违规文案。
 *   一旦违规文本出现在用户可见位置，就是审核驳回 + 事后整改。
 *
 * 实测（2026-10-11 审计发现并已修）：
 *   · scoreService 生成整份报告（五维点评 / strengths / weaknesses / suggestions /
 *     next_recommendation）——**全项目 AI 输出量最大、且整篇展示**的一处，此前零过滤；
 *   · interviewService 的首题生成、practiceController 的 AI 兜底出题也各自缺一路。
 *   而 interviewService:341（追问内容）与 practiceController:27（快速点评）
 *   一直是有 checkAIOutput 的 —— 说明这是漏网，不是有意不做。
 *
 * 判据：把"会产生用户可见 AI 文本的服务/控制器"列为清单，
 *       每一条都必须能在其文件（或紧邻的调用方）里找到 checkAIOutput / checkText 调用。
 *
 * 用法：node scripts/check-ai-output-safety.js
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')

/**
 * 关键清单：每一项 = 会产出「用户可见 AI 文本」的位置 + 必须存在的过滤调用文件。
 * 新增 AI 能力时**必须**在这里加一条，否则守卫覆盖不到（这是清单式守卫的固有局限，
 * 所以下面还做一次"反向扫描"兜底：任何 import 了 aiService 的文件都应出现过滤调用）。
 */
const REQUIRED = [
  { file: 'server/src/services/scoreService.js', why: '整份评分报告的 AI 文案（五维点评/优势/不足/建议/推荐）直接落库并整篇展示' },
  { file: 'server/src/services/interviewService.js', why: '首题 AI 文案 + 每轮追问 AI 文案，均入库并展示' },
  { file: 'server/src/controllers/practiceController.js', why: '快速点评 AI 文案 + AI 兜底出题，均直接返回给前端' }
]

let failed = 0
const ok = (name, cond, detail = '') => {
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? '\n        └─ ' + detail : ''}`)
  if (!cond) failed++
}

const read = (p) => {
  const abs = path.join(ROOT, p)
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null
}

/**
 * 判定一个文件里是否存在**可用的**内容安全过滤调用。
 *
 * ⚠️ 必须同时认 checkAIOutputBatch（2026-10-11 补）：
 *   scoreService 为了性能把 20 次串行调用改成一次批量
 *   （checkAIOutputBatch，见 utils/contentSecurity.js），
 *   而守卫第一版只匹配 `checkAIOutput(` —— 于是明明已经过滤了却报 FAIL。
 *   这类"守卫认不出合法新写法"的假红同样有害：会让人以为过滤没了。
 *   注意 `checkAIOutputBatch(` 不会被 `checkAIOutput\s*\(` 匹配到（后面接的是 B 不是括号），
 *   所以必须显式列出。
 */
const FILTER_RE = /checkAIOutputBatch\s*\(|checkAIOutput\s*\(|checkText\s*\(/
const hasFilterCall = (src) => FILTER_RE.test(src)

console.log('\n[ai-output-safety] AI 输出内容安全覆盖守卫\n')

console.log('A. 清单式检查（关键路径必须过内容安全）')
for (const { file, why } of REQUIRED) {
  const src = read(file)
  if (src === null) {
    ok(`${file} 存在`, false, '文件不存在')
    continue
  }
  const hasFilter = hasFilterCall(src)
  ok(`${path.basename(file)} 含 AI 输出过滤`, hasFilter,
    `未找到 checkAIOutput/checkAIOutputBatch/checkText 调用 —— ${why}`)
}

console.log('\nB. 反向扫描（用了 aiService 的文件都应出现过滤调用）')
{
  const dirs = ['server/src/services', 'server/src/controllers']
  const suspects = []
  for (const d of dirs) {
    const abs = path.join(ROOT, d)
    if (!fs.existsSync(abs)) continue
    for (const f of fs.readdirSync(abs)) {
      if (!f.endsWith('.js')) continue
      const src = fs.readFileSync(path.join(abs, f), 'utf8')
      const usesAI = /require\(['"][^'"]*aiService['"]\)/.test(src)
      if (!usesAI) continue
      // aiService.js 自身是"生产者"，不是消费者，跳过
      if (f === 'aiService.js') continue
      /* 明确的豁免清单：这些文件调用了模型，但**模型文本不会到达用户**，
         所以不需要内容安全过滤。豁免必须写理由，否则这个守卫会被后人随手扩大。
         - llmController.js：设置页「测试连接」，固定 prompt（"请只回复 OK"），
           响应体只有 { ok, message }，message 是自己拼的连接结果文案，
           不回显模型输出、也不落库。
         新增豁免前先确认：返回给用户或入库的文本里没有任何模型自由生成的内容。 */
      if (f === 'llmController.js') continue
      const hasFilter = hasFilterCall(src)
      suspects.push({ f: `${d}/${f}`, hasFilter })
    }
  }
  for (const s of suspects) {
    ok(`${s.f} 含过滤调用`, s.hasFilter,
      '该文件使用了 aiService 但没有任何内容安全调用 —— 若它把 AI 文本返回给用户，必须补过滤')
  }
  if (suspects.length === 0) console.log('  （无非 aiService.js 的消费者）')
}

console.log('\nC. 过滤必须"用得上"（不能只是 import 了事）')
{
  const src = read('server/src/services/scoreService.js') || ''
  ok('scoreService 把过滤结果**写进**落库数据（而非丢弃返回值）',
    /safeStrengths|safeWeaknesses|safeSuggestions|safeNextRecommendation/.test(src),
    '只调用不消费，等于没过滤')
  const iu = read('server/src/services/interviewService.js') || ''
  ok('interviewService 首题命中风险后会替换文案',
    /firstSafe|命中内容风险/.test(iu), '')
}

console.log(`\n[ai-output-safety] ${failed === 0 ? '全部通过' : `${failed} 项失败`}\n`)
process.exit(failed === 0 ? 0 : 1)
