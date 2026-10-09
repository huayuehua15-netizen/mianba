// 核对新增图标：存在、颜色正确、图元数量合理
import fs from 'node:fs'

const src = fs.readFileSync('src/utils/svg-icons.js', 'utf8')
const want = ['file-text-2', 'log-in', 'refresh-cw', 'bookmark', 'square-pen', 'close', 'close-white', 'close-ash']
let fail = 0

for (const n of want) {
  const m = src.match(new RegExp(`'${n}':\\s*"data:image/svg\\+xml;base64,([A-Za-z0-9+/=]+)"`))
  if (!m) { console.log(`FAIL  ${n.padEnd(14)} 缺失`); fail++; continue }
  const svg = Buffer.from(m[1], 'base64').toString('utf8')
  const color = (svg.match(/stroke="(#[0-9A-F]{6})"/) || [])[1]
  const tags = (svg.match(/<(path|line|circle|rect|polyline|polygon|ellipse)\b/g) || []).length
  // 每个变体都必须有颜色与至少一个图元
  const ok = !!color && tags >= 1
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n.padEnd(14)} 颜色=${color} 图元=${tags}`)
}

// close 三个变体必须**同形**（只换色），否则不叫变体
console.log('\n--- close 系列同形核对 ---')
{
  const getD = (n) => {
    const m = src.match(new RegExp(`'${n}':\\s*"data:image/svg\\+xml;base64,([A-Za-z0-9+/=]+)"`))
    if (!m) return null
    const svg = Buffer.from(m[1], 'base64').toString('utf8')
    return (svg.match(/d="([^"]*)"/g) || []).join('|')
  }
  const base = getD('close')
  for (const n of ['close', 'close-white', 'close-ash']) {
    const d = getD(n)
    const same = d !== null && d === base
    if (!same) fail++
    console.log(`${same ? 'PASS' : 'FAIL'}  ${n.padEnd(14)} ${d ? d.slice(0, 60) : '缺失'}`)
  }
}

// 反向核对：确认这些名字确实**不在**旧快照里（是真新增，不是覆盖）
const legacy = fs.readFileSync('_tools/_legacy-icons.fixture.js', 'utf8')
console.log('\n--- 与旧快照对比 ---')
for (const n of want) {
  const inLegacy = new RegExp(`'${n}':`).test(legacy)
  console.log(`${inLegacy ? '⚠️ 旧快照已存在' : '✓ 确认是新增'}  ${n}`)
}

console.log(`\n${fail === 0 ? '✅ 新增图标全部就绪' : `⚠️ ${fail} 项异常`}`)
if (fail) process.exitCode = 1
