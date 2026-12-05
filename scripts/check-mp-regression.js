/**
 * 小程序产物回归比对（App 改造专用）
 * ----------------------------------
 * 用 `_baseline_mp_weixin.txt`（App 改造开工前锁定的 170 文件 SHA256 清单）比对当前
 * `client/dist/build/mp-weixin` 产物，确认改造没有弄坏小程序端。
 *
 * 判定口径（重要，别用聚合哈希）：
 *   聚合哈希对「文件顺序」「路径分隔符」「BOM」都敏感，基线自身重算都会不一致，
 *   所以这里只认逐文件比对。
 *
 * 三级判定（顺序判定，先中先算）：
 *   ① identical  —— 原始 SHA256 与基线一致，文件没变。
 *   ② rescoped   —— 只差 Vue 的 `<style scoped>` 作用域 ID（形如 `data-v-fb234f9f`、
 *                   `waveIdle-fb234f9f`）。作用域 ID 是 SFC 块内容的哈希，源码里**任何字符**
 *                   变动（包括增删一行注释）都会让它变，但产物 CSS 规则与选择器结构完全不变，
 *                   属功能等价。判定方式：把 `-<8位hex>` 归一成 `-@SCOPE@` 后哈希比对。
 *                   ⚠️ 归一化只吃「连字符 + 8 位 hex」，不会误伤 `#aabbcc` / `#aabbccdd` 这类颜色值。
 *   ③ changed    —— 其余一切差异。必须登记进 `_mp_expected.json`（记录归一化后的期望哈希）
 *                   才算「预期改动」，否则判为回归。
 *
 * 用法：
 *   node scripts/check-mp-regression.js            正常校验（有未登记差异即 exit 1）
 *   node scripts/check-mp-regression.js --verbose  打印全量差异清单
 *   node scripts/check-mp-regression.js --accept   把当前 changed 的文件写进 _mp_expected.json
 *                                                  （只在「确认这批改动是小程序端也接受的」时用）
 *   退出码 0 = 无回归；1 = 有回归（打印差异明细）
 *
 * 「新增文件」也要能登记（见 `__added__`）：
 *   App 改造会往 client/src 里加新模块（如 utils/login-copy.js），小程序页面 import 之后
 *   产物里就会多出这个文件 —— 这是**预期的新增**，不是回归。但也不能一刀切放过所有新增
 *   （那会把「忘了删的调试文件」一起放进去），所以走白名单：`_mp_expected.json` 的
 *   `__added__` 数组里列出的相对路径才放过。
 *   --accept 会把当前未登记的 added 一并写进 `__added__`。
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'client', 'dist', 'build', 'mp-weixin')
const BASELINE = path.join(ROOT, '_baseline_mp_weixin.txt')
const EXPECTED = path.join(ROOT, '_mp_expected.json')
/* 「预期新增」白名单的键名。放在同一份 _mp_expected.json 里，
   但用 __ 前缀与「已登记哈希」的文件键区分开（文件键都是 utils/xxx.js 这种相对路径）。 */
const ADDED_KEY = '__added__'

const argv = process.argv.slice(2)
const verbose = argv.includes('--verbose')
const accept = argv.includes('--accept')

/* 会参与「作用域 ID 归一化」的文本扩展名。
   二进制（png/jpg/mp3…）一律走原始哈希，绝不解码成 utf8 再比 —— 那会把编码损坏误判成差异。 */
const TEXT_EXT = new Set(['.js', '.json', '.wxml', '.wxss', '.html', '.wxs', '.css'])

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : [p]
  })
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').toUpperCase()

/* 作用域 ID 在三种位置出现，都要归一，否则同一次改动会被拆成「已归一」+「未归一」两半：
 *   · 前缀形：data-v-69b33086（选择器 / class）
 *   · 后缀形：waveIdle-fb234f9f（keyframes 名、动画名）
 *   · 内嵌形：u-i="69b33086-0"（小程序组件实例 id，是「作用域ID-序号」）
 * 归一化只吃 8 位十六进制，不会误伤 #aabbcc / #aabbccdd 这类颜色值。 */
const SCOPE_PATTERNS = [
  [/-(?<!#)[0-9a-f]{8}\b/g, '-@SCOPE@'],
  [/([A-Za-z][A-Za-z0-9]*)-[0-9a-f]{8}\b/g, '$1-@SCOPE@'],
  [/\b[0-9a-f]{8}-(?=\d)/g, '@SCOPE@-']
]

function normalizeScope(text) {
  return SCOPE_PATTERNS.reduce((s, [re, to]) => s.replace(re, to), text)
}

/** 作用域 ID 归一化后再哈希；二进制返回 null（表示不适用） */
function scopedHash(buf, rel) {
  if (!TEXT_EXT.has(path.extname(rel).toLowerCase())) return null
  return sha256(Buffer.from(normalizeScope(buf.toString('utf8')), 'utf8'))
}

// 统一成「/ 分隔、无 BOM」的相对路径，跨平台与跨编辑器稳定
function normalizeRel(p) {
  return p.split(path.sep).join('/').replace(/^\uFEFF/, '')
}

function readBaseline() {
  const map = new Map()
  const text = fs.readFileSync(BASELINE, 'utf8').replace(/^\uFEFF/, '')
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\uFEFF/, '').trim()
    if (!line) continue
    const i = line.lastIndexOf(':')
    if (i <= 0) continue
    // 基线里的路径用反斜杠（Windows 记录），统一成正斜杠
    map.set(normalizeRel(line.slice(0, i)), line.slice(i + 1).trim())
  }
  return map
}

function readExpected() {
  if (!fs.existsSync(EXPECTED)) return {}
  try {
    return JSON.parse(fs.readFileSync(EXPECTED, 'utf8').replace(/^\uFEFF/, '')) || {}
  } catch (e) {
    console.error(`_mp_expected.json 解析失败：${e.message}`)
    process.exit(1)
  }
}

function main() {
  if (!fs.existsSync(DIST)) {
    console.error(`找不到小程序产物：${DIST}\n先跑：node scripts/build-mp.js`)
    process.exit(1)
  }
  if (!fs.existsSync(BASELINE)) {
    console.error(`找不到基线清单：${BASELINE}`)
    process.exit(1)
  }

  const baseline = readBaseline()
  const expected = readExpected()
  const allowedAdded = new Set(Array.isArray(expected[ADDED_KEY]) ? expected[ADDED_KEY] : [])

  const added = []
  const addedUnexpected = []
  const changed = []
  const unregistered = []
  const currentScoped = {}
  const currentAll = new Set()

  /* 关于「仅换作用域 ID」这一级：基线只存了原始 SHA256，没有存文件内容，
   * 所以没办法把基线归一化后再比 —— 即「改动前就该是 rescoped」这种情况在本工具里无法自动判定。
   * 因此判定只有两态：
   *   · 已登记（_mp_expected.json 里有该文件的归一化哈希且与当前一致）→ 预期改动，放过
   *   · 未登记 → 报警，需人工确认后用 --accept 登记
   * 千万不要把聚合哈希或「归一化后与基线原始哈希相同」当成捷径：前者对文件顺序/BOM 敏感，
   * 后者恒不成立（归一化改过字符串，哈希必然不同）。
   * 手工确认差异性质的方法（曾用于本轮 settings 页）：还原改动前的源文件 → 重建 →
   * 快照产物 → 恢复改动 → 再重建 → 对两版产物做归一化后逐字节比较。 */
  for (const file of walk(DIST)) {
    const rel = normalizeRel(path.relative(DIST, file))
    currentAll.add(rel)
    const buf = fs.readFileSync(file)
    const raw = sha256(buf)
    const scoped = scopedHash(buf, rel)
    if (scoped) currentScoped[rel] = scoped

    if (!baseline.has(rel)) {
      added.push(rel)
      if (!allowedAdded.has(rel)) addedUnexpected.push(rel)
      continue
    }
    if (baseline.get(rel) === raw) continue

    changed.push(rel)
    if (!scoped) { unregistered.push(rel); continue }
    const want = expected[rel]
    const wantHash = want && typeof want === 'object' ? want.hash : want
    if (!wantHash || wantHash !== scoped) unregistered.push(rel)
  }
  const missing = [...baseline.keys()].filter((rel) => !currentAll.has(rel))

  console.log(`基线 ${baseline.size} 个文件 / 当前 ${currentAll.size} 个文件`)
  console.log(
    `新增 ${added.length}（未登记 ${addedUnexpected.length}） / 缺失 ${missing.length} / 内容变化 ${changed.length}（未登记 ${unregistered.length}）`
  )

  if (accept && (unregistered.length || addedUnexpected.length)) {
    const reasonIdx = argv.indexOf('--reason')
    const reason = reasonIdx >= 0 ? argv[reasonIdx + 1] || '' : ''
    const next = { ...expected }
    for (const rel of unregistered) {
      if (!currentScoped[rel]) continue
      next[rel] = reason ? { hash: currentScoped[rel], reason } : { hash: currentScoped[rel] }
    }
    if (addedUnexpected.length) {
      next[ADDED_KEY] = [...allowedAdded, ...addedUnexpected].sort()
    }
    fs.writeFileSync(EXPECTED, JSON.stringify(next, null, 2) + '\n', 'utf8')
    console.log(
      `\n已登记：内容变化 ${unregistered.length} 个、预期新增 ${addedUnexpected.length} 个${reason ? `（理由：${reason}）` : ''}`
    )
    console.log('⚠️ 登记前请确认这些是小程序端也接受的改动；登记后它们会被视为「预期」而不再报警')
    process.exit(0)
  }

  const dirty = addedUnexpected.length || missing.length || unregistered.length
  if (dirty || verbose) {
    const show = (title, list) => {
      if (!list.length) return
      console.log(`\n${title}（${list.length}）`)
      for (const k of verbose ? list : list.slice(0, 40)) console.log(`  ${k}`)
      if (!verbose && list.length > 40) console.log(`  …另有 ${list.length - 40} 个，加 --verbose 看全`)
    }
    show('新增（未登记 → 判为回归）', addedUnexpected)
    show('新增（已登记为预期）', added.filter((k) => !addedUnexpected.includes(k)))
    show('缺失', missing)
    show('内容变化（已登记为预期）', changed.filter((k) => !unregistered.includes(k)))
    show('内容变化（未登记 → 判为回归）', unregistered)
  }

  if (dirty) {
    console.log('\n✗ 小程序产物出现了未登记的差异，请确认是否为预期改动')
    console.log('  确认无副作用后可执行：node scripts/check-mp-regression.js --accept')
    process.exit(1)
  }

  console.log('\n✓ 小程序产物与基线一致（含已登记的预期改动），无回归')
}

main()
