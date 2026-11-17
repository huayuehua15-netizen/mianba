/** v30 修复项产物复核：逐条确认改动真的进了 wxss/wxml/js */
import fs from 'node:fs'
import path from 'node:path'

const D = path.join(process.cwd(), 'client', 'dist', 'build', 'mp-weixin')
const read = (rel) => {
  const p = path.join(D, rel)
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null
}
const count = (hay, needle) => (hay ? hay.split(needle).length - 1 : -1)

const results = []
const t = (name, ok, detail = '') => results.push({ name, ok, detail })

/* 1. request.js 错误形态归一 */
{
  const r = read('api/request.js') || ''
  /* ⚠️ 不能用局部变量名断言（minifier 会把 serverMsg 改名成 a/b/t）——
     这是 §0.49 记录的「产物断言只能用编译后仍存在的字面量」教训。
     改为断言**编译后必然保留的结构**：
       ① reject 的对象字面量里出现 message: 赋值（形态归一）
       ② 4xx 分流的三段式文案存在
       ③ 不再出现旧的「网络错误，请重试」兜底（那条是诊断误导的来源） */
  const hasNormalized = /message:[^,}]*\|\|/.test(r) || /message:\s*[a-z]\|\|/.test(r)
  t('request.js：非 2xx 的 reject 带上 message（形态归一）', hasNormalized,
    '未在 reject 对象里找到 message 赋值')
  t('request.js：4xx 文案按状态码分流', r.includes('请求的内容不存在') && r.includes('请求失败，请重试'), '')
  t('request.js：旧的"网络错误"兜底已移除', !r.includes('网络错误，请重试'), '')
}

/* 2. history-detail AI 声明 */
{
  const w = read('pages/history-detail/index.wxml') || ''
  const okText = w.includes('AI 点评由大模型生成') && w.includes('仅供学习参考')
  t('history-detail：AI 生成内容声明已编译进 wxml', okText, okText ? '' : '未找到文案')
  t('history-detail：声明容器类存在', w.includes('ai-disclaimer'), '')
}

/* 3. about 维度色 */
{
  const a = read('pages/about/index.js') || ''
  /* v35 基线（第十四批更新）：第 5 档从 #DCDCDC（中性灰）换成 #D2C8B8（$rule-strong 暖墨）。
     守的事实不变：最浅一档必须可见（≠轨道色 #F1ECE3）。 */
  t('about：第 5 维度色为 $rule-strong（#D2C8B8，对凹槽轨仍可见）', /d2c8b8/i.test(a), '')
  t('about：不再残留 #EBEBEB 作为维度色', !/EBEBEB/i.test(a), '')
}

/* 4. gradeColor 彩虹色清退 */
{
  let found = 0
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name.endsWith('.js')) {
        const c = fs.readFileSync(p, 'utf8')
        if (/9c27b0|4caf50|2196f3|ff9800/.test(c)) found++
      }
    }
  }
  walk(D)
  t('全站产物无马卡龙彩虹色残留', found === 0, `命中 ${found} 个文件`)
}

/* 5. quick-practice P0 修复 */
{
  const q = read('pages/quick-practice/index.js') || ''
  t('quick-practice：loadInFlight 独立标记已编译', /let \w=!1/.test(q), '')
}

/* 6. 早前 v29/v30 的项（回归） */
{
  const c = read('pages/report/index.wxss') || ''
  /* v35 基线（第十四批更新）：报告页 footer 已回归正常文档流，留位补丁退役。
     改守「footer 不 fixed」—— 与 check_ui_polish_dist 8c 同一事实，双保险。 */
  {
    const foot = (c.match(/\.footer\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
    t('report：footer 回归正常流（不再 fixed，无需留位补丁）',
      !!foot && !/position:fixed/.test(foot), foot ? foot.slice(0, 80) : '未找到 .footer')
  }
  const cal = read('components/calendar-heatmap/calendar-heatmap.wxss') || ''
  /* ⚠️ 这条断言我（AI）曾改错过一次，记录在此：
     v31 把格子改成 `height:0; padding-top:100%`，我当时以为"格高 56rpx"这条过期，
     改成了断言 padding-top —— 而那正是把每格撑到 542rpx、整图拉长十几倍的错误写法。
     **教训：实现与断言冲突时，先判断哪边对，不要改断言去迁就实现。**
     现在（v32）宽高同源 `$hm-cell` 定值，断言随之改为"禁止百分比撑高 + 高度存在"。 */
  t('calendar：格高为 rpx 定值（非 height:0）',
    /hm-slot[^{]*\{[^}]*height:\s*[\d.]+rpx/.test(cal), '')
  t('calendar：不得用 padding-top 百分比撑高（会等于整行宽度）',
    !/padding-top:100%/.test(cal), '')
}

const pass = results.filter((r) => r.ok).length
console.log(`\n[verify-v30] ${pass} / ${results.length} 通过\n`)
for (const r of results) {
  console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${!r.ok && r.detail ? '  └─ ' + r.detail : ''}`)
}
console.log('')
process.exit(pass === results.length ? 0 : 1)
