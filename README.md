# 面霸AI - AI 面试模拟微信小程序

> 2026 微信小程序开发大赛参赛作品 | 主题：与 AI 共生

## 项目简介

「面霸AI」是一款基于大语言模型的**实时对话式 AI 面试模拟微信小程序**。用户选择目标岗位后，AI 扮演面试官进行多轮实时对话，支持语音 / 文字双模式回答；面试结束后生成五维评分报告与改进建议。定位为**学习辅助工具**，不使用任何"保过""押题"等违规表述。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | uniapp (Vue3 + Vite) + uView Plus + Pinia + uni-app 版 ECharts |
| 后端 | Node.js 20+ + Express + Mongoose(MongoDB) + ioredis(Redis) |
| AI | DeepSeek-V3 / 腾讯混元大模型（OpenAI 兼容接口，主备容灾） |
| 语音 | 微信同声传译插件（条件编译 `#ifdef MP-WEIXIN`）+ 腾讯云 TTS |
| 部署 | PM2（生产）/ Docker（可选） |

## 环境要求

- Node.js **20+**（已验证 22.x）
- MongoDB **5.0+**（本地或云）
- Redis **7.x**（缓存 access_token、面试会话）
- 微信开发者工具（编译预览小程序）
- 大模型 API Key（DeepSeek / 腾讯混元，二选一即可）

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
cp .env.example .env        # 按需填写环境变量
npm run seed                # 导入岗位库 + 高频题库（15 个岗位，每岗 ≥20 题）
npm run dev                 # 开发模式（nodemon，默认端口 3000）
# 或 npm start             # 生产模式（PM2）
```

### 前端

```bash
cd client
npm install
npm run dev:mp-weixin       # 微信小程序开发模式 -> 用微信开发者工具打开 client/dist/dev/mp-weixin
# 或 npm run build:mp-weixin # 构建生产包
# 或 npm run dev:h5        # H5 调试模式（无需微信开发者工具）
```

> 前端请求基础地址在 `client/src/api/request.js` 中配置，默认指向 `http://localhost:3000/api/v1`，正式发布请改为你的后端域名（需配置合法域名白名单）。

## 环境变量（server/.env）

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务端口 | `3000` |
| `NODE_ENV` | 运行环境 | `development` |
| `MONGODB_URI` | MongoDB 连接串 | `mongodb://localhost:27017/mianba_ai` |
| `REDIS_URL` | Redis 连接串 | `redis://localhost:6379` |
| `JWT_SECRET` | JWT 签名密钥（**生产必须修改**） | `dev_secret` |
| `JWT_EXPIRES_IN` | Token 有效期 | `7d` |
| `WX_APPID` | 微信小程序 AppID | 空 |
| `WX_SECRET` | 微信小程序 AppSecret | 空 |
| `AI_API_KEY` | 主模型 API Key | 空 |
| `AI_BASE_URL` | 主模型 OpenAI 兼容 BaseURL | `https://api.deepseek.com/v1` |
| `AI_MODEL` | 主模型名 | `deepseek-chat` |
| `AI_BACKUP_API_KEY` | 备模型 Key（容灾） | 空 |
| `AI_BACKUP_BASE_URL` | 备模型 BaseURL | 空 |
| `AI_BACKUP_MODEL` | 备模型名 | 空 |
| `WX_MSG_SEC_CHECK_ENABLED` | 微信内容安全开关 | `true` |
| `TENCENT_TTS_SECRET_ID` / `TENCENT_TTS_SECRET_KEY` | 腾讯云 TTS 凭证（语音播报） | 空 |

**关键约束**
- `AI_API_KEY` 仅在后端环境变量存放，**绝不**下发前端。
- 未配置 `WX_APPID/WX_SECRET` 或 `WX_MSG_SEC_CHECK_ENABLED=false` 时，内容安全检测**自动降级放行**（不阻塞主流程，仅记录日志）。
- 未配置 `AI_API_KEY` 或 AI 调用异常时，所有 AI 输出路径（首题 / 回答 / 报告 / 点评 / 出题）均有**兜底逻辑**，保证面试流程不中断（详见 §容错设计）。

## 核心业务流程

```
用户配置面试 → POST /api/v1/interviews          # 创建会话 + 生成第一题
用户回答     → POST /api/v1/interviews/:id/answer # SSE 流式，AI 判断 追问/下一题/结束
主动结束     → POST /api/v1/interviews/:id/complete
查看报告     → GET  /api/v1/interviews/:id/report  # 五维评分 + 改进建议
```

## 五维评分算法（文档 §7.5.2）

权重：表达逻辑 2.5 / 专业深度 3.0 / 应变能力 2.0 / 流畅度 1.5 / 结构完整性 1.0。

- 单轮由大模型按 1–10 打分（自我介绍轮不计分）。
- 各维度取有效轮次均值，加权求和后 ×10 并取整，限定 0–100。
- 等级：S(≥90) / A(≥80) / B(≥70) / C(≥60) / D(<60)。
- 总分由**本地加权算法**计算，AI 仅提供点评文案，避免模型评分漂移。

## 主要接口一览

| 模块 | 方法 & 路径 | 说明 |
| --- | --- | --- |
| 认证 | `POST /api/v1/auth/login` | 微信 code 登录，返回 JWT |
| 面试 | `POST /api/v1/interviews` | 创建面试（支持 `custom_questions`） |
| 面试 | `POST /api/v1/interviews/:id/answer` | 提交回答（SSE 流式） |
| 面试 | `POST /api/v1/interviews/:id/complete` | 结束并生成报告 |
| 面试 | `GET  /api/v1/interviews` | 面试列表（含 `total_score`/`grade`） |
| 面试 | `GET  /api/v1/interviews/:id` | 详情（含 `report`） |
| 面试 | `DELETE /api/v1/interviews/:id` | 删除面试（级联删除轮次与报告，隐私合规） |
| 报告 | `GET  /api/v1/interviews/:id/report` | 评分报告 |
| 岗位 | `GET  /api/v1/positions` | 岗位库（含题量） |
| 练习 | `POST /api/v1/practice/quick-answer` | 单题快速点评 |
| 练习 | `GET  /api/v1/practice/question` | 随机取题（题库优先，空则 AI 生成） |
| 用户 | `GET  /api/v1/user/stats` | 练习统计（趋势 / 连续天数 / 热力图） |
| 用户 | `DELETE /api/v1/user/data` | 清空本人全部数据（隐私合规） |
| AI Skill | `POST /api/v1/ai-skill/start-interview` | 发起面试（微信 AI 原子接口） |
| AI Skill | `POST /api/v1/ai-skill/quick-practice` | 快速出题 |
| AI Skill | `POST /api/v1/ai-skill/review-answer` | 点评回答 |
| AI Skill | `GET  /api/v1/ai-skill/practice-stats` | 查询练习数据 |

统一返回格式：`{ code: 0, message: 'success', data: {} }`，业务错误码：`0/400/401/403/404/500`，AI 异常 `1001`，内容安全风险 `1002`。

## 微信 AI 生态接入（文档 §9）

四个原子接口返回统一结构 `{ action: 'navigate'|'reply', page_path, params, reply }`，由微信 AI 平台调用（透传 `openid`，**不走 JWT**）。identity 解析失败则返回游客态跳转指令，引导用户在小程序内登录后续接。

## 微信小程序插件

- **微信同声传译插件**：用于语音识别（按住说话 → 实时转文字）。在微信公众平台后台「设置 → 第三方设置 → 插件管理」中添加，并在 `client/src/manifest.json` 配置 `plugins`。语音相关代码已用 `#ifdef MP-WEIXIN` 条件编译包裹，H5 / 非微信环境自动降级为文字输入。

## 内容安全（文档 §7.7）

- 用户输入（回答 / 自定义题目 / 练习回答）与 AI 输出均做检测。
- 链路：本地敏感词粗筛 → 微信 `security.msg_sec_check` 云端检测（分片 500 字）。
- 未配置 / 接口异常时**降级放行**，命中明确违规时拒绝并提示，AI 输出命中则替换为安全文案。

## 容错设计

- AI JSON 解析失败重试 1 次，仍失败走兜底。
- 主模型失败自动切换备模型；二者皆失败抛出 `1001`，由兜底逻辑接管（不中断面试）。
- 进行中会话存 Redis（`interview:{id}`，24h 过期）；Redis 不可用时降级为内存态，仅影响跨重启续接。

## 目录结构

```
mianba-ai/
├── AGENTS.md              # AI 开发总指引（必读）
├── README.md              # 本文件
├── client/                # uniapp 前端（11 个页面 + 10 个组件）
├── server/                # Node.js 后端
│   ├── .env.example
│   └── src/
│       ├── models/        # Mongoose 数据模型
│       ├── controllers/    # 控制器（参数校验 + 响应）
│       ├── services/       # 业务逻辑（含 AI 核心服务）
│       ├── routes/         # 路由
│       ├── prompts/        # Prompt 模板
│       ├── middleware/      # 鉴权 / 限流 / 错误处理
│       ├── utils/          # 工具（logger / 错误码 / 内容安全）
│       └── data/seed/      # 种子数据（岗位 + 题库）
└── docs/开发文档.md        # 完整产品 / 技术文档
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

- 截止上线：**2026-10-17**
- P0 核心链路：登录 / 面试创建 / 回答处理 / 评分报告 / 核心页面
- P1 体验：历史 / 统计 / 个人中心 / 题库 / 语音 / 内容安全
- P2 加分项：微信 AI 生态 4 个原子接口 / 分享海报 / 数据看板

## License

MIT
