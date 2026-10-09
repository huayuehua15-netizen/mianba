/**
 * 生成可交互的动态图标预览页（给用户目视走查用）
 * ============================================================================
 * 纯静态 HTML + 内联 data URI，双击即可在浏览器打开，不需要起服务、不需要构建。
 * 用途：用户在微信开发者工具走查之前，先快速看一眼"图标到底怎么动"。
 *
 * 运行：node _tools/make-morph-preview.mjs
 * 产出：client/_tools/morph-preview.html
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MORPH_FRAMES, MORPH_FRAME_MS } from '../src/utils/morph-icons.js'
import { PAIRS, PAIRS_RESERVE } from './_morph-lib.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(__dirname, 'morph-preview.html')

// 哪些 pair 已接入页面（与 verify-morphs.mjs 同一判据）
const wired = new Set(PAIRS.map((p) => p.id))

const demo = (key, label, note, size = 56) => {
  const frames = MORPH_FRAMES[key]
  if (!frames) return ''
  return `
  <div class="row">
    <div class="meta">
      <div class="name">${label}</div>
      <div class="note">${note}</div>
      <div class="key">${key}</div>
    </div>
    <div class="stage">
      <img id="anim-${key}" class="anim" width="${size}" height="${size}" src="${frames[0]}" alt="">
    </div>
    <div class="strip">${frames.map((u) => `<img src="${u}" width="34" height="34" alt="">`).join('')}</div>
  </div>`
}

const wiredRows = PAIRS.map((p) => {
  const keys = p.colors.map((c) => (c === '#FFFFFF' ? p.id + '-white' : p.id))
  return keys.map((k) => demo(k, `${p.id}${k.endsWith('-white') ? ' · 白' : ''}`, p.colors.length > 1 ? '双色变体（透明度交叉淡入）' : '单色')).join('')
}).join('')

const reserveRows = PAIRS_RESERVE.map((p) => `
  <div class="row is-reserve">
    <div class="meta">
      <div class="name">${p.id}</div>
      <div class="note">备用池（未烘焙 · 未接入）</div>
      <div class="key">${p.from || p.fromD} → ${p.to || p.toD}</div>
    </div>
    <div class="stage muted">启用后在此预览</div>
  </div>`).join('')

// 每个已烘焙的键配一个播放脚本（来回循环，30ms/帧）
const scripts = Object.keys(MORPH_FRAMES).map((k) => {
  const frames = JSON.stringify(MORPH_FRAMES[k])
  return `(function(){const F=${frames};const el=document.getElementById('anim-${k}');if(!el)return;let i=0,dir=1;
setInterval(()=>{i+=dir;if(i>=F.length-1){i=F.length-1;dir=-1}else if(i<=0){i=0;dir=1}el.src=F[i]},${MORPH_FRAME_MS})})()`
}).join('\n')

const html = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<title>面霸AI · 动态图标预览（morphicons）</title>
<style>
  :root { color-scheme: light }
  * { box-sizing: border-box }
  body {
    margin: 0; padding: 32px 28px 64px;
    font: 14px/1.6 -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
    background: #FAFAFA; color: #1A1A1A;
  }
  h1 { font-size: 22px; margin: 0 0 6px; font-weight: 800 }
  h2 { font-size: 15px; margin: 34px 0 4px; font-weight: 700 }
  .lede { color: #6B6B6B; font-size: 13px; margin-bottom: 4px; max-width: 860px }
  .lede code { background: #EFEFEF; padding: 1px 5px; border-radius: 4px; font-size: 12px }
  .hint { color: #8C8C8C; font-size: 12px; margin-bottom: 10px }
  .row {
    display: flex; align-items: center; gap: 20px;
    background: #FFF; border: 1px solid #EBEBEB; border-radius: 12px;
    padding: 14px 18px; margin-bottom: 10px;
  }
  .row.is-reserve { opacity: .5 }
  .meta { width: 250px; flex-shrink: 0 }
  .name { font-weight: 700; font-size: 14px }
  .note { color: #8C8C8C; font-size: 12px }
  .key { color: #B8B8B8; font-size: 11px; font-family: ui-monospace, Consolas, monospace }
  .stage {
    width: 76px; height: 76px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    background: #FAFAFA; border-radius: 10px;
  }
  .stage.muted { font-size: 11px; color: #B8B8B8; text-align: center; width: 150px }
  .anim { display: block }
  .strip { display: flex; gap: 3px; flex-wrap: wrap; align-items: center }
  .strip img { display: block; background: #FAFAFA; border-radius: 4px }
  footer { margin-top: 30px; color: #9A9A9A; font-size: 12px; max-width: 880px }
  footer a { color: #1A1A1A }
</style>
<h1>面霸AI · 动态图标预览</h1>
<p class="lede">
  变形算法来自 <a href="https://github.com/guillermolg00/morphicons" target="_blank" rel="noopener">morphicons</a>
  的纯核心（<code>resampleIcon → buildPlan → interpPolar → serialize</code>），
  图标几何来自 <a href="https://lucide.dev" target="_blank" rel="noopener">Lucide</a>。
  帧序列在<strong>构建期</strong>烘焙好，运行期只换 <code>&lt;image src&gt;</code>，真机零计算。
</p>
<p class="hint">左侧大图循环播放变形过程；右侧是逐帧胶片。每帧间隔 ${MORPH_FRAME_MS}ms。</p>

<h2>已接入页面</h2>
<p class="hint">这些已经写进页面，微信开发者工具里走查时能看到同样的效果。</p>
${wiredRows}

<h2>备用池</h2>
<p class="hint">已定义但<strong>未烘焙</strong>（不占小程序包体）。需要时把定义从
  <code>PAIRS_RESERVE</code> 移到 <code>PAIRS</code> 并重跑生成器即可。</p>
${reserveRows}

<footer>
  帧序列产物：<code>client/src/utils/morph-icons.js</code>　·　
  生成器：<code>client/_tools/gen-morphs.mjs</code>　·　
  验证：<code>node _tools/verify-morphs.mjs</code><br>
  首帧与末帧使用目标的<strong>规范曲线</strong>（canonical snap），静止态与静态图标逐笔一致。
</footer>
<script>
${scripts}
</script>
</html>
`

fs.writeFileSync(OUT, html, 'utf8')
console.log(`预览页已写出: ${OUT}`)
console.log(`  ${Object.keys(MORPH_FRAMES).length} 组帧序列，${PAIRS.length} 对已接入，${PAIRS_RESERVE.length} 对备用`)
console.log(`  文件大小: ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB（含全部帧的内联 data URI）`)
