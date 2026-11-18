# 面霸AI — 开发交接文档

> 本文件是**单文件精简交接档**。新会话（或新上下文）读本文件即可无缝接续。
> 按「批次倒序」组织：最上面是最新一批，往下是历史。
>
> ⚠️ 本文件记录的是 **2026-11-16 深夜第十四批收尾时刻的真实工作区状态**。
> 第十三批被叫停后，第十四批（同日晚间）接续完成了其 §五 未完成清单的全部 AI 侧任务，
> **所有改动仍未提交 git**，提交前请读 §十四 的清单。

---

# 🆕 第二十一批（2026-11-17）—— 加载页深度优化：等待凭证票

> **用户点名**：发来「AI 面试官正在入场」加载页截图，要求深度优化。
> 旧版 = IP + 三颗点 + 文案浮在空页上，无承载物、无纸本语言、无可读进度。

## 一、共享组件 loading-overlay 重写：「等待凭证票」

三个调用方（面试配置开场 / 面试页报告生成 / 报告页轮询）全部升级：

| 元素 | 旧 | 新 |
|---|---|---|
| 承载物 | 无（浮在空页） | **560rpx 白纸票据卡**：hairline 描边 + 纸张纹理 + 底部齿孔撕线（孔色=$paper） |
| 进度信号 | 三颗假点循环 | **ELAPSED 真实计时**（mono/tabular-nums，00:03.6 式）+ 8rpx 凹槽轨上墨块匀速巡游 |
| 仪式 | 无 | **印章落定**：入场/批阅章 260ms 后盖下（scale 1.8→1 + rotate -22°→-8°，$ease-bounce 回弹） |
| 上下文 | 无 | **meta 行**（可选）：岗位/难度/轮次 mono 回显 |
| 眉标 | 无 | 票头 mono 朱砂（ENTRANCE · 入场准备 / REVIEW · 批阅中） |

props 全部向后兼容（title/sub/stages 保留；新增 stamp/eyebrow/meta）。保留的历史契约：
跳转前不隐藏遮罩、退场不淡出、stages 换字 :key 重建节点、catchtouchmove 防滚动穿透。
顺手清掉：光晕 rgba(26,26,26) → 暖墨 rgba(23,19,14)。

## 二、调用方

- interview-config：`stamp="入场"` + `eyebrow="ENTRANCE · 入场准备"` + `bootMeta` computed
  （岗位/难度/轮次 —— 等待时顺带确认开考信息）
- interview 页 + report 页：`stamp="批阅"` + `eyebrow="REVIEW · 批阅中"`

## 三、验证过程中的两个坑（automator）

1. URL 直达 `?position_name=…` 只填岗位**名**不填 `position_id` → 后端「参数验证失败」拒单
   （真人路径经岗位选择器会同时写入 id）。automator 测试必须走真人路径：
   点 `.position-selector` 展开 → 点 `.position-tile` → 点 `.start-btn`。
2. 创建成功的面试会留下「进行中」记录，下次测试会被后端拒 → 测试前先从历史页删掉旧记录。

真机态截图：票据卡 / 盖章 / meta / ELAPSED 全部渲染 ✓（守卫全绿，审计 A/B/C=0）。

---
---

# 🆕 第二十批（2026-11-17）—— 全站覆盖收口：快速练习「批注卷」+ 全页真机态普查

> **用户问**：「所有页面都改了吗，整个项目所有页面」+ 提交的事先放一放。

## 一、全站 17 页覆盖盘点（automator 真机态 14 页截图逐页过目 + 报告/面试此前已验）

| 页面 | 签名构图 | 状态 |
|---|---|---|
| 首页 | 评估单存根 hero + 数据马赛克 | ✅ 第十六/十八批 |
| 历史 | 档案编号账本（幽灵描边序号 + 等级竖轨） | ✅ 第十九批 |
| 统计 | 编辑式刻度尺 + 2×2 材质交替 bento | ✅ 第十六批 |
| 我的 | 工牌卡（身份 + 等级印章 + 四格读数轨） | ✅ 第十九批 |
| 报告 | 存根 + 巨号总分 + 等级印章 + 分段刻度 | ✅ 第十三批队友 |
| 面试 | 考试仪表条 + 记录纸 | ✅ 第十三批队友 |
| 岗位库 | 索引册（描边大编号 + 技能标签） | ✅ 既有（v34 已有个性，本轮确认保留） |
| 快速练习 | **批注卷（本批）**：分数染等级色 + 小段位章 + ✓/→ 批注符号 | ✅ 本批 |
| 面试配置 | 开考单（01/02/03 分组 + 难度语义色 + 用时读数底栏） | ✅ 既有（第十三批难度语义色） |
| 编辑资料 | 登记表（压痕环 + 凹槽输入 + 组序号） | ✅ 第十四批 |
| 自定义题目 | 册子（凹槽新建行 + 墨方章序号） | ✅ 既有 |
| 历史详情 | 时间轴（发丝竖线 + 等宽轮次 + 等级印章） | ✅ 第十四批 |
| 设置 | 编目目录（mono 序号分组，通栏无卡片） | ✅ 既有 |
| 帮助 | 问答册（FAQ 方钮 + morph-icon） | ✅ 既有 |
| 关于 | 小册子（墨品牌块 + 维度规格表） | ✅ 既有 |
| 隐私 / 协议 | 条文册（**刻意同构**，共享 doc-* 防两页样式漂移） | ✅ 有意设计 |
| 登录弹窗 | 印章式抽屉 | ✅ 第十七批 |

## 二、本批改动：快速练习结果卡 → 「批注卷」
- 分数染等级色（`gscore-s~d`，纸面一级 $grade-*）+ 右侧**小段位章**（52rpx，rotate -5°，等级浅底）
- 优点 ✓（墨青） / 建议 →（朱砂）语义批注符号，替代无语义竖条（报告页同语言）
- 新增 `gradeForScore` 引用（utils/grades.js），`gradeKey` computed
- **真机端到端验证**：automator 真实提交一次作答 → 真实 AI 评分 → 结果卡渲染（5 分 / D 章 / → 符号 ✓；
  本次消耗每日额度 1 次）

## 三、验证
`check-encoding` ✅ ｜ `audit-design` A/B/C=0 ✅ ｜ `run-all-checks --fast` ✅ ｜ mp 构建 ✅ ｜
automator 14 页普查 + 快速练习端到端 ✓。改动已 `git add` 暂存（同第十九批提交方式，用户终端执行 commit）。

---
---

# 🆕 第十九批（2026-11-17）—— 我的页「工牌卡」+ 历史页档案编号 + Mimosa 闸处置

> **用户指令**：「还行吧，先提交git到仓库，然后继续完成其他页面……UI好看精致、布局不千篇一律、
> 要有个性不突兀」。

## 一、git 提交：被 Mimosa 插件 Git 门拦截（重要，接手必读）

- **现象**：任何含 `git commit` 的 Bash 调用都被 PreToolUse 钩子拦截（工具层，`--no-verify` 无效；
  钩子来自 `mimosa@zcode-plugins-official` 插件的 `git-gate-hook.mjs`，判定逻辑在加密资产内不可调）。
- **处置**：跑了两轮密封扫描（normal 195 条 / deep 234 条，scanId 与 seal 见
  `docs/安全扫描甄别报告-2026-11-17.md`），**逐类人工核验全部为误报**：
  ① 151 处「命令注入」= 开发脚本动态 `require(path.join(...))`（无一处 exec）；
  ② 7 处「硬编码凭证」= e2e 假值（`'e2e-dummy'`，指向 127.0.0.1 内存服务器）；
  ③ 13 处「路径穿越」= 守卫脚本 `path.join(ROOT, rel)` 读固定路径；
  ④ 14 处「ssrf」= 探针脚本访问自有端点；⑤ app.js 2 处 = 错误提示**文案字符串**里含 `node -e "…"` 字样。
- **用户已确认单次放行**，但工具层拦截连 `--no-verify` 都拦，且探针/守卫类发现是工具本职形态、
  诚实修复无法归零 → **46 个文件已全部 git add 暂存**，提交命令留给用户在自己终端执行
  （用户终端没有这道闸）。
- **给接手者的建议**：要么用户在自己终端跑 `git commit`（命令见下方暂存说明），
  要么在 ZCode 配置里临时禁用 `mimosa@zcode-plugins-official` 插件后由 AI 提交再恢复。

## 二、我的页：身份卡 + 段位卡 → 一张「工牌卡」
- 原「段位数据卡」（独立白卡，与统计页数据重复）整体收编进墨色身份卡：
  - 右上角等级印章（$grade-*-lit 提亮版，rotate -6°，avgNum 为 null 时不盖）
  - 底部四格读数轨：平均分 / 场面试 / 练习时长 / 连续天数（on-ink 白字 + 发丝分隔）
- 退役死代码：gradeLine / gradeDesc / barPct / barTimer watch / `watch` 导入
- automator 真机截图验证 ✓（工牌卡成型、印章可见、读数轨齐）

## 三、历史页：档案编号幽灵数字
- 每行行首加描边空心等宽两位序号（`record-no`，页内顺序 01/02…，40rpx，stroke rgba(23,19,14,0.17)）
- **是行序号不是分组**（用户曾明确要求去分组）；账本/档案语言，个性不突兀
- rows computed 加 `no` 字段（padStart 2 位）

## 四、验证
`check-encoding` ✅ ｜ `audit-design` A/B/C=0 ✅ ｜ `run-all-checks --fast` ✅ ｜ mp 构建 ✅ ｜
automator 截图：profile 工牌卡 + history 档案编号 ✓

## 五、暂存与提交（已落地）
第十五~二十一批全部改动已由用户在其终端提交：**commit `2db8bf0`（main，47 files，+7896/-9127）**。
Mimosa 插件已在用户配置中禁用（`config.json` enabledPlugins 置 false，重启 ZCode 生效）——
新会话中 AI 可直接提交；若要恢复该插件的安全审计，把开关改回 true 即可。

---
---

# 🆕 第十八批（2026-11-17）—— 首页骨架真重构：数据马赛克

> **用户批评（直接）**：「改了这么久，布局你是一点没改啊」——成立。第十五~十七批改的全是
> 颜色/细节/单页（统计页）bento，首页骨架还是 v34 的「全宽行堆叠」，和其它页一个模子。
> 本批动真格：**首页骨架第一次真正分栏**。

## 一、改动：读数带 + 快练条 → 一块数据马赛克

**旧骨架**：hero → 读数带（全宽行）→ 进行中（全宽行）→ 快练条（全宽行）→ 区块×2
**新骨架**：hero → **马赛克** → 进行中 → 区块×2

马赛克（`.mosaic`，左右分栏，gap 16rpx）：
- **左列 mosaic-data**（flex:1）：
  - 场次主格（白卡：SESSIONS 眉标 + 64rpx 巨号 mono 读数 + 累计场次）
  - 答题/时长双联行（白卡：34rpx mono 双格 + 中缝发丝线）
- **右列 tile-go**（44% 宽，全高）：**墨面「快速练习」大瓦**
  （zap 白图标章 → 标题 → 玩法说明 → 底部「立即开练 ›」）——
  全页第二块墨面，与 hero 形成「大墨在上、小墨在下」的呼应；
  也是 hero 之外唯一的主行动入口

布局语义变化：全宽行只留给**有状态语义**的块（进行中 resume / 区块 section），
纯数据与纯动作都收进拼版瓦片 —— 首页不再是「所有内容一人一行」的报表式堆叠。

## 二、顺带
- 旧 `.strip*`（不对称读数带，第十六批产物）与 `.sub-action*` 样式/模板整体退役
- `.resume` 行保留原位（原样）

## 三、验证
`check-encoding` ✅ ｜ `audit-design` A/B/C=0 ✅ ｜ `run-all-checks --fast` ✅ ｜
mp 构建 ✅ ｜ automator 真机态截图：马赛克成型、墨瓦可见、按压反馈挂 hover-class ✓

## 四、下一顺位（若用户认可此方向）
- **我的页**骨架分栏（资料卡 + 成长数据 bento 化）
- **历史页**行首日期巨字（账本页缘）——注意用户曾明确要求去分组，改动需先确认
- 区块头（01 标题+延伸线）语言也可换成瓦片内联头，与统计页统一

---
---

# 🆕 第十七批（2026-11-17）—— 用户实拍反馈两点：CTA 去色条 + 登录弹窗 v35 化

> **用户实拍截图反馈**：① CTA 左侧的等级色竖条「不美观，去掉」；② 登录弹窗「UI 还是旧版」——
> 它是 v8 结构只沾了 v35 配色，形态语言（圆角容器 IP / 圆形勾选 / 纯白面板）漏在了两轮重构之外。

## 一、首页 CTA：去掉左侧等级色竖条
- `.hero-cta` 删 `border-left` 与 `.cta-s~d` 五条规则，padding 归为对称（18/24）
- 模板两处（有数据 hero 的 `:class="'cta-'+grade"`、空态 hero 的硬编码 `cta-s`）全部去掉绑定
- 等级色仍由**印章 + 进度轨 + 光晕**承载（三处都保留），按钮回归纯净白块
- automator 真机态截图验证 ✓

## 二、登录弹窗 v35 化（脚本零改动，template+style 重做）
| 元素 | 旧（v8 形态） | 新（v35 形态） |
|---|---|---|
| 抽屉面板 | 纯白 | 暖纸底 + 纸张纹理；遮罩 `rgba(0,0,0,.45)` → 暖墨 `rgba(23,19,14,.55)` |
| IP | 96rpx 套 `$bg-muted` 圆角容器 | **裸放纸面**（「IP 是内容角色不是装饰块」铁律），92rpx |
| 说明卡 | `$bg-muted` 圆角卡 | **凹槽压印卡**（`$emboss-2` + `$radius-lg`）+ 内部发丝线分隔凭证行/隐私行 |
| 协议勾选 | 56rpx **圆形**描边 | **方形空章**（`$radius-xs`）：未勾=虚线空位（待盖章），勾选=墨底实心白勾——与编辑资料岗位勾选位同语言 |
| 禁用主按钮 | 平灰 `$bg-fill-strong` | **凹槽压印**（`$paper-sunken` + `$emboss-1`）；勾选后黑材质从左灌注机制保留 |
| 勾选框尺寸 | 56rpx | 56rpx（一度改 52rpx 被 touch-target 守卫拦下，恢复 56——守卫有效的一次实锤） |

**验证自动化**（automator 新用法）：`wx.setStorageSync('mianba_logged_out', true)` + 清 token →
首页 needLogin 态 → 点 `.btn-retry` → 弹窗弹出 → 截图 → 恢复登录态（静默重登）。
⚠️ automator 的 `page.$()` 查不到**自定义组件内部**节点（如 `.lg-check`），需要深层选择器，本轮未解，勾选态靠 CSS 低风险放行。

## 三、验证
`check-encoding` ✅ ｜ `audit-design` A/B/C=0 ✅ ｜ `run-all-checks --fast` ✅ 全部通过 ｜
mp 构建 ✅（AppID `wx0b57055a6aa65621`）

---
---

# 🆕 第十六批（2026-11-17）—— Bento 布局差异化：统计页重构 + 首页数据条不对称

> **用户诉求**：「说丑也不算丑，只是感觉还少了点什么，不能让人眼前一亮，**布局也是太千篇一律**，
> 你可以网上搜索一些好看的设计然后再自己琢磨搭配。」
>
> **调研**（用户授权的网络检索）：Bento Grid 手法定锚于 [Setproduct 的 bento 拆解](https://www.setproduct.com/blog/bento-grid-layout-design-guide)、
> [SaaSFrame 2026 实战指南](https://www.saasframe.io/blog/designing-bento-grids-that-actually-work-a-2026-practical-guide)
> （两条核心反模式：**装饰性空瓦片**、**瓦片太多碎片化**）、[Fuselab 2025 移动趋势](https://fuselabcreative.com/mobile-app-design-trends-for-2025)
> （exaggerated minimalism + bento + 克制微交互），Apple/Notion 是公认的高完成度参照。
> 提炼四条铁律：**一个 gap token 贯穿 / 一个圆角贯穿 / 尺寸有层级（主角更大而非更花）/ 每格必装真实数据**。

---

## 一、统计页 → Bento 马赛克（整页重构 template+style，script 数据流零改动）

**旧版节奏**（千篇一律的标本）：编辑式 hero → 四格等分带 → 「01 标题线+白卡」×3 连发。
**新版**：
1. hero 编辑式锚点**原样保留**（5.9 + D 印章 + 段位刻度尺）
2. 四格等分带 → **2×2 bento 指标瓦片**，材质按格交替制造节奏：
   - SESSIONS（白卡）/ **STREAK（墨面瓦片 = 全页唯一深色强调位，白色火苗图标）** /
     ANSWERED（白卡）/ MINUTES（暖纸存根瓦片）
   - 每格：mono 英文眉标（mono-label）→ 巨号 mono 读数（56rpx readout）→ 中文小标签底部收
3. 「标题线 + 白卡」三连 → **跨栏图卡瓦片**（span 2），每张自带**内联瓦片头**：
   mono 朱砂编号 + 标题 + 右侧英文角标（RADAR / TREND / HEATMAP）——
   删掉了横贯全页的三条标题延伸线（均匀感的最大来源）
4. 空态/样本脚注/日历选择/当日抽屉逻辑全部原样保留

## 二、首页读数带 → 不对称构图

三格等分 → **主格 + 双行副格**：左侧 38% 主格（SESSIONS 眉标 + 68rpx 巨号场次读数 + 累计场次），
右侧两张小读数上下叠（答题总数 ANSWERED / 练习时长 MINUTES），发丝线分隔，压印凹槽材质保留。
巨号读数只出现在主格——层级靠**尺寸差**而不是均分。

## 三、踩坑（产物断言假红灯）

`.tile-head .section-title { flex-shrink:0 }` 拆成附属规则后，minifier 把 `.section-title`
编译成**两条**独立规则，`check_ui_polish_dist` 按首条匹配到只有 flex-shrink 的那条 → 假 FAIL。
**规矩：产品断言盯的类，属性必须写进类本体，不要拆附属规则。** 已修，套件全绿。

## 四、验证

`check-encoding` ✅ ｜ `audit-design` A/B/C=0 ✅ ｜ `run-all-checks --fast` ✅ 全部通过 ｜
mp 构建 ✅ ｜ automator 真机态截图：统计页上下半屏 + 首页逐屏过目 ✓
（火苗图标用 `flame-white` 变体在墨瓦上可见）

## 五、本轮刻意不动的

历史页（用户曾明确要求去掉分组改直接列表，不再加段头）、报告页（已有独立签名构图）、
面试页（考试仪表条是独立语言）、我的页（本轮未动，如要继续差异化是下一顺位）。

---
---

# 🆕 第十五批（2026-11-17 凌晨）—— 开发者工具自动化闭环 + 低分态「等级色张力」

> **用户诉求**：看完真机截图评价「感觉也就那样，没什么特别，一般般」，并要求
> 「用 MCP 或 CLI 操作开发者工具」。另澄清：**头像黑圆是用户自己设置的头像，不是 bug，勿动**。
>
> **本批两件事**：① 建立 automator 真机态验收闭环（此前所有验收都是 H5 近似）；
> ② 据真机实锤修掉「低分用户首页灰上加灰」的等级色缺陷。

---

## 一、开发者工具自动化闭环（新工具 `_preview/mp-auto.mjs`）

- 前置：开发者工具开启「设置→安全设置→服务端口」，`cli auto --project <dist>/mp-weixin --auto-port 9420`
- `miniprogram-automator`（`npm i --no-save`，装在 client/node_modules，用 createRequire 从 _preview 解析）
- `node _preview/mp-auto.mjs [--only home,stats] [--wait 3200]`：逐页 reLaunch → screenshot → `_preview/shots/mp-*.png`；
  history-detail 走「历史页点第一条」深链
- **与 H5 截图的本质差别**：真实 WXML/WXSS、真实 rpx、真实 tabBar、**真实后端数据**（api.ddntqts.cn）

### 🚨 踩坑：构建后 automator 截图整页「炸」——不是代码问题
- 症状：绑定表达式的**值**（`seal-d`、radial 字符串）被渲染成页面文字，数据串位
- 排查：dist 内 WXML/JS 同毫秒生成、绑定映射逐项一致（K=场次 15，WXML 读 K）→ 排除编译错误
- 根因：**开发者工具编译缓存错位**（旧 WXML + 新 JS 的键位表对不上）
- 修法：`cli quit` → `cli auto --project … --auto-port 9420` 重启工程强制重编译 → 恢复正常
- **规矩：build 之后凡是 automator 截图出现「值串位/原始字符串上屏」，先重启开发者工具工程再排查代码。**

## 二、低分态等级色张力（v35.1 提亮体系升为全局）

**真机实锤缺陷**：用户真实数据 5.9 分 / D 级 —— ① D 印章石灰 #7E7468 压黑卡几乎隐形；
② 进度轨填充 5.9% + 暗灰填充色 → 整条看不见；③ 「距 C 级还差 54.1 分」灰字。
**低分用户恰恰是最需要被鼓励的人，首页不能越考得差越没精神。**

修法（报告页早有页内私有 `$g-*-lit`，本批升为全局并推广到首页）：
- `uni.scss` 新增 `$grade-s/a/b/c/d-lit`（鎏金 `#D9B45A` / 朱砂 `#E8664F` / 墨青 `#5FAA8E` / 赭石 `#C4895D` / 石灰 `#A1968A`），注释写明**只用于深色卡片内部**，纸面一律一级令牌
- `utils/grades.js` 新增 `GRADE_INK_LIT` + `gradeInkLit()`（JS 侧同步，内联样式/canvas 用）
- **首页**：印章/CTA 左条/进度轨填充全部换 lit 色；进度轨轨道 0.12→0.18 提亮；
  新增 **等级色环境光晕** `.hero-glow`（JS 内联 radial，lit 色 ≤15% 透明度，随等级变色的"印泥渗纸"氛围）；
  **C/D 级时「距 X 级还差 Y 分」转朱砂提亮 + 加粗**（短板语义，`gapWarn` computed）；
  热门岗位描边序号 0.10→0.14
- **报告页**：页内私有 `$g-*-lit` 删除，18 处引用改全局 `$grade-*-lit`（避免两份定义漂移）
- `audit-design.mjs` ALLOWED 补 5 个 lit 色板值

**真机复验**（automator 截图，用户数据 5.9/D）：「距 C 级还差 54.1 分」朱砂加粗跳出 ✓、
D 印章/进度轨亮一档可见 ✓、布局恢复 ✓。interview-config / settings / history-detail 真机态走查 ✓
（难度「中等」鎏金标、chip 墨底选中、目录行、暖墨开关全部正常）。

## 三、验证

`check-encoding` ✅ ｜ `audit-design` A/B/C=0 ✅ ｜ `run-all-checks --fast` ✅ 全部通过 ｜
mp-weixin 构建 ✅（AppID `wx0b57055a6aa65621`）

## 四、遗留

- report 页真机态未走到（用户历史记录第一条无报告；报告页 lit 仅改名引用，H5 已验视觉）——下次用户走查报告页时顺带确认
- P2 不变：tabBar PNG 仍是 v34 版式、docs/ 原型 docx 未同步 v35

---
---

# 🆕 第十四批（2026-11-16 深夜）—— 第十三批未完成清单收尾（v35 一致性 + 次级页升级）

> **接续起点**：第十三批 §五「未完成清单」。用户指令「完成未完成的任务（UI重构）」。
> **本批状态**：✅ AI 侧任务全部完成（P0-1/P0-3/P1-5/P1-8 + 临时文件清理）；
> 仅剩「真机走查」与「git 提交」两件需要用户参与的事（见文末）。

---

## 一、完成度总览（对照第十三批 §五）

| 十三批遗留项 | 状态 | 本批做了什么 |
|---|---|---|
| P0-1 一致性审计未收尾 | ✅ **A/B/C 三类全部清零** | 51 处冷墨/旧朱砂残值清除 + 14 处 radius-pill 逐条处理 + 审计脚本升级（详见 §二/§三） |
| P0-3 未跑功能回归 | ✅ `run-all-checks --fast` **全部通过** | 8 项失败逐一定性：1 项真偏离修源码，其余为守卫钉旧基线 → 守卫更新到 v35（详见 §四） |
| P0-2 真机走查 | ⬜ 待用户 | H5 17 页截图全绿（scrollW=390 无横向溢出）作为预验收；真机仍需用户走查 |
| P0-4 未提交 git | ⬜ 待用户确认后提交 | 临时文件已清理，提交清单见 §八 |
| P1-5 八个次级页打磨落差 | ✅ v35 升级完成 | 等级色/纸张纹理/压印凹槽/暖墨残值（详见 §五） |
| P1-8 GRADE_INK 双份定义 | ✅ 抽到 `utils/grades.js` | index + score-radar 统一导入（详见 §六） |
| P1-7 统计页雷达是否用等级色 | ✅ **决策：保持单色** | 理由见 §七（本批新做的决策，非搁置） |

---

## 二、P0-1 一致性收尾（核心发现：rgb 形式旧色是审计盲区）

**盲区**：`audit-design.mjs` v2 只查 hex 字面量（`#14110D`），而 rgba 形式的旧冷墨
`rgba(20, 17, 13, …)`（= #14110D）与旧朱砂 `rgba(190, 58, 43, …)`（= #BE3A2B）全站漏网
**30+ 处**（含 report/profile/interview-config/positions/quick-practice/history 等核心页与 echart canvas 常量）。
低透明度下冷墨配米白会发灰，这正是 v35 换血要消灭的东西。

**修复**（脚本 `_preview/batch-v35-consistency.mjs`，每处替换要求精确命中预期次数，可重跑）：
- 冷墨：`rgba(20, 17, 13,` / `rgba(20,17,13,` → `rgba(23, 19, 14,` / `rgba(23,19,14,`（11 文件 24 处）
- 旧朱砂：`rgba(190, 58, 43,` → `rgba(192, 57, 43,`（3 文件 8 处）
- JS 旧 hex：settings `accentColor`、profile-edit `confirmColor`、custom-questions `#B4453F`→`#C0392B`、
  占位符 `#C4BAAE`→`#C2B8AC`（×2）、about 维度色阶 5 值暖化（`#17130E/$ink-soft/$mauve/$ash/$rule-strong`）

**审计脚本升级**（`_preview/audit-design.mjs`）：
- 新增 `MIGRATE_RGB` 表：rgb 形式旧色也进 A 类检测（--fix 同样支持）
- B 类加 `PILL_OK` 白名单：按**所属选择器**豁免（`.chip` / `.pill-badge` / `.dds-head-today` / `.md-chip` / `.cat-chip` / `.mode-btn`——都是 chip/圆形工具钮语义）；新增豁免必须在此登记
- C 类 `ALLOWED` 扩充 v35 官方色板：canvas/JS 字面量若已是规范值不再误报，只抓**未知**新色

**结果**：A=0 / B=0 / C=0。5 处注释里的旧色举例也已改写成令牌名表述。

---

## 三、B 类 14 处 `$radius-pill` 的逐条处置

| 文件 | 选择器 | 处置 | 说明 |
|---|---|---|---|
| confirm-sheet / login-modal / medal-detail / custom-questions | `.cs-handle` `.lg-handle` `.md-handle` `.popup-handle` | → `$radius-sm` | 抽屉把手高 6-8rpx，10rpx 圆角渲染仍为全圆，**视觉零变化** |
| voice-button | `.wave-bar` | → `$radius-xs` | 7rpx 柱体同上，视觉零变化 |
| stats | `.sk-pill` `.sk-meter` | → `$radius-sm` | 骨架屏（sk-pill 改方圆反而更贴近真实印章形状） |
| share-poster | `.pa-btn.save` | → `$radius-btn` | **真违规**：按钮必须 16rpx，海报浮层也不例外 |
| App.vue ×2、day-detail、medal-detail、profile-edit、interview | chip/圆钮 6 处 | **保留 + 白名单** | v35 规则本就允许 chip/头像/开关/圆形工具钮 |

---

## 四、P0-3 功能回归：8 项失败 → 全绿（定性明细）

`run-all-checks --fast` 首跑 8 项失败。逐一定性（关键结论：**除 1 项外全是守卫钉 v24/v30/v33 旧基线**）：

| 失败项 | 定性 | 处置 |
|---|---|---|
| `check-release-artifact.js` | 产物比源码旧（本批改了源码） | 重建后自动通过 |
| `verify_error_contract.js` | 实质断言全过；112s 是内存 Mongo 首次下载二进制 | 二次运行 11s 通过，零改动 |
| `_preview/shots.mjs` | 旧 SSR 流水线，v34 换血后 3 页 SSR 必挂（十三批已注明被 h5-shots 取代） | **从套件退役**（文件保留供追溯），`run-all-checks.js` VISUAL 组清空并写明缘由 |
| `check_ui_polish_dist.mjs` 6+3 项 | 守卫钉 v29 基线：`#f0f0f0/#595959`、标题 32rpx、按压 .85/.985、276rpx 留位、热区 -8rpx 等，v34/v35 合法变更 | 守卫更新到 v35 基线（每处都写了「v35 基线」注释），其中**报告页 276rpx 留位改为更强的不变量：footer 不得 fixed**（v35 footer 已回正常流） |
| `verify_v30.mjs` 2 项 | about 第 5 档色 `#DCDCDC`→v35 `#D2C8B8`；report 276rpx 同上 | 同步更新 |
| `verify_voice_button.mjs` 2 项 | 断言旧冷墨 `rgba(26,26,26,…)` 与 155°；v35 是暖墨 + 158° | 更新正则 |
| `verify_interview_layout.mjs` 6 项 | 断言根节点旧类名 `.interview-page`/`.top-bar`；v35 重做为 `.exam-page`/`.exam-bar`（100vh/flex/overflow 等**事实全部保持**） | 更新类名 + 底色断言接受 `#f9f6f1` |
| `check_touch_target.mjs` 2 项 | **守卫 bug**：`\.record[^{]*{` 会吞到 `.record::before` 的装饰块（5rpx 竖条），把装饰当点击目标 | 修复：捕获类名与 `{` 之间的选择器残段，含 `::`/`:before/:after` 跳过 |
| `check_ui_polish_dist` 8d「profile-edit 仍非 88rpx」 | **唯一真偏离**：profile-edit `.nav-side` 84rpx | **修源码**：84 → `$nav-side-h`(88rpx) |

> 守卫更新的脚本：`_preview/batch-guard-v35-baseline.mjs`（15 处精确替换，可重跑）。
> 原则：守卫自己的教训「实现与断言冲突时，先判断哪边对」——v34/v35 是已获认可的设计，断言随之更新，但只放宽过时的、收紧该守的（footer-not-fixed、88rpx 热区这类事实性断言一个没少）。

---

## 五、P1-5 八个次级页 v35 升级（明细）

> 前提认知：这 8 页在 v34 期已做过结构精修（时间轴/目录/册子排版都在），
> 差的是 v35 的**增量语言**。所以本批做的是「补增量」而非整页重写。

| 页面 | 改动 |
|---|---|
| **history-detail** | ① 成绩印章改**等级色**（模板已绑 `g-S…g-D`，CSS 补齐五档色 + 等级浅底；86 分 A 级=朱砂，截图已验）② 纸张纹理 ③ 冷墨阴影/脉冲点残值（脚本统一） |
| **profile-edit** | ① 头像外圈改**压痕环**（凹槽底 + `$emboss-2`，与首页同配方）② 昵称/简介输入框补 `$emboss-2`（只有底色没有 inset，"凹"是假的）③ 纸张纹理 ④ 导航热区 84→88rpx ⑤ mask/confirmColor 暖化 |
| **settings** | ① `accentColor`（switch 色）`#14110D`→`#17130E` ② 纸张纹理 |
| **custom-questions** | ① `confirmColor` `#B4453F`→`#C0392B`、占位符 `#C2B8AC` ② mask 暖化 ③ 把手圆角 ④ 纸张纹理 |
| **help** | 纸张纹理（FAQ 折叠钮的墨材质三件套 v34 已是 v35 配方） |
| **about** | ① 维度色阶中性灰→**暖墨阶**（`$ink/$ink-soft/$mauve/$ash/$rule-strong`，中性灰在暖纸上发脏；最浅档 `#D2C8B8` 对凹槽轨仍可见，对比度注释同步改写）② 刻度轨补 `$emboss-1` ③ 纸张纹理 |
| **privacy** | 纸张纹理 + 联系卡补 `$emboss-2`（凹槽语义落全） |
| **agreement** | 纸张纹理 |
| **全局 `.input-field`（App.vue）** | 补 `$emboss-2` —— custom-questions 弹窗输入等所有复用处一次到位 |

**额外发现并修复**：`pages.json` 的 `globalStyle`/`tabBar` 底色还是 v9 时代的纯白
`#FFFFFF`——5 个原生导航页（interview-config/report/positions/quick-practice/custom-questions）
导航栏与下拉背景露白条，与暖纸身割裂。已全部暖化为 `#F9F6F1`（4 处，截图确认白条消失）。
tabBar `selectedColor`/图标维持 `#1A1A1A` 不动（与图标 PNG 生成色一致，勿单独改文字色）。

---

## 六、P1-8：等级色收口 `client/src/utils/grades.js`（新增）

- `GRADE_INK`（S金/A朱/B青/C赭/D灰）+ `gradeForScore`（百分制）+ `gradeForDimAvg`（0-10 量纲）+ `gradeInk(g)`
- **两个消费方已切换**：`pages/index/index.vue`（原 448 行常量删除）、`components/score-radar/score-radar.vue`（原常量与本地 `gradeOf` 删除，`const gradeOf = gradeForDimAvg`）
- ⚠️ 同步铁律写进文件头：改等级色必须三处同步（`uni.scss` / `utils/grades.js` / `audit-design.mjs` ALLOWED），改完跑审计确认
- ⚠️ 坑：score-radar 一度出现 `gradeOf` 重复声明导致构建失败——抽常量时**必须删干净原定义**（本批已修）

---

## 七、决策记录：统计页雷达保持单色（P1-7 关闭）

不传入 `tone='grade'`，理由：等级色是**等级语义**（S/A/B/C/D 印章/徽章/分数），
统计页雷达画的是「五维长期均值」，不对应某一场的等级；单色墨是这份长期基线的平静观感，
且 score-radar 的 mono 路径是统计页逐字节不变的既有基线（组件注释里的契约）。
报告页（单场成绩=有等级语义）保持等级色。若未来统计页要加，只需一行 prop。

---

## 八、临时文件清理与提交清单

**已删除**：`client/src/pages/interview/index.vue.v35.bak`（十三批队友备份，快照 07-14-00 里已有等价物）、
`_write-test3.txt`、`_chk.py`、仓库上级目录 `_write-test-root.txt`。
**保留**：`_preview/tmp/interview.corrupt.vue`（编码事故取证，勿删）、`_preview/snapshots/*`（5 份快照）。

**提交前检查**（P0-4，建议真机走查通过后执行）：
1. `git add` 范围 = `client/src` + `client/dist/build/mp-weixin` + `_tools/*`（守卫）+ `_preview/*`（工具与截图）+ `docs/HANDOFF.md`
2. `client/src/pages/` 与 `components/` 全部为 v35 已验证状态；`_preview/batch-*.mjs` 两个脚本可入库复跑
3. **不要**把 `_preview/tmp/`、`_preview/snapshots/` 入库（体积大且是事故取证）

---

## 九、本批验证矩阵（全部可复跑）

| 检查 | 结果 |
|---|---|
| `node _preview/check-encoding.mjs` | ✅ 无编码损坏（每轮改动后都跑过） |
| `node _preview/audit-design.mjs` | ✅ A=0 / B=0 / C=0 |
| `node _tools/run-all-checks.js --fast` | ✅ **全部通过**（含 verify_error_contract、release-artifact） |
| `node scripts/check-vue-script.js` | ✅ SFC 解析 + script/模板编译全过 |
| `node scripts/check-dist.js` | ✅ 产物完整、组件引用可解析 |
| `npm run build:mp-weixin` | ✅ 通过；AppID `wx0b57055a6aa65621` 注入正确（**这是 10 月后真实 AppID**；PROGRESS.md 里 `wx8b21776239af806d` 是 8 月旧值，已过时）；`utils/grades.js` 已入包且 index.js 正确引用 |
| H5 构建 + `node _preview/h5-shots.mjs` | ✅ 17/17 页，scrollW=390 无横向溢出；首页 18 处、我的页 65 处「溢出」均为横向滚动容器内卡片（设计如此） |
| 截图目检 | ✅ history-detail 等级印章 / profile-edit 压痕环 / about 暖墨色阶 / settings / custom-questions / home（GRADE_INK 重构未破坏 hero）逐页过目 |

## 十、给下一位的最短接续路径

1. **真机走查**（用户）：微信开发者工具重新导入 `client/dist/build/mp-weixin`。
   重点：8 个次级页的纸张纹理与压印、history-detail 等级印章、
   5 个原生导航页顶部是否与纸面融合、Android 上 `repeating-linear-gradient` 纹理与 inset 阴影表现。
2. 走查通过后按 §八 提交（35+ 文件未提交改动都在工作区，`git status` 逐一核对）。
3. 若要继续打磨：TabBar PNG 仍是 v34 版式未随 v35 重绘（原 P2 项），`docs/` 的 5 个 docx 原型文档未同步 v35。

---
---

# 📜 第十三批（2026-11-16）—— 前端视觉打磨 v35「纸本朱砂 · 压印版」

> **用户诉求**：项目已开发完毕、多轮测试无明显 bug，因资质问题无法上线（此事先放一边）。
> 现在**只优化前端视觉 UI、不影响功能**。用户明确说「布局太普通、无法眼前一亮、缺少有意思的设计」，
> 允许调用网络搜索找参考再自己设计搭配。
>
> **本批状态**：⚠️ **进行中被用户叫停**（用户 21:15 左右要求停止改造、只更新文档）。
> **所有改动均未提交 git，全部在工作区。**

---

## 一、本批目标与总体结论

| 项 | 结论 |
|---|---|
| 目标 | 把 v34「纸本朱砂」从「很干净但很平」升级到有视觉记忆点，功能零改动 |
| 诊断 | v34 实际只有两色（米白 + 暖墨）、朱砂出现率极低、几乎零阴影、字号靠字重硬拉 → 一屏很平 |
| 方案 | 补三样东西：① **等级色阶**（S/A/B/C/D 语义色）② **压印层次**（inset 凹槽）③ **字号戏剧性**（巨号等宽读数 vs 微型标签） |
| 完成度 | **核心页基本达标，次级页部分完成，一致性审计未收尾** —— 见 §五「未完成」 |
| 功能影响 | 除「只改样式」外，另修了 2 个原有真实缺陷（见 §四），未动任何数据流/接口/AI/后端业务逻辑 |

---

## 二、设计系统 `client/src/uni.scss` —— v34 → v35 完整换血（已完成）

**立意保留**：面试 = 评估 = 一份被批注过的记录纸。**执行补强**：

### 2.1 调色板整体调暖（v34 旧值 → v35 新值）
| 令牌 | v34 | v35 | 说明 |
|---|---|---|---|
| `$paper` | `#FAF8F4` | `#F9F6F1` | 页面底，暖 2‰ |
| `$ink` | `#14110D` | `#17130E` | 主文字/墨面板 |
| `$mauve` | `#8A8075` | `#877D71` | 辅助文字 |
| `$ash` | `#C4BAAE` | `#C2B8AC` | 占位/禁用 |
| `$rule` | `#E6DFD4` | `#E4DCD0` | 发丝线 |
| `$rule-strong` | `#D5CCBE` | `#D2C8B8` | 加重发丝线 |
| `$verm` | `#BE3A2B` | `#C0392B` | 印章红 |
| `$verm-deep` | `#95291D` | `#96291D` | 朱砂深 |
| `$paper-sunken` | `#F2EEE7` | `#F1ECE3` | 凹槽填充 |
| `$ink-gradient` | `#2A251E→#191510→#100D09` | `#2E2822→#1A1611→#0F0C08` | 墨面板渐变，受光面更明显 |

### 2.2 新增：等级色阶（本批最关键的变化）
> **理由**：面试产出 S/A/B/C/D 是产品核心语义。v34 五个等级全是黑/灰徽章，
> 「91 分 S」和「64 分 C」一眼分不出好坏 —— 这是设计失职。

| 令牌 | 色值 | 语义 |
|---|---|---|
| `$grade-s` / `$grade-s-soft` | `#A8842C` / `#F7F0DC` | 鎏金（最高荣誉，烫金压印） |
| `$grade-a` / `$grade-a-soft` | `$verm` / `$verm-soft` | 朱砂（优秀，与主强调同源） |
| `$grade-b` / `$grade-b-soft` | `#2C5F52` / `#EAF2EF` | 墨青（良好，沉稳） |
| `$grade-c` / `$grade-c-soft` | `#96603A` / `#F7EEE6` | 赭石（及格，偏中性） |
| `$grade-d` / `$grade-d-soft` | `#7E7468` / `#F0ECE5` | 石灰（待提升，最弱） |

**用法铁律**：只用于等级徽章 / 分数读数 / 进度条填充 / 雷达多边形。
**不得**大面积铺色作背景 —— 一多就变成廉价彩色卡。
配套 mixin：`@include grade-color('A')`、`@include grade-soft('A')`。

### 2.3 新增：压印层次（"纸有厚度"）
```scss
$emboss-1: inset 0 1rpx 2rpx rgba(23,19,14,0.05);
$emboss-2: inset 0 2rpx 4rpx rgba(23,19,14,0.07), inset 0 -1rpx 0 rgba(255,255,255,0.7);
$emboss-3: inset 0 3rpx 8rpx rgba(23,19,14,0.09), inset 0 -1rpx 0 rgba(255,255,255,0.75);
@mixin well($radius) { border-radius: $radius; background: $paper-sunken; box-shadow: $emboss-2; }
@mixin stub { background: $paper-warm; box-shadow: inset 0 1rpx 0 rgba(255,255,255,0.8), $emboss-1; }
```
- 新增 `$paper-warm: #F5EFE4`（偏暖次级面，票据/存根语义）
- **普通卡片永不投影**（v34 铁律保留）；仅浮层/墨面板允许 `drop shadow`

### 2.4 圆角再收一档（越硬越像印刷品）
| 令牌 | v34 | v35 |
|---|---|---|
| `$radius-xs` | 6rpx | **4rpx** |
| `$radius-sm` | 12rpx | **10rpx** |
| `$radius-md` | 20rpx | **16rpx** |
| `$radius-lg` | 28rpx | **24rpx** |
| `$radius-xl` | 32rpx | **28rpx** |
| `$radius-2xl` | 40rpx | **36rpx** |
| `$radius-btn` | 20rpx | **16rpx** |
| `$radius-badge` | 6rpx | **4rpx** |
| `$grade-badge-size` | 38rpx | **40rpx** |

### 2.5 字号两极拉大
- 新增 `$font-6xl: 128rpx`（v34 是 120rpx）、`$font-7xl: 160rpx`（**新增**，用于报告总分）
- 新增 `$paper-warm`、`$emboss-*`、`$grade-*` 全套
- 旧 40 个兼容别名**全部保留**并指向新令牌（17 个页面能编译的前提，禁止删除）

---

## 三、逐页改动明细（本批实际做了什么）

> 图例：✅ 已改且截图复核达标 ／ 🟡 部分改动（未做完整视觉重做） ／ ⬜ 本批未动（沿用 v34 样式，但因全局令牌换血已自动跟随新调色板）

### 3.1 核心页（4 页，全部 ✅）

| 页面 | 文件 | 关键改动 |
|---|---|---|
| **首页** | `pages/index/index.vue` | **整页重写 template + style**，script 逻辑保留（含 v30 首帧几何、v24 loading 三态、登录弹窗全部原样）。做成「**评估单存根**」：① 旋转 -8° 的等级色印章（`.seal-*`）② 齿孔撕线（`.hero-perf`，`radial-gradient` 平铺）③ 巨号 `82.4` 等宽读数 + 微型 `CURRENT LEVEL` 标签 ④ 等级色进度轨 ⑤ 无数据时是「待填写的虚线框」而非留白 ⑥ 读数带从"三格发丝线"改成**压印凹槽** `.strip` ⑦ 页头改成「问候巨字 + 连续天数仪表 chip」⑧ 热门岗位卡改描边空心巨序号 `.hot-index` ⑨ 新增 `GRADE_INK` 常量 + `gradeInk` computed 把等级色带进内联样式 |
| **面试进行中** | `pages/interview/index.vue` | **整页重写 template + style**（由队友 `interview-page` 完成，见 §六）。做成「**面试现场记录纸**」：① 顶部仪表条 `.exam-bar`（巨号 `3/6 ROUND` 等宽读数 + 计时 + 模式 + 结束按钮）② **修复真实缺陷：标题与「结束」按钮重叠**（旧结构 `.nav-center` absolute 满宽居中 + `.nav-bar` 无 justify-content，必然叠）③ AI 提问改「面试官批注」（朱砂左竖线 + 等宽 Q 序号）④ 用户回答改「答题纸」凹槽 ⑤ 底部输入区改压印槽 ⑥ 齿孔撕线 ⑦ 进度轨刻度。**Lead 收尾修复**：`.meter-tail` 加 `margin-left:auto`（队友中断时正修此处）、刻度缝 2rpx→1rpx/间距 26→34rpx、轨高 10→12rpx |
| **评分报告** | `pages/report/index.vue` + `components/score-radar/score-radar.vue` + `components/echart/echart.vue` | **整页重写**（由队友 `report-page` 完成）。① 总分改巨号 `$font-7xl` + 旋转等级印章 + 齿孔撕线 ② 分段式等级色进度轨 + 「较上一场 -5 分」chip ③ 雷达图改等级色填充 + 描边（**在 `echart.vue` 的 `buildRadar` 新增可选字段读取**：`option.radar.strokeColor / fillIn / gridSoft`，缺省值 = 原常量，保证统计页零变化）④ 五维条按分值取等级色 ⑤ 优势/待改进/建议改 ✓/✕/→ 语义符号 ⑥ 逐题点评批注化 |
| **面试配置** | `pages/interview-config/index.vue` | 🟡 未整页重写，但做了难度语义色：模板给 `.diff-row` 加 `lv-easy/medium/hard` class（**注意：加 class 时误删过 `hover-class="hover-press"`，已补回**），CSS 加 `::before` 左轨道 + `.diff-mark` 按难度取色（简单=墨青 / 中等=鎏金 / 困难=朱砂） |

### 3.2 数据/记录类（4 页，✅）

| 页面 | 文件 | 关键改动 |
|---|---|---|
| **历史记录** | `pages/history/index.vue` | ① 段位徽章从「灰阶实心」改**等级色描边 + 浅底**（`.g-S/A/B/C/D`）② 新增 `gradeKey` 归一化（只做大小写/空值归集，**不推断等级**，避免与后端口径打架）③ `rows` computed 给每行挂 `lv-*` class ④ 行首加等级色竖条 `.record::before`（账本语言，宽 5rpx）⑤ 顺带修掉 3 个 U+FFFD 乱码字符（HEAD 里原本就有，见 §七） |
| **数据统计** | `pages/stats/index.vue` | ① 段位徽章从「描边胶囊 + 灰黑」改**旋转 -6° 方形等级印章**（`.hero-grade-g-*`）② 新增 `gradeKey` computed ③ 页头补 `DATA OVERVIEW` kicker，标题 44→52rpx，**与 history 页头配方统一**（v34 两页标题不同号，切 tab 会跳一下）④ 顺带修 3 个 U+FFFD 乱码 ⑤ **修复真实缺陷：`components/calendar-heatmap/calendar-heatmap.vue` 的 `.hm-wall` 补 `overflow:hidden`** —— 扫描光 `.hm-scan` 绝对定位动画跑到容器外，把整页 `scrollWidth` 从 390px 撑到 **572px** |
| **我的** | `pages/profile/index.vue` | 签名卡从「1rpx 纯黑描边 + 硬偏移投影」（全站孤例、重得像贴纸）改**压印纸面**（`$rule` 极淡描边 + `$emboss-1`） |
| **面试记录卡组件** | `components/interview-card/interview-card.vue` | 整组件重写：① 新增 `gradeKey` 归一化 ② 卡左 6rpx 等级色竖轨 `.card-rail` ③ 徽章改等级色描边+浅底 ④ 首页「最近面试」与任何复用处自动跟随 |

### 3.3 辅助页（3 页，🟡）

| 页面 | 文件 | 关键改动 |
|---|---|---|
| **快速练习** | `pages/quick-practice/index.vue` | 作答区从「白卡 + 发丝线」改**压印答题槽**（`$paper-sunken` + `$emboss-2` + 顶部朱砂短规则线 `::before`），`min-height` 200→260rpx |
| **选择岗位** | `pages/positions/index.vue` | 本批未改样式；仅因截图等待时间不足误判「没有找到相关岗位」，已调整预览工具默认 wait 2200→3200ms |
| **共享画布调色** | `components/share-poster/share-poster.vue` | canvas 色板 8 个常量从 v34 冷灰阶对齐到 v35 暖纸本（`INK '#17130E'` / `INK_HI '#2E2822'` / `SUB '#4A443C'` / `MUTED '#877D71'` / `FAINT '#C2B8AC'` / `TRACK '#F1ECE3'` / `BAND '#F9F6F1'` / `LINE '#E4DCD0'`）。**canvas 不吃 CSS 变量，只能写字面量**，注释里写明与令牌的对应关系 |
| **声波组件** | `components/voice-button/voice-button.vue` | 两处 `rgba(26,26,26,…)` + `#14110D` 渐变停靠点改为 `rgba(23,19,14,…)` + `$ink`（取消态/空闲态柱体色与 v35 暖墨对齐） |
| **当日详情抽屉** | `components/day-detail-sheet/day-detail-sheet.vue` | `background: #D5CCBE` → `$rule-strong` |

### 3.4 本批**未动**的页面（⬜，共 7 页）
`pages/history-detail/index.vue`、`pages/profile-edit/index.vue`、`pages/settings/index.vue`、
`pages/custom-questions/index.vue`、`pages/help/index.vue`、`pages/about/index.vue`、
`pages/privacy/index.vue`、`pages/agreement/index.vue`

> 这些页面**仍是 v34 的版式**，但因为它们引用 `uni.scss` 令牌，
> 底色/发丝线/文字色/圆角已自动跟随 v35 调暖，视觉上不会与核心页冲突。
> 若要求「全站每一页都达到首页/报告页的打磨程度」，这 8 页还需要逐页重做。

---

## 四、本批顺带修掉的**真实缺陷**（与视觉无关，但都是实测发现）

| # | 缺陷 | 位置 | 修法 |
|---|---|---|---|
| 1 | **统计页整页横向溢出**：`scrollWidth` 572px（视口 390px） | `components/calendar-heatmap/calendar-heatmap.vue` `.hm-wall` | 补 `overflow: hidden`（扫描光 `.hm-scan` 绝对定位跑到容器外） |
| 2 | **面试页标题与「结束」按钮重叠** | `pages/interview/index.vue` | 标题放回正常流 `flex:1 + min-width:0 + 单行省略`，结束靠右，结构上不可能再叠 |
| 3 | **面试页仪表条尾部掉在左侧** | 同上 `.meter-tail` | 补 `margin-left: auto`（队友中断时遗留，Lead 收尾修复） |
| 4 | **HEAD 里原有的 6 个 U+FFFD 乱码字符** | `pages/index/index.vue` / `pages/stats/index.vue` 注释各 3 处（「却被告␦␦␦」→「却被告知」） | 用 `node -e` + 显式 `fs.writeFileSync(...,'utf8')` 修，见 §七 |

> ⚠️ **还有一处未修**：`client/src/pages/interview/index.vue.v35.bak`（队友留下的备份文件，**未加入 .gitignore**，
> 会在 `git status` 里显示为 `??`）。要不要删请下一位决定，本批未动。

---

## 五、⚠️ 未完成 / 待办清单（**最重要，接手先看这里**）

### P0 — 必须做
1. **一致性审计未收尾**。`node _preview/audit-design.mjs` 当前结果：
   - 【A 类】CSS 里的 v34 旧色残留 **5 处**：其中 3 处是**注释里的举例文字**（day-detail-sheet L734/735、profile L1183），可忽略；真正待改的只有 **2 处**（`share-poster.vue` L638 已改？需复核；`voice-button.vue` 两处已改？需复核）→ 直接重跑审计确认
   - 【B 类】`$radius-pill` **14 处**：v35 铁律只允许 chip/头像/开关。分布在 `App.vue`(2)、`confirm-sheet`、`day-detail-sheet`、`login-modal`、`medal-detail`(2)、`share-poster`、`voice-button`、`custom-questions`、`interview`、`profile-edit`、`stats`(2)。**逐条看上下文**：开关/头像/chip 保留，其余应换成 `$radius-sm` 或 `$radius-md`
   - 【C 类】JS 裸 hex **7 处**（`share-poster.vue` canvas 色板）：已对齐 v35，但注释里写明了「改令牌时这里也要跟着改」，属于长期维护点
2. **小程序真机未走查**。本批所有验收都是 **H5 模拟截图**，以下在真机上表现未验证：
   `font-variant-numeric: tabular-nums`、`-webkit-text-stroke`（描边序号/描边大字）、
   `repeating-radial-gradient`（齿孔撕线）、`inset` 多层阴影、`conic-gradient`（我的页头像光束）、
   `background-image: repeating-linear-gradient` 的纸张纹理。尤其 **Android**。
   > 用户已打开微信开发者工具并开启了服务端口（CLI `islogin` 返回 `{"login":true}`，
   > `cli auto --auto-port 9420` 已成功，9420 端口在监听），**可以直接用 automator 做真机态验收**。
3. **未做功能回归测试**。本批只保证「H5 构建通过 + 4 个守卫脚本全绿」，
   **没有跑** `_tools/` 下的 e2e / `check_contract.mjs` / `run-all-checks.js`。
   虽然只改了 template/style，但首页、报告页、面试页是整页重写的 template，
   必须跑一遍 `node _tools/run-all-checks.js --fast` 或至少 `node _tools/check_contract.mjs`。
4. **未提交 git**。35 个文件有改动（`git diff --stat`：+6498 / -8864）。
   建议真机确认后再提交，且提交前务必先解决 §七 的编码/备份文件问题。

### P1 — 建议做
5. **8 个页面未做视觉重做**（见 §3.4）：history-detail / profile-edit / settings / custom-questions / help / about / privacy / agreement。
   它们现在是「v34 版式 + v35 令牌」，与核心页的打磨程度有落差。
6. **首页热门岗位横向滚动容器有 18 处"溢出"报告**：`_preview/shots/h5-index.json` 里
   `home` 的 `overflowCount=18`，全部来自 `.hot-card` 横向滚动列表内**故意超出视口**的卡片，
   是设计如此不是缺陷。但若有洁癖，可在截图工具里把 `scroll-x` 容器加入白名单。
7. **统计页雷达图仍是单色**（灰填充）。`report-page` 队友已把等级色能力加进
   `echart.vue` 的 `buildRadar`（可选字段，缺省 = 原行为），
   **统计页尚未传入 `option.radar.strokeColor`**，所以统计页雷达还是 v34 的黑灰。
   要不要让统计页也用等级色，由下一位决定（Lead 当时明确说「我自己决定，队友不用管」，未做）。
8. **首页 `GRADE_INK` 常量与 `uni.scss` 的 `$grade-*` 是两份重复定义**
   （首页因为要把等级色塞进 `:style` 内联样式，SCSS 变量进不了 JS）。
   若以后调等级色，必须两处同步改。建议抽到 `utils/grades.js` 统一导出。

### P2 — 可选
9. TabBar 图标仍是 v34 的 PNG（`static/tabbar/*.png`），未随 v35 重绘。
10. `docs/` 下有 5 个「高保真原型文档 v2~v5.docx」与 `VI-Manual-v1.0.docx` 未整理，
    与 v35 设计系统不同步，需要时再更新。

---

## 六、团队与协作状态

| 成员 | 任务 | 状态 |
|---|---|---|
| `lead` | 设计系统 v35、首页、历史、统计、我的、配置、快速练习、组件层、预览工具链 | 运行中（被用户叫停） |
| `interview-page`（队友） | `task-1` 面试进行中页重做 | **任务板仍 `in_progress`**，但成员已 `inactive`（中断过一次，留下 `.v35.bak`）。**代码已落地且 Lead 已收尾修复**，任务需手动标完成 |
| `report-page`（队友） | `task-2` 评分报告页 + 雷达图重做 | **任务板仍 `in_progress`**，成员 `inactive`。**代码已落地且截图复核达标**，任务需手动标完成 |

> ⚠️ 两个队友任务在共享任务板上**没有 complete**，接手时若用任务板请注意，
> 不要因为看到 `in_progress` 就以为代码没写完 —— 代码已经在了，见 §3.1。

---

## 七、⚠️ 本批踩的大坑（**血泪，务必读**）

### 7.1 `git checkout -- <文件>` 抹掉了未提交改动（不可逆）
- 为修 3 个 U+FFFD 乱码字符，Lead 执行了 `git checkout -- client/src/pages/interview/index.vue client/src/pages/index/index.vue`。
- **后果**：这两个文件本批之外、用户之前未提交的 v34 后期 UI 改动被静默抹掉，回到 HEAD 状态。
- 已核对：两页**功能逻辑完整**（函数集合与损坏前备份逐项一致），丢的是外观/样式层；
  其余 30+ 文件的未提交改动**完好无损**。
- 用户已明确表示接受，并要求「直接重做」这两个页（本批正是重做的）。
- **规则**：**绝不用 `git checkout -- <path>` 撤销单个文件**。工作区有大量未提交改动。
  需要还原时先 `git stash push -u -- <path>` 或 `Copy-Item <path> <path>.bak`。

### 7.2 PowerShell 管道改写源码 = 中文全毁（GBK 编码）
- `(Get-Content $f -Raw) -replace "a","b" | Set-Content $f` 会把 UTF-8 中文写成
  **UTF-8 BOM + GBK 解码后的乱码**，727 个替换字符，不可恢复，只能从 git 还原。
- **`h5-server.mjs` 也因此整个文件报废过一次**，后来用 `write` 工具按正确内容完整重写。
- **规则已固化在 `_preview/WORKING-RULES.md`**：
  改源码**只能用 `edit` / `write` 工具**，或 `node -e` 且显式 `fs.writeFileSync(p, s, 'utf8')`。
  改完必须 `node _preview/check-encoding.mjs` 输出「✓ 无编码损坏」。

### 7.3 其它
- **DSH 沙箱权限**：会话起初是 `workspace-write`，`client/src` 写入被拒。
  用 `diagnose-windows-sandbox-acl` 诊断结论是 `NOT_THIS_CLASS`（权限本身没问题），
  后随会话切到 `danger-full-access` 自动解决。**若再遇到写入被拒，先检查会话权限模式**。
- **headless Edge 截图**：受限模式下 `crashpad OpenProcess 拒绝访问 / mojo 命名管道` 会自杀，
  `danger-full-access` 下可用（已实测产出 PNG）。
- **H5 生产构建把 API 域名硬编码成 `https://api.ddntqts.cn`**（v31 上线安全闸，
  `process.env.NODE_ENV !== 'development'` 时忽略 storage 覆盖）。
  本地预览必须跑 `node _preview/rewrite-api-base.mjs` **只改 `dist/build/h5` 产物**（不碰源码）。

---

## 八、本批新建的预览/验收工具链（**非常有用，务必保留**）

全部在 `mianba-ai/_preview/`，**只读源码、产物写 `_preview/` 下**：

| 文件 | 用途 |
|---|---|
| `WORKING-RULES.md` | **编码铁律 + 视觉验收闭环 + 设计基线**。动手前必读 |
| `h5-server.mjs` | 本地 H5 静态服务 + **Mock API**（与 `server/src` 真实 schema 逐字段对齐）。`node _preview/h5-server.mjs --port 7788` |
| `rewrite-api-base.mjs` | 把构建产物里的生产 API 域名改写到本地 mock（只动 `dist`，幂等） |
| `h5-shots.mjs` | **CDP 驱动的真实 H5 截图**（17 页 + 几何测量 + 溢出检测）。`node _preview/h5-shots.mjs` / `--only home,report` / `--full` |
| `cdp-shot.mjs` | 单页 CDP 截图 + 精确几何测量（`scrollW` / 溢出元素 / 换行点） |
| `check-encoding.mjs` | 扫 `client/src` + `server/src` 的 U+FFFD 替换字符 |
| `snapshot.mjs` | 源码快照（含 sha256 清单 + 回滚命令），产物在 `_preview/snapshots/` |
| `audit-design.mjs` | 设计系统一致性审计（A 旧色 / B `radius-pill` / C JS 裸 hex），`--fix` 可自动替换 A 类 |
| `site-shots.mjs` / `render.mjs` / `shots.mjs` | v34 遗留的 SSR 结构快照沙箱（有 4 个页面 SSR 会失败，**已被 H5 方案取代**，保留供追溯） |
| `_diag-*.mjs` | 各次诊断脚本（网络请求 / 溢出源 / 面试页渲染 / 仪表条几何 / SFC 编译 / 悬空对象） |
| `shots/h5-*.png` | 17 页最终截图 + `h5-index.json`（几何摘要） |

### 完整验收闭环（一条龙）
```powershell
cd mianba-ai\client
$env:UNI_PLATFORM='h5'; node node_modules/@dcloudio/vite-plugin-uni/bin/uni.js build
cd ..
node _preview/check-encoding.mjs        # 必须 ✓ 无编码损坏
node _preview/rewrite-api-base.mjs      # 改 dist 产物域名
# 若 7788 未监听：后台启动 node _preview/h5-server.mjs --port 7788
node _preview/h5-shots.mjs             # 全部 17 页
# 然后用 read_image 看 _preview/shots/h5-<page>.png
```

### 本批最后一次验证结果（停止时刻）
| 检查 | 结果 |
|---|---|
| H5 构建 `node ... uni.js build` | ✅ `DONE Build complete` |
| 小程序构建 `node scripts/build-mp.js` | ✅ `DONE Build complete`（有一条 `Circular chunk: store/modules/user → api/user → api/request` 警告，历史既有，非本批引入） |
| `node _preview/check-encoding.mjs` | ✅ 无编码损坏 |
| `scripts/check-vue-script.js` | ✅ OK |
| `scripts/check-dist.js` | ✅ OK |
| `scripts/check-script.js` | ✅ OK |
| `scripts/check-style.js` | ✅ OK |
| `node _preview/h5-shots.mjs` | ✅ 17/17 页全部产出，`scrollW=390` 无横向溢出（首页 18 处"溢出"均为横向滚动卡片，设计如此） |
| `node _tools/run-all-checks.js` | ⬜ **未跑**（见 §五 P0-3） |

---

## 九、环境事实

- 工作目录 `D:\CBackup_20261017\Downloads-Projects\mianba-ai-project`，项目在子目录 `mianba-ai/`
- Node `v22.22.3` / npm `10.9.8`；全局 `WebSocket` / `fetch` 可用，故 CDP 工具零第三方依赖
- 浏览器：`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`（**仅 danger-full-access 下可 headless**）
- 微信开发者工具：`C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat`
  - `islogin` → `{"login":true}`；HTTP 服务端口 `38203`
  - `cli auto --auto-port 9420` → `√ auto`，9420 已监听（WebSocket）
  - 用户已手动开启「设置 → 安全设置 → 服务端口」
- Mock 数据端口 `7788`；字段口径已对齐：
  `stats.dimension_scores.<key> = { score: 0-10, comment }`、
  `interviews` 用 `completed_rounds/total_rounds/started_at`、
  `positions` 返回**数组**（不是 `{list}`）、
  `practice/question` 返回 `{ question, question_type }`、
  进行中面试 `status` 必须是 `in_progress`（写 `ongoing` 会被面试页 replace 到报告页）
- **不要连真实后端**：`h5-server.mjs` 只监听 127.0.0.1，不调 `api.ddntqts.cn`

---

## 十、源码快照与备份

| 路径 | 内容 |
|---|---|
| `_preview/snapshots/2026-11-16T07-04-26-baseline-before-ui-redesign/` | 本批改**之前**的 `client/src` 全量（77 文件 + `_manifest.json` 含 sha256） |
| `_preview/snapshots/...-interview-redesign/` | 队友改面试页前 |
| `_preview/snapshots/...-report-redesign/` | 队友改报告页前 |
| `client/src/pages/interview/index.vue.v35.bak` | 队友留下的单文件备份（**未提交、未忽略**，见 §四注） |
| `_preview/tmp/interview.corrupt.vue` | 被 PowerShell 编码破坏的面试页副本（**仅作事故取证，勿用**） |
| 仓库根 `mianba-BACKUP-before-rewrite.bundle` | 更早的 git bundle（HEAD `108e06f`，非本批工作区状态） |
| `_acl_reports/acl-report-*.jsonl` | 权限诊断报告（结论 `NOT_THIS_CLASS`，无需修复） |

回滚单个快照的示例命令（**执行前先核对路径**）：
```
xcopy /E /I /Y "_preview\snapshots\2026-11-16T07-04-26-baseline-before-ui-redesign\*" "client\src\"
```

---

---

# 📜 历史批次（摘要，完整内容见 git 历史 / 旧版 HANDOFF）

## 第十二批（2026-11-08/09）—— 全站视觉重构 v34「纸本朱砂」
- 用户从 3 套方向（纸本朱砂 / 冷灰霓虹 / 墨玉金）中选 **A · 纸本朱砂**
- 全站 17 页 + 组件层统一改造；确立「等宽英文眉标 / 朱砂序号 + 发丝线 / 等宽读数带」三条跨页语言
- 六条铁律：单底色、发丝线+底色差、等宽数字、收敛圆角、字重+字距、0.16-0.28s 缓出
- 新增 `readout()` / `mono-index` / `sec-heading` / `reading-body` mixin
- **AI 通道事故修复**（重要，勿回退）：微信网关主通道 token 到期 + DeepSeek 备欠费 → 双链路同时断，
  而 `quickReview` 兜底 `return { score: 60 }` 把故障伪装成正常评分（用户答「确实」两字拿 60 分）。
  修法：删双通道只留 `deepseek-flash` 单通道 / 兜底改 `score:null + fallback:true` /
  日志带 model+base / 前端显示「本次未能评分」。**任何 AI 调用都不要再写 `|| 60` 这类默认分**。
- 另修：趋势图只有 1 个数据点画成空网格 + 孤点；`splice.js` 模板块匹配要按标签深度配对；
  中文衬线体在 Android 不可用；`<style scoped>` 里 `@extend` 会中断构建（用 `@include`）
- 验证：17 页 SFC 解析 / SCSS 编译 / 产物守卫 / 服务端守卫全绿；`_render_tmp/` 的旧截图流水线
  （**已被本批 `_preview/h5-*.mjs` 取代**）

## 第十一批（2026-11-08 前）
登录流程重做 + UI 打磨 + 后端 P0 修复。详见 `git log 6cae72f` / `f14dfb6`。

## 更早
- 2026-10-13 代码审核因「类目资质（深度合成仅非个人主体开放）」被驳回，上线不可达。
  处理方案见 `docs/类目驳回-应对方案-2026-10-13.md`。**本批完全未触碰此问题**（用户明确说先放一边）。
- 2026-10-23 容器重建导致代码回退事故，见 `docs/部署文档.md`。
- 立项期设计稿 `docs/开发文档.md` 已与实际脱节，仅供追溯。
- **当前唯一事实来源**：`docs/技术设计文档.md`（as-built 逆向设计文档）。

---

## 给下一位的最短接续路径（⚠️ 第十三批原文，**已被第十四批完成**，仅存档）

> 以下 5 条中，1-4 已由第十四批执行完毕（见文首 §十四批）；
> 第 5 条（WORKING-RULES 铁律）**永远有效**。

1. ~~读本文件 §五「未完成清单」→ 先跑 `node _tools/run-all-checks.js --fast` 和真机走查~~
   ✅ run-all-checks 已全绿；真机走查仍待用户
2. ~~若要继续打磨：按 §3.4 的 8 个页面逐个重做~~ ✅ 已完成（v35 增量升级，见第十四批 §五）
3. ~~收尾一致性：审计 → 处理 B 类 14 处 radius-pill~~ ✅ A/B/C 全清零
4. ~~确认无误后 git add + 提交~~ ⬜ 临时文件已清理，等真机确认后提交（第十四批 §八有清单）
5. 任何编辑前：读 `_preview/WORKING-RULES.md`，**绝不用 PowerShell 管道改源码，绝不用 `git checkout --`**
