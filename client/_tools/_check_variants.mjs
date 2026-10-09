// 核对新增颜色变体：颜色与几何必须与基座一致（只换色，不换形）
import fs from 'node:fs'

const src = fs.readFileSync('src/utils/svg-icons.js', 'utf8')

const get = (name) => {
  const m = src.match(new RegExp(`'${name}':\\s*"data:image/svg\\+xml;base64,([A-Za-z0-9+/=]+)"`))
  if (!m) return null
  const svg = Buffer.from(m[1], 'base64').toString('utf8')
  return {
    color: (svg.match(/stroke="(#[0-9A-F]{6})"/) || [])[1],
    sw: (svg.match(/stroke-width="([\d.]+)"/) || [])[1],
    d: [...svg.matchAll(/d="([^"]*)"/g)].map((x) => x[1]).join('|')
  }
}

let fail = 0
const cases = [
  ['chevron-right', 'chevron-right-ash', '#C8C8C8'],
  ['chevron-right', 'chevron-right-gray', '#888888'],
  ['chevron-down', 'chevron-down-gray', '#888888']
]

for (const [base, variant, wantColor] of cases) {
  const b = get(base)
  const v = get(variant)
  if (!b || !v) { console.log(`❌ ${variant}: 缺失（base=${!!b} variant=${!!v}）`); fail++; continue }
  const sameGeom = b.d === v.d
  const sameSw = b.sw === v.sw
  const colorOk = v.color === wantColor
  const ok = sameGeom && sameSw && colorOk
  if (!ok) fail++
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${variant.padEnd(20)} 颜色 ${v.color}${colorOk ? ' ✓' : ` ✗(期望 ${wantColor})`}  ` +
    `几何${sameGeom ? '一致 ✓' : '不一致 ✗'}  描边 ${v.sw}${sameSw ? ' ✓' : ' ✗'}`
  )
  console.log(`      几何: ${v.d}`)
}

console.log(`\n${fail === 0 ? '✅ 新增变体均为"同形换色"' : `⚠️ ${fail} 项异常`}`)
if (fail) process.exitCode = 1
