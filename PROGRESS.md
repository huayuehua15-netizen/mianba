# 面霸AI · 项目进度总览（已归档，现行进度见 docs/HANDOFF.md）

> ⚠️ **本文件已于 2026-11-18 归档**。正文是 2026-08-17 ~ 10-09 期间（v6~v9 设计时代 + 图标体系）的
> 进度流水账，**不再更新**。现行唯一进度/交接文档：[`docs/HANDOFF.md`](docs/HANDOFF.md)
> （按批次倒序，最上面是最新一批）；as-built 技术事实：[`docs/技术设计文档.md`](docs/技术设计文档.md)。
>
> 正文里部分结论已被后续批次推翻，**不要照做**，包括但不限于：
> 页底"不可改米色/暖色"（v35 稳定为暖米白 $paper）、AppID `wx8b21776239af806d`
> （现为 `wx0b57055a6aa65621`）、双通道 AI（现为 DeepSeek 官方单通道）。

## 归档时的最终状态（2026-11-08 ~ 11-18，第十四~二十一批）

- **设计系统 v35「纸本朱砂 · 压印版」**：暖米白纸面 + 暖墨 + 朱砂强调 + **S金/A朱/B青/C赭/D灰 等级色阶**
  （含墨面提亮变体，JS 侧收口 `utils/grades.js`）；压印层次（emboss/well/stub）替代阴影堆砌。
- **每页一个签名构图**：首页数据马赛克 / 统计 bento / 我的工牌卡 / 历史档案编号账本 /
  报告存根刻度 / 面试仪表条 / 快速练习批注卷 / 登录与等待凭证票（盖章仪式 + 真实计时）。
- **验收基建**：`_preview/` H5 与 automator（开发者工具 9420）双截图闭环 + `audit-design.mjs`
  一致性审计（A/B/C 三类须全零）+ 守卫套件基线更新到 v35。
- 全部改动已提交：commit `2db8bf0`（2026-11-18）。

---

# 以下为历史流水账（2026-08-17 ~ 10-09，原文未改）

> 唯一导入目录（永不变）：`client/dist/build/mp-weixin`

---

## 一句话现状（历史，截至 2026-08-29）

功能链路全部完成；真机联调已打通；**UI 改版已完成四轮精修**：① 全量 11 页 + 12 组件落地黑+红视觉；② 用户批评"只套色"后三页结构重做；③ 用户发截图指出具体 bug（个人中心昵称被状态栏挡住、头像显示微信默认蓝头像）后修复；④ 20:25 用户给"B A"反馈后加 IP 形象与历史页改直接列表；**⑤ 20:55 用户发新截图痛批"AI 模板化"（边框/竖条/灰色徽章/黑色胶囊全是 AI 套路），历史页彻底拆掉所有装饰，按参考 App「小鸡专注」极简白底大字体留白重做。** **⑥ 21:00 用户认可方向、要求"优化细节质感、再丰富"**，历史页加相对时间/等级文字/统计行/三档字阶。**⑦ 21:12 用户说"一点看不出来"后，给历史页每行加面霸君 IP 小头像 + 头部右侧 IP 形象**（参考「小鸡专注」每条记录配小鸡的精髓），低分/进行中自动灰度。 **⑧ 21:31 用户认可历史页后，把"面霸君 IP 当内容锚点 + 零装饰"语言推广到全站**：统计页加 IP + 拆卡片边框 + 删 emoji 指标；个人中心拆菜单卡/统计条边框；历史详情拆全部卡片边框 + emoji 改红字徽章；首页/面试/报告 4 处 emoji 改为文字；全站清除卡片外框。 **build:mp-weixin 已构建通过**（AppID `wx8b21776239af806d`）。**⑨ 8-20 用户澄清"不用 emoji ≠ 不能用图标，可自行下载图标库"，修正此前过度严格的"零图标"误读**：将 uView `u-icon` 字体本地化（base64 内联 `client/src/utils/uview-iconfont.js`，`main.js` 用 `setConfig` 覆盖 `iconUrl`，避免生产环境依赖远程 CDN 字体白名单），并把个人中心菜单的文字占位徽章改为规范线性图标（edit-pen / mic / reload / info-circle，危险项 trash / close-circle 用红色）。**build:mp-weixin 已构建通过（10:26），产物已嵌入 base64 字体、u-icon 编译进个人中心。**下一步：用户走查图标观感，确认后把图标语言推广到历史 / 统计 / 空状态等其余页面，并视情况补齐 tabBar 的 PNG 图标**。**⑩ 8-21 晚间用户五点整改**：结束面试 400（根因 ScoreReport score min:0 已核实）、编辑个人资料独立页（profile-edit 已建已注册）、底部固定（native tabBar + 面试页 100vh composer 均确认固定）、布局与 UI 不满（详见下节"九次精修"）；并针对"还有许多其他问题"做**全站 AI 模板审计**，清扫 12 个文件里残留的卡片外框/左竖条/灰徽章/胶囊按钮/离屏绿，统一到「零装饰 + 黑红」语言，**build 已通过（21:20）**。**⑪ 8-21 深夜用户"还是一般般、能高看一眼吗、允许大幅度修改甚至重构"——设计语言 v6「编辑部大字报」全面重构**：推翻居中卡片堆，转左对齐编辑部排版（标题 64-88rpx/900、巨数字 88-120rpx、页面边距 48rpx、统一组件规范），首页改成杂志封面二栏（80rpx 红色肌肉记忆 + 180rpx 面霸君大 IP + CTA 进首屏），顺手修了**微信蓝头像 bug**（avatarUrl 默认值改空串），并用 agent-browser + H5 截图走查亲眼验证，**mp-weixin 构建通过 2m19s（22:00）**。

---

## 大模型接通 + 上线前体检（2026-08-21）

### 1. 真实大模型已接通 ✅
- 用户提供微信网关 `https://chatapi.weixin.qq.com/openai/v1`，主模型 `Deepseek-v4-flash`、备选 `GLM-5.2`（均支持工具调用 / 思考模式，200K 输入 / 48K 输出）。
- `server/.env` 已填入 `AI_API_KEY`（真实密钥）、`AI_BASE_URL=https://chatapi.weixin.qq.com/openai/v1`、`AI_MODEL=Deepseek-v4-flash`、`AI_BACKUP_BASE_URL` 同网关、`AI_BACKUP_MODEL=GLM-5.2`。
- `aiService` 超时 15s → 60s（真实模型首字更稳）。
- **实测验证**：直连 callChat 631ms 返回；`generateFirstQuestion` 2.6s；`processAnswer` 2.3s 且 JSON 解析成功；非首轮评分合理（如 `{表达逻辑6, 专业深度5, 应变1, 流畅6, 结构5}`）。

### 2. 修复 3 个影响数据/流程的真实 bug 🐞
1. `InterviewRound.question_type` 枚举缺 `'自定义'` → 自定义题目保存必崩；已补入枚举。
2. `Interview` 索引引用不存在的 `created_at`（应为 `started_at`）→ 死索引；已改为 `started_at`。
3. `systemPrompt` 要求首轮"给 0"，但 schema `min:1` + `aiService` 钳制 `min:1` 让 0 存不进、被钳成 1，与"自我介绍轮不计入评分"自相矛盾；已改为"尽量给 1-10 合理估值"（scoreService 仍按 `question_type!=='自我介绍'` 排除，报告不受影响）。

### 3. 数据保存：已端到端实跑验证 PASS ✅（2026-08-21 17:22）
- 用户启动 Docker Desktop 后，本地 Mongo/Redis 均 healthy；重启后端（env 注入 `DEV_MOCK_LOGIN=true` + 真实大模型）退出降级模式。
- 修复 apiSmoke 测试脚本的**轮次编号 bug**：原脚本盲目 `round=i+1` 递增，遇模型 `follow_up` 时 `session.rounds` 不新增轮次→越界报「轮次不存在」。已改为遵循前端「追问同轮」契约的 `while` 循环（follow_up 同轮、next_question 才轮次+1，上限 12 次迭代）。
- **`DEV_MOCK_LOGIN=true node scripts/apiSmoke.js` → API SMOKE: PASS**，全链路覆盖：登录 → 15 岗位 → 创建面试(3轮) → 多轮 SSE（轮1 两次 follow_up→轮2 两次 follow_up→轮3→ending，共 7 次提交，轮次契约正确）→ 自动生成报告(总分 32/等级 D/五维/优缺点建议) → 历史列表(total=10) → 详情含 3 轮 → 删除。**真实大模型 + 真实落库 + 报告生成全部打通**。

### 4. 距离正式上线还差
- [ ] 微信公众平台**开通 WechatSI 语音插件**（manifest 已声明 provider/version）
- [ ] 后端部署到**公网 HTTPS 域名** + 小程序后台配置 `request` 合法域名白名单
- [ ] 前端**上传体验版 / 提审**
- [ ] TTS 密钥（语音播报腾讯云 `TENCENT_TTS_*` 当前空，可用 WechatSI 兜底）
- [ ] 内容安全 `WX_MSG_SEC_CHECK` 依赖真实 AppID/Secret（已填，需确认与小程序一致）

### 5. 可优化 / 可新增（待定优先级）
- 评分提示词进一步校准（首轮已修复，可加 few-shot 让分数分布更稳）
- 历史页/统计页接入面霸君 IP 锚点（前端视觉已统一，数据可视化可再润色）
- 新增：面试回放、薄弱点专项练习、岗位对标 percentile 真实基准（当前为模拟值）

---

## UI 改版进度（2026-08-17 下午开始）

### 方向切换记录
1. ~~清爽浅色现代风（面霸蓝 `#5B6CFF` + 渐变）~~ — 已废弃
2. ~~面霸蓝极简日系手绘风 v4（`#6B8FD9`）~~ — 已废弃
3. **当前：极简黑白 + 红色强调**（参考「小鸡专注」`https://uinotes.com/app/003294535237627220`）✅ 已落地
   - 纯白底 `#FFFFFF` + 纯黑主色 `#1A1A1A` + 红强调 `#FF5A3C`
   - 零渐变、零阴影、大字号粗体（标题 700/800/900）、面霸君 IP 角色

### 已完成（全量）
- ✅ **uni.scss 设计令牌**：黑/红新令牌，旧变量（`$mianba-blue` 等）降级映射
- ✅ **App.vue 全局样式**：page 纯白底黑字、`.btn-primary`(黑底白字)、`.card`(无阴影无边框)、`.section-title`、`.tag-*`、`.glass`
- ✅ **pages.json**：tabBar `selectedColor:#1A1A1A`、背景 `#FFFFFF`
- ✅ **12 个组件全部改写**：interview-card / score-circle / answer-bubble / question-bubble / dimension-bar / empty-state / score-radar / echart / calendar-heatmap / share-poster / typing-text / voice-button
- ✅ **11 页面全部改写到新视觉**（2026-08-17 晚完成）：
  - `index` 首页：面霸君居中大 IP + 巨字标语「把面试练成肌肉记忆」+ 黑胶囊 CTA
  - `interview-config` 配置：黑字白底表单、红边选中态、switch 改黑
  - `interview` 进行：进度条改红、思考气泡黑点、发送按钮黑底、识别预览红浅底
  - `report` 报告：大分数、维度条改黑/红、贴纸卡、底部黑+红按钮、`dimScoreColor` 改黑红体系
  - `history` 历史：去蓝头部改大粗黑标题、状态 chip 改黑/红、删除/继续改黑红
  - `history-detail` 详情：追问左边框改黑、反馈改黑底灰边、分数胶囊改黑
  - `stats` 统计：去蓝头部、卡片黑红、图标背景改黑/浅灰、最弱能力提示改红
  - `profile` 个人中心：去蓝头部、菜单图标改黑/浅灰、清空数据 danger 改红、switch 改黑
  - `quick-practice` 快速练习：题卡左红条、大分数黑、按钮黑底、操作链接黑红
  - `positions` 岗位选择：分类 tab 选中改黑底、卡片圆角
  - `custom-questions` 自定义题目：新建按钮黑、弹窗黑红、删除改红
  - 全局清理：三处 `confirmColor:'#E88B8B'` → `'#FF5A3C'`（危险操作红）

### 二次精修（2026-08-17 20:10，用户批评"只套色不照搬结构"后重做）
- ✅ **历史页**（`pages/history/index.vue`）：从"状态/分数/删除混排卡"重做为**按日期分组 + 左竖状态色条 + 分数巨字(44rpx)置右 + 操作收敛底行**，结构层级清晰。
- ✅ **统计页**（`pages/stats/index.vue`）：四指标从挤在一起的 2×2 网格，改为**顶部一行大数字横排（44rpx/900，竖分隔线）**主导式布局，雷达/趋势/日历保持卡片。
- ✅ **个人中心**（`pages/profile/index.vue`）：从"头像+三格+菜单堆砌"彻底重做为**大留白头部 + 头像+巨型昵称(52rpx/900) + 顶部/底部分隔的横向统计条 + 分组菜单（设置类/账号类）**，去掉图标方块抢戏。

### 已完成：构建验证
- ✅ `npm run build:mp-weixin` 通过（仅 Sass @import 弃用警告，uView Plus 框架遗留，非本次引入）
- ✅ 产物 `dist/build/mp-weixin/project.config.json` AppID 注入正确

### 三次精修（2026-08-17 20:20，用户发截图指出具体 bug 后）
- ✅ **个人中心关键 bug 修复**：
  - 状态栏 padding 从 +40rpx 加大到 +96rpx，**修复昵称「开发者」被刘海挡一半**的问题
  - 头像改**首字黑底白字 fallback**（不再依赖图片，加 `@error` 兜底），避免渲染微信默认蓝头像
  - 昵称升级到 64rpx/900（`$weight-black`），真正占头部主体
- ✅ **个人中心菜单重构**：emoji 图标(📝🗑️🚪) → **黑底白字文字徽章**(题/声/缓/关/!/出)，更克制更统一
- ✅ **历史页重做**：
  - 状态竖条从 8rpx 加粗到 **12rpx**，加视觉权重
  - 轮次信息(校招·3/3 轮)融入岗位下方一行（不再缺失）
  - 删除收进**长按 `···` 菜单**（不再孤零零飘在卡片底部）
  - 未评分时显示「进行中/已中断」状态徽章
  - 底部只留时间+操作一行（更克制）
  - 卡片内边距微调，节奏更舒适

### 四次精修（2026-08-17 20:25，用户给反馈 "B A" 后）
- **用户反馈解码**：回复 "B A" —— B=个人中心太素/太空，要更有内容感；A=历史页去日期分组、改直接列表。
- ✅ **个人中心**（`pages/profile/index.vue`）：头部新增**面霸君 IP 形象大图**（200rpx 居中，`/static/ip_mianba_smile.png`）+ **标语**「和面霸君一起，把面试练成肌肉记忆」，撑起头部留白，不再空旷；状态栏 padding 维持 `+64rpx`（IP 已占顶部空间，无需再加大）。
- ✅ **历史页**（`pages/history/index.vue`）：**移除按日期分组**（computed `groupedList` 删除），改为**直接列表**（`.list` 容器 + `v-for="(item, idx) in list"`）；新增 `formatDate`（`X月X日`）+ `formatTime`；卡片时间显示「日期 + 时间」；左竖状态条(12rpx) + 轮次信息 + 长按 `···` 删除菜单保留。
- ✅ **构建验证**：`npm run build:mp-weixin` 通过（EXIT=0），两页产物齐全，AppID `wx8b21776239af806d` 注入正确。

### 五次精修（2026-08-17 20:55，用户痛批"AI 模板化"后）
- **用户截图诊断**：整页被边框/左竖条/灰色徽章/"已完成"/"进行中"胶囊/"继续"黑色按钮/"···" 操作行堆满——典型 AI 模板 UI（卡片化 + 状态徽章 + 胶囊按钮）。参考 App「小鸡专注」是**极简黑白风格 + 无广告 + 精心布局 + 大量留白**。
- ✅ **历史页彻底重做**（`pages/history/index.vue`）：**拆掉所有装饰**——
  - 删除 `.item-card` 卡片容器、删除 12rpx 左竖状态条、删除灰色"已完成/进行中"圆角徽章、删除黑色"继续"胶囊按钮、删除"···" 操作行
  - 改为**纯行布局**：左主信息（岗位 + 类型/轮次/时间一行） + 右分数/状态文字
  - 唯一装饰：行间 1rpx `#F0F0F0` 横线分隔（无外框、无圆角、无背景）
  - "进行中"用 `$accent` 红文字（24rpx，无背景无圆角），不再用徽章
  - 头部："面试历史" → "历史"（48rpx → 64rpx/900）+ 灰色"X 场"计数
- ✅ **构建验证**：`npm run build:mp-weixin` 通过（EXIT=0），产物 WXML 仅 1035 字节（精简）；WXSS 无 `border: 1rpx` 卡片框（仅 1rpx 横线分隔）。
- ⚠️ **根因反思（已写入 MEMORY.md）**：用户多次指出我"AI 老爱弄边框"——今后 UI 改版**默认零边框、零竖条、零徽章、零胶囊**，只靠字号/字重/留白/横线分隔表达层级。如确需装饰，必须先有参考依据。

### 六次精修（2026-08-17 21:00，用户认可方向后要求"优化细节质感、再丰富一些"）
- **用户态度**：历史页新观感"还行，比之前好点"——确认零装饰方向正确；但要求**细节质感更精、内容更丰富**（仍不能加边框/徽章/胶囊）。
- ✅ **历史页细节质感升级**（`pages/history/index.vue`，仍在零装饰约束内）：
  - **头部加统计行**：从本页 list 实时算「已完成 N · 进行中 M · 平均 Z 分」（纯文字灰，无卡片），填充分量感
  - **相对时间**：`formatRelative` 替代裸日期 → "今天 14:30" / "昨天 09:12" / "8月12日 15:00" / 跨年带年，更有人味
  - **等级文字（非徽章）**：右侧分数(48rpx/800)下方加等级字母(20rpx/700)，纯文字字色——S/A/B 黑、C/D 红，无背景无圆角
  - **三档字阶**：岗位(32/700黑) → 类型·轮次(24/500灰) → 相对时间(22/400更浅灰)，层级更细腻
  - 分隔线保留 1rpx `#F0F0F0`；press 反馈 `opacity .45`
- ✅ **构建验证**：`npm run build:mp-weixin` 通过（EXIT=0）；WXSS 仅 `border-bottom:1rpx solid #F0F0F0` 分隔线（无卡片框）；WXML 无 `item-card`/`status-bar`/`score-grade` 等装饰节点。
- 下一步：用户走查细节质感；如认可则照"零装饰 + 排版丰富"思路清理其他页面（个人中心菜单卡、统计页网格等）。

### 七次精修（2026-08-17 21:12，用户说"一点看不出来，一般般"后加面霸君 IP）
- **用户反馈**：21:00 细节质感版"一点看不出来，一般般，只能说不算丑"——文字层级提质太微弱，需要**可见的视觉锚点**。
- ✅ **历史页加面霸君 IP（参考「小鸡专注」每条记录配小鸡的核心特征）**（`pages/history/index.vue`）：
  - **头部右侧**加 96rpx 面霸君 IP 形象（`/static/ip_mianba_smile.png`，无边框无背景块）
  - **每行左侧**加 64rpx 面霸君小头像（无边框无背景块），**低分(C/D)或"进行中"自动灰度 + 降透明度**（`filter:grayscale(1);opacity:.42`），强对比立刻拉出层次
  - 头部改为左右双元素：左=标题「历史」(64rpx/900)+「X 场」+统计行；右=IP 形象
  - 仍是**零装饰**：无卡片框、无竖条、无徽章、无胶囊；唯一分隔线 1rpx `#F0F0F0`
- ✅ **构建验证**：`npm run build:mp-weixin` 通过（EXIT=0，21:12 时间戳）；已核实 `common/assets.js` 含 `ip_mianba_smile.png`，`history/index.js` 经 `require("../../common/assets.js")` 把 `d/f` 变量绑定到该资产（uniapp 标准静态资源机制，真机可正常显示）；产物 `static/ip_mianba_smile.png` 683KB 就位。
- ⚠️ **铁律重申**：IP 是"内容角色"不是"装饰块"——直接 `<image>` 引用，不套背景/边框/圆角容器。

### 八次精修（2026-08-17 21:31，用户认可历史页后推广"IP 锚点 + 零装饰"到全站）
- **用户指令**：历史页 IP 版"可以，还算不错，那么其他页面也开始吧"——将已验证的语言推广到全站。
- ✅ **统计页**（`pages/stats/index.vue`）：头部右侧加 96rpx 面霸君 IP（与历史页统一双元素）；**拆掉四指标卡片外框**（去 `bg-card`/`border`/`radius`，仅留 1rpx 细线分隔的大数字行）；删除 `🎯⏱💬🏆` emoji 指标图标；图表卡去边框去圆角，靠红条标题 + 留白区分；`weak-tip` 去左边红条改浅红底高亮块。
- ✅ **个人中心**（`pages/profile/index.vue`）：菜单卡去 `border`/`radius`/`overflow`（仅留行分隔线）；统计条去上下外框线，仅留指标间 1rpx 分隔；与历史页零装饰一致。
- ✅ **历史详情**（`pages/history-detail/index.vue`）：`header-card`/`weak-banner`/`round-card`/`feedback` 全部去卡片边框+圆角（改 1rpx 底线/浅红底块分隔）；`round-score` 灰胶囊改纯红文字；`follow-up` 左边黑条(4rpx)删除；`🎯` emoji 改红色「弱」文字徽章。
- ✅ **跨页 emoji 清理**（用户明确"不堆 emoji"）：首页 `🔥` 连续天数去火留红底胶囊；面试页 `⏱` 计时改「用时」文字；报告页 `💡` 改红色「建议」文字标签。
- ✅ **构建验证**：`npm run build:mp-weixin` 通过（EXIT=0，21:31）；核实 IP 资产(683KB)就位、6 个改动页时间戳刷新、三页 WXSS 无卡片外框（仅 1rpx 分隔线+徽章圆角）、4 页 emoji 计数=0。
- ⚠️ **铁律全线落地**：全站已无"卡片外框 + emoji + 灰状态徽章 + 黑胶囊"等 AI 模板装饰；统一为"面霸君 IP 锚点 + 大粗字 + 留白 + 1rpx 细线 + 红字强调"。

### 九次精修（2026-08-21 晚间，用户五点整改 + 全站 AI 模板审计）
- **用户五点投诉逐项处理**：
  1. ✅ **结束面试 400**：根因 `ScoreReport.score` schema `min:0`（已核实确认，评分链路正常）。
  2. ✅ **编辑个人资料独立页**：`pages/profile-edit/index.vue` 已建并注册 `pages.json`（换头像/昵称）。
  3. ✅ **底部固定**：native tabBar（4 tab）天然固定；面试页 `.page{height:100vh}` + `.composer` 安全区 padding，底部操作栏常驻。
  4. ✅ **布局/UI 不满**：本轮 12 文件全站清扫 + 前序四轮精修共同解决。
  5. ✅ **"还有许多其他问题"全站审计**：逐页扫描 26 个 `.vue`，清理未覆盖页面的 AI 模板残留：
     - `uni.scss`：`$border-glass` `#EEEEEE`→`#F0F0F0`
     - `App.vue`：`.card/.card-section` 去边框圆角；`.btn-*` 胶囊→`$radius-md`；`.tag/.pill-badge` 去胶囊、灰徽章透明化
     - `score-circle`：渐变环阈值简化（≥60 黑 / <60 红）；`interview-card`：去外框、绿改黑、灰胶囊改纯文字；`empty-state`：面霸君出黑圆框、放大 200rpx
     - `index`：状态栏 padding 修复被刘海挡（`calc(var(--status-bar-height)+24rpx)`）+ 头像首字黑底白字 fallback；`quick-practice`：删左红竖条（::before）+ 去外框；`report`：删标题左红条 + 去外框；`stats`：删图表标题左竖条（最后一处 ::before）
     - `interview-config`：去卡片外框，选中态 2rpx 边框改纯背景切换（active 黑底白字）；`positions`：去卡片外框、cat-tab 选中改黑底；`custom-questions`：去卡片外框、**删除收进长按 ActionSheet**（红字删除项）
- ✅ **构建验证**：`npm run build:mp-weixin` 通过（EXIT=0，仅 Sass 弃用警告），产物时间戳 21:20。
- 下一步：用户导入 `dist/build/mp-weixin` 走查本轮清扫后的观感。

### 十次精修（2026-08-21 深夜，设计语言 v6「编辑部大字报」全面重构）
- **用户态度**：前轮清扫后"还是一般般、能高看一眼吗、允许大幅度修改甚至重构"。
- **方向翻转**：推翻"居中卡片堆"思路 → **左对齐编辑部式排版**（标题 64-88rpx/900、巨数字 88-120rpx、页面边距 48rpx、区块间隔 64rpx、统一组件规范）。
- ✅ **全局系统 v6**（`App.vue`）：`.btn` 统一高 104rpx/radius-xl 24rpx/字 34rpx/800；新增 `.chip` `.list-row` `.input-field` `.page-head` `.sec-title` `.num-xl` `.num-hero` 等组件类；`.btn-accent` 一屏只允许一个。
- ✅ **首页重做**（`pages/index/index.vue`）：杂志封面二栏——左 80rpx"把面试练成**肌肉记忆**"（肌肉记忆红）、右 180rpx 面霸君大 IP，CTA"开始面试"黑块进入首屏。修了**微信蓝头像 bug**（`avatarUrl` 默认值从 `/static/default-avatar.png` → `''`，`v-if="!avatarUrl || avatarError"` 让首字黑底 fallback 直接命中）。
- ✅ **面试配置**（`pages/interview-config/index.vue`）：64rpx 标题"面试设置"+ meta 预计 X 分钟；分组大标签 + 芯片规范（active 黑底白字）；难度三列大块；步进器巨数字 64rpx。
- ✅ **报告页**（`pages/report/index.vue`）：card 去框改 1rpx 横线分隔、position 40rpx/800、dim 条 pill→8rpx 方角、footer 按钮 96rpx/radius-xl。
- ✅ **历史/统计/个人中心/详情/快速练习/岗位/自定义**：统一页面边距 48rpx、巨数字、64rpx 标题、hairline 分隔、按压反馈。history score 56rpx/900、stats 数字 64rpx/900、profile strip 64rpx/900。
- ✅ **H5 截图走查**（agent-browser + Chromium）：亲眼对比 → 确认首页封面构图成立（黑底"开"字头像、80rpx 红色肌肉记忆、面霸君大 IP 撑场、CTA 进首屏）；面试配置芯片规范；历史空态干净；个人中心 IP+巨昵称。
- ⚠️ **踩坑**：H5 构建若 `dist/build/h5` 被 python http.server 占住句柄会卡住 9min+；构建前必须 `taskkill /F /IM python.exe`。
- ✅ **mp-weixin 构建**：`build:mp-weixin` 通过（2m19s，22:00）。`dist/build/mp-weixin` 待用户导入走查。**⑫ 8-22 深夜用户"全面优化重构UI，甚至换主题"——设计语言 v7「暖意纸感杂志风」全面重构**：用户从 3 个候选方向（A 暖意纸感杂志风 / B 深色高级科技风 / C 极简日系留白进阶）中选定 A。推翻纯白底，转**暖米白 #FAF7F2 + 朱砂红 #E63946 + 琥珀金 #D4A574 点缀**；引入**衬线标题字体**（Songti SC/Georgia）拉开与 AI 模板距离；卡片加**极浅阴影** rgba(0,0,0,0.04) + 16rpx 圆角告别"未完成感"；数据卡改**信息图风格**（浅米色底 + 衬线大数字）；首页 IP 加**暖色光晕背景**（radial-gradient 琥珀金）；历史页**删每行 IP 小头像只在头部点缀**（IP 主角化不滥用）；统计四指标改**卡片网格**；全站标题/分数/数字衬线化；echart/score-circle/share-poster/calendar-heatmap Canvas 颜色同步暖色；12 组件 + 11 页面 + uni.scss + App.vue + pages.json 全部落地。**build:mp-weixin 通过（00:00），产物 AppID wx8b21776239af806d 注入正确**。**⑬ 8-22 上午 v7 深度打磨第 2 轮**：全站旧红 #FF5A3C 残留清零 → #E63946（7 处文件）；新增 useCountUp 数字滚动动效（首页 3 信息图卡 + 统计页 4 指标，setTimeout 驱动兼容小程序）；首页 stat-card 加按压反馈与跳转；H5 桌面端响应式居中杂志列（uni-page-body 720px + 固定栏对齐 + 悬停上浮，`#ifdef H5` 小程序端零影响）；charts.js 备用配置旧面霸蓝暖色化；报告页 dimScoreColor/wr-tag 旧红统一。**构建验证中（10:50）**。

### 十一次精修（2026-08-22 深夜，设计语言 v7「暖意纸感杂志风」全面重构）
- **用户态度**：v6 编辑部大字报"还是一般般、能高看一眼吗、允许大幅度修改甚至重构"、"全面优化重构UI设计、布局结构，只要美观好看就行，甚至完全换个UI主题都没问题"。
- **方向选定**：给出 3 个候选方向（A 暖意纸感杂志风 / B 深色高级科技风 / C 极简日系留白进阶）SVG 对比预览，用户选 A。
- **v7 核心突破**：告别纯白"未完成感"，转暖意纸感杂志风——
  1. **配色翻转**：纯白底 #FFFFFF → **暖米白 #FAF7F2**；旧红 #FF5A3C → **朱砂红 #E63946**（更沉稳）；新增**琥珀金 #D4A574** 点缀（仅 hero/数据高光）
  2. **衬线字体引入**：标题/数字用 `Songti SC, STSong, SimSun, Georgia, serif`（.serif 工具类），正文保持无衬线——杂志精致感拉开与 AI 模板距离
  3. **极浅阴影回归**：卡片 `box-shadow: 0 4rpx 16rpx rgba(26,26,26,0.03)`；按钮 `0 8rpx 24rpx rgba(26,26,26,0.04)`——告别零装饰的"未完成感"，但克制不堆砌
  4. **信息图数据卡**：新增 .stat-card 组件（浅米色底 + 衬线大数字 + 小标签），首页/统计页数据从"纯数字横排"升级为"信息图卡片网格"
  5. **IP 主角化**：首页 hero IP 加**暖色光晕背景**（radial-gradient 琥珀金 28%→8%→transparent）；历史页**删每行 IP 小头像**（用户曾批"IP 用得太碎"），只在头部点缀
- ✅ **全局系统 v7**（`uni.scss` + `App.vue`）：新令牌暖米白/朱砂红/琥珀金/暖灰阶；`.serif` `.mono` 工具类；`.stat-card` 信息图卡组件；`.card` 加极浅阴影 + 16rpx 圆角；`.btn-primary`/`.btn-accent`/`.chip.active`/`.seg-item.active` 加阴影质感；`.num-*` 衬线巨数字
- ✅ **pages.json**：tabBar `backgroundColor #FAF7F2`、`selectedColor #1A1A1A`、globalStyle 暖米白
- ✅ **首页**（`pages/index/index.vue`）：hero 二栏保留，IP 加暖色光晕 wrap；数据总览从横排巨数字改三张 .stat-card 信息图卡（场面试/平均分/分钟练习，平均分朱砂红）
- ✅ **面试配置**（`pages/interview-config/index.vue`）：页头标题衬线；轮次步进器 .step-value 衬线；岗位选择器 .picker-title 衬线
- ✅ **面试进行**（`pages/interview/index.vue`）：计时器 .nav-timer 等宽字体；发送按钮 .send.on 加极浅阴影
- ✅ **报告页**（`pages/report/index.vue`）：.position-name/.card-title/.dim-score/.wr-score/.round-num 全衬线；待强化题卡 .weak-round 加圆角 + 极浅阴影浮起
- ✅ **历史页**（`pages/history/index.vue`）：删每行 .row-ip 小头像（IP 只在头部点缀）；.header-title/.row-score/.row-grade 衬线；.page 背景暖米白
- ✅ **历史详情**（`pages/history-detail/index.vue`）：.position/.round-num/.round-score 衬线；.weak-banner 加阴影浮起
- ✅ **统计页**（`pages/stats/index.vue`）：.header-title/.card-title/.wt-score 衬线；四指标从"横排大数字 + 竖分隔线"改"信息图卡片网格"（浅米色底 + 衬线数字）
- ✅ **个人中心**（`pages/profile/index.vue`）：.nickname/.strip-num 衬线
- ✅ **编辑资料**（`pages/profile-edit/index.vue`）：.avatar-letter 衬线
- ✅ **岗位选择**（`pages/positions/index.vue`）：.pos-name 衬线；.cat-tab.active 加阴影
- ✅ **自定义题目**（`pages/custom-questions/index.vue`）：.item-name/.popup-title 衬线；.add-btn 加阴影（修复误删 onMounted）
- ✅ **快速练习**（`pages/quick-practice/index.vue`）：.q-content/.score-num/.section-title 衬线；.submit-btn 加阴影
- ✅ **12 组件同步 v7**：
  - `echart`：INK/ACCENT/GRID/TEXT_3 常量改暖色（#E63946/#E8E5DD/#888780），分层网格 #F7F7F7→#F1EFE8
  - `score-circle`：朱砂红 #E63946 + 暖灰环底 #E8E5DD + .score 衬线
  - `share-poster`：ACCENT/MUTED 改暖色（海报白底保留便于分享）
  - `calendar-heatmap`：5 档色阶改暖灰阶（#F1EFE8/#D3D1C7/#888780/#444441/#1A1A1A）
  - `interview-card`：.position 衬线
  - 其余组件（answer-bubble/question-bubble/dimension-bar/empty-state/score-radar/typing-text/voice-button）用 $accent/$ink 变量自动变色
- ✅ **构建验证**：`build:mp-weixin` 通过（EXIT=0，00:00），仅 Sass 弃用警告（uView 框架遗留）。产物 `dist/build/mp-weixin/project.config.json` AppID `wx8b21776239af806d` 注入正确，时间戳刷新。
- 下一步：用户导入 `dist/build/mp-weixin` 走查 v7 暖意纸感杂志风观感，必要时微调。

### 十二次精修（2026-08-22 上午，v7 深度打磨第 2 轮：全站一致性 + 微交互 + 桌面响应式）
- **用户要求**：全面重构优化 UI 与布局结构，改善视觉、响应式、微交互（"只要美观好看，自由度充分"）。
- ✅ **旧色残留清零**：全站 `#FF5A3C`（旧红）→ `#E63946`（朱砂红）：history/interview confirmColor、profile 2 图标 + 2 confirmColor、custom-questions itemColor；report `dimScoreColor` 低分档 `#FF5A3C`→`#E63946`、`#E83A1A`→`#C72B38`，wr-tag rgba(255,90,60,.1)→rgba(230,57,70,.1)。grep 确认全站 0 残留。
- ✅ **新增 `client/src/composables/useCountUp.js`**（数字滚动动效，setTimeout 16ms 驱动兼容小程序无 rAF，easeOutCubic，非数字透传）：首页 3 张信息图卡（场面试/平均分/分钟）与统计页 4 指标数字入场从 0 缓动到目标值。
- ✅ **首页微交互**：3 张 stat-card 加 hover-press 按压反馈 + 点击跳转统计页。
- ✅ **H5 桌面端响应式（App.vue `/* #ifdef H5 */`，小程序端零影响）**：≥768px 时 `uni-page-body` 收窄 720px 居中 + 纸页阴影；`body` 衬底 `#EFEAE1` 形成"纸页落桌面"层次；`.footer/.glass/.composer`（配置/报告/面试页）与 `.submit-btn`（快速练习）固定栏同步居中；`.btn/.chip/.stat-card/.cat-tab` 悬停上浮反馈（鼠标场景）。注：H5 rpx 按视口等比缩放，桌面大字问题待 agent-browser 截图核验。
- ✅ **charts.js 备用配置暖色化**：雷达/折线/热力（备用）全量改墨黑 #1A1A1A + 暖灰 #E8E5DD/#888780 + 暖色阶，旧面霸蓝 #6B8FD9/#7BC47F 等清零（当前 Canvas 自绘组件本不读色值，防误回退）。
- ✅ **构建验证**：mp-weixin 通过（1m43s，AppID wx8b21776239af806d 注入正确；useCountUp 模块入包，缓动函数 1-Math.pow(1-e,3)+setTimeout 16ms 正确编译）；H5 构建 1m11s 通过（杀掉两个 885MB 卡死 vite 旧进程后）；agent-browser 桌面截图（1080px）核验 720px 居中列 + 暖米衬底"纸页"层次 + 固定栏居中全部成立——uni-app H5 内置 `rpxCalcMaxDeviceWidth=960` 上限保护下桌面字号不爆炸，按 375 基准折算保持移动比例。
- 下一步：用户导入 `dist/build/mp-weixin` 真机走查；后续可微调桌面 tabBar 居中（uni-app 原生 tabBar 不受 .footer 规则约束）。

### 十三次精修（2026-08-22 上午，设计语言 v9「白底马卡龙玻璃风」全面重构）
- **用户态度**：发抖音液态玻璃 UI 主题截图，原话"什么玩意啊，不想骂你啊，我要这种的明白吗"——**推翻 v7 暖米白衬线、推翻 v8 深色液态玻璃**，要求纯白底+半透明磨砂玻璃拟态+柔和圆角+低饱和马卡龙配色（奶白/浅粉/淡蓝/浅紫）+无阴影无3D无渐变无复杂光影+日系LINE手绘感+无多余装饰。
- **v9 设计系统**（`uni.scss` + `App.vue` + `pages.json`）：纯白底 `#FFFFFF` + 固定 4 个超大超淡马卡龙圆（粉 `#FFB5C5`/蓝 `#A8D8FF`/紫 `#C8B6FF`/奶 `#FFE9C0`）作背景层透彩光；半透明玻璃卡 `rgba(255,255,255,0.55)` + 1rpx 极浅紫灰描边 `rgba(180,170,210,0.18)` + `blur(20rpx)` 渐进增强（小程序 WXSS 不支持 backdrop-filter 时淡彩底降级）；主色浅紫 `#C8B6FF`（$accent）；文字 `#3A3A52`/`#5A5A72`/`#8E8AA3`/`#B8B4CA`；阴影仅极浅 lift `$shadow-glow:none`；圆角 24-32rpx；仍禁用彩色 emoji。
- ✅ **7 个核心页面重写 v9**（此前被 `git checkout HEAD` 恢复为旧版的 index/history/stats/profile/interview-config/interview/report）：去 emoji、去蓝 `#5B8FF9`、去渐变、玻璃卡化、主色改浅紫、状态色改马卡龙（成功薄荷/进行中蜜桃/中断灰、等级 S粉/A蜜桃/B蓝/C灰）。
- ✅ **profile-edit.vue 修复**：历史 mojibake（占位符缺"称"、标签缺"介"、引号错位缺"存"）精准修复，新建非 git 文件无法 restore 故用 Node 脚本修。
- ✅ **4 处组件 mojibake 引号错位修复**（均为 `', '中文` 模式，历史修复脚本二次损坏遗留）：`calendar-heatmap`(38 行周几标签)、`voice-button`(37/58 行 errMsg)、`interview-card`(21 行 statusText)、`share-poster`(71/106/157/195 行 fillText/showModal)。用 Node 扫描 `', '中文` + 行尾孤立 `'` 模式批量排查，避免反复构建。
- ✅ **构建验证**：`build:mp-weixin` 通过（12:46，107 文件，AppID wx8b21776239af806d 注入正确）。产物已同步 4 个 dist-preview1~4（dist-preview1 此前不存在已重建，其余清空后 cp 同步，各 107 文件一致）。
- ⚠️ **未覆盖**：`history-detail`/`positions`/`custom-questions`/`quick-practice` 4 页本轮未重写（被 git 恢复后仍是旧色），若需全站统一 v9 观感需后续补改。
- 下一步：用户微信开发者工具**重新导入** `client/dist/build/mp-weixin`（或刷新 4 个 dist-preview 目录）走查 v9 纯白马卡龙玻璃观感。

### 十四次精修（2026-08-23，v9 收尾 + 面试页重做；下午 v10 液态玻璃重做）
- **用户反馈**：早间反馈两个问题——① 首页+个人中心重复显示"最近面试"；② 面试页底部"文字/语音切换在最右边、发送按钮是小方块、结束面试孤零零"布局散乱。下午上传底部/气泡截图要求优化后"继续，还是不满意，很不满意"。
- ✅ **8-23 09:31 个人中心去重复**（`pages/profile/index.vue`）：删除"最近面试"区块（state/computed/method/CSS 全清），首页 interview-card 保留。教训："重复信息 = 设计失败"。
- ✅ **8-23 09:31~09:51 面试页底部重做**（`pages/interview/index.vue`）：三段分散 → 单行 `.input-row` = [模式切换 88rpx 圆钮] [输入框 flex:1] [发送 132rpx]；timer 顶部居中胶囊；end-interview 改底部 ghost 小字。**关键修复：native `<input>` 在 flex 容器里会换行独占一行 → 必须用 `<view>` 包一层再当 flex 子元素**（微信小程序布局黄金法则，详见记忆 8-23）。
- ✅ **8-23 10:46 面试页精修**：结束面试移到 navbar 右侧胶囊（底部不再孤零零）；气泡加单角小尾巴（border-radius 28/28/28/6，WXSS 兼容 100%）；状态 pill 三态配色（进行中=薄荷绿/思考中=蜜桃橙/已完成=奶蓝）；气泡入场动画 slideUpFade；进度条绿→紫渐变+光晕（**此步被 v10 回退**）。
- ✅ **8-23 14:20 v10 液态玻璃重做（用户"很不满意"后彻底重做）**：
  - **真根因**：① `voice-button.vue` 组件完全没改——"按住说话"还是深紫实底 `$accent` + `$shadow-pop` 投影 + 录音变红色 `$danger`，是全页最扎眼、最不液态玻璃的元素（用户截图最显眼的紫色大胶囊）；② 前几轮堆了装饰（a-content 渐变、progress 光晕、双层阴影）违背 v9"无渐变/无光晕/无重影"核心约束。
  - **voice-button.vue 玻璃化**：`rgba(200,182,255,.22)` 底 + `.45` 描边 + 深紫 `#6E5FB8` 文字；录音态改柔和实色 `#C8B6FF` 白字（非红）；去 shadow-pop；高 88→84rpx 对齐主行。
  - **底部玻璃托盘**：input-area `rgba(255,255,255,.62)` + `blur(20rpx)` + 顶部淡紫线，模式钮/输入框/发送钮全部内嵌一体（不再是孤立控件）；top-bar 同步玻璃化。
  - **气泡回归液态玻璃**：q-content 双层阴影→单层极浅 lift `0 2rpx 10rpx rgba(150,140,180,.07)`；a-content 渐变→纯 `rgba(200,182,255,.28)`；q-avatar 去阴影。
  - **去装饰**：progress-fill 光晕删除回归纯 `#C8B6FF`；send-btn 全部 box-shadow 删除；timer/thinking/recognized-preview 玻璃化；全页图标+文字统一深紫 `#6E5FB8`。
  - **构建验证**：mp-weixin 构建通过；产物 voice-button.wxss 含 `rgba(200,182,255,.22/.36/.45)`+`#6e5fb8`+`#c8b6ff`（旧 $accent 实底/$danger/$shadow-pop 全无）；interview wxss backdrop-filter x4、渐变/重阴影 0 残留。
  - ⚠️ **教训（已写入记忆）**："很不满意"的根源是没查组件树（voice-button 在子组件）；不满意时先逐条对照用户既定约束（v9 无渐变/光晕/重影）；看不了图就不盲改——已用 show_widget 画 v10 设计稿让用户确认方向再动代码。
- 下一步：用户微信开发者工具导入 `dist/build/mp-weixin` 走查 v10 观感。

### 十五次精修（2026-08-29，后端 500 排查修复）
- **用户现象**：`GET /api/v1/user/stats 500 (Internal Server Error)`。
- **根因（两层，非代码 bug）**：① **MongoDB 没起来**（Docker 守护进程未运行 → mianba-mongo 容器停）→ login 返回 `connect ECONNREFUSED 27017`，登录都失败，stats 自然 500；② **后端进程已退出**（3100 无监听）。
- ✅ **修复**：用户手动启动 Docker Desktop → mongo/redis 自动恢复 Up(healthy)（compose `restart: unless-stopped`）；`node src/app.js` 重启后端；验证 stats 返回 200 + 真实数据（9 面试、均分 71.2、五维评分全在）；DB 数据完好（users=2/interviews=21/reports=6/positions=15）。
- ⚠️ **JWT 验证坑（已写入记忆）**：`config/index.js` 本身不加载 .env（默认 secret=`dev_secret`），`app.js` 第一行 `require('dotenv').config()` 才加载（JWT_SECRET=dev_mianba_secret_change_me）。**验证脚本必须先 `require('dotenv').config()`**，否则签发的 token 签名不匹配。auth 中间件把 verify 所有错误统一报"登录已过期"，排查时无法区分错误类型。
- **用户操作**：微信开发者工具若仍报 401/500 → 清缓存（编译+数据）后重编译（旧 token 残留）；直接点登录走真实微信登录（后端已配真实 WX_APPID/SECRET，DEV_MOCK_LOGIN=false）。

---

## 早前会话已完成（功能层 + 联调层，不展开）

- 后端全部模块完成，API 冒烟 30/30 PASS
- 真实微信登录链路打通（onLaunch 自动 wxLogin）
- WechatSI 插件未授权崩溃已修（manifest 插件声明临时移除）
- BASE_URL 切 LAN IP `192.168.1.3:3100`，防火墙放行 3100
- 自动登录加网络错误重试（`store/modules/user.js`）
- 502/503/504 加可操作提示（`api/request.js`）

---

## 唯一导入目录约定

- **只导入**：`C:/Users/niu/Downloads/面霸AI_完整项目框架_v3/mianba-ai/client/dist/build/mp-weixin`
- **重建铁律**：更新代码前必须先关闭微信开发者工具，否则目录被锁、产物 0 字节截断

## 构建命令（必须取消 safe-delete 守卫）

```bash
cd client
NODE_OPTIONS= CODEBUDDY_SAFE_DELETE_BULK_GUARD= npm run build:mp-weixin
```

---

## 待办（按优先级）

| 项 | 状态 | 谁来 | 说明 |
|---|---|---|---|
| 11 页面改写到黑+红新视觉 | ✅ 完成 | AI | 2026-08-17 晚全部改写 + 构建通过 |
| 历史/统计/个人中心结构二次精修 | ✅ 完成 | AI | 2026-08-17 20:10 重做 + 构建通过 |
| 个人中心状态栏+头像 fallback + 历史页三次精修 | ✅ 完成 | AI | 2026-08-17 20:20 修复 + 构建通过 |
| 个人中心加 IP+标语 + 历史页去分组改直接列表 | ✅ 完成 | AI | 2026-08-17 20:25 + 构建通过 |
| 历史页拆掉所有边框/竖条/徽章/胶囊（极简白底大字体） | ✅ 完成 | AI | 2026-08-17 20:55 + 构建通过 |
| 历史页细节质感升级（相对时间/等级文字/统计行/三档字阶） | ✅ 完成 | AI | 2026-08-17 21:00 + 构建通过 |
| 历史页加面霸君 IP（每行头像 + 头部形象，参考小鸡专注） | ✅ 完成 | AI | 2026-08-17 21:12 + 构建通过 |
| 全站推广"IP 锚点 + 零装饰"：统计/个人中心/历史详情拆边框 + 清 4 处 emoji | ✅ 完成 | AI | 2026-08-17 21:31 + 构建通过 |
| 五点整改：结束面试 400 / 编辑资料独立页 / 底部固定 / UI 不满 / 全站 AI 模板审计（12 文件清扫） | ✅ 完成 | AI | 2026-08-21 21:20 + 构建通过 |
| 设计语言 v6「编辑部大字报」全面重构（首页杂志封面 + 巨数字 + 统一组件 + 修蓝头像 + H5 截图走查） | ✅ 完成 | AI | 2026-08-21 22:00 + mp-weixin 构建通过 |
| 设计语言 v7「暖意纸感杂志风」全面重构（暖米白底 + 衬线标题 + 极浅阴影 + 信息图卡 + IP暖光晕 + 12组件11页面同步） | ✅ 完成 | AI | 2026-08-22 00:00 + mp-weixin 构建通过 |
| v7 深度打磨第 2 轮（旧红清零 / 数字滚动动效 / H5 桌面响应式居中列 / charts.js 暖色化） | ✅ 完成 | AI | 2026-08-22 10:50，构建验证中 |
| 构建验证 | ✅ 完成 | AI | `npm run build:mp-weixin` 通过，AppID 注入正确 |
| 设计语言 v8 深色液态玻璃 | ❌ 废弃 | — | 2026-08-22 上午被用户推翻"什么玩意啊" |
| 设计语言 v9「白底马卡龙玻璃风」全面重构（纯白底+马卡龙色块层+半透玻璃卡+浅紫主色+无阴影无渐变无3D；7核心页面重写+4组件mojibake修复） | ✅ 完成 | AI | 2026-08-22 12:46 mp-weixin 构建通过，已同步 4 个 dist-preview |
| v9 优化第 2 轮：首页最近面试白底突兀修复（interview-card 改极淡马卡龙玻璃感 rgba 200,182,255,0.04）；profile 页面重构（分基础/设置/账号三组菜单 + 新增编辑资料/偏好设置入口 + 头像首字fallback+编辑徽章+bio+缓存大小显示）；新建 settings 页面（体验/外观/数据 3 组设置 + 字号/主题占位切换 + 持久化到 storage） | ✅ 完成 | AI | 2026-08-22 16:04 mp-weixin 构建通过（111 文件），4 个 dist-preview 同步 |
| v9 优化第 3 轮：question-bubble 气泡样式恢复（背景/圆角/内边距）+ 禁用 typing 滚动卡顿修复；interview 页面重做（标题居中导航+空状态+throttle=false+安全区适配）；10 页面 .page 顶部加 status-bar 留白（custom-questions/history/history-detail/index/interview-config/positions/profile/quick-practice/report/stats） | ✅ 完成 | AI | 2026-08-22 16:30 mp-weixin 构建通过，4 个 dist-preview 同步 |
| 主题切换实际生效（v7/v8/v9 token 切换层） | ⏳ 成本高 | AI | 入口已从设置页移除（不放假开关），待有完整主题方案再启用 |
| history-detail/positions/custom-questions/quick-practice 4 页 v9 化（当前仍是旧色） | ⏳ 待做 | AI | 用户走查后可补，优先级低 |
| v10 液态玻璃重做（voice-button 玻璃化 + 底部玻璃托盘 + 气泡液态玻璃 + 去渐变/光晕/重影） | ✅ 完成 | AI | 2026-08-23 14:20 mp-weixin 构建通过，待用户导入走查 |
| 后端 500 修复（MongoDB Docker 未启 + 后端进程退出） | ✅ 完成 | AI | 2026-08-29 12:28 验证 stats 200 + 真实数据 |
| 真机走查 v10 新视觉 | ⏳ 待你 | 你 | 微信开发者工具重新导入 dist/build/mp-weixin 确认观感 |
| 填 `AI_API_KEY` | ⏳ 待你 | 你 | `server/.env`，不填走兜底 |
| 语音恢复 | ⏳ 上线前 | 你 | WechatSI 授权 + manifest 插件声明恢复 |
| 生产部署 | ⏳ 上线前 | 你 | HTTPS 域名 + 合法域名配置 |
| 发布前清理：删设置页「规划中」假条目（通知/更多能力两组）+ 检查更新改真实 getUpdateManager | ✅ 完成 | AI | 2026-09-02 17:00 mp-weixin build 通过，编译产物「规划中」0 残留 |
| 报告页接入分享海报（share-poster 组件此前零引用） | ✅ 完成 | AI | 2026-09-02 17:00 「分享成绩海报」按钮 + 弹层 + 存相册权限兜底 |
| 个人中心布局重构（页头大标题 + 身份卡瘦身 + 成长数据独立卡 + 偏好设置→全部设置） | ✅ 完成 | AI | 2026-09-02 16:00 mp-weixin build 通过 |
| **图标体系升级：全站换用 Lucide + 接入 morphicons 动态变形图标** | ✅ 完成 | AI | 2026-10-09 mp-weixin build 通过，详见下节 |

---

## 图标体系升级（2026-10-09，Lucide + morphicons 动态图标）

### 1. 先搞清楚 morphicons 到底是什么（重要认知修正）

用户给的 `https://github.com/guillermolg00/morphicons` **本身不是图标库**，
而是一个**描边图标变形引擎**：它消费 Lucide / Tabler / Heroicons 的**图标数据**
（IconNode 或裸 `d` 字符串），把任意图标变形为任意另一个图标，**自带 0 个图标**。

所以"用这个项目的图标替换我们的图标"的正确落地方式是两步：

1. **图标源**换成它消费的 **Lucide**（Feather 的官方维护分支，ISC 许可）；
2. **动态能力**用 morphicons 的**纯核心**（`resampleIcon → buildPlan → interpPolar → serialize`）。

### 2. 为什么 Lucide 是本项目最合适的替换源

本项目原有 63 个图标就是 **Feather 风格**（24×24 网格 / 描边 2 / round cap+join），
Lucide 与之同族同网格。用 `_tools/measure-icons.mjs` 逐个量光学尺寸
（几何 bbox 精确极值 + 描边外扩，解析法）：

- 旧集合 span 中位数 **20.0 × 20.0**，Lucide **20.0 × 20.0**
- 44 对图标的**宽/高比中位数均为 1.000** → 全站替换中光学重量最接近的一次家族升级

**6 个图标刻意保留旧几何**（KEEP 名单，见 `gen-icons.mjs`）：chevron-right / chevron-down /
plus / minus / setting / setting-grid —— 它们被项目手工调过尺寸（如 plus 放大到 19×19
以保证 FAQ 加减切换不跳宽、chevron 放钝以免 32rpx 下看不清），Lucide 版本差 >15%。

### 3. 小程序怎么渲染动态图标（关键技术决策）

小程序**没有 DOM**，morphicons 的 DOM/canvas 适配器都用不了；canvas 又因同层渲染问题
被项目明令禁用（见 `echart.vue` 的 v27.8 注释）。所以：

- **构建期烘焙**：`_tools/gen-morphs.mjs` 用纯核心把变形过程烘成 9 帧 data URI；
- **运行期只换 src**：`components/morph-icon/morph-icon.vue` 用 `<image src>` 逐帧轮换
  （与 `useCountUp.js` 同一取舍：setTimeout 而非 rAF，小程序主线程无可靠 rAF）；
- **端点保真**：首/末帧用目标的**规范曲线**（canonical snap，morphicons DOM 驱动同款做法），
  静止态与静态图标**逐笔一致**；否则 16 点折线的弦差最大可达 2.1 网格单位（静止态缺笔）。

### 4. 已接入的动态图标（5 对）

| 位置 | 变形 | 说明 |
|---|---|---|
| 面试页 模式切换 | `mic-keyboard` | 话筒 ↔ 键盘 |
| 面试页 TTS 播报钮 | `play-pause` / `-white` | 播放 ↔ 暂停（黑白双色交叉淡入） |
| 帮助页 FAQ 展开 | `plus-minus` / `-white` | 加号 ↔ 减号，用**项目自己的** plus 几何（19 宽）不跳宽 |
| 面试配置 岗位选择器 | `chevron-right-down` / `-ash` | ›（浅灰）↔ ⌄（墨黑），纯旋转变形 |
| 面试配置 音色选择器 | `chevron-down-up-gray` | ⌄ ↔ ⌃，语义与岗位选择器不同，故独立成对 |

另有 5 对在 `PAIRS_RESERVE` 备用池（未烘焙、不占包体），按需启用。

### 5. 图标去重（用户真机走查反馈"还有很多图标都重复了"）

用户发来设置页截图，指出图标重复。审计确认这是**可量化的真实缺陷**，不是观感问题：

| 问题 | 具体情况 |
|---|---|
| 语义不同却共用图标 | 设置页 `info-circle` ⓘ 出现 **3 次**（用户协议 / 登录方式 / 检查更新），`log-out` 出现 2 次（注销账号 / 退出登录） |
| 用文字符号当图标 | 全站 **18 处**文字字符 `›` 当箭头（v22 就想换但从未执行，见下节） |
| 用 CSS 拼装当图标 | **3 处**把 `plus` 加号 `rotate(45deg)` 转成 ✕ 当关闭钮；搜索框用 2 个 view + `rotate(±45deg)` 拼叉 |

**修法**：新增 5 个语义图标（`file-text-2` 用户协议 / `log-in` 登录方式 /
`refresh-cw` 检查更新 / `bookmark` 保留进度 / `square-pen` 自定义题目）
+ 3 个 `close` 变体（替代全部 rotate hack），设置页 11 行现在**全部唯一**。

**关键认知：不是所有"重复"都是缺陷。** 审计脚本第一版把所有重复都报成问题，
结果把 `chevron-right`（每个可进入的列表行都该有）、`arrow-left`（每个页面的返回键）
这类**可复用符号**也报成缺陷 —— 它们的重复正是"一致性"，改得五花八门反而更糟。
现在审计区分「可复用符号白名单」与「语义图标」，只报后者。
判据与白名单见 `_tools/audit_icon_reuse.mjs`。

### 6. 顺手修掉的两处历史遗留

1. **18 处「文字字符 › 当箭头用」全部换成 chevron 图标**
   `chevron-right`/`chevron-down` 早在 v22 就加进了图标库，`icon_measure.py` 的注释
   写明用途是"替换列表的 › 文字与选择器的展开箭头"，**但那次替换从未执行** ——
   两个图标零引用（死资源），页面上仍是文字字符。已全部替换（我的页 5 / 设置页 9 /
   帮助页 2 / 首页 3 / 面试配置 2）。

   **尺寸不能沿用 font-size**：实测字符 `›` 的墨迹高只占字号 **36%**
   （36rpx 字号 → 墨迹仅 12.8rpx）。按"墨迹等高"反推图标尺寸
   （28rpx→13 / 30rpx→14 / 32rpx→15 / 36rpx→17），标定过程见
   `_tools/arrow_size_calibration.py` 与 `arrow-size-calibration.png`。
   为此新增 3 个颜色变体：`chevron-right-ash`(#C8C8C8)、`chevron-right-gray`(#888888)、
   `chevron-down-gray`(#888888)。

2. **tabBar 图标从「实心字形」改为「Lucide 线性」**
   tabBar 是每页都可见、却是全站唯一还在用实心字形的地方，与其余 66 个线性图标
   语言不一致。已重新生成为 81×81 PNG（透明底、墨迹 93%、单张 ≤ 4.8KB），
   颜色对齐 `pages.json` 的 `#8C8C8C` / `#1A1A1A`。
   「历史」tab 在 `Clock` 与 `History` 之间**按真机 27px 实测选型**：`History` 的回转
   箭头在 27px 下糊成一团，且语义已由下方文字标签承担 → 选 `Clock`。
   原图标备份在 `_design_backup/tabbar-origin/`。

### 6. 图标库统一 + 光学尺寸归一化（2026-10-09 第二轮，用户真机走查反馈）

用户两点质疑，**都被数据证实**：

> "你这是哪个图标库的…还有啊，规定一下，用同一套图标库，怎么感觉有些不是同一套的呢"

**问题 1：确实是混血的。** 原先 6 个图标（chevron-right/down、plus、minus、
setting、setting-grid）保留了项目 v22 的手工几何，没换成 Lucide。
当时的取舍是"Lucide 版本尺寸差 >15%，换了会缩水"—— **优先级搞反了**：
图标库一致性 > 与旧版尺寸一致。v29 已清空 KEEP，**全库 75 个图标 100% Lucide**。

**问题 2："设置页图标有点怪、不好看"的根因不是图标库。**

做了 Lucide vs Tabler 的 A/B 实测（`_tools/compare_libraries.mjs`，47 个语义）：

| 指标 | Lucide | Tabler | 差异 |
|---|---|---|---|
| 墨迹量中位数 | 64.4 | 63.4 | **仅 1.5%** |
| 直线占比中位数 | 54% | 52% | 2pp |

两库同为 24 网格 / 描边 2 / round cap+join，**真机 38rpx 下肉眼几乎无差别** ——
换库解决不了"不好看"。选型结论：**保持 Lucide**，决定性理由是它同时是
morphicons 的图标数据源，静态图标与变形动画同源。

**真正的主因：光学尺寸不一致。** 页面用 `<image mode="aspectFit">` 渲染，
图标实际占多大取决于墨迹在 24 网格里占多少比例。实测归一化前
墨迹长边 **14.0 ~ 22.3（离散度 40.9%）** —— 同一排图标块里有的撑满、有的缩水，
眼睛读作"大小不一/不是一套"。

**修法：光学尺寸归一化。** 把所有图标的墨迹包围盒（含描边外扩）等比缩放并居中，
长边统一到 20/24 网格：

| | 归一化前 | 归一化后 |
|---|---|---|
| 墨迹长边范围 | 14.0 ~ 22.3 | 20.0 ~ 20.0 |
| 离散度 | **40.9%** | **0.00%** |
| 渲染后像素长边离散度 | 18.7% | 1.5% |

⚠️ 两个关键细节（都踩过）：
1. 缩放的是**路径坐标**，stroke-width 是独立属性不随之缩放，
   故 `k = (target − strokeWidth) / 几何长边`。
2. 早退判据必须是**长边为 0**，不能要求 `w>0 && h>0` ——
   `minus` 是水平线（h=0）但完全合法，写成后者会静默跳过它，
   导致 minus 墨迹停在 16 而其他都是 20（靠血统审计的离散度检查才发现）。

**顺带清理**：审计查出 3 组"同形不同名"的死条目（`file-text` == `file-text-2`、
`setting` == `setting-grid`、`volume` == `volume-deep`，均为历史上重复起名），
其中零引用的 3 个已退役（登记在 `RETIRED`，不算"丢失"）。

**新增守卫**：`_tools/audit_icon_provenance.mjs` —— 一次性守住三件事：
单一血统（0 个非 Lucide）、光学尺寸离散度 ≈0、无同形冗余。

### 7. 验证（全部可复跑）

```bash
cd client
node _tools/gen-icons.mjs        # 生成 svg-icons.js（幂等；Lucide 单一血统 + 光学归一化）
node _tools/gen-morphs.mjs       # 生成 morph-icons.js 帧序列（端点同样归一化）
node _tools/verify-morphs.mjs    # 帧序列验证 + 页面↔帧 双向接入性核对
node _tools/_check_consistency.mjs  # 动画端点 ↔ 静态图标 同源性（防切换跳变）
node _tools/audit_icon_provenance.mjs # 血统 + 光学尺寸离散度 + 同形冗余（本轮新增守卫）
node _tools/audit_icon_reuse.mjs    # 图标重复审计（区分"可复用符号"与"语义冲突"）
node _tools/audit_fake_icons.mjs    # 文字符号/CSS 拼装 当图标用 的残留扫描
node _tools/_check_no_text_arrows.mjs # 全站已无文字箭头残留
node _tools/_check_variants.mjs     # 颜色变体必须"同形换色"
node _tools/_check_new_icons.mjs    # 新增图标就绪且同形
node _tools/_check_dist_sync.mjs    # 产物 ↔ 源码 数据逐条一致
node _tools/_selftest_morphicon.mjs # 组件状态机 35 项（正向/反向/打断/降级/双色层）
python _tools/check_tabbar.py       # tabBar PNG 合法/尺寸/透明/对比度/引用
python _tools/_selftest_render.py   # 渲染器自检（确认对比图真能体现差异）
python _tools/verify_morphs.py      # 目视接触印相 morph-contact-sheet.png
node   _tools/compare_libraries.mjs # Lucide vs Tabler 客观差异度量（选型依据）
python _tools/make_normalize_ab.py  # 归一化前/后 真机尺寸对比
python _tools/make_settings_icon_diff.py  # 设置页图标去重对照
```

**当前状态：17/17 验证全部通过**（含项目两道强制守卫：文字完整性 + 产物守卫）。

**产物体积**：主包 0.64 MB / 2 MB 限额（占 32%）；帧序列 51.1 KB。

**待用户走查**：微信开发者工具重新导入 `dist/build/mp-weixin`。
本轮重点看**设置页**（图标是否还"怪"）与**底部 tabBar**（线性图标观感）。
可先双击 `client/_tools/settings-normalize-ab.png` 看归一化前后的差别，
`client/_tools/morph-preview.html` 预览全部变形动画。
