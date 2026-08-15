# 面霸AI - 项目开发指引

> 本文件是 AI 辅助开发（Cursor / Trae / Copilot）的核心上下文。所有 AI 开发操作必须遵循本文件的规范和架构约束。

## 项目概述

「面霸AI」是一款基于大语言模型的**实时对话式 AI 面试模拟微信小程序**。用户选择目标岗位后，AI 扮演面试官进行多轮实时对话，支持语音/文字双模式回答，面试结束后生成五维评分报告。

- 参赛：2026微信小程序开发大赛（主题：与AI共生）
- 上线截止：2026-10-17
- 前端：uniapp + Vue3 + uView Plus（编译到微信小程序）
- 后端：Node.js + Express + MongoDB + Redis
- AI：DeepSeek-V3 / 腾讯混元大模型

## 技术栈

### 前端 (client/)
- 框架：uniapp (Vue3 + Vite)
- UI库：uView Plus
- 状态管理：Pinia
- 图表：uni-app 版 ECharts（renderjs 方式）
- 语音：微信同声传译插件（条件编译 `#ifdef MP-WEIXIN`）
- 请求：uni.request 封装

### 后端 (server/)
- 运行时：Node.js 20+
- Web框架：Express.js
- ORM：Mongoose（MongoDB）
- 缓存：ioredis
- 认证：JWT (jsonwebtoken)
- AI调用：openai 兼容 SDK（调用 DeepSeek/混元）
- 日志：pino
- 进程管理：PM2（生产）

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
│       ├── pages/            # 11个页面
│       ├── components/       # 10个自定义组件
│       ├── api/              # API请求封装
│       ├── store/            # Pinia状态管理
│       ├── utils/            # 工具函数
│       └── static/           # 静态资源
├── server/                   # Node.js 后端
│   └── src/
│       ├── app.js            # 应用入口
│       ├── config/           # 配置
│       ├── models/           # Mongoose数据模型
│       ├── controllers/      # 控制器
│       ├── services/         # 业务逻辑（含AI核心服务）
│       ├── routes/           # 路由
│       ├── middleware/       # 中间件
│       ├── prompts/          # Prompt模板
│       ├── utils/            # 工具函数
│       └── data/seed/        # 种子数据
└── docs/
    └── 开发文档.md            # 完整产品/技术文档（必读）
```

## 开发规范

### 通用规范
- 代码注释使用中文
- 所有异步操作必须有错误处理
- 提交前确保无 console.log 调试代码（用 logger 替代）
- 接口返回统一格式：`{ code: 0, message: 'success', data: {} }`

### 前端规范
- 使用 `<script setup>` 语法
- 组件命名使用 PascalCase，文件使用 kebab-case
- API 请求统一走 `api/` 目录下的封装，不直接调用 uni.request
- 微信小程序特有能力（语音插件、录音等）必须用条件编译包裹
- 页面尺寸使用 rpx，设计稿基准 750rpx

### 后端规范
- 路由层只做参数校验和响应，业务逻辑在 services 层
- 控制器调用 service，service 调用 model，分层清晰
- 所有 Mongoose model 在 `models/` 目录定义，统一导出
- Prompt 模板放在 `prompts/` 目录，使用函数返回字符串（支持变量注入）
- 环境变量通过 `.env` 配置，`.env.example` 提供模板

## 核心业务流程

### 面试流程（最核心）
```
1. 用户配置面试 → POST /api/interviews → 创建面试会话 + 生成第一题
2. 用户回答 → POST /api/interviews/:id/answer → AI处理（流式SSE）
   - AI判断：追问 / 下一题 / 结束
   - 每轮最多追问2次
3. 达到轮次或用户结束 → POST /api/interviews/:id/complete
4. 生成评分报告 → GET /api/interviews/:id/report
```

### AI对话状态管理
- 进行中的面试会话存在 Redis（key: `interview:{id}`），24小时过期
- 对话历史保留最近5轮 + 摘要，控制 token
- 每轮回答后，大模型返回 JSON：`{ feedback_type, content, should_follow_up, question_type, round_score, round_comment }`
- 输出必须做 JSON parse 校验，失败重试1次，仍失败用兜底逻辑

### 评分算法
- 五维：表达逻辑(25%)、专业深度(30%)、应变能力(20%)、流畅度(15%)、结构完整性(10%)
- 单轮由大模型打分(1-10)，自我介绍轮不计分
- 总分 = 各维度加权平均 × 10（转0-100分制）
- 等级：S(90-100) A(80-89) B(70-79) C(60-69) D(<60)

## 上下文交接机制（重要规则）

**当本会话上下文窗口即将用尽（约剩余 20% 时），或收到用户明确要求时，必须执行以下操作：**

1. 将当前会话的完整进展压缩写入 `docs/HANDOFF.md`（覆盖旧内容，保持单文件精简）。
2. 交接文档必须包含：
   - **当前进度**：已完成/进行中/未开始的开发任务（对应开发文档章节）
   - **最近改动**：本次会话修改了哪些文件、改了什么
   - **下一步计划**：按优先级列出待办
   - **环境事实**：本机已验证/无法验证的事项、启动命令、坑（如 npm 限速、node 路径等）
   - **验证方式**：如何跑冒烟/构建/联调
3. 写入后用简短文字告知用户交接文档已更新，并给出关键摘要。

> 目的：新会话（或新 AI 上下文）读取 `docs/HANDOFF.md` 即可无缝接续开发，无需重复探索代码库。

## 开发优先级

### P0（必须先完成，核心链路）
1. 后端：用户登录、面试创建、回答处理（AI对话）、评分报告
2. 前端：首页、面试配置页、面试进行页、评分报告页
3. AI：系统Prompt、回答处理Prompt、评分报告Prompt
4. 数据库：核心表结构（users, interviews, interview_rounds, score_reports）

### P1（完善体验）
5. 前端：历史列表/详情、统计页、个人中心
6. 后端：岗位库、高频题库、自定义题目
7. 语音：同声传译插件集成、TTS播报
8. 内容安全：微信 msgSecCheck 集成

### P2（大赛加分项）
9. 微信AI生态接入（4个Skill原子接口）
10. 分享海报生成
11. 数据看板图表优化

## 关键约束
- 小程序必须在 2026-10-17 前正式上线
- 不使用"保过""押题"等违规表述，定位为"学习辅助工具"
- 用户对话数据加密存储，支持用户删除自己的数据
- AI输出和用户输入均需内容安全检测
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
cp .env.example .env     # 配置环境变量
npm run dev              # 开发模式（nodemon）
npm run seed             # 导入种子数据
npm start                # 生产模式（PM2）
```

## 参考文档
- 完整产品/技术文档：`docs/开发文档.md`
- uniapp 官方文档：https://uniapp.dcloud.net.cn/
- 微信小程序开发文档：https://developers.weixin.qq.com/miniprogram/dev/framework/
- 微信AI生态接入：https://developers.weixin.qq.com/miniprogram/dev/ai/guide.html
