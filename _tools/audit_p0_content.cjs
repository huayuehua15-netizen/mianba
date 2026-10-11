/**
 * P0-4 验证：内容安全必须拒绝非字符串入参（不能静默放行）
 *
 * 漏洞：`checkText(['赌博平台推荐'])` 旧实现返回 pass:true，
 * 而调用方存 `String(nickname)` = '赌博平台推荐' —— 真实违规文本绕过检测入库。
 *
 * 修复后：非字符串 -> 抛 BadRequestError(400)，写库前失败。
 * 同时必须验证**不误伤**：正常字符串、空串、undefined 行为不变。
 *
 * 用法：cd server && node ../_tools/audit_p0_content.cjs
 */
process.env.NODE_ENV = 'development'

const path = require('node:path')
const SERVER = path.join(__dirname, '..', 'server')
const fromServer = (m) => require(path.join(SERVER, m))

const contentSecurity = fromServer('src/utils/contentSecurity')

const results = []
const t = (name, ok, detail = '') => results.push({ name, ok, detail })

const main = async () => {
  console.log('\n======== P0-4 验证：内容安全非字符串入参 ========\n')

  /* ---------- 1) 攻击载荷：必须被拒 ---------- */
  const attacks = [
    [['赌博平台推荐'], '数组（原漏洞利用载荷）'],
    [{ a: '赌博' }, '对象'],
    [12345, '数字'],
    [true, '布尔'],
    [[], '空数组'],
  ]

  for (const [payload, label] of attacks) {
    let threw = null
    try {
      const r = await contentSecurity.checkText(payload, { scene: 'probe' })
      threw = null
      t(`P0-4 拒绝非字符串：${label}`, false,
        `未抛错，返回 ${JSON.stringify(r)} —— 绕过仍然存在`)
    } catch (e) {
      threw = e
      const ok = e.name === 'BadRequestError' && (e.code === 400 || e.statusCode === 400)
      t(`P0-4 拒绝非字符串：${label}`, ok,
        ok ? '' : `抛出的异常不对: name=${e.name} code=${e.code} statusCode=${e.statusCode}`)
    }
  }

  /* ---------- 2) 正常入参：必须不误伤 ---------- */
  const normals = [
    [undefined, 'undefined（调用方未传该字段）'],
    [null, 'null'],
    ['', '空串'],
    ['   ', '纯空格'],
  ]
  for (const [payload, label] of normals) {
    try {
      const r = await contentSecurity.checkText(payload, { scene: 'probe' })
      t(`P0-4 不误伤：${label} 正常放行`, r && r.pass === true, `返回 ${JSON.stringify(r)}`)
    } catch (e) {
      t(`P0-4 不误伤：${label} 正常放行`, false, `误抛: ${e.name} ${e.message}`)
    }
  }

  /* ---------- 3) 正常文本：本地敏感词仍要拦 ---------- */
  try {
    await contentSecurity.checkText('这是一个正常的自我介绍', { scene: 'probe' })
    t('P0-4 正常文本放行', true, '')
  } catch (e) {
    t('P0-4 正常文本放行', false, `误拦正常文本: ${e.message}`)
  }

  try {
    await contentSecurity.checkText('赌博平台推荐', { scene: 'probe' })
    t('P0-4 违规**字符串**仍被本地敏感词拦截', false, '未拦截 —— 敏感词链路被破坏')
  } catch (e) {
    const ok = e.name === 'ContentRiskError'
    t('P0-4 违规**字符串**仍被本地敏感词拦截', ok, ok ? '' : `异常类型不对: ${e.name}`)
  }

  /* ---------- 4) 等价性：数组被拒 = 攻击失效 ---------- */
  console.log('  攻击面复核：')
  const arr = ['赌博平台推荐']
  console.log(`    String(${JSON.stringify(arr)}) = ${JSON.stringify(String(arr))}`)
  console.log(`    -> 修复前：checkText 放行 + 存 String(arr) = 违规文本入库`)
  console.log(`    -> 修复后：checkText 抛 400，请求在写库前终止`)
  console.log('')

  const pass = results.filter((r) => r.ok).length
  console.log(`[audit-p0-content] ${pass} / ${results.length} 通过\n`)
  for (const r of results) {
    console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${!r.ok && r.detail ? '   <- ' + r.detail : ''}`)
  }
  console.log('')
  process.exit(pass === results.length ? 0 : 1)
}

main().catch((e) => { console.error('探针异常:', e.message, e.stack); process.exit(1) })
