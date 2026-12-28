# 我的面试小屋（mianba-ai）

**AI 对话式模拟面试 · uni-app 小程序 / H5 / App + Node.js 后端**

选岗位 → AI 面试官多轮追问（语音 / 文字作答）→ 五维评分报告与改进建议。

> 定位：**学习辅助工具**，不含「保过」「押题」类表述。

![Vue 3](https://img.shields.io/badge/Vue-3.4-4FC08D?logo=vuedotjs&logoColor=white)
![uni-app](https://img.shields.io/badge/uni--app-3.0-2B9939?logo=wechat&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

![License](https://img.shields.io/badge/License-Apache--2.0-blue)
![CI](https://github.com/huayuehua15-netizen/mianba/actions/workflows/ci.yml/badge.svg?branch=main)
[![Release](https://img.shields.io/github/v/release/huayuehua15-netizen/mianba?label=release&color=B23A2B)](https://github.com/huayuehua15-netizen/mianba/releases)
[![在线体验](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-api.ddntqts.cn-B23A2B)](https://api.ddntqts.cn/)

| 资源 | 地址 |
| --- | --- |
| 在线体验（H5） | <https://api.ddntqts.cn/> |
| 演示视频 · 2 分 58 秒 | [mianba-demo.mp4](https://github.com/huayuehua15-netizen/mianba/releases/download/v1.0.0/mianba-demo.mp4) |
| 项目介绍 · PDF，3 页 | [我的面试小屋-项目介绍.pdf](https://github.com/huayuehua15-netizen/mianba/releases/download/v1.0.0/mianba-intro.pdf) |
| 自部署指南 | [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md) |
| 更新日志 | [CHANGELOG.md](CHANGELOG.md) |

![我的面试小屋 · 界面预览横幅](docs/screenshots/00-banner.jpg)

> [!NOTE]
> **License**：Apache-2.0，见 [`LICENSE`](LICENSE)；第三方组件、美术形象与题库数据的授权范围见 [`NOTICE`](NOTICE)。
> **安全**：部署到公网前请逐条阅读 [`SECURITY.md`](SECURITY.md)，其中列出 5 个本项目特有的坑。
> **贡献**：见 [`CONTRIBUTING.md`](CONTRIBUTING.md)；行为准则见 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。技术细节以 [`docs/技术设计文档.md`](docs/技术设计文档.md)（as-built 事实来源）为准，本文只是门面。

---

## 项目亮点

多数「AI 面试」demo 是单轮问答加一段 prompt。本项目的差异在于**把一次面试当成有状态的业务流程来做**，并把踩过的坑写进了代码注释：

- **多轮对话状态机**：每轮最多追问 2 次（服务层硬护栏，不依赖模型自觉），追问回答仍计入同一轮；历史只保留最近 3 轮以控制 token；SSE 流式输出。
- **评分不交给模型**：总分由本地加权算法计算（五维均值 × 权重），模型只写点评文案，避免出现「五维全 0、总分 35」这类自相矛盾的报告。
- **字段级加密**：对话内容以 AES-256-GCM 加密落库，支持一键删除全部数据。
- **BYOK 自带模型**：用户填入自己的 Key 即可使用；密钥**只存设备本地、每请求透传，服务端不落库、不写日志**。内置额度只送 5 场面试。
- **统一的设计系统**：纸本朱砂 · 压印版，18 个页面各有构图；无第三方 UI 库，图表全部手写 SVG（不用 canvas，避开小程序同层渲染层级问题）。
- **20+ 条守卫断言**：覆盖设计一致性、图标引用、死胡同页面、接口契约、异步生命周期、编译产物完整性；`npm run check:all` 全绿才允许提交。

## 界面预览

H5 端真实运行截图（`docs/screenshots/`，430 × 932 视口）：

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

> 依次为：首页 / 面试配置 / 语音作答 / 识别回填 / 追问点评 · 评分报告 / 成绩海报 / 历史记录 / 数据统计 / 模型接入

## 技术栈

| 层 | 实现 |
| --- | --- |
| 前端 | uni-app 3.0（Vue 3.4 + Vite 5）+ Pinia；**无第三方 UI 组件库**（图标为 base64 内联 SVG，Lucide 几何）；图表手写 SVG |
| 后端 | Node.js 20+ / Express / Mongoose（MongoDB）/ ioredis（Redis） |
| AI 对话 | OpenAI 兼容 SDK，**单通道** + 业务层兜底；支持每请求覆盖为用户自己的模型（BYOK） |
| 语音 | ASR：原生录音 → 阿里云百炼 `qwen3-asr-flash`；TTS：百炼 CosyVoice 分句并行 + 出题瞬间预合成（**不用**微信同声传译插件，仅企业主体可申请） |
| 内容安全 | 本地敏感词粗筛 + 微信 `security.msg_sec_check`；检测不可用时降级放行并记日志 |
| 并发 | Redis 分布式锁（报告生成 / 面试创建 / 作答）；Redis 不可用时降级放行 |
| 部署 | Docker（`node:20-alpine`）+ Nginx HTTPS 反向代理；无 PM2 |

> [!NOTE]
> 立项文档中曾出现的 ECharts / uView 组件 / 微信同声传译 / 腾讯云 TTS / PM2 / 双通道容灾，**均与当前实现不符**，已按代码更正。

## 快速开始

### 1. 启动依赖服务

```bash
docker run -d --name mianba-mongo -p 27017:27017 mongo:7
docker run -d --name mianba-redis -p 6379:6379 redis:7-alpine
```

### 2. 启动后端

```bash
cd server
npm install
cp .env.example .env
# 至少填写以下三项，否则生产模式拒绝启动：
#   JWT_SECRET           node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
#   DATA_ENCRYPTION_KEY  同上再生成一个；【首次部署就备份，之后不可更换】
#   AI_API_KEY           内置模型通道的 Key（不填也能跑，走兜底文案）
npm run seed              # 导入岗位库 + 高频题库
npm run dev               # 默认 http://127.0.0.1:3000
```

### 3. 启动前端

```bash
cd client
npm install
cp .env.example .env      # 填 VITE_DEV_API_BASE_URL，指向你的后端
npm run dev:mp-weixin     # 产物在 client/dist/dev/mp-weixin，用微信开发者工具打开
# 或 npm run dev:h5       # H5 调试，不需要微信开发者工具
```

> [!TIP]
> 在微信开发者工具中请关闭「不校验合法域名」，并按需勾选 `urlCheck`，否则域名配错时工具不会报错（详见 `docs/技术设计文档.md` 的踩坑章节）。

### 4. 没有微信 AppID 也能运行

在 `server/.env` 中设置 `DEV_MOCK_LOGIN=true`（**仅限开发**，生产环境该值会拒绝启动），所有登录落到同一个本地用户；不配模型 Key 则走兜底文案，流程照样跑通。

## 模型接入（BYOK）与免费额度

> 开源 AI 应用最怕额度被刷爆。本项目的做法是：**内置模型只送 5 场面试，用完引导接入自己的 Key；接入后不限次，且密钥不经过服务端存储。**

### 免费额度

| 项目 | 规则 |
| --- | --- |
| 赠送额度 | 新用户 **5 场**面试，可用 `FREE_INTERVIEW_QUOTA` 调整 |
| 包含内容 | 面试对话、评分、报告与内置语音播报 / 识别（语音不单独扣场次，仅受每分钟接口限流约束） |
| 扣减方式 | 服务端按用户原子扣减；删除数据不会重置，不按日刷新 |
| 每日上限 | `DAILY_INTERVIEW_LIMIT`（默认 `10`），防止单用户刷爆额度 |
| 额度用完 | 界面引导接入自己的模型：接入后对话不限次；语音若未另配百炼 Key，仍走服务端内置语音通道 |

### 接入自己的模型

路径：`我的 → 设置 → 模型接入`

- **5 家国产厂商**：DeepSeek / 通义千问 / Kimi / 智谱 GLM / 豆包，接口均为 OpenAI 兼容，**粘贴 Key 即可**。
- **自定义通道**：填写 `base_url` + `Key` + 模型名，任何 OpenAI 兼容服务都能接。
- **测试连接**：后端用 16 token 真调一次，验证 Key 是否可用。

### 语音也可以自带 Key

TTS 题目播报 + ASR 语音作答识别：

- 选择「通义千问（百炼）」时，**同一把 DashScope Key 同时覆盖对话与语音**（对话走 compatible-mode 端点，语音走原生 `api/v1` 端点），填一次即可。
- 选择其它厂商时，可另外选填一把百炼 Key；留空则语音仍走服务端额度。
- 勾选「语音也用这把 Key」时，「测试连接」会额外合成两个字验证语音通道；对话通过而语音失败会**分开提示**，不影响文字面试。

### 密钥怎么处理

> 这是设计重点，不是免责声明。

| 环节 | 行为 |
| --- | --- |
| 存储 | 只写入本地 storage（`uni.setStorageSync`）；**服务端不建字段、不落库** |
| 传输 | 每次 AI 请求通过 `x-llm-config` 请求头随 HTTPS 透传，用完即弃 |
| 日志 | 服务端日志只记录 `baseUrl` 与 `model`，代码层保证不含 Key |
| 可见性 | 服务端运营者看不到你的 Key：它只在单次请求的内存中被转发给模型厂商，不落盘、不入库、不写日志 |
| 校验 | 只允许 HTTPS，拒绝私网与保留地址段（防 SSRF）；配置非法**明确报错**，不静默退回内置模型 |
| 换设备 | 需要重新填写一次——这是「服务器根本不保存你的 Key」换来的代价，我们认为值得 |

服务端实现见 `server/src/middleware/byok.js`、`server/src/utils/llmPresets.js`、`server/src/utils/llmContext.js`（基于 AsyncLocalStorage 的请求级作用域，AI 调用链任意深度都能读到当前请求的模型配置，**无需改动任何 service 签名**）。

## 环境变量（server/.env）

完整注释见 [`server/.env.example`](server/.env.example)，这里只列容易踩的：

| 变量 | 说明 |
| --- | --- |
| `JWT_SECRET` | 生产环境必须为强随机值，占位值拒绝启动 |
| `DATA_ENCRYPTION_KEY` | 64 位 hex 字段加密密钥，**生成后不可更换**（更换后历史密文全部无法解密） |
| `DEV_MOCK_LOGIN` | 生产环境为 `true` 时进程拒绝启动 |
| `CORS_ORIGINS` | 逗号分隔的白名单；生产环境不配置即拒绝所有跨域请求 |
| `TRUST_PROXY` | 反向代理层数；裸部署须显式写 `false`，否则限流按错误 IP 计数 |
| `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | 内置模型通道（作者额度池） |
| `FREE_INTERVIEW_QUOTA` | 新用户免费面试场数，默认 `5` |
| `DAILY_INTERVIEW_LIMIT` | 每人每日场次上限，默认 `10`（防止单用户刷爆额度） |
| `TTS_API_KEY` | 百炼 Key（TTS 与 ASR 共用一把） |
| `RELAY_SECRET` | 仅在启用 `server/deploy/relay/` 中转时需要 |

> [!IMPORTANT]
> 所有模型密钥只存在于后端环境变量或单次请求的内存中：**不下发前端、不入库、不写日志**。

## 核心业务流程

```
配置面试   → POST /api/v1/interviews             # 建会话 + 生成首题（含 TTS 预合成）
提交回答   → POST /api/v1/interviews/:id/answer  # SSE 流式；模型判断 追问 / 下一题 / 结束
主动结束   → POST /api/v1/interviews/:id/complete
评分报告   → GET  /api/v1/interviews/:id/report  # 五维 + 总分 + 建议
额度查询   → GET  /api/v1/interviews/quota       # 今日限额 + 免费额度剩余 + 是否已 BYOK
连通性测试 → POST /api/v1/llm/test               # 设置页「测试连接」
```

共 27 个接口，统一挂载在 `/api/v1` 下，统一返回 `{ code: 0, message: 'success', data: {} }`。业务错误码 `0 / 400 / 401 / 403 / 404 / 500`，AI 异常 `1001`，内容安全 `1002`。健康检查为 `GET /health`（不在 `/api/v1` 下）。完整清单见 `docs/技术设计文档.md`。

## 五维评分算法

| 维度 | 权重 |
| --- | --- |
| 专业深度 | 3.0 |
| 表达逻辑 | 2.5 |
| 应变能力 | 2.0 |
| 语言流畅度 | 1.5 |
| 结构完整性 | 1.0 |

- 单轮由模型打 1–10 分（自我介绍轮不计分），各维度取有效轮次的均值。
- 加权求和取整即总分（维度均分 1–10 × 权重和 10，数学上等价于百分制）。
- 等级划分：S（≥ 90）/ A（≥ 80）/ B（≥ 70）/ C（≥ 60）/ D（< 60）。
- **总分与五维同源**，不回填模型给出的 `total_score`。

## 容错设计

- 模型输出做 JSON 校验，失败重试 1 次，仍失败则走业务兜底；面试流程不中断。
- 模型未配置或调用失败时明确记录 `logger.error`（带 model 与 baseUrl）并走业务兜底，**不做静默的跨厂商自动切换**——上一版因此让「主通道已过期」伪装成正常，数周无人发现。
- 兜底不得伪造分数：快速练习失败时返回 `score: null` + `fallback: true`，界面显示「本次未能评分」，而不是给个 60 分。
- Redis 不可用时会话降级为内存态（仅影响跨重启续接），分布式锁降级放行。
- 上游 429 / 5xx 识别为过载，转为友好中文提示，不把上游技术文案抛给用户。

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

`client` 可编译为**微信小程序 / H5 / App** 三种形态（`npm run build:mp-weixin | build:h5 | build:app`）。三端功能并非完全等价，差异均由**平台能力**决定，代码中用条件编译显式处理：

| 能力 | 小程序 | H5 | App |
| --- | --- | --- | --- |
| 登录 | 微信 `wx.login` | 设备号匿名登录 | 设备号匿名登录 |
| 语音作答 | ✓（mp3 直传 ASR） | ✓（`MediaRecorder` → 16 kHz 单声道 16-bit WAV → ASR；需 HTTPS / localhost 与麦克风权限） | ✓ |
| 题目播报（TTS） | ✓ | ✓ | ✓ |
| 分享成绩海报 | ✓（保存到相册） | ✓（离屏 canvas 绘制 PNG，浏览器下载到本地） | 入口不出现 |
| 微信 AI 生态原子接口 | ✓ | 不适用 | 不适用 |

> [!NOTE]
> - H5 若需微信身份登录，需要**认证服务号**（个人主体无法申请），因此走匿名设备号：更换浏览器或清除缓存即为新账号，页面中已如实告知。
> - **H5 产物无法用 `file://` 双击打开**（浏览器禁止加载外部 module 脚本），必须经 HTTP 服务访问。详见 [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md)。

## 自部署

见 [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md)：Docker + Nginx + HTTPS、小程序合法域名配置、首次部署必做的密钥备份。

## 部署踩坑记录（真实发生过）

> [!WARNING]
> **容器未挂载宿主目录时，`/app/src` 只是构建镜像时 `COPY` 进去的一次性副本。** 修改宿主机源码**不会**自动生效。2026-10-23 容器从旧镜像重建时，新代码被镜像内的旧代码覆盖，线上静默回退，丢失了限流与每日限额等后续全部改动。

正确的操作顺序（每次修改后端都需要走完）：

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

建议把「容器与宿主机源码 md5 一致性校验」加入部署脚本收尾，防止「以为部署了、其实没进容器」。

## 合规与免责（给 fork 的人）

- 本项目在中国大陆作为**小程序 / App 对外提供服务**时，需自行处理：ICP 备案、生成式 AI / 深度合成相关备案与安全评估、应用类目资质（个人主体不开放「深度合成 - AI 问答」类目，这是本仓库作者的上线阻塞点）、用户协议与隐私政策。
- 代码中的 AI 免责声明、内容安全检测、举报入口属于**实现参考，不构成合规保证**。
- 用户自带模型产生的费用与输出内容，责任由使用方与用户承担，部署方需明示。
- 吉祥物形象与产品名称**不在 Apache-2.0 授权范围内**（见 `NOTICE`），fork 请替换形象并改名。

## License

Apache-2.0 © 2026 The mianba-ai contributors

详见 [`LICENSE`](LICENSE) 与 [`NOTICE`](NOTICE)。

---

如果这个项目对你有帮助，欢迎点一个 ⭐ Star；使用中遇到问题，欢迎提 [Issue](https://github.com/huayuehua15-netizen/mianba/issues/new/choose)。
