// 守卫：确认弹层统一口径 —— 破坏性/可逆确认不得回退到原生 showModal
// ============================================================================
// 背景（2026-10-10）：项目原本混用两类弹窗：
//   · 自研 confirm-sheet（注销账号 / 清空数据）—— 清单 + 勾选 + 红色门槛
//   · 原生 uni.showModal（其余 10+ 处）
// 混用的代价：同一个 App 里「删账号」是精心设计的抽屉、而「删一条记录」
// 是系统灰弹窗，用户与评委都会读到「不完整」。项目在 confirm-sheet 的
// 注释里已自认这一点（"红色确认键与 app 黑白语言脱节"），但当时只改了一处。
//
// v25 起分级（见 docs/HANDOFF.md）：
//   · danger 重模式（清单 + 勾选 + 红键）：不可逆且毁数据 —— 注销 / 清空数据
//   · light  轻模式（一句话 + 两键，无勾选）：后果明确、可恢复 ——
//     删除单条记录 / 清缓存 / 退出登录
//   · 保留原生：告知型（数据可见性、相册/录音权限）、系统级（微信更新）、轻量选择
//
// 本守卫只盯「改了的三类页」：不允许它们再出现原生确认弹窗。
// 告知型/权限型不在监控范围（它们本就该用原生）。
//
// 用法：node _tools/check_dialog_consistency.mjs   （构建后运行）
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'

const SRC = 'src'

// 禁止原生确认弹窗的页面（这些页的确认动作已全部改为 confirm-sheet）
const CONVERTED = [
  { page: 'pages/history-detail/index.vue', label: '历史详情·删除记录' },
  { page: 'pages/profile/index.vue', label: '我的页·退出登录' },
  { page: 'pages/settings/index.vue', label: '设置页·清缓存/退出登录', allowShowModal: true }
]

// 允许残留 showModal 的白名单：仅 settings 的三处「告知型/系统级」弹窗
const SETTINGS_ALLOWED = ['数据可见性', '发现新版本', '恢复默认设置']

let fail = 0

for (const { page, label, allowShowModal } of CONVERTED) {
  const file = path.join(SRC, page)
  if (!fs.existsSync(file)) {
    console.log(`❌ ${label}：文件不存在 ${file}`)
    fail++
    continue
  }
  const text = fs.readFileSync(file, 'utf8')
  const hits = []
  // 匹配 showModal({ ... }) 调用（容忍跨行）
  const re = /uni\.showModal\(\{([\s\S]*?)\}\)/g
  let m
  while ((m = re.exec(text)) !== null) {
    const body = m[1]
    if (allowShowModal && SETTINGS_ALLOWED.some((t) => body.includes(t))) continue // 白名单
    hits.push(body.slice(0, 60).replace(/\s+/g, ' '))
  }
  if (hits.length === 0) {
    console.log(`✅ ${label}：无违规原生确认弹窗`)
  } else {
    fail++
    console.log(`❌ ${label}：发现 ${hits.length} 处应改用 confirm-sheet 的原生弹窗`)
    hits.forEach((h) => console.log(`     ${h}…`))
  }
}

console.log(fail === 0
  ? '\n✅ 确认弹层口径一致（已改页面不再混用原生弹窗）'
  : `\n❌ ${fail} 个页面存在口径不一致`)
process.exit(fail === 0 ? 0 : 1)