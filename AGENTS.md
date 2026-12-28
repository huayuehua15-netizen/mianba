# 面霸AI - 项目开发指引

> 本文件是 AI 辅助开发（Cursor / Trae / Copilot）的核心上下文。所有 AI 开发操作必须遵循本文件的规范和架构约束。

## 项目概述

「我的面试小屋」（项目代号「面霸AI」）是一款基于大语言模型的**实时对话式 AI 面试模拟微信小程序**。用户选择目标岗位后，AI 扮演面试官进行多轮实时对话，支持语音/文字双模式回答，面试结束后生成五维评分报告。

- 参赛：2026微信小程序开发大赛（主题：与AI共生）
- AppID：`wx0b57055a6aa65621`（个人主体）
- 前端：uniapp + Vue3（编译到微信小程序）
- 后端：Node.js + Express + MongoDB + Redis
- AI：**单一通道** DeepSeek 官方 `deepseek-flash`（= DeepSeek-V4.1-Flash），base `https://api.deepseek.com`。旧「微信 chatapi 网关主 + DeepSeek 备」双通道已于 2026-11-09 移除，原因见 L120 注
- 语音：ASR = 阿里云百炼 `qwen3-asr-flash`；TTS = 阿里云百炼 `cosyvoice-v3-flash`（**不使用**微信同声传译插件）
- ⚠️ 上线状态：2026-10-13 代码审核被驳回（类目资质：深度合成仅非个人主体开放），正式发布受阻；**小程序体验版不受此限制，可用于演示**。开发过程记录（HANDOFF）与内部文档已于 2026-12-27 移出开源仓库，见下文「仓库边界」

## 技术栈

### 前端 (client/)
- 框架：uniapp 3.0 + Vue 3.4 + Vite 5
- UI：**无第三方 UI 组件库**（`uview-plus` 仅被 `uni.scss` 引入主题变量，全站 0 个 `<u-*>` 标签）；图标为 base64 内联 SVG（Lucide 几何）+ `morph-icon` 变形动画
- 状态管理：Pinia（3 个 store：user / interview / medal）
- 图表：**手写 SVG 自绘**（`components/echart/echart.vue`，SVG data-URL 经 `<image>` 渲染 + WXML 文字定位），**不用 ECharts / renderjs / canvas 2d**
- 语音输入：原生 `uni.getRecorderManager()` 录音 → base64 上传服务端 ASR（条件编译 `#ifdef MP-WEIXIN`）
- 请求：uni.request 封装（`api/request.js`），AI 相关接口走 SSE 流式（`enableChunked` + `onChunkReceived`）

### 设计系统 v35「纸本朱砂 · 压印版」（改 UI 前必读）
- **唯一事实源**：`client/src/uni.scss`（令牌 + mixin + 六条铁律）；as-built 摘要：`docs/技术设计文档.md` §8.4
- **等级色是产品核心语义**：S金/A朱/B青/C赭/D灰。SCSS 令牌与 JS 侧 `utils/grades.js` **必须同步改**，
  并把新色登记进 `_preview/audit-design.mjs` 的 ALLOWED；改完跑 `node _preview/audit-design.mjs`
  （旧色/越权胶囊/未知 hex 三类须全零）
- **等级色只走语义位**：印章/徽章/分数读数/进度填充/雷达多边形；深色卡片内部一律用 `$grade-*-lit`
  提亮版（一级色压黑卡仅 ~3:1）
- **每页一个签名构图**（首页马赛克 / 统计 bento / 我的工牌卡 / 历史档案编号 / 快速练习批注卷等），
  改布局前先看该页头注释里声明的构图意图，不要把别的页的模式搬过去
- 产物守卫已钉 v35 基线（`_tools/check_ui_polish_dist.mjs` 等）：改样式前读对应断言，避免假红灯

### 后端 (server/)
- 运行时：Node.js 20+（Dockerfile 用 `node:20-alpine`）
- Web框架：Express.js
- ORM：Mongoose（MongoDB）
- 缓存：ioredis（会话状态 + 分布式锁）
- 认证：JWT (jsonwebtoken)
- AI调用：openai 兼容 SDK（**单通道** DeepSeek 官方）；TTS/ASR 用 axios 直连阿里云百炼
- 日志：pino
- 进程管理：**无 PM2 配置**；容器 `CMD ["npm", "start"]`，开发用 nodemon

## 目录结构

```
mianba-ai/
├── AGENTS.md                 # 本文件，AI开发总指引
├── README.md                 # 项目说明
├── client/                   # uniapp 前端
│   ├── index.html            # Vite入口HTML
│   ├── vite.config.js        # Vite配置
│   ├── package.json
│   └── src/
│       ├── App.vue           # 应用根组件
│       ├── main.js           # 应用入口
│       ├── manifest.json     # uniapp应用配置
│       ├── pages.json        # 页面路由配置
│       ├── uni.scss          # 全局SCSS变量
│       ├── pages/            # 18个页面（全在主包，无分包；第 18 页为 llm-settings 模型接入）
│       ├── components/       # 14个自定义组件（依赖目录名=组件名，无 easycom 配置）
│       ├── composables/      # 组合式函数（useCountUp）
│       ├── _deprecated/      # 停用组件，不参与打包
│       ├── api/              # API请求封装
│       ├── store/            # Pinia状态管理（modules/ 下 3 个）
│       ├── utils/            # 工具函数
│       └── static/           # 静态资源
├── server/                   # Node.js 后端
│   └── src/
│       ├── app.js            # 应用入口
│       ├── config/           # 配置
│       ├── models/           # Mongoose数据模型（7 个）
│       ├── controllers/      # 控制器（7 个）
│       ├── services/         # 业务逻辑（含 aiService / interviewService / scoreService / ttsService / asrService）
│       ├── routes/           # 路由（27 个接口，挂载在 /api/v1；含 /llm/test）
│       ├── middleware/       # 中间件（auth / errorHandler）
│       ├── prompts/          # Prompt模板（6 个）
│       ├── utils/            # 工具函数
│       └── data/seed/        # 种子数据（78 个岗位 + 题库）
└── docs/
    ├── 技术设计文档.md       # 当前唯一事实来源（as-built，含 BYOK 与多端差异章节）
    └── SELF-HOSTING.md       # 自部署指南（Docker / Nginx / H5 / 密钥备份）
```

> **仓库边界（2026-12-27 开源时划定）**：开发过程材料不再入库——会话交接记录 HANDOFF、
> 各类审计与上线检查报告、竞赛材料、高保真原型、私有部署脚本（`deploy-backend.py` 等）
> 与作者本机路径工具，统一存放在**仓库外**的归档目录。原因很直接：那些文件里写着
> 作者的线上域名、公网 IP、服务器路径与用户量，开源即泄露。
> 因此下面所有提到 `docs/HANDOFF.md`、`docs/部署文档.md`、`docs/开发文档.md`、
> `docs/类目驳回-*.md` 的地方，都改为「仓库外归档目录」。

## 开发规范

### 通用规范
- 代码注释使用中文
- 所有异步操作必须有错误处理
- 提交前确保无 console.log 调试代码（用 logger 替代）
- 接口返回统一格式：`{ code: 0, message: 'success', data: {} }`

### 提交信息规范（必读，与历史保持一致）
- 格式：`【类型】主题`，中文全角方括号，**不用** `feat:` / `fix:` 这类英文前缀
- 类型只取这几个：【新增】【修复】【文档】【优化】【重构】【样式】【测试】【杂务】【部署】【回滚】【调整】
- 作用范围不再写进括号里，放到正文首行：`范围: server` / `范围: client` / `范围: server,client`
- 主题一句话说清做了什么，括号里可补要点，不要出现「更新」「修改」这种空话
- 正文用 `-` 列表写清「为什么改 / 改了哪几处 / 怎么验证的」，涉及口径变更必须写原因
- 破坏性改动在类型后加「·破坏性」，如 `【重构·破坏性】……`

### 前端规范
- 使用 `<script setup>` 语法
- 组件命名使用 PascalCase，文件使用 kebab-case；`components/` 下**目录名必须与组件名一致**（无 easycom 配置，靠 uni-app 默认扫描）
- API 请求统一走 `api/` 目录下的封装，不直接调用 uni.request
- 微信小程序特有能力（录音、相册写入等）必须用条件编译 `#ifdef MP-WEIXIN` 包裹
- 页面尺寸使用 rpx，设计稿基准 750rpx
- 图表/分数环一律**手写 SVG**（data-URL 经 `<image>` 渲染），不要引入 canvas 2d 或第三方图表库——canvas 同层渲染在某些机型会退化成原生组件、层级最高，遮罩与弹层盖不住

### 后端规范
- 路由层只做参数校验和响应，业务逻辑在 services 层
- 控制器调用 service，service 调用 model，分层清晰
- 所有 Mongoose model 在 `models/` 目录定义，统一导出
- Prompt 模板放在 `prompts/` 目录，使用函数返回字符串（支持变量注入）
- 环境变量通过 `.env` 配置，`.env.example` 提供模板

## 核心业务流程

### 面试流程（最核心）
```
1. 用户配置面试 → POST /api/v1/interviews → 创建面试会话 + 生成第一题（含 TTS 预合成）
2. 用户回答 → POST /api/v1/interviews/:id/answer → AI处理（SSE 流式）
   - AI判断：追问 / 下一题 / 结束
   - 每轮最多追问2次（aiService 本地硬护栏，不依赖模型自觉）
   - 追问回答仍属同一轮（round_number 不变）
3. 达到轮次或用户结束 → POST /api/v1/interviews/:id/complete
4. 生成评分报告 → GET /api/v1/interviews/:id/report
```

### AI对话状态管理
- 进行中的面试会话存在 Redis（key: `interview:{id}`），24小时过期；Redis 不可用时降级为内存态
- 会话内 `history_summary` 保留**最近 3 轮**问答（`interviewService.js` 的 `slice(-3)`），用于压缩 token
- 每轮回答后，大模型返回 JSON：`{ feedback_type, content, should_follow_up, question_type, round_score, round_comment }`
- 输出必须做 JSON parse 校验，失败重试1次，仍失败用兜底逻辑
- AI 调用容错链：**单通道** `deepseek-flash` 失败即抛错，由各业务的兜底接管，面试不中断
- 并发保护：报告生成 / 面试创建 / 作答均走 Redis 分布式锁（`utils/distributedLock.js`）保证多实例幂等

> ⚠️ **2026-11-09 AI 通道变更（重要，勿回退）**
> 原设计是「主 = 微信网关 `chatapi.weixin.qq.com` / 备 = DeepSeek 官方」双通道互备。
> 实际上主通道 token plan 到期后恒失败、备通道又欠费，**两条链路同时断**，
> 而 `callChat` 只抛错交给业务兜底 —— 界面完全看不出异常，表现为
> 「用户只答两个字却拿到 60 分」（那是 `quickReview` 的兜底常量，不是模型评的分）。
> 现已：① 取消主备，只留 DeepSeek 官方单通道；② 模型名改 `deepseek-flash`；
> ③ `quickReview` 兜底不再伪造 60 分与"表达完整"式假优点，改为 `score: null` + `fallback: true`，
> 前端显示「本次未能评分」；④ 调用失败打 `logger.error` 并带 model/baseUrl，便于排查。
> **新的 AI 调用一律不要再用 `|| 60` 这类"给个默认分"的写法** —— 那会让故障伪装成正常。

### 自带模型（BYOK）与免费额度（2026-12-27 新增，改 AI 调用前必读）

- **请求级模型上下文**用 AsyncLocalStorage（`utils/llmContext.js`），由
  `middleware/byok.js` 解析 `x-llm-config` 头后放入作用域。
  好处：`aiService.callChat` 与 `ttsService` / `asrService` 在调用链任意深度都能读到
  当前请求的用户配置，**不需要给任何 service 加参数**。
  ⚠️ 因此**后台异步任务（脱离请求作用域）拿不到用户 Key**，会静默回落内置通道 ——
  新增异步链路时必须显式把配置带进去（`runWithLlmConfig`）。
- 通道解析有两个入口，**都是"有用户配置就用用户的，否则用内置"**：
  `aiService.resolveChannel()`（对话）与 `utils/voiceChannel.resolveVoiceChannel()`（语音）。
  新增任何调用模型/合成/识别的代码，**必须走这两个函数**，不要再直接读 `config.ai` / `config.tts`。
  历史上就漏过 `interviewService` 的两处预合成门禁（导致自带 Key 的用户整场没有预合成）。
- 校验层 `utils/llmPresets.js`：厂商白名单、Key 格式、**出站 URL 的 HTTPS + SSRF 约束**
  （拒私网/元数据段；仅 dev 放行回环地址，否则本地没法用假服务验证）。
  预置厂商的 `base_url` 由服务端锚定，**不信任用户改写**（防仿冒端点偷 Key）。
- 语音 Key 规则：`provider=bailian` 时同一把 DashScope Key **自动覆盖对话+TTS+ASR**
  （对话走 compatible-mode、语音走原生 `api/v1`）；其它厂商需另填百炼 Key；传 `voice:false` 关闭继承。
- **密钥边界**：不落库、不写日志（日志只打 baseUrl/model/通道类型）、不下发前端。
  TTS 缓存键含 `byok`/`builtin` 分桶，避免跨账号命中。
- 失败必须明确：BYOK 配置非法 → 400 拒绝，**绝不静默回退内置模型**
  （否则用户以为在烧自己的额度）。`/llm/test` 同理，且按状态码/SDK 错误类型分成
  Key 无效 / 模型名错 / 欠费限流 / 地址不通四类可行动的文案。
- 额度：`User.free_interview_quota` 创建面试时原子扣减（BYOK 请求不扣）；
  **扣减在建会话之前，所以任何后续失败都要 `refundFreeInterview` 退还**（实测踩过 400 白扣）；
  清空用户数据**不得**重置额度，否则"清库重领"可绕过。

### 多端差异（uni-app 一套码编到三端）

构建目标：`mp-weixin` / `h5` / `app`。**改任何端能力前先看这张表**：

| 能力 | 小程序 | H5 | App |
| --- | --- | --- | --- |
| 登录 | `wx.login` code | `/auth/device-login`（设备号匿名） | 同 H5 |
| 语音作答 | ✅（RecorderManager mp3） | ✅（`MediaRecorder` → `utils/h5Audio.js` 转 16kHz 单声道 16bit WAV → `/asr`；**必须 HTTPS 或 localhost/127.0.0.1**） | ✅ |
| 题目播报 TTS | ✅ | ✅ | ✅ |
| 分享成绩海报 | ✅（存相册） | ✅（离屏 canvas → Blob → `<a download>` 下载 PNG） | 入口不出现 |
| 屏幕常亮 | ✅ | 跳过（`setKeepScreenOn` 不支持，已加能力检测） | ✅ |
| 微信 AI 生态原子接口 | ✅ | 不适用 | 不适用 |

⚠️ 三条硬教训：
1. **H5 产物是 `<script type="module" src="/assets/...">`，浏览器禁止 file:// 加载外部
   module 脚本** —— 所以"双击 index.html 就能玩"不可能，改 vite base / hash 路由都救不了
   （hash 路由本来就在 `manifest.json` 配着）。离线单文件唯一出路是把 JS/CSS **内联**进一个 HTML。
2. **`uni.showModal` 等端专属 API 在 H5 上可能不存在**，调用会 reject 出一个**非 Error 对象**，
   日志里只显示 `PAGEERROR: Object`，极难定位。要么加 `typeof` 能力检测，要么带 `fail` 兜底。
3. **端专属能力必须"入口 + 实现"一起 `#ifdef` 包住**。只包实现会留下
   「点得动、点完什么都没发生」的死按钮（分享海报在 App 端就犯过这个错）。
4. **canvas 导出图片前必须显式 `fillRect` 铺底**：小程序与 H5 的 canvas 默认导出透明背景 PNG，
   弹层预览时靠外层白底看不出来，下载/保存到本地后浅灰文字在深色背景下会直接消失。
5. **H5 鼠标拖拽/上滑手势必须挂 `window` 级监听**（`mousemove` / `mouseup`），且用会话对象
   （`sess`）独立持有 `stream / recorder / chunks` 做幂等收尾；只挂按钮自身会在指针移出按钮后
   丢失「上滑取消」事件，并发 `getUserMedia` 回调还会留下孤儿麦克风。`uni.vibrateShort` 在桌面
   Chrome 无 `navigator.vibrate` 时会 reject，H5 震动直接走原生 `navigator.vibrate` + try/catch。

### 评分算法
- 五维：表达逻辑(25%)、专业深度(30%)、应变能力(20%)、流畅度(15%)、结构完整性(10%)
- 单轮由大模型打分(1-10)，自我介绍轮不计分
- 各维度取**有效轮次均值**，加权求和后取整，限定 0-100（权重 2.5/3.0/2.0/1.5/1.0）
- 等级：S(90-100) A(80-89) B(70-79) C(60-69) D(<60)
- ⚠️ 总分**必须与五维同源**（都由 `calcDimensionAverages` 推导）；大模型只出点评文案，不得回退使用 AI 给的 `total_score`——否则会出现「五维全 0、总分 35」的矛盾报告（历史上真实踩过）

## 上下文交接机制（重要规则）

**当本会话上下文窗口即将用尽（约剩余 20% 时），或收到用户明确要求时，必须执行以下操作：**

1. 将当前会话的完整进展压缩写入**仓库外归档目录**中的 `HANDOFF.md`（不在开源仓库内；覆盖旧内容，保持单文件精简）。
2. 交接文档必须包含：
   - **当前进度**：已完成/进行中/未开始的开发任务（对应开发文档章节）
   - **最近改动**：本次会话修改了哪些文件、改了什么
   - **下一步计划**：按优先级列出待办
   - **环境事实**：本机已验证/无法验证的事项、启动命令、坑（如 npm 限速、node 路径等）
   - **验证方式**：如何跑冒烟/构建/联调
3. 写入后用简短文字告知用户交接文档已更新，并给出关键摘要。

> 目的：新会话（或新 AI 上下文）读取归档目录里的 `HANDOFF.md` 即可无缝接续开发，无需重复探索代码库。开源仓库里不放该文件，接手者以 `docs/技术设计文档.md` + `git log` 为准。

## 开发优先级

### P0（必须先完成，核心链路）
1. 后端：用户登录、面试创建、回答处理（AI对话）、评分报告
2. 前端：首页、面试配置页、面试进行页、评分报告页
3. AI：系统Prompt、回答处理Prompt、评分报告Prompt
4. 数据库：核心表结构（users, interviews, interview_rounds, score_reports）

### P1（完善体验）
5. 前端：历史列表/详情、统计页、个人中心
6. 后端：岗位库（78 个）、高频题库、自定义题目
7. 语音：**原生录音 + 服务端 ASR**（阿里云百炼 qwen3-asr-flash）、TTS 播报（CosyVoice 分句并行 + 预合成）
8. 内容安全：微信 msgSecCheck 集成

### P2（大赛加分项）
9. 微信AI生态接入（4个Skill原子接口）
10. 分享海报生成
11. 数据看板图表优化

## 关键约束
- ⚠️ **上线状态**：2026-10-13 代码审核因「类目资质」被驳回（深度合成类目仅非个人主体开放），正式发布不可达；体验版可正常演示。应对材料在仓库外归档目录
- **开源版商业模型**：内置模型只送 `FREE_INTERVIEW_QUOTA`（默认 5）场面试，之后用户走自带 Key（BYOK，含对话 + TTS + ASR）。**新增任何消耗模型额度的调用，都必须同时接进 BYOK 通道解析**，否则又变成作者替用户付钱
- 不使用"保过""押题"等违规表述，定位为"学习辅助工具"
- 用户对话数据加密存储（AES-256-GCM 字段级），支持用户删除自己的数据
- AI输出和用户输入均需内容安全检测（本地敏感词 + 微信 msg_sec_check，检测不可用时降级放行）
- 大模型 API Key 只存在后端环境变量，不暴露给前端

## 常用命令

### 前端
```bash
cd client
npm install
npm run dev:mp-weixin    # 微信小程序开发模式
npm run build:mp-weixin  # 构建微信小程序
```

### 后端
```bash
cd server
npm install
cp .env.example .env     # 配置环境变量（真实密钥绝不入仓）
npm run dev              # 开发模式（nodemon）
npm run seed             # 导入种子数据（78 岗位 + 题库；生产环境会被保护拦截）
npm start                # 生产模式（容器 CMD，无 PM2）
```

> 本机沙箱禁止 `npm run` 创建子进程（`spawn EPERM`）时，可用仓库根脚本在进程内驱动：
> `node scripts/build-mp.js`（小程序构建）、`node scripts/check-dist.js`（产物守卫）。

## 参考文档
- **当前唯一事实来源**：`docs/技术设计文档.md`（as-built 逆向设计文档）
- 自部署与上线：`docs/SELF-HOSTING.md`、`server/deploy/relay/`
- 会话交接记录与内部文档：仓库外归档目录（不随开源仓库发布，原因见「仓库边界」）
- uniapp 官方文档：https://uniapp.dcloud.net.cn/
- 微信小程序开发文档：https://developers.weixin.qq.com/miniprogram/dev/framework/
- 微信AI生态接入：https://developers.weixin.qq.com/miniprogram/dev/ai/guide.html
