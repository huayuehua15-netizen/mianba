# 我的面试小屋（mianba-ai）

**AI 对话式模拟面试 · uni-app 小程序 / App + Node.js 后端**

选定岗位 → AI 面试官多轮追问（语音或文字作答）→ 生成五维评分报告与改进建议。
定位为**学习辅助工具**，不含「保过」「押题」类表述。

![Vue 3](https://img.shields.io/badge/Vue-3.4-4FC08D?logo=vuedotjs&logoColor=white)
![uni-app](https://img.shields.io/badge/uni--app-3.0-2B9939?logo=wechat&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.2-646CFF?logo=vite&logoColor=white)
![Pinia](https://img.shields.io/badge/Pinia-2.0-F7D336?logo=pinia&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.19-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Nginx](https://img.shields.io/badge/Nginx-HTTPS-009639?logo=nginx&logoColor=white)

![OpenAI 兼容](https://img.shields.io/badge/OpenAI-compatible-412991?logo=openai&logoColor=white)
![阿里云百炼](https://img.shields.io/badge/%E7%99%BE%E7%82%BC-ASR%20%C2%B7%20TTS-FF6A00?logo=alibabacloud&logoColor=white)
![BYOK](https://img.shields.io/badge/BYOK-%E8%87%AA%E5%B8%A6%E6%A8%A1%E5%9E%8B-B23A2B)
![SSE](https://img.shields.io/badge/SSE-streaming-E34F26)
![微信小程序](https://img.shields.io/badge/WeChat-%E5%B0%8F%E7%A8%8B%E5%BA%8F-07C160?logo=wechat&logoColor=white)
![守卫断言](https://img.shields.io/badge/checks-20%2B%20guard%20assertions-B23A2B)

![License](https://img.shields.io/badge/License-Apache--2.0-blue)
![CI](https://github.com/huayuehua15-netizen/mianba/actions/workflows/ci.yml/badge.svg?branch=main)
[![Release](https://img.shields.io/github/v/release/huayuehua15-netizen/mianba?label=release&color=B23A2B)](https://github.com/huayuehua15-netizen/mianba/releases)
![Stars](https://img.shields.io/github/stars/huayuehua15-netizen/mianba?color=B23A2B)
![Forks](https://img.shields.io/github/forks/huayuehua15-netizen/mianba)
![Issues](https://img.shields.io/github/issues/huayuehua15-netizen/mianba)
![Last commit](https://img.shields.io/github/last-commit/huayuehua15-netizen/mianba)
![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)
[![在线体验](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-api.ddntqts.cn-B23A2B)](https://api.ddntqts.cn/)

> **在线体验**：<https://api.ddntqts.cn/>（H5，手机 / 电脑浏览器直接打开，无需安装）
> **演示视频**：[mianba-demo.mp4](https://github.com/huayuehua15-netizen/mianba/releases/download/v1.0.0/mianba-demo.mp4)（2 分 58 秒，含语音播报与作答配音）
> **项目介绍**：[我的面试小屋-项目介绍.pdf](https://github.com/huayuehua15-netizen/mianba/releases/download/v1.0.0/mianba-intro.pdf)（3 页）

![我的面试小屋 · 界面预览横幅](docs/screenshots/00-banner.jpg)

> **License**：Apache-2.0（见 [`LICENSE`](LICENSE)）。第三方组件与**不含在授权范围内的
> 美术形象 / 题库数据**见 [`NOTICE`](NOTICE)。
> **安全**：部署到公网前请逐条读 [`SECURITY.md`](SECURITY.md)，里面有 5 个本项目特有的坑。
> **贡献**：见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。技术细节以
> [`docs/技术设计文档.md`](docs/技术设计文档.md)（as-built 事实来源）为准，本文只是门面。

---

## 为什么值得看一眼

多数「AI 面试」demo 是单轮问答 + 一个 prompt。这个项目的差异点在于**把一次面试
当成有状态的业务流程来做**，并且把踩过的坑全部写进了代码注释：

- **真·多轮对话状态机**：每轮最多追问 2 次（服务层硬护栏，不依赖模型自觉），
  追问回答仍算同一轮；历史只保留最近 3 轮以压 token。SSE 流式吐字。
- **评分不交给模型**：总分由本地加权算法算（五维均值 × 权重），模型只出点评文案。
  避免出现「五维全 0、总分 35」这种自相矛盾的报告——历史上真踩过。
- **数据加密到字段级**：用户对话内容 AES-256-GCM 落库，支持一键删除全部数据。
- **自带模型接入（BYOK）**：用户填自己的 Key 即用，密钥**只存设备本地、每请求
  透传、服务端不落库不写日志**。内置额度只送 5 场面试。详见下文。
- **一套有主张的设计系统**：v35「纸本朱砂·压印版」，18 个页面各有签名构图，
  无第三方 UI 库、图表全部手写 SVG（不用 canvas，避开小程序同层渲染层级问题）。
- **20+ 条守卫断言**：设计一致性、图标引用、死胡同页面、接口契约、异步生命周期、
  编译产物完整性，`npm run check:all` 全绿才允许提交。

## 界面预览

以下均为 H5 端真实运行截图（`docs/screenshots/`，430×932 视口）：

<p align="center">
  <img src="docs/screenshots/01-home.jpg" width="19%" alt="首页 · 评估单" />
  <img src="docs/screenshots/02-config.jpg" width="19%" alt="面试配置：选岗位、定轮数" />
  <img src="docs/screenshots/03-voice.jpg" width="19%" alt="按住说话作答" />
  <img src="docs/screenshots/04-recognized.jpg" width="19%" alt="语音识别结果自动填入输入框" />
  <img src="docs/screenshots/05-followup.jpg" width="19%" alt="多轮追问与即时点评" />
</p>
<p align="center">
  <img src="docs/screenshots/06-report.jpg" width="19%" alt="五维评分报告" />
  <img src="docs/screenshots/07-poster.jpg" width="19%" alt="成绩海报" />
  <img src="docs/screenshots/08-history.jpg" width="19%" alt="历史记录" />
  <img src="docs/screenshots/09-stats.jpg" width="19%" alt="数据统计" />
  <img src="docs/screenshots/10-byok.jpg" width="19%" alt="模型接入（BYOK）" />
</p>

> 首页 / 配置 / 语音作答 / 追问点评 · 评分报告 / 海报 / 历史 / 统计 / 模型接入

## 技术栈

| 层 | 实现 |
| --- | --- |
| 前端 | uni-app 3.0（Vue 3.4 + Vite 5）+ Pinia；**无第三方 UI 组件库**（图标为 base64 内联 SVG，Lucide 几何）；图表手写 SVG |
| 后端 | Node.js 20+ / Express / Mongoose(MongoDB) / ioredis(Redis) |
| AI 对话 | OpenAI 兼容 SDK，**单通道** + 业务层兜底；支持每请求覆盖为用户自己的模型（BYOK） |
| 语音 | ASR：原生录音 → 阿里云百炼 `qwen3-asr-flash`；TTS：百炼 CosyVoice 分句并行 + 出题瞬间预合成。**不用**微信同声传译插件（仅企业主体可申请） |
| 内容安全 | 本地敏感词粗筛 + 微信 `security.msg_sec_check`；检测不可用时降级放行并记日志 |
| 并发 | Redis 分布式锁（报告生成 / 面试创建 / 作答），Redis 挂了就降级放行 |
| 部署 | Docker（`node:20-alpine`）+ Nginx HTTPS 反代；无 PM2 |

> ⚠️ 立项文档里写过的 ECharts / uView 组件 / 微信同声传译 / 腾讯云 TTS / PM2 /
> 双通道容灾，**都与当前实现不符**，已按代码更正。

## 快速开始

### 1. 起依赖服务

```bash
docker run -d --name mianba-mongo -p 27017:27017 mongo:7
docker run -d --name mianba-redis -p 6379:6379 redis:7-alpine
```

### 2. 后端

```bash
cd server
npm install
cp .env.example .env
# 至少填这三项，否则生产模式拒绝启动：
#   JWT_SECRET            node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
#   DATA_ENCRYPTION_KEY   同上再生成一个，【首次部署就备份，之后不可更换】
#   AI_API_KEY            你想用的模型 Key（不填也能跑，走兜底文案）
npm run seed              # 导入岗位库 + 高频题库
npm run dev               # 默认 http://127.0.0.1:3000
```

### 3. 前端

```bash
cd client
npm install
cp .env.example .env      # 填 VITE_DEV_API_BASE_URL 指向你的后端
npm run dev:mp-weixin     # 产物 client/dist/dev/mp-weixin，用微信开发者工具打开
# 或 npm run dev:h5      # H5 调试（不需要微信开发者工具）
```

微信开发者工具里请**关闭**「不校验合法域名」以外的偷懒设置、并按需勾选 urlCheck，
否则域名配错你在工具里看不出来（详见 `docs/技术设计文档.md` 的踩坑章节）。

### 4. 没有微信 AppID 也能玩

`server/.env` 里设 `DEV_MOCK_LOGIN=true`（**仅限开发**，生产该值会拒绝启动），
所有登录落到同一个本地用户；模型 Key 不配则走兜底文案，流程照样跑通。

## 模型接入（BYOK）与免费额度

这是本项目对「AI 应用怎么开源才不被人薅干额度」给出的答案。

**默认策略**：作者提供的内置模型只送 **5 场面试**（`FREE_INTERVIEW_QUOTA` 可调，
在服务端按用户原子扣减，删数据不会重置、不每日刷新）。这 5 场包含面试过程中的
对话、评分、报告与内置语音播报/识别（语音接口本身不单独扣场次，仅受每分钟接口限流约束）。
额度用完，界面引导用户接入自己的模型（接入后对话不限次，语音若未另配百炼 Key 则仍走服务端
内置语音通道）。另有每日场次防刷上限 `DAILY_INTERVIEW_LIMIT`（默认 `10`）。

**用户接入自己的模型**：`我的 → 设置 → 模型接入`

- 预置 5 家国产厂商（DeepSeek / 通义千问 / Kimi / 智谱 GLM / 豆包），
  它们的接口都是 OpenAI 兼容的，**只需粘贴 Key**；
- 也保留自定义通道（手填 `base_url` + `Key` + 模型名），任何 OpenAI 兼容服务都能接；
- 保存前可「测试连接」（后端用 16 token 真调一次，验证 Key 可用）。

**语音也能自带 Key**（TTS 题目播报 + ASR 语音作答识别）：

- 选「通义千问（百炼）」时，**同一把 DashScope Key 自动覆盖对话与语音**
  （对话走 compatible-mode 端点，语音走原生 `api/v1` 端点），填一次就够；
- 选其它厂商时，可另外选填一把百炼 Key 来自带语音；留空则语音仍走服务端额度；
- 勾了「语音也用这把 Key」时，测试连接会额外合成两个字验证语音通道，
  对话通过而语音失败时**分开提示**（你仍能正常文字面试，不该报整体失败）。

**密钥的处理方式**（这是设计重点，不是免责声明）：

| 环节 | 行为 |
| --- | --- |
| 存储 | 只写进小程序本地 storage（`uni.setStorageSync`），**服务端不建字段、不落库** |
| 传输 | 每次 AI 请求通过 `x-llm-config` 头随 HTTPS 透传，用完即弃 |
| 日志 | 服务端日志只打 `baseUrl` 与 `model`，代码层保证不含 Key |
| 可见性 | 开发者（服务端运营者）看不到你的 Key：它只在单次请求的内存中被转发给模型厂商，不落盘、不入库、不写日志 |
| 校验 | 只允许 HTTPS；拒绝私网与保留地址段（防 SSRF）；配置非法**明确报错**，不静默退回内置模型 |
| 换设备 | 需要重新填一次——这是「服务器根本不保存你的 Key」换来的代价，我们认为值得 |

服务端实现见 `server/src/middleware/byok.js`、`server/src/utils/llmPresets.js`、
`server/src/utils/llmContext.js`（AsyncLocalStorage 请求级作用域，
因此 AI 调用链的任何深度都能读到当前请求的模型配置，而**不必改动任何 service 签名**）。

## 环境变量（server/.env）

完整注释见 [`server/.env.example`](server/.env.example)，这里只列容易踩的：

| 变量 | 说明 |
| --- | --- |
| `JWT_SECRET` | 生产必须强随机，占位值拒绝启动 |
| `DATA_ENCRYPTION_KEY` | 64 位 hex 字段加密密钥，**生成后不可更换**（换了历史密文全废） |
| `DEV_MOCK_LOGIN` | 生产为 `true` 时进程拒绝启动 |
| `CORS_ORIGINS` | 逗号分隔白名单；生产不配 = 拒绝所有跨域 |
| `TRUST_PROXY` | 反代层级。裸部署要显式写 `false`，否则限流按错误 IP 计数 |
| `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | 内置模型通道（作者额度池） |
| `FREE_INTERVIEW_QUOTA` | 新用户免费面试场数，默认 `5` |
| `DAILY_INTERVIEW_LIMIT` | 每人每日场次上限，默认 `10`（防单用户刷爆额度） |
| `TTS_API_KEY` | 百炼 Key（TTS 与 ASR 共用一把） |
| `RELAY_SECRET` | 仅在启用 `server/deploy/relay/` 中转时需要 |

**关键约束**：所有模型密钥只存在于后端环境变量或「单次请求的内存」中，
**绝不下发前端、绝不入库、绝不写日志**。

## 核心业务流程

```
配置面试   → POST /api/v1/interviews            # 建会话 + 生成首题（含 TTS 预合成）
提交回答   → POST /api/v1/interviews/:id/answer # SSE 流式；模型判断 追问/下一题/结束
主动结束   → POST /api/v1/interviews/:id/complete
评分报告   → GET  /api/v1/interviews/:id/report # 五维 + 总分 + 建议
额度查询   → GET  /api/v1/interviews/quota      # 今日限额 + 免费额度剩余 + 是否已 BYOK
连通性测试 → POST /api/v1/llm/test              # 设置页「测试连接」
```

共 27 个接口，统一挂载 `/api/v1`，统一返回 `{ code: 0, message: 'success', data: {} }`。
业务错误码：`0/400/401/403/404/500`，AI 异常 `1001`，内容安全 `1002`。
健康检查 `GET /health`（不在 `/api/v1` 下）。完整清单见 `docs/技术设计文档.md`。

## 五维评分算法

权重：表达逻辑 2.5 / 专业深度 3.0 / 应变能力 2.0 / 流畅度 1.5 / 结构完整性 1.0。

- 单轮由模型打 1–10 分（自我介绍轮不计分）；各维度取有效轮次均值。
- 加权求和取整 = 总分（维度均分 1–10 × 权重和 10，数学上等价于百分制）。
- 等级：S(≥90) / A(≥80) / B(≥70) / C(≥60) / D(<60)。
- **总分与五维同源**，不回填模型给的 `total_score`。

## 容错设计

- 模型输出做 JSON 校验，失败重试 1 次，仍失败走业务兜底；面试流程不中断。
- 模型未配置或调用失败 → 明确 `logger.error`（带 model 与 baseUrl）+ 业务兜底，
  **不做静默的跨厂商自动切换**（上一版因此让「主通道已过期」伪装成正常，几周没人发现）。
- 兜底不得伪造分数：快速练习失败时返回 `score: null` + `fallback: true`，
  界面显示「本次未能评分」，而不是给个 60 分。
- Redis 不可用 → 会话降级为内存态（仅影响跨重启续接），锁降级放行。
- 上游 429/5xx → 识别为过载，转成友好中文提示，不把上游技术文案抛给用户。

## 目录结构

```
mianba-ai/
├── AGENTS.md               # AI 辅助开发总指引（本项目大量用它约束 AI 改动）
├── README.md / CONTRIBUTING.md / SECURITY.md / LICENSE / NOTICE
├── client/                 # uni-app 前端（18 页 + 14 组件，全主包）
│   ├── .env.example        # VITE_API_BASE_URL / VITE_DEV_API_BASE_URL
│   └── src/{pages,components,composables,api,store,utils}
├── server/
│   ├── .env.example
│   ├── deploy/relay/       # 可选：微信 AI 生态的中转服务
│   ├── scripts/            # 冒烟 / 诊断脚本
│   └── src/{config,models,controllers,services,routes,prompts,middleware,utils,data/seed}
├── scripts/                # 构建 / 产物守卫 / 密钥扫描（secret-scan.py）
├── _tools/                 # 20+ 条前端与契约守卫（run-all-checks.js 汇总）
└── docs/
    ├── 技术设计文档.md      # as-built 唯一事实来源
    └── SELF-HOSTING.md     # 自部署指南
```

## 本地验证（不依赖外部服务）

```bash
cd server
node scripts/smokeLoad.js    # 离线：所有模块可加载 + 路由装配

cd ../client
npm run check:fast           # 快检守卫（不含耗时 E2E）
npm run check:all            # 全量守卫
npm run build:mp-weixin && node ../scripts/check-dist.js
```

## 多端能力差异（同一套 uni-app 代码）

`client` 可编译到 **微信小程序 / H5 / App** 三种形态（`npm run build:mp-weixin | build:h5 | build:app`）。
功能不是三端完全等价的，差异都是**平台能力**决定的，代码里用条件编译显式处理：

| 能力 | 小程序 | H5 | App |
| --- | --- | --- | --- |
| 登录 | 微信 `wx.login` | 设备号匿名登录 | 设备号匿名登录 |
| 语音作答 | ✅（mp3 直传 ASR） | ✅（`MediaRecorder` → 16kHz 单声道 16-bit WAV → ASR；需 HTTPS/localhost 与麦克风权限） | ✅ |
| 题目播报（TTS） | ✅ | ✅ | ✅ |
| 分享成绩海报 | ✅（保存到相册） | ✅（离屏 canvas 绘制 PNG，浏览器下载到本地） | 入口不出现 |
| 微信 AI 生态原子接口 | ✅ | 不适用 | 不适用 |

> H5 想用微信身份登录需要**认证服务号**（个人主体拿不到），所以走匿名设备号：
> 换浏览器或清缓存会是一个新账号，页面里已如实告知。
>
> 另外提醒：**H5 产物无法用 `file://` 双击打开**（浏览器禁止加载外部 module 脚本），
> 必须经 HTTP 服务。详见 `docs/SELF-HOSTING.md`。

## 自部署

见 [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md)（Docker + Nginx + HTTPS +
小程序合法域名 + 首次部署必做的密钥备份）。

## 部署踩坑记录（真实发生过）

**容器没挂宿主目录，`/app/src` 是构建镜像时 `COPY` 进去的一次性副本。**
改宿主机源码**不会**自动生效。2026-10-23 容器从旧镜像重建时，新代码被镜像里的
旧代码覆盖，线上静默回退，缺失限流与每日限额等全部后续改动。

正确顺序（每次改后端都要走完）：

```bash
# 1) 上传源码 → 2) 容器内语法预检 → 3) docker cp 同步进容器 → 4) 重启并比对 md5
docker cp /srv/mianba/src/. app:/tmp/_check/
for f in $(find /srv/mianba/src -name '*.js'); do
  rel=${f#/srv/mianba/src/}
  docker exec app node --check /tmp/_check/$rel || echo "语法错误: $rel"
done
docker cp /srv/mianba/src/. app:/app/src/
docker restart app
```

把「容器与宿主机源码 md5 一致性校验」加进部署脚本收尾，能防住
「以为部署了、其实没进容器」。

## 合规与免责（给 fork 的人）

- 本项目在中国大陆作为**小程序/App 对外提供服务**，需要自行处理：ICP 备案、
  生成式 AI / 深度合成相关备案与安全评估、应用类目资质（个人主体不开放
  「深度合成-AI 问答」类目，这正是本仓库作者的上线阻塞点）、用户协议与隐私政策。
- 代码里的 AI 免责声明、内容安全检测、举报入口是**实现参考，不是合规保证**。
- 用户自带模型产生的费用与输出内容，责任在使用方与用户；部署方需明示。
- 吉祥物形象与产品名称**不含在 Apache-2.0 授权范围内**（见 `NOTICE`），
  fork 请替换形象并改名。

## License

Apache-2.0 © 2026 The mianba-ai contributors

详见 [`LICENSE`](LICENSE) 与 [`NOTICE`](NOTICE)。
