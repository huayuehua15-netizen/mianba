/**
 * 产物侧断言：v29 UI 质感改动的「编译后确实生效」验证
 * ------------------------------------------------------------------
 * ⚠️ 规则（来自 §0.45 的教训）：产物断言只能用**编译后仍存在的字面量 / 结构**，
 *    不能依赖源码里的变量名、class 语义或 minifier 会改写的标识符。
 *
 * 用法：node _tools/check_ui_polish_dist.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const DIST = path.join(ROOT, 'client', 'dist', 'build', 'mp-weixin')
const read = (rel) => {
  const p = path.join(DIST, rel)
  if (!fs.existsSync(p)) return null
  return fs.readFileSync(p, 'utf8')
}
const readAll = () => {
  const out = []
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name.endsWith('.wxss') || e.name.endsWith('.wxml')) out.push(p)
    }
  }
  walk(DIST)
  return out
}

const results = []
const t = (name, pass, detail) => results.push({ name, pass, detail })

/* ---- 1. 新 token 编译进产物（$track / $text-muted 都落到 #f0f0f0 / #595959） ---- */
{
  const files = readAll().map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  /* v35.7 基线（纸面去黄批更新）：$paper-sunken 由 #F1ECE3 调至 #EEEBE6
     （配合 $paper #F9F6F1→#F7F6F3，把整页黄度压掉一半）。
     这两个落值若再变少，说明轨道/答案文字被改成了别的色 —— 这才是要守的事实。 */
  t('$paper-sunken → #eeebe6 至少 3 处（report/profile/day-detail 等轨道统一）',
    (files.match(/#eeebe6/gi) || []).length >= 3,
    `实际 ${(files.match(/#eeebe6/gi) || []).length} 处`)
  t('$text-muted → #6b635a 至少 2 处（help 答案等卡片内补充说明）',
    (files.match(/#6b635a/gi) || []).length >= 2,
    `实际 ${(files.match(/#6b635a/gi) || []).length} 处`)
}

/* ---- 2. 野生灰清退：这三个色值不应再作为样式出现 ---- */
{
  const files = readAll().map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  const left = (['#e0e0e0', '#e9e9e9', '#9a9a9a', '#f0f0f0 野生']).filter((c) => {
    if (c.startsWith('#f0f0f0 野生')) return false
    return files.includes(c)
  })
  t('抽屉把手/时间轴/锁定态不再用 #E0E0E0 / #E9E9E9 / #9A9A9A',
    left.length === 0, left.length ? `仍存在 ${left.join(', ')}` : '已清退')
}

/* ---- 3. 栏目标题 mixin 生效：三页 section-heading 同为 32rpx + 负字距 ---- */
{
  /* v35 基线（第十四批更新）：标题不再全站同号 —— index 的区块标题是自定义
     33rpx/-0.8rpx，stats/quick-practice 走 @mixin sec-heading（34rpx/-0.6rpx）。
     守的事实从「三页同值」改为「各页钉住自己的配方，不许漂移」。 */
  const titleCases = [
    ['pages/index/index.wxss', /\.(?:section-title)(?![-\w])[^{]*\{[^}]*\}/, /font-size:33rpx/, /letter-spacing:-(\.8|0\.8)rpx/],
    ['pages/stats/index.wxss', /\.(?:card-title|sec-title|section-title)(?![-\w])[^{]*\{[^}]*\}/, /font-size:34rpx/, /letter-spacing:-(\.6|0\.6)rpx/],
    ['pages/quick-practice/index.wxss', /\.(?:section-title|sec-label)(?![-\w])[^{]*\{[^}]*\}/, /font-size:34rpx/, /letter-spacing:-(\.6|0\.6)rpx/]
  ]
  let allOk = true
  const detail = []
  for (const [p, re, sizeRe, lsRe] of titleCases) {
    const c = read(p) || ''
    const m = c.match(re)
    const sec = m ? m[0] : ''
    const ok = sizeRe.test(sec) && lsRe.test(sec)
    if (!ok) { allOk = false; detail.push(`${p}:MISS → ${sec.slice(0, 70)}`) }
  }
  t('栏目标题钉住 v35 配方（index 33/-0.8；stats/quick-practice sec-heading 34/-0.6）',
    allOk, allOk ? '三页符合基线' : detail.join(' | '))
}

/* ---- 4. mono 编号 mixin 生效：字重统一 700 ---- */
{
  /* v35 基线（第十四批更新）：stats=.section-index（页内 mono-index）、
     help=.group-index（页内）、about=.doc-num（全局 app.wxss）—— 各取各的来源 */
  {
    let allOk = true
    const st = read('pages/stats/index.wxss') || ''
    const hp = read('pages/help/index.wxss') || ''
    const ab = read('app.wxss') || ''
    const m1 = st.match(/\.section-index[^{]*\{[^}]*\}/)
    const m2 = hp.match(/\.group-index[^{]*\{[^}]*\}/)
    const m3 = ab.match(/\.doc-num[^{]*\{[^}]*\}/)
    if (!m1 || !/font-weight:700/.test(m1[0])) allOk = false
    if (!m2 || !/font-weight:700/.test(m2[0])) allOk = false
    if (!m3 || !/font-weight:700/.test(m3[0])) allOk = false
    t('栏目编号字重统一 700（stats/help 页内 + about 全局 .doc-num）', allOk,
      allOk ? '三处一致' : '存在不一致')
  }
}

/* ---- 5. 对比度修复：AI 免责声明在 quick-practice 也提级 ---- */
{
  const c = read('pages/quick-practice/index.wxss') || ''
  const m = c.match(/\.ai-disclaimer[^{]*text[^{]*\{[^}]*\}/)
  /* v35 基线：合规文案对比度标准没变，落值随 $text-3 换血 → #877d71（3.5:1） */
  t('quick-practice 免责声明 24rpx + $text-3（#877d71，对比度 3.5:1）',
    !!m && /font-size:24rpx/.test(m[0]) && /#877d71|#888888|#888(?!fff)/i.test(m[0]),
    m ? m[0].slice(0, 90) : '未找到规则')
}

/* ---- 6. 双份按压已删除：mode-btn / send-btn / voice-btn 不再有 :active scale ---- */
{
  const iv = read('pages/interview/index.wxss') || ''
  const vb = read('components/voice-button/voice-button.wxss') || ''
  t('interview .mode-btn 无 :active（原先与 hover-press 双份叠加）',
    !/\.mode-btn:active/.test(iv), '已删除')
  t('interview .send-btn.active 无 :active',
    !/\.send-btn\.active:active/.test(iv), '已删除')
  t('voice-button .voice-btn 无 :active',
    !/\.voice-btn:active/.test(vb), '已删除')
}

/* ---- 7. 新补的 hover-class 真的进了 wxml ---- */
{
  const cases = [
    ['pages/report/index.wxml', /hover-press[^"]*"/, 'report 两个 tab-item'],
    ['pages/interview-config/index.wxml', /hover-press[^"]*"/, 'config 重试按钮'],
  ]
  for (const [p, re, label] of cases) {
    const c = read(p) || ''
    t(`wxml 内存在 hover-class（${label}）`, re.test(c), re.test(c) ? '已编译' : '未找到')
  }
  const idx = read('pages/index/index.wxml') || ''
  t('首页两个 section-more 都挂了 hover-press',
    (idx.match(/section-more[^>]*hover-class/g) || []).length >= 2,
    `${(idx.match(/section-more[^>]*hover-class/g) || []).length} 处`)
}

/* ---- 8. hero 大卡按压统一到 strong 刻度 ---- */
{
  const idx = read('pages/index/index.wxss') || ''
  // ⚠️ minifier 会把 0.985 压成 .985，两种写法都要认
  const hero = (idx.match(/\.hero-press[^{]*\{[^}]*\}/) || [''])[0]
  t('首页 hero 按压走 $press-*-strong 刻度（v35：0.86 / .986）',
    /opacity:\.86|opacity:0\.86/.test(hero) && /scale\(\.986\)|scale\(0\.986\)/.test(hero),
    hero.slice(0, 100) || '未找到 .hero-press')
  const prof = read('pages/profile/index.wxml') || ''
  t('我的页 hero 挂上 hover-press-strong',
    /hover-press-strong/.test(prof), '已挂载')
  // ⚠️ hover-class 只保证绑定「单个 class 名」，传 "a b" 在部分基础库上整条失效
  const allWxml = readAll()
    .filter((f) => f.endsWith('.wxml'))
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  const multi = allWxml.match(/hover-class="[^"]*\s[^"]*"/g)
  t('全站无多类 hover-class（微信不保证 "a b" 生效）',
    !multi, multi ? `发现 ${multi.length} 处：${multi.slice(0, 3).join(' ')}` : '0 处')
}

/* ---- 8b. 触控热区：::after 撑出的热区必须真的编译进产物 ----
   ⚠️ 两个坑（都是本守卫自己踩出来的）：
     1. 产物里 `::after` 被 minifier 压成 **单冒号** `:after`
     2. scoped 样式会带 `data-v-xxxx`，选择器必须写全，否则正则匹配不到
   查不到 ≠ 没编译（v30 第一次跑就误报了一次 MISS）。
   v35 基线（第十四批更新）：全站现存的 ::after 热区补偿只剩两处 ——
     · index .header-settings -10rpx（v35 首页重做时的值）
     · interview-config .step-btn -12rpx
   旧清单里的 profile-edit .sheet-close（-16rpx）与 interview .nav-end-btn（-14rpx）
   分别随 v34 资料页重做 / v35 面试页重做（改为 .exam-bar 的 .end-btn）消失，
   再断言就是守卫在要求一个不存在的元素。 */
{
  const cases = [
    ['pages/index/index.wxss', 'header-settings', '-10rpx'],
    ['pages/interview-config/index.wxss', 'step-btn', '-12rpx'],
  ]
  for (const [f, cls, expect] of cases) {
    const c = read(f) || ''
    const m = c.match(new RegExp(`\\.${cls}\\.data-v-[a-z0-9]+:after\\{[^}]*\\}`))
    t(`热区伪元素已编译（${cls}）`, !!m && m[0].includes(expect),
      m ? m[0].slice(m[0].indexOf(':after')) : '未找到 :after 规则')
  }
}

/* ---- 8c. v30 底栏留位收口（预留值必须与 footer 实高匹配） ---- */
{
  /* v35 基线（第十四批更新）：报告页整页重做后 footer 回到正常文档流
     （唯一 position:fixed 是海报弹层 .poster-mask）—— footer 不再遮挡内容，
     「底栏留位」这道补丁的前提没了。改守更强的不变量：.footer 块内不得出现 fixed。 */
  const c = read('pages/report/index.wxss') || ''
  const foot = (c.match(/\.footer\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
  t('报告页 footer 回归正常流（不再 fixed，无需底栏留位补丁）',
    !!foot && !/position:fixed/.test(foot) && !/\b276rpx\b/.test(c),
    foot ? foot.slice(0, 80) : '未找到 .footer 规则')
  const q = read('pages/quick-practice/index.wxss') || ''
  t('快速练习底栏留位 180→176rpx',
    /176rpx/.test(q) && !/calc\(180rpx/.test(q), '已收口')
}

/* ---- 8d. 返回键热区统一 88rpx(44pt) ----
 * v32 后 5 个设置类页面（help/about/agreement/privacy/settings）的导航栏
 * 已从「每页各写一份 .nav-side」收口为全局 .pg-nav-side（定义在 app.wxss），
 * 页面 wxss 里不再有 .nav-side。旧断言只扫页面 wxss 且只认 .nav-side，
 * 于是收口后必然假红灯 —— 判据必须同时接受两种形态：
 *   ① 页面自带 .nav-side{height:88rpx}（未迁移的 profile-edit / interview 等）
 *   ② 全局 app.wxss 里 .pg-nav-side{height:88rpx}（已迁移的页面）
 * 无论哪种，最终生效的热区都必须是 88rpx，这才是不该退化的事实。 */
{
  /* v35 基线（第十四批更新）：interview 已重做为全屏考试页（根节点 .exam-page、
     顶栏 .exam-bar 自带 back-tile），不存在也不需要 .nav-side 88rpx 行标准。
     其余设置类页面维持 88rpx 热区标准。 */
  const pages = ['help', 'about', 'agreement', 'privacy', 'profile-edit', 'settings']
  const appCss = read('app.wxss') || ''
  const globalOk = /\.pg-nav-side\{[^}]*height:88rpx/.test(appCss)
  const bad = pages.filter((p) => {
    const c = read(`pages/${p}/index.wxss`) || ''
    const pageSide = /\.nav-side\.data-v-[a-z0-9]+\{[^}]*height:88rpx/.test(c)
    const pagePgNav = /\.pg-nav-side\{[^}]*height:88rpx/.test(c)
    // 页面自己带了合格热区，或用了全局 .pg-nav-side 且全局定义合格 → 通过
    if (pageSide || pagePgNav) return false
    if (globalOk) {
      // 确认该页确实引用了全局导航栏类（而不是碰巧没有 .nav-side）
      const wxml = read(`pages/${p}/index.wxml`) || ''
      if (/pg-nav-side/.test(wxml)) return false
    }
    return true
  })
  t('返回键热区统一 88rpx(44pt)（页面 .nav-side 或全局 .pg-nav-side）', bad.length === 0,
    bad.length ? `仍非 88rpx: ${bad.join(',')}` : '全部一致')
}

/* ---- 8e. 日历格几何（v32：宽高同源的定值正方）----
 *
 * ===== 这里被我自己改错过两次，务必读完再动 =====
 * v30 的断言是「.hm-slot 与 .hm-wd-cell 都是 height:56rpx」—— 那时**是**对的。
 * v31 把 .hm-slot 改成 `height:0; padding-top:100%` 想撑正方形，我（AI）当时认为
 * v30 断言过期，**把断言改成接受 padding-top:100%** —— 而那恰恰是错的：
 * 百分比 padding 相对**包含块宽度**解析，格子包含块是整行（≈542rpx），
 * 于是每格高 542rpx、整图纵向拉长十几倍（用户截图实锤）。
 * 回退到 56rpx 后仍是 39.7×56 的长方形，用户再次实锤"越改越丑"。
 *
 * v32 的根治：宽与高都引用**同一个** SCSS 变量 `$hm-cell`，两处不可能再错位。
 * 详细推导与几何由 _tools/check_calendar_geometry.js 负责（它还验了
 * "12 列定宽恰好填满卡片"和"禁止 padding-top 百分比"）。
 * 这里只做产物层的最小兜底：格子高度存在、且不等于 0。 */
{
  const c = read('components/calendar-heatmap/calendar-heatmap.wxss') || ''
  const slot = (c.match(/\.hm-slot\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
  const wd = (c.match(/\.hm-wd-cell[^{]*\{[^}]*\}/) || [''])[0]

  t('日历格高度存在（rpx 定值）', /height:\s*[\d.]+rpx/.test(slot), slot.slice(0, 80) || '未找到')
  t('★ 日历格未使用 padding-top 百分比撑高（v31 事故形态）',
    !/padding-top:100%/.test(slot), slot.slice(0, 80))
  const slotH = (slot.match(/height:\s*([\d.]+)rpx/) || [])[1]
  const wdH = (wd.match(/height:\s*([\d.]+)rpx/) || [])[1]
  t('星期格行高与格行一致（防只改一处导致错位）',
    !!slotH && slotH === wdH, `slot=${slotH || '?'} wd=${wdH || '?'}`)
}

/* ---- 9. 表格数字等宽（history 列表 meta） ---- */
{
  const c = read('pages/history/index.wxss') || ''
  const m = c.match(/\.record-meta[^{]*\{[^}]*\}/)
  t('history .record-meta 已加 tabular-nums', !!m && /tabular-nums/.test(m[0]),
    m && /tabular-nums/.test(m[0]) ? '已加' : '缺失')
}

/* ---- 10. 无 SCSS 变量泄漏到产物 ---- */
{
  const files = readAll().map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  const leak = files.match(/\$(?:text|ink|bg|border|radius|motion|press|accent|success|warning|danger)-[a-z0-9]+/g)
  t('产物 wxss 无未编译 SCSS 变量', !leak, leak ? `泄漏 ${leak.slice(0, 5).join(',')}` : '0 处')
}

/* ---- 输出 ---- */
const pass = results.filter((r) => r.pass).length
console.log(`\n[ui-polish-dist] ${pass} / ${results.length} 通过\n`)
for (const r of results) {
  console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${r.name}`)
  if (!r.pass && r.detail) console.log(`        └─ ${r.detail}`)
}
console.log('')
process.exit(pass === results.length ? 0 : 1)
