// 严格扫描：页面/组件 wxml 里用到、但对应 json 的 usingComponents 未声明的项目组件。
// 内置标签白名单 + 项目组件集合（从 components/ 目录实际文件得出），避免误判。
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..', 'dist', 'build', 'mp-weixin')

// 微信内置标签，不需要注册
const BUILTIN = new Set([
  'view', 'text', 'image', 'button', 'input', 'textarea', 'scroll-view',
  'swiper', 'swiper-item', 'navigator', 'block', 'template', 'import',
  'canvas', 'video', 'audio', 'progress', 'checkbox', 'checkbox-group',
  'radio', 'radio-group', 'switch', 'slider', 'picker', 'picker-view',
  'picker-view-column', 'form', 'label', 'icon', 'rich-text', 'web-view',
  'camera', 'live-player', 'live-pusher', 'open-data', 'official-account',
  'cover-view', 'cover-image', 'movable-area', 'movable-view', 'map',
  'arbitrary-component', 'page-container', 'root-portal', 'editor',
  'keyboard-accessory', 'editor-portal', 'selection', 'match-media',
  'grid-view', 'sticky-section', 'sticky-header', 'dragger', 'custom-tab-bar',
])

// 收集项目自定义组件：json 里含 "component": true 的目录
const componentNames = new Set()
function collectComponents(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) {
      const jsonPath = path.join(full, name + '.json')
      if (fs.existsSync(jsonPath)) {
        try {
          const j = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
          if (j.component === true) componentNames.add(name)
        } catch (e) { /* 忽略非法 json */ }
      }
    }
  }
}
collectComponents(path.join(ROOT, 'components'))
console.log('项目自定义组件集合:', [...componentNames].join(', '))

// 提取 wxml 里的所有标签（含连字符或属于项目集合的非内置标签）
function extractTags(wxml) {
  const tags = new Set()
  const re = /<([a-zA-Z][a-zA-Z0-9-]*)[\s/>]/g
  let m
  while ((m = re.exec(wxml))) {
    const tag = m[1]
    if (BUILTIN.has(tag)) continue
    if (tag.includes('-') || componentNames.has(tag)) tags.add(tag)
  }
  return tags
}

function jsonOf(wxmlPath) {
  const jsonPath = wxmlPath.replace(/\.wxml$/, '.json')
  if (!fs.existsSync(jsonPath)) return {}
  try {
    return JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  } catch (e) {
    return { __parseError: e.message }
  }
}

function scanDir(dir) {
  const problems = []
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) {
      scanDir(full).forEach(p => problems.push(p))
    } else if (name.endsWith('.wxml')) {
      const j = jsonOf(full)
      if (j.__parseError) {
        problems.push(`[JSON解析失败] ${full} :: ${j.__parseError}`)
        continue
      }
      const declared = new Set(Object.keys(j.usingComponents || {}))
      const used = extractTags(fs.readFileSync(full, 'utf8'))
      for (const tag of used) {
        if (!declared.has(tag)) {
          const rel = path.relative(ROOT, full)
          const isProject = componentNames.has(tag)
          problems.push(`[未声明${isProject ? '·项目组件' : '·疑似组件'}] ${rel} 用了 <${tag}> 但 json 未声明`)
        }
      }
    }
  }
  return problems
}

const problems = scanDir(ROOT)
if (problems.length === 0) {
  console.log('\n✅ 全部通过：所有用到的组件都已声明')
} else {
  console.log(`\n❌ 发现 ${problems.length} 处未声明组件：`)
  problems.forEach(p => console.log('  ' + p))
}
