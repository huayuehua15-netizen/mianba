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
  t('$track → #f0f0f0 至少 3 处（report/profile/day-detail 三处轨道统一）',
    (files.match(/#f0f0f0/g) || []).length >= 3,
    `实际 ${(files.match(/#f0f0f0/g) || []).length} 处`)
  t('$text-muted → #595959 至少 2 处（help 答案 / config 分类 tab）',
    (files.match(/#595959/g) || []).length >= 2,
    `实际 ${(files.match(/#595959/g) || []).length} 处`)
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
  const pages = ['pages/stats/index.wxss', 'pages/index/index.wxss', 'pages/quick-practice/index.wxss']
  let allOk = true
  const detail = []
  for (const p of pages) {
    const c = read(p) || ''
    // ⚠️ 两处坑（都是本守卫自己踩出来的）：
    //   1. minifier 把 -0.5rpx 压成 -.5rpx，两种写法都要认
    //   2. 选择器要卡住 `{`，否则 .section-title-wrap 会先匹配上
    const m = c.match(/\.(?:section-title|sec-label)(?![-\w])[^{]*\{[^}]*\}/)
    const sec = m ? m[0] : ''
    // ⚠️ minifier 会把 -0.5rpx 压成 -.5rpx，两种写法都要认
    const ok = /font-size:32rpx/.test(sec) && /letter-spacing:-(\.5|0\.5)rpx/.test(sec)
    if (!ok) { allOk = false; detail.push(`${p}:MISS → ${sec.slice(0, 70)}`) }
  }
  t('栏目标题统一 32rpx / -0.5rpx（stats / index / quick-practice）',
    allOk, allOk ? '三页一致' : detail.join(' | '))
}

/* ---- 4. mono 编号 mixin 生效：字重统一 700 ---- */
{
  const pages = ['pages/stats/index.wxss', 'pages/help/index.wxss', 'pages/about/index.wxss']
  let allOk = true
  for (const p of pages) {
    const c = read(p) || ''
    const m = c.match(/\.(?:section-index|group-index|about-index)[^{]*\{[^}]*\}/)
    if (!m || !/font-weight:700/.test(m[0])) allOk = false
  }
  t('栏目编号字重统一 700（此前并存 600/700/bold 三档）', allOk, allOk ? '三页一致' : '存在不一致')
}

/* ---- 5. 对比度修复：AI 免责声明在 quick-practice 也提级 ---- */
{
  const c = read('pages/quick-practice/index.wxss') || ''
  const m = c.match(/\.ai-disclaimer[^{]*text[^{]*\{[^}]*\}/)
  t('quick-practice 免责声明 24rpx + #888（面试页/报告页 v24 早已修，本页 v29 补齐）',
    !!m && /font-size:24rpx/.test(m[0]) && /#888888|#888(?!fff)/i.test(m[0]),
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
  t('首页 hero 按压走 $press-*-strong 刻度（0.85 / .985）',
    /opacity:\.85|opacity:0\.85/.test(hero) && /scale\(\.985\)|scale\(0\.985\)/.test(hero),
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

/* ---- 8b. v30 触控热区：::after 撑出的热区必须真的编译进产物 ----
   ⚠️ 两个坑（都是本守卫自己踩出来的）：
     1. 产物里 `::after` 被 minifier 压成 **单冒号** `:after`
     2. scoped 样式会带 `data-v-xxxx`，选择器必须写全，否则正则匹配不到
   查不到 ≠ 没编译（v30 第一次跑就误报了一次 MISS）。 */
{
  const cases = [
    ['pages/index/index.wxss', 'header-settings', '-8rpx'],
    ['pages/interview-config/index.wxss', 'step-btn', '-12rpx'],
    ['pages/profile-edit/index.wxss', 'sheet-close', '-16rpx'],
    ['pages/interview/index.wxss', 'nav-end-btn', '-14rpx'],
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
  const c = read('pages/report/index.wxss') || ''
  // 实高 = 20+88+16+88+24 = 236rpx；预留 300 会多出 64rpx(33px) 死白
  t('报告页底栏留位 300→276rpx（原值多出 64rpx 死白）',
    /276rpx/.test(c) && !/300rpx/.test(c), '已收口')
  const q = read('pages/quick-practice/index.wxss') || ''
  t('快速练习底栏留位 180→176rpx',
    /176rpx/.test(q) && !/calc\(180rpx/.test(q), '已收口')
}

/* ---- 8d. v30 返回键热区 7 页统一 88rpx ---- */
{
  const pages = ['help', 'about', 'agreement', 'privacy', 'profile-edit', 'settings', 'interview']
  const bad = pages.filter((p) => {
    const c = read(`pages/${p}/index.wxss`) || ''
    return !/\.nav-side\.data-v-[a-z0-9]+\{[^}]*height:88rpx/.test(c)
  })
  t('7 个二级页返回键热区统一 88rpx(44pt)', bad.length === 0,
    bad.length ? `仍非 88rpx: ${bad.join(',')}` : '全部一致')
}

/* ---- 8e. v30 日历格加高（格与星期标签必须同步，否则错位） ---- */
{
  const c = read('components/calendar-heatmap/calendar-heatmap.wxss') || ''
  const slot = (c.match(/\.hm-slot\.data-v-[a-z0-9]+\{[^}]*\}/) || [''])[0]
  const wd = (c.match(/\.hm-wd-cell[^{]*\{[^}]*\}/) || [''])[0]
  t('日历格 40→56rpx', /height:56rpx/.test(slot), slot.slice(0, 50) || '未找到')
  t('星期标签同步 56rpx（与格行同心，不同步会错位）',
    /height:56rpx/.test(wd), wd.slice(0, 50) || '未找到')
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
