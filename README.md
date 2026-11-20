# 我的面试小屋（面霸AI）- AI 面试模拟微信小程序

**An AI-powered mock interview WeChat Mini Program**

> Real-time, multi-round conversation with an LLM-driven interviewer. Pick a target
> role, answer by voice or text, and receive a five-dimension scoring report with
> actionable feedback.
>
> Built with **uni-app (Vue 3) + Node.js/Express + MongoDB/Redis**. Speech via
> Alibaba Cloud Bailian (ASR/TTS). **26 REST endpoints**, SSE streaming dialogue,
> dual-channel LLM failover.

![Vue 3](https://img.shields.io/badge/Vue-3.4-4FC08D?logo=vuedotjs&logoColor=white)
![uni-app](https://img.shields.io/badge/uni--app-3.0-2B9939?logo=wechat&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-deployed-2496ED?logo=docker&logoColor=white)

> 2026 微信小程序开发大赛参赛作品 | 主题：与 AI 共生
> AppID：`wx0b57055a6aa65621`（个人主体）

## 项目简介

「我的面试小屋」（项目代号「面霸AI」，吉祥物「面霸君」）是一款基于大语言模型的**实时对话式 AI 面试模拟微信小程序**。用户选择目标岗位后，AI 扮演面试官进行多轮实时对话，支持语音 / 文字双模式回答；面试结束后生成五维评分报告与改进建议。定位为**学习辅助工具**，不使用任何"保过""押题"等违规表述。

## 运行状态

> ⚠️ **小程序上线状态**：2026-10-13 代码审核因「类目资质」被驳回 —— 涉及深度合成技术的小程序需「深度合成-AI 问答」服务类目，该类目仅向非个人主体开放。**2026-10-17 大赛截止前正式上线已不可达**，处理方案见 [`docs/类目驳回-应对方案-2026-10-13.md`](docs/类目驳回-应对方案-2026-10-13.md)。
>
> ✅ **后端服务状态（2026-11-04 核验）**：`https://api.ddntqts.cn` 在线可用，运行 2026-10-12 版代码（含 `trust proxy` / TTS 并发限制与过载降级 / 每日限额 / 默认昵称「同学」）。岗位库 78 条、题库 2078 条、用户 7 个、面试记录 38 条，Redis 与阿里云百炼 TTS 均连通。**代码层面已就绪，阻塞点仅为小程序类目资质（主体类型）。**
>
> 本文档描述的是**项目整体设计与历史**；**技术细节以代码和 [`docs/技术设计文档.md`](docs/技术设计文档.md)（as-built 事实来源）为准**。

## 技术栈（与代码一致）

| 层 | 技术 |
| --- | --- |
| 前端 | uniapp 3.0 (Vue3 + Vite) + Pinia；**图表为手写 SVG 自绘**（非 ECharts）；**无第三方 UI 组件库**（图标为 base64 内联 SVG） |
| 后端 | Node.js 20+ + Express + Mongoose(MongoDB) + ioredis(Redis) |
| AI 对话 | 单通道 DeepSeek 官方 `deepseek-flash`（OpenAI 兼容；旧「微信网关主 + DeepSeek 备」双通道已于 2026-11 移除） |
| 语音 | ASR：原生录音 → 阿里云百炼 `qwen3-asr-flash`；TTS：阿里云百炼 `cosyvoice-v3-flash`（分句并行 + 预合成）。**不使用微信同声传译插件**（仅企业主体可申请） |
| 内容安全 | 本地敏感词粗筛 + 微信 `security.msg_sec_check`（检测不可用时降级放行） |
| 部署 | Docker（`node:20-alpine`）+ Nginx(443) 反代容器 3100；**无 PM2 配置** |

> 📌 历史说明：立项文档曾写「ECharts / uView Plus / 微信同声传译 / 腾讯云 TTS / PM2 / DeepSeek-V3 / 混元」，这些**均与当前实现不符**，已按代码更正。

## 设计系统（v35「纸本朱砂 · 压印版」）

> 立意：**面试 = 评估 = 一份被批注过的记录纸**。全站 17 页共用一套令牌（`client/src/uni.scss` 为唯一事实源），但每页有自己的签名构图，避免千篇一律。

- **色彩**：暖米白纸面 `#F9F6F1` + 暖墨文字 `#17130E` + 朱砂强调 `#C0392B`（印章/短板/危险，非装饰）。层次靠「压印 inset → 发丝线 → 底色差」三招，普通卡片永不投影。
- **等级色阶**：产品核心语义 S金/A朱/B青/C赭/D灰 各有专属色与浅底；墨色卡片内部使用提亮变体（`$grade-*-lit`）。SCSS 令牌与 JS 侧 `utils/grades.js` 手工对齐，改色三处同步后跑 `node _preview/audit-design.mjs` 复核（旧色残留/越权胶囊/未知 hex 三类须全零）。
- **排版**：数字一律等宽 `tabular-nums`（仪器读数语言）；巨号读数（最大 160rpx）与微型等宽眉标同屏制造比例张力；圆角收敛（卡片 24 / 按钮 16 / 徽章 4，仅 chip/头像/开关用胶囊）。
- **每页签名构图**：首页数据马赛克、统计 2×2 材质交替 bento、我的工牌卡、历史档案编号账本、报告存根+刻度尺、面试考试仪表条、快速练习批注卷（✓/→ 语义批注）、登录与等待=凭证票（朱砂盖章仪式 + 真实计时）。
- **设计守卫**：一致性审计脚本 + 编译产物断言（15 处已钉到 v35 基线）纳入 `run-all-checks`，全绿才可提交。

完整令牌与 mixin 见 `uni.scss`；as-built 细节见 [`docs/技术设计文档.md`](docs/技术设计文档.md) §8.4。

## 环境要求

- Node.js **20+**（已验证 22.x）
- MongoDB **5.0+**（本地或云）
- Redis **7.x**（缓存 access_token、面试会话、分布式锁）
- 微信开发者工具（编译预览小程序）
- 大模型 API Key（主通道：微信 chatapi 网关；备通道：DeepSeek 官方，**两者需来自不同厂商/额度池**）
- 阿里云百炼 API Key（`TTS_API_KEY`，语音识别与合成共用这一把）

> 本机未安装 MongoDB / Redis 时，可用 Docker 快速拉起：
> ```bash
> docker run -d --name mianba-mongo -p 27017:27017 mongo:7
> docker run -d --name mianba-redis -p 6379:6379 redis:7-alpine
> ```

## 快速开始

### 后端

```bash
cd server
npm install
cp .env.example .env        # 按需填写环境变量（真实密钥绝不入仓）
npm run seed                # 导入岗位库 + 高频题库（78 个岗位，每岗 ≥20 题）
npm run dev                 # 开发模式（nodemon，默认端口 3000）
# 或 npm start             # 生产启动（容器 CMD 即为 npm start，本项目无 PM2 配置）
```

### 前端

```bash
cd client
npm install
npm run dev:mp-weixin       # 微信小程序开发模式 -> 用微信开发者工具打开 client/dist/dev/mp-weixin
# 或 npm run build:mp-weixin # 构建生产包
# 或 npm run dev:h5        # H5 调试模式（无需微信开发者工具）
```

> 前端请求基础地址在 `client/src/api/request.js` 中配置：开发期为 `DEV_BASE_URL`，生产构建固定走 `PROD_BASE_URL`（当前为 `https://api.ddntqts.cn/api/v1`，已备案 + Let's Encrypt 证书，Nginx 443 反代容器 3100）。改域名后需在微信公众平台「开发设置 → 服务器域名」加白名单，**并用真机体验版验收**（开发者工具开了 `urlCheck:false` 会给你假通过）。

## 环境变量（server/.env）

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务端口（线上容器内 3000，宿主映射 3100） | `3000` |
| `NODE_ENV` | 运行环境 | `development` |
| `DEV_MOCK_LOGIN` | 模拟登录（所有登录落到同一 dev 用户）；**生产必须 false** | `false` |
| `TRUST_PROXY` | 反代信任层级；生产默认识别一层反代，无代理裸部署需显式写 `false` | 空 |
| `CORS_ORIGINS` | CORS 白名单（逗号分隔），生产必须配置 | 空 |
| `MONGODB_URI` | MongoDB 连接串 | `mongodb://localhost:27017/mianba_ai` |
| `REDIS_URL` | Redis 连接串 | `redis://localhost:6379` |
| `JWT_SECRET` | JWT 签名密钥（**生产必须改为强随机值，否则拒绝启动**） | `dev_secret` |
| `JWT_EXPIRES_IN` | Token 有效期 | `7d` |
| `WX_APPID` | 微信小程序 AppID | 空 |
| `WX_SECRET` | 微信小程序 AppSecret | 空 |
| `WX_MSG_SEC_CHECK_ENABLED` | 微信内容安全开关 | `true` |
| `WX_AI_SIGNING_SECRET` | 微信 AI 平台回调签名密钥（生产缺失则 AI Skill 接口 503） | 空 |
| `AI_API_KEY` | 主模型 API Key | 空 |
| `AI_BASE_URL` | 主模型 OpenAI 兼容 BaseURL | `https://api.deepseek.com/v1` |
| `AI_MODEL` | 主模型名 | `deepseek-chat` |
| `AI_BACKUP_API_KEY` | 备模型 Key（容灾，**须与主通道不同厂商/额度池**） | 空 |
| `AI_BACKUP_BASE_URL` | 备模型 BaseURL | 空 |
| `AI_BACKUP_MODEL` | 备模型名 | 空 |
| `TTS_API_KEY` | 阿里云百炼 Key（**TTS 与 ASR 共用**） | 空 |
| `TTS_BASE_URL` | 百炼 BaseURL | `https://dashscope.aliyuncs.com/api/v1` |
| `TTS_MODEL` | TTS 模型 | `qwen3-tts-flash`（线上实配 `cosyvoice-v3-flash`） |
| `TTS_VOICE` | 音色 | `Cherry` |
| `DATA_ENCRYPTION_KEY` | 对话字段加密密钥（AES-256-GCM，64 位 hex；**生产缺失拒绝启动，生成后不可更换**） | 空 |
| `LOG_LEVEL` | 日志级别 | `info` |
| `DAILY_INTERVIEW_LIMIT` | 每人每日面试场次上限 | `10` |
| `RELAY_SECRET` | relay 中转校验密钥（配置了才启用） | 空 |
| ~~`TENCENT_TTS_SECRET_ID` / `TENCENT_TTS_SECRET_KEY`~~ | ⚠️ **已废弃**：代码中无任何读取点，TTS/ASR 全部走阿里云百炼 | — |

**关键约束**
- `AI_API_KEY` 仅在后端环境变量存放，**绝不**下发前端。
- 未配置 `WX_APPID/WX_SECRET` 或 `WX_MSG_SEC_CHECK_ENABLED=false` 时，内容安全检测**自动降级放行**（不阻塞主流程，仅记录日志）。
- 未配置 `AI_API_KEY` 或 AI 调用异常时，所有 AI 输出路径（首题 / 回答 / 报告 / 点评 / 出题）均有**兜底逻辑**，保证面试流程不中断（详见 §容错设计）。
- 生产环境有启动硬护栏：`JWT_SECRET` 为占位符/弱值、缺 `DATA_ENCRYPTION_KEY`、或 `DEV_MOCK_LOGIN=true` 时进程直接拒绝启动。

## 核心业务流程

```
用户配置面试 → POST /api/v1/interviews          # 创建会话 + 生成第一题（含 TTS 预合成）
用户回答     → POST /api/v1/interviews/:id/answer # SSE 流式，AI 判断 追问/下一题/结束
主动结束     → POST /api/v1/interviews/:id/complete
查看报告     → GET  /api/v1/interviews/:id/report  # 五维评分 + 改进建议
```

> 追问回答仍属**同一轮**（`round_number` 不变），每轮最多追问 2 次（`aiService` 本地硬护栏）。

## 五维评分算法（文档 §7.4）

权重：表达逻辑 2.5 / 专业深度 3.0 / 应变能力 2.0 / 流畅度 1.5 / 结构完整性 1.0。

- 单轮由大模型按 1–10 打分（自我介绍轮不计分）。
- 各维度取有效轮次均值，**加权求和后取整**即得 0–100 总分（维度均分 1–10 × 权重和 10，数学上等价于百分制）。
- 等级：S(≥90) / A(≥80) / B(≥70) / C(≥60) / D(<60)。
- 总分由**本地加权算法**计算，AI 仅提供点评文案，避免模型评分漂移；总分与五维**同源**，不存在「五维全 0、总分有分」的矛盾报告。

## 主要接口一览（共 26 个，统一挂载在 `/api/v1`）

| 模块 | 方法 & 路径 | 说明 |
| --- | --- | --- |
| 认证 | `POST /auth/login` | 微信 code 登录，返回 JWT |
| 认证 | `POST /auth/logout` | 登出 |
| 面试 | `POST /interviews` | 创建面试（支持 `custom_questions`） |
| 面试 | `POST /interviews/:id/answer` | 提交回答（SSE 流式，8 次/分钟/用户） |
| 面试 | `POST /interviews/:id/complete` | 结束并生成报告（独立配额 10 次/分钟） |
| 面试 | `GET  /interviews/quota` | 查询今日剩余场次 |
| 面试 | `GET  /interviews` | 面试列表（含 `total_score`/`grade`） |
| 面试 | `GET  /interviews/:id` | 详情（含 `report`） |
| 面试 | `DELETE /interviews/:id` | 删除面试（级联删除轮次与报告，隐私合规） |
| 报告 | `GET  /interviews/:id/report` | 评分报告 |
| 岗位 | `GET  /positions` | 岗位库（78 个岗位，含题量） |
| 岗位 | `GET  /positions/:id/questions` | 岗位高频题库 |
| 练习 | `POST /practice/quick-answer` | 单题快速点评 |
| 练习 | `GET  /practice/question` | 随机取题（题库优先，空则 AI 生成） |
| 语音 | `POST /tts` | 文本转语音（分句并行合成） |
| 语音 | `GET  /tts/voices` | 可用音色列表 |
| 语音 | `GET  /tts/job/:id` | 轮询合成任务状态 |
| 语音 | `POST /asr` | 录音 base64 → 文本（百炼 qwen3-asr-flash） |
| 用户 | `GET  /user/stats` | 练习统计（趋势 / 连续天数 / 热力图 / 勋章） |
| 用户 | `PUT  /user/profile` | 更新资料 |
| 用户 | `DELETE /user/data` | 清空本人全部数据（隐私合规） |
| 用户 | `DELETE /user/account` | 注销账号 |
| AI Skill | `POST /ai-skill/start-interview` | 发起面试（微信 AI 原子接口，签名校验） |
| AI Skill | `POST /ai-skill/quick-practice` | 快速出题 |
| AI Skill | `POST /ai-skill/review-answer` | 点评回答 |
| AI Skill | `GET  /ai-skill/practice-stats` | 查询练习数据 |

统一返回格式：`{ code: 0, message: 'success', data: {} }`，业务错误码：`0/400/401/403/404/500`，AI 异常 `1001`，内容安全风险 `1002`。另有健康检查 `GET /health`（不在 `/api/v1` 前缀下）。

## 微信 AI 生态接入（文档 §7.8）

四个原子接口返回统一结构 `{ action: 'navigate'|'reply', page_path, params, reply }`，由微信 AI 平台调用（透传 `openid`，**不走 JWT**）。identity 解析失败则返回游客态跳转指令，引导用户在小程序内登录后续接。

## 语音链路（不走微信插件）

- **语音输入（ASR）**：原生 `uni.getRecorderManager()` 录音（mp3，≤60s）→ base64 上传 `POST /asr` → 服务端调阿里云百炼 `qwen3-asr-flash` 转文字。
  - **为什么不用微信同声传译插件**：该插件仅对企业主体开放，个人主体在「插件管理」添加即报「类目/主体不符合」。
  - `manifest.json` 里的 `plugins.WechatSI` 声明**保持注释态**（未开通就声明会导致小程序启动失败）；未来若升级企业主体，取消注释即可恢复插件方案。
  - 语音代码用 `#ifdef MP-WEIXIN` 条件编译包裹，H5 / 非微信环境自动降级为文字输入。
- **语音播报（TTS）**：服务端阿里云百炼 CosyVoice 分句并行合成（每段 ≤60 字、≤8 段），出题瞬间 fire-and-forget 预合成；客户端 `uni.createInnerAudioContext()` 播放。

## 内容安全（文档 §7.7）

- 用户输入（回答 / 自定义题目 / 练习回答）与 AI 输出均做检测。
- 链路：本地敏感词粗筛 → 微信 `security.msg_sec_check` 云端检测（分片 500 字，检测前 N 字符封顶）。
- 未配置 / 接口异常时**降级放行**，命中明确违规时拒绝并提示，AI 输出命中则替换为安全文案。

## 容错设计

- AI JSON 解析失败重试 1 次，仍失败走兜底。
- 主模型失败自动切换备模型（**不同厂商通道**）；二者皆失败抛出 `1001`，由兜底逻辑接管（不中断面试）。
- 进行中会话存 Redis（`interview:{id}`，24h 过期）；Redis 不可用时降级为内存态，仅影响跨重启续接。
- 上游限流/5xx（429/500/502/503/504）识别为「过载」并降级为友好中文提示（不把上游技术文案抛给用户）。
- 报告生成 / 面试创建 / 作答走 **Redis 分布式锁**保证多实例幂等（Redis 不可用时自动降级放行）。

## 目录结构

```
mianba-ai/
├── AGENTS.md              # AI 开发总指引（必读）
├── README.md              # 本文件
├── PROGRESS.md            # 项目进度总览
├── client/                # uniapp 前端（17 个页面 + 14 个组件，全在主包）
│   └── src/               # pages / components / composables / api / store / utils / static
├── server/                # Node.js 后端
│   ├── .env.example
│   ├── deploy/            # 3 份上线方案文档 + relay/
│   ├── scripts/           # 冒烟 / 诊断脚本
│   └── src/
│       ├── models/        # Mongoose 数据模型（7 个）
│       ├── controllers/   # 控制器（参数校验 + 响应）
│       ├── services/      # 业务逻辑（含 AI 核心服务）
│       ├── routes/        # 路由（26 个接口）
│       ├── prompts/       # Prompt 模板（6 个）
│       ├── middleware/    # 鉴权 / 错误处理
│       ├── utils/         # 工具（logger / 错误码 / 内容安全 / 分布式锁 / 字段加密）
│       └── data/seed/     # 种子数据（78 个岗位 + 高频题库）
├── scripts/               # 构建 / 部署 / 产物守卫脚本
└── docs/                  # 技术设计文档（事实来源）/ HANDOFF / 部署文档 / 开发文档
```

## 本地验证（冒烟脚本，无需外部服务）

后端内置两套离线 / 内存冒烟，便于无 MongoDB / AI Key 环境快速验证代码装配：

```bash
cd server
node scripts/smokeLoad.js    # 离线：所有模块可加载 + 路由装配（PASS 表示无语法/依赖错误）
# 真实数据层（需先 npm install --no-save mongodb-memory-server）：
node scripts/smokeReal.js   # 内存 Mongo + Mock AI：种子导入/面试全流程/评分报告/删除合规
```

## 开发规范

详见 `AGENTS.md`：代码注释用中文、异步必须有错误处理、提交前清除 `console.log`、接口统一返回格式、前端使用 `<script setup>` 与条件编译。

## 大赛交付排期

- 截止上线：**2026-10-17**（⚠️ 因类目资质驳回，正式上线已不可达，见文首说明）
- P0 核心链路：登录 / 面试创建 / 回答处理 / 评分报告 / 核心页面 ✅ 已完成
- P1 体验：历史 / 统计 / 个人中心 / 题库 / 语音 / 内容安全 ✅ 已完成
- P2 加分项：微信 AI 生态 4 个原子接口 / 分享海报 / 数据看板 ✅ 已完成

## ⚠️ 部署踩坑记录（2026-11-04 实证）

**容器未挂载宿主目录，`/app/src` 是构建镜像时 `COPY` 进去的一次性副本。**

改 `/opt/mianba-ai/src` **不会**自动生效。2026-10-23 容器从 9-30 的旧镜像重建时，**容器内的新代码被镜像里的旧代码覆盖**，导致线上实际运行的是 8-15 ~ 9-30 版本，缺失 `trust proxy`（限流按代理 IP 计数）、TTS 并发保护、每日限额等 10-10 之后的所有改动。

排查方法（一眼看出容器跑的是哪个版本）：

```bash
# 容器内代码日期 vs 宿主机源码日期
docker exec mianba-app sh -c 'stat -c "%y %n" /app/src/app.js'
stat -c "%y %n" /opt/mianba-ai/src/app.js

# 逐文件比对（应完全一致）
docker exec mianba-app sh -c 'find /app/src -name "*.js" -exec md5sum {} \;' | sed 's|/app/src/||' | sort > /tmp/c.md5
cd /opt/mianba-ai/src && find . -name "*.js" -exec md5sum {} \; | sed 's|\./||' | sort > /tmp/h.md5
diff /tmp/c.md5 /tmp/h.md5
```

正确的部署顺序（每次改后端代码后都要走完）：

```bash
# 1. 上传源码到宿主机 /opt/mianba-ai/src/
# 2. 语法预检（宿主机无 node，用容器内的）
docker cp /opt/mianba-ai/src/. mianba-app:/tmp/_check/
for f in $(find /opt/mianba-ai/src -name '*.js'); do
  rel=${f#/opt/mianba-ai/src/}
  docker exec mianba-app node --check /tmp/_check/$rel || echo "语法错误: $rel"
done

# 3. 同步进容器（关键步骤，漏了就等于没部署）
docker cp /opt/mianba-ai/src/. mianba-app:/app/src/
docker cp /opt/mianba-ai/package.json mianba-app:/app/package.json

# 4. 重启并验证
docker restart mianba-app
docker exec mianba-app sh -c 'find /app/src -name "*.js" -exec md5sum {} \;'  # 与宿主机比对
```

> 💡 **建议**：把「容器与宿主机源码 md5 一致性校验」加进 `scripts/deploy-backend.py` 的收尾步骤，不一致就报警。这样能防止「以为部署了、其实没进容器」。


## 参考文档

- **技术设计文档（唯一事实来源）**：[`docs/技术设计文档.md`](docs/技术设计文档.md)
- 会话交接与最新进展：[`docs/HANDOFF.md`](docs/HANDOFF.md)
- 部署与上线：[`docs/部署文档.md`](docs/部署文档.md)
- 立项期设计稿（已与实际脱节，仅供追溯）：[`docs/开发文档.md`](docs/开发文档.md)

## License

MIT
