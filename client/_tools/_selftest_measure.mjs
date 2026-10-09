// 工具自检：用**已知答案**的样本验证 measure-icons.mjs 的几何计算
// 项目规则：先用已知答案的样本跑一遍，确认工具输出正确，再看它报了什么。
import { iconToCubics } from 'morphicons'

// 复刻 measure-icons.mjs 的核心算法（保持同步）
function cubicExtrema(p0, p1, p2, p3) {
  const ts = [0, 1]
  const a = -p0 + 3 * p1 - 3 * p2 + p3
  const b = 2 * (p0 - 2 * p1 + p2)
  const c = -p0 + p1
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) { const t = -c / b; if (t > 0 && t < 1) ts.push(t) }
  } else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const s = Math.sqrt(disc)
      for (const t of [(-b + s) / (2 * a), (-b - s) / (2 * a)]) if (t > 0 && t < 1) ts.push(t)
    }
  }
  const at = (t) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3 }
  let lo = Infinity, hi = -Infinity
  for (const t of ts) { const v = at(t); if (v < lo) lo = v; if (v > hi) hi = v }
  return [lo, hi]
}

function geomBBox(input) {
  const cubics = iconToCubics(input)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const acc = (v, lo, hi) => [v < lo ? v : lo, v > hi ? v : hi]
  for (const sub of cubics) {
    const p = sub.pts
    if (!p || p.length < 2) continue
    ;[x0, x1] = acc(p[0], x0, x1)
    ;[y0, y1] = acc(p[1], y0, y1)
    for (let i = 2; i + 5 < p.length; i += 6) {
      const px = p[i - 2], py = p[i - 1]
      const [lx, hx] = cubicExtrema(px, p[i], p[i + 2], p[i + 4])
      const [ly, hy] = cubicExtrema(py, p[i + 1], p[i + 3], p[i + 5])
      ;[x0, x1] = acc(lx, x0, x1); [x0, x1] = acc(hx, x0, x1)
      ;[y0, y1] = acc(ly, y0, y1); [y0, y1] = acc(hy, y0, y1)
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }
}

const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol
let pass = 0, fail = 0
function check(label, got, want) {
  const ok = near(got.w, want.w) && near(got.h, want.h)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: got ${got.w.toFixed(2)}×${got.h.toFixed(2)}, want ${want.w}×${want.h}`)
  ok ? pass++ : fail++
}

// ① 水平直线 M5 12h14 → 宽 14、高 0
check('h-line  M5 12h14', geomBBox([['path', { d: 'M5 12h14' }]]), { w: 14, h: 0 })

// ② 竖直线 M12 5v14 → 宽 0、高 14
check('v-line  M12 5v14', geomBBox([['path', { d: 'M12 5v14' }]]), { w: 0, h: 14 })

// ③ 圆 cx12 cy12 r10 → 20×20
check('circle r10', geomBBox([['circle', { cx: '12', cy: '12', r: '10' }]]), { w: 20, h: 20 })

// ④ rect x2 y6 w20 h14 → 20×14
check('rect 20x14', geomBBox([['rect', { x: '2', y: '6', width: '20', height: '14' }]]), { w: 20, h: 14 })

// ⑤ 十字 plus（M12 3.5v17 + M3.5 12h17）→ 17×17
check('cross 17x17', geomBBox([['path', { d: 'M12 3.5v17' }], ['path', { d: 'M3.5 12h17' }]]), { w: 17, h: 17 })

// ⑥ 二次贝塞尔过冲检验：Q 控制点远高于端点，极值必须取到曲线顶点而非端点
//    M0 10 Q 5 0 10 10  → 曲线最低 y = 5（顶点），所以 bbox 高 = 5，宽 = 10
check('quadratic apex', geomBBox([['path', { d: 'M0 10Q5 0 10 10' }]]), { w: 10, h: 5 })

// ⑦ 三次贝塞尔 S 曲线 M0 0C0 10 10 10 10 0 → 宽10 高 7.5
check('cubic S-curve', geomBBox([['path', { d: 'M0 0C0 10 10 10 10 0' }]]), { w: 10, h: 7.5 })

// ⑧ 直线对角线 M0 0L10 10 → 10×10
check('diagonal', geomBBox([['path', { d: 'M0 0L10 10' }]]), { w: 10, h: 10 })

// ⑨ 折线 polyline 0,0 10,0 10,10 → 10×10
check('polyline', geomBBox([['polyline', { points: '0,0 10,0 10,10' }]]), { w: 10, h: 10 })

/* ⑩ 回归：markupToIconNode 的属性正则必须匹配含数字的属性名（x1/x2/y1/y2）。
 * 曾经的 bug：[a-zA-Z-]+ 匹配不到 x1，<line x1="8" ... x2="21"> 被解析成无坐标的线，
 * 于是 order 图标被误测成 4.4 宽（真实 20）。这里直接对**解析器**做断言。 */
function markupToIconNode(inner) {
  const nodes = []
  const re = /<(path|line|circle|ellipse|rect|polyline|polygon)\b([^>]*?)\/?>/g
  let m
  while ((m = re.exec(inner))) {
    const attrs = {}
    const ar = /([a-zA-Z0-9-]+)="([^"]*)"/g
    let a
    while ((a = ar.exec(m[2]))) attrs[a[1]] = a[2]
    nodes.push([m[1], attrs])
  }
  return nodes
}
const parsedLine = markupToIconNode('<line x1="8" y1="6" x2="21" y2="6"/>')[0]
const hasCoords = parsedLine[1].x1 === '8' && parsedLine[1].x2 === '21' && parsedLine[1].y1 === '6' && parsedLine[1].y2 === '6'
console.log(`${hasCoords ? 'PASS' : 'FAIL'}  line 属性 x1/x2/y1/y2 被正确解析: ${JSON.stringify(parsedLine[1])}`)
hasCoords ? pass++ : fail++

// 该 line 的 bbox 必须是 13×0（8→21），而不是 0×0
// 注意：iconToCubics 接受的是**节点列表**，单个节点要包一层数组
const lineBox = geomBBox([parsedLine])
const lineOk = near(lineBox.w, 13) && near(lineBox.h, 0)
console.log(`${lineOk ? 'PASS' : 'FAIL'}  line bbox = ${lineBox.w.toFixed(1)}×${lineBox.h.toFixed(1)}, want 13×0`)
lineOk ? pass++ : fail++

console.log(`\n${fail === 0 ? 'ALL PASS' : 'HAS FAILURES'}: ${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
