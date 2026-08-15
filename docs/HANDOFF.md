# 面霸AI — 开发交接文档

> 本文件是会话交接的核心文档：**每次上下文窗口快满时，必须压缩更新本文件**。
> 新会话开始后先读本文件 + `README.md` + `AGENTS.md`。
> 最后更新：2026-08-16

---

## 1. 当前进度总览（对照开发文档 §10）

| 里程碑 | 状态 |
|--------|------|
| 后端全部模块（auth/interview/report/user/position/practice/ai-skill） | ✅ 完成，离线冒烟 PASS |
| 五维评分本地算法 + AI 点评 | ✅ 完成（`server/src/services/scoreService.js`） |
| AI 编排（首题/回答处理/追问/报告生成，全部有兜底） | ✅ 完成；本轮加超时+无key快速兜底（见 §2） |
| 种子数据：15 岗位 × ≥20 高频题 | ✅ 完成，已实际灌入 Docker Mongo（443 题） |
| 内容安全（敏感词 + msgSecCheck + 降级放行） | ✅ 完成 |
| 微信 AI 生态 4 个 Skill 原子接口 | ✅ 完成（`server/src/controllers/aiSkillController.js`） |
| 前端 11 页面 + 11 组件 | ✅ 完成 |
| 语音（同声传译录音识别 + TTS 播报，条件编译） | ✅ 完成 |
| 统计页热力图（练习日历） | ✅ 完成 |
| **本地环境：MongoDB + Redis（Docker）** | ✅ 完成（见 §2.2） |
| **代码推送 GitHub** | ✅ 完成（`https://github.com/huayuehua15-netizen/mianba.git`，分支 main） |
| 分享海报生成 | ⬜ 未做（P2 加分项，最后再做） |
| 前后端真机/微信开发者工具联调 | ⬜ 进行中 |

## 2. 最近改动（2026-08-15/16 本会话）

### 2.1 Git 推送
- 项目原无 `.git`，`mianba-ai/` 下 `git init` 完成。
- 首次提交 `3638ac1`（108 文件，21225 行），分支 `main`，已推送 `origin`（`https://github.com/huayuehua15-netizen/mianba.git`），工作区干净。
- `.gitignore` 补充排除本地产物：`*.tgz`、`*.tar`、`server/docker-*.log`、`server/redis-*.log`、`server/mirrors.log`、`server/env-probe-result.json`、`server/port3000-result.txt`、`server/hpa706/`。

### 2.2 Docker 环境（MongoDB + Redis）
- `server/docker-compose.yml`：`mongo:7`（27017）+ `redis:7-alpine`（6379），带 healthcheck。
- **关键**：`mianba-mongo` 容器之前是 `Created` 状态（从未启动），`docker start mianba-mongo` 后转为 healthy。
- `npm run seed` 成功：15 岗位 + 443 题写入 Docker Mongo。
- Redis `PING` 返回 `PONG`。

### 2.3 后端 bug 修复：AI 调用无超时控制（`server/src/services/aiService.js`）
- **现象**：无 `AI_API_KEY` 时调用创建面试接口，请求挂起 30s+ 无响应。
- **根因**：`callChat` 用 `openai` SDK 未设超时；空 apiKey 时请求卡在网络层，不快速失败。
- **修复**：
  1. OpenAI 客户端/请求统一加 `timeout: 15000`（15s 超时，对齐文档 §3.1/§3.4）。
  2. `callChat` 入口检查 `config.ai.apiKey`，未配置立即 throw（走兜底流程，不等待网络超时）。
- **验证**：重启后创建面试接口 369ms 返回（之前挂起），兜底生效。

### 2.4 后端真实冒烟结果（API 级，端口 3100）
- `POST /auth/login`：`code=dev_mock` 走开发模拟登录成功（返回 JWT + 用户）；其他 code 因未配 WX_APPID 返回 400（符合预期）。
- `GET /positions`：返回 15 岗位（含题量），MongoDB 数据正常。
- `POST /interviews`：参数校验正常（轮次 3-15），AI 未配置时快速走首题兜底。
- 后端启动命令改为日志落盘：`server/server-run.log`（旧方式 npm start 的 stdout 在终端文件里，易丢）。

### 2.5 新增：API 级全链路冒烟脚本（`server/scripts/apiSmoke.js`）
- 用途：走真实 HTTP（控制器/路由/service/DB 全栈），配合 `scripts/mockAI.js`（Mock OpenAI 兼容服务，端口 8899），在**无真实 AI key** 时验证完整业务链路。
- 覆盖：登录(dev_mock) → 岗位列表(15) → 创建面试(3轮) → 多轮回答(SSE 流式) → 结束面试 → 报告(总分/等级/五维/优点/待改进) → 历史/详情 → 删除。
- 运行：先起 mockAI（`node scripts/mockAI.js`，日志 `mock-ai.log`），再让后端 `AI_API_KEY` 指向 `http://127.0.0.1:8899/v1`（可用环境变量起第二个实例，勿直接改 `.env` 真实 key），最后 `node scripts/apiSmoke.js`。
- 结果：`API SMOKE: PASS/FAIL + 断言明细`，失败退出码 1。
- **注意**：mockAI 的 SSE 响应是非流式的（一次返回完整 JSON），apiSmoke 按 `data:` 行粗解析，够用但非严格 SSE 客户端。

### 2.6 后端加固（本轮修复 2 个真实 bug）
1. **AI 调用超时 + 无 key 快速兜底**（`aiService.js`，见 §2.3 上一轮）：本轮已验证，创建面试 369ms 返回。
2. **轮次上限保护**（`interviewService.js`）：AI（或 mock）在最后一轮仍返回 `next_question` 时，后端此前会**无限扩展轮次**（超出 total_rounds）。已加：`round_number >= total_rounds` 时强制转 `ending` 并结束面试+生成报告（对齐文档 §7.2 状态机"达到总轮次后进入结束流程"）。
3. **评分报告并发竞态**（`scoreService.js`）：强制 ending 分支**异步**触发 `generateReport`，同时前端查 `/report` 又触发一次 → 两次并发 create 撞 `interview_id` 唯一索引 → errorHandler 记"未捕获的错误"（E11000）。已加：create 捕获 11000 时返回已有报告（日志 warn）。
- **最终结果（2026-08-16 凌晨）**：`apiSmoke.js` **30/30 断言全过 → `API SMOKE: PASS`**。全链路（登录→岗位→创建→SSE 回答→强制 ending→报告 S/100→历史→删除）验证通过；后端日志不再有"未捕获的错误"。（另修了 apiSmoke 自身 2 个解析/变量 bug：SSE event/data 配对、reportJson 赋值读取不一致。）
- 诊断脚本 `scripts/diagReport.js`：离线复现 service 层全链路（创建→3轮回答→报告），用于快速定位 service 层问题，不依赖 HTTP。

## 3. 下一步计划（按优先级）

1. **P0「面试中断恢复」入口增强**（文档 §2.2.4）：目前 `interview/index.vue` 的 onLoad 只从本地缓存恢复，首页/历史列表对 `in_progress` 状态面试没有「继续面试」按钮。建议：首页检测到进行中面试时显示「继续上次面试」卡片。
2. **P1 前端「错题/弱项追踪」**（文档 §2.5.3）：后端可在 `scoreService` 生成报告时标记低分题（round_score 总分 < 60 的题），前端历史详情/统计页展示「待强化」列表。当前未实现。
3. **P1 面试进行页 TTS 自动播报体验**：`question-bubble` 已支持 autoSpeak，需在真机验证阈值（避免每轮都播）。
4. **P1 联调推进**：配置真实 `AI_API_KEY`（DeepSeek/混元）后，跑通「创建面试→提交回答→结束→报告」全链路（当前无 key 只能验证兜底路径）。
5. **P2 分享海报生成**（文档 §8.2.4）：canvas 绘制报告海报，保存相册。
6. **P2 首页「推荐练习」**（文档 §8.2.1）：基于弱项维度推荐岗位/题型。

## 4. 环境事实与命令

- **端口**：后端 `.env` 用 `PORT=3100`（3000 被用户其他项目占用）。前端 `client/src/api/request.js` 的 `BASE_URL` 需对齐（当前为 3000，联调时改 3100）。
- **Docker 状态**：`mianba-mongo`、`mianba-redis` 均 healthy；`docker compose up -d`（在 `server/` 下）可重建。
- **后端启动（推荐，日志落盘）**：
  ```powershell
  # 旧进程（如有）：taskkill /F /IM node.exe
  Start-Process -FilePath "cmd.exe" -ArgumentList '/c','cd /d C:\Users\niu\Downloads\面霸AI_完整项目框架_v3\mianba-ai\server && npm start > server-run.log 2>&1' -WindowStyle Hidden
  # 验证：Get-Content server-run.log（看到「面霸AI服务启动成功，端口: 3100」）
  ```
- **本机已装依赖**：`client/node_modules`、`server/node_modules` 均存在；`client/dist/build/mp-weixin` 已构建。
- **坑（重要）**：
  - **PowerShell 不支持 `&&`**，用 `;` 分隔。
  - **PowerShell 传中文 JSON body 会编码错乱**（如 `"校招"` 变 `??` 导致 enum 校验 400）：测试带中文的接口时，把 JSON 写入文件再用 `curl.exe --data-binary @file.json` 发送。
  - 本机 shell 工具偶发超时（`Missing terminal shell stream event`）：命令通常实际执行了，用读文件/`Get-Content` 确认结果，不要盲目重发。
  - `client/node_modules/.bin` 曾为空导致 `'uni' 不是内部或外部命令`，重跑 `npm install --no-audit --no-fund` 修复。
  - 微信开发者工具访问 localhost：详情 → 本地设置 → 勾选「不校验合法域名」。
  - `manifest.json` 中 `mp-weixin.appid` 为占位符 `wx_your_appid_here`，预览需替换。
  - **同声传译插件（WechatSI）**：`manifest.json` 的 `plugins.WechatSI` 声明已暂时移除（测试号/未授权会报错），程序内已 try/catch 降级为文字输入。正式上线前必须恢复：
    ```json
    "plugins": { "WechatSI": { "version": "0.3.5", "provider": "wx069ba97219f66d99" } }
    ```
    并重新构建。
- **离线冒烟**：`cd server && node scripts/smokeLoad.js`（43 模块 + 路由 PASS）；`cd client && node scripts/checkSyntax.js`（36 文件 PASS）。

## 5. 验证清单（微信开发者工具手动验证）

- [ ] 首页：登录 → 统计数据 → 开始面试入口
- [ ] 配置页：选岗位/难度/轮次 → 开始（请求 `PORT=3100`，需先改 `client/src/api/request.js` BASE_URL）
- [ ] 面试页：首题展示 → 文字回答 → AI 反馈/追问/下一题（需配 AI_API_KEY 才有真实 AI 输出）
- [ ] 完成全部轮次 → 报告页（分数/雷达图/优点/待改进）
- [ ] 历史列表 → 详情回看 → 删除
- [ ] 统计页：趋势图 + 练习日历热力图
- [ ] 快速练习：出题 → 文字回答 → AI 点评
- [ ] Docker 重启恢复：`docker compose up -d` 后接口自动恢复（后端无感知重连）