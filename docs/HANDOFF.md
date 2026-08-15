# 面霸AI — 开发交接文档

> 本文件是会话交接的核心文档：**每次上下文窗口快满时，必须压缩更新本文件**。
> 新会话开始后先读本文件 + `README.md` + `AGENTS.md`。
> 最后更新：2026-08-15

---

## 1. 当前进度总览（对照开发文档 §10）

| 里程碑 | 状态 |
|--------|------|
| 后端全部模块（auth/interview/report/user/position/practice/ai-skill） | ✅ 完成，离线冒烟 PASS |
| 五维评分本地算法 + AI 点评 | ✅ 完成（`server/src/services/scoreService.js`） |
| AI 编排（首题/回答处理/追问/报告生成，全部有兜底） | ✅ 完成（`server/src/services/aiService.js`） |
| 种子数据：15 岗位 × ≥20 高频题 | ✅ 完成（`server/src/data/seed/`） |
| 内容安全（敏感词 + msgSecCheck + 降级放行） | ✅ 完成 |
| 微信 AI 生态 4 个 Skill 原子接口 | ✅ 完成（`server/src/controllers/aiSkillController.js`） |
| 前端 11 页面 + 11 组件 | ✅ 完成 |
| 语音（同声传译录音识别 + TTS 播报，条件编译） | ✅ 完成 |
| 统计页热力图（练习日历） | ✅ 完成（2026-08-15 补齐） |
| 分享海报生成 | ⬜ 未做（P2 加分项，最后再做） |
| 前后端真机/微信开发者工具联调 | ⬜ 进行中（用户正在微信开发者工具验证） |

## 2. 最近改动（2026-08-15 本会话）

1. `client/src/pages/stats/index.vue` — 接入 `calendar-heatmap` 组件（练习日历热力图）。
   - 后端 `/user/stats` 已返回 `heatmap: [{date, count}]`，页面转换为组件所需 `{'YYYY-MM-DD': count}`。
2. `client/src/components/question-bubble/question-bubble.vue` — 修复无效 CSS：`.bubble-header { display: center }` → `display: flex`。
3. `client/scripts/checkSyntax.js` — 硬编码 node 路径改为 `process.execPath`（原路径在其他机器不存在导致脚本挂起）。
4. 语音插件授权保护（2026-08-15）：
   - `client/src/manifest.json` — 移除 `plugins.WechatSI` 声明（测试号/未授权时会报「插件未授权使用」导致无法预览）。
   - `client/src/components/voice-button/voice-button.vue`、`client/src/utils/audio.js` — `requirePlugin` 包 try/catch，插件不可用时优雅降级为文字输入。
   - 已重新构建至 `client/dist/build/mp-weixin`（18:50 左右，无插件版本）。

## 3. 下一步计划（按优先级）

1. **P0「面试中断恢复」入口增强**（文档 §2.2.4）：目前 `interview/index.vue` 的 onLoad 只从本地缓存恢复，首页/历史列表对 `in_progress` 状态面试没有「继续面试」按钮。建议：首页检测到进行中面试时显示「继续上次面试」卡片。
2. **P1 前端「错题/弱项追踪」**（文档 §2.5.3）：后端可在 `scoreService` 生成报告时标记低分题（round_score 总分 < 60 的题），前端历史详情/统计页展示「待强化」列表。当前未实现。
3. **P1 面试进行页 TTS 自动播报体验**：`question-bubble` 已支持 autoSpeak，需在真机验证阈值（避免每轮都播）。
4. **P2 分享海报生成**（文档 §8.2.4）：canvas 绘制报告海报，保存相册。
5. **P2 首页「推荐练习」**（文档 §8.2.1）：基于弱项维度推荐岗位/题型。

## 4. 环境事实与命令

- **本机已装依赖**：`client/node_modules`、`server/node_modules` 均存在；`client/dist/build/mp-weixin` 已构建（2026-08-15 18:43 最新，含热力图）。
- **坑（重要）**：`client/node_modules/.bin` 曾为空（bin 链接丢失）导致 `uni 命令不存在`，`npm install --no-audit --no-fund` 一次修复（+36 包）。若再次遇到 `'uni' 不是内部或外部命令`，重跑该命令即可。
- **构建**：`cd client && npm run build:mp-weixin` → 产物 `client/dist/build/mp-weixin`，用微信开发者工具导入该目录即可预览。
- **后端启动**：`cd server && npm install && cp .env.example .env`（填 `AI_API_KEY`、`WX_APPID/SECRET`）`&& npm run seed && npm run dev`（端口 3000）。
- **前端请求地址**：`client/src/api/request.js` 的 `BASE_URL = http://localhost:3000/api/v1`。微信开发者工具需关闭「域名校验」或用 H5 模式调试（`npm run dev:h5`）。
- **离线冒烟**：`cd server && node scripts/smokeLoad.js`（43 模块 + 路由 PASS）；`cd client && node scripts/checkSyntax.js`（36 文件 PASS）。
- **坑**：
  - Windows PowerShell 不支持 `&&`，用 `;` 分隔。
  - 本机 shell 工具偶发超时（`Missing terminal shell stream event`），命令可能在后台继续执行，用 `Test-Path`/读文件确认结果。
  - 微信开发者工具无法访问 localhost 时，检查「详情 → 本地设置 → 不校验合法域名」。
  - `manifest.json` 中 `mp-weixin.appid` 为占位符 `wx_your_appid_here`，预览需替换为真实 AppID（或微信开发者工具「测试号」）。
  - **同声传译插件（WechatSI）授权**：`manifest.json` 的 `plugins.WechatSI` 声明**已暂时移除**（因测试号/未授权会报「插件未授权使用」）。程序内语音代码已加 try/catch 降级：插件不可用时语音按钮/TTS 自动提示切换文字输入，不影响其他功能开发。**正式上线前必须恢复**：① 微信公众平台 → 设置 → 第三方设置 → 插件管理 → 添加「同声传译」并审核通过；② 在 `manifest.json` 的 `mp-weixin` 下恢复：
    ```json
    "plugins": { "WechatSI": { "version": "0.3.5", "provider": "wx069ba97219f66d99" } }
    ```
    ③ 重新构建。恢复后语音识别与 TTS 播报自动生效。

## 5. 验证清单（微信开发者工具手动验证）

- [ ] 首页：登录 → 统计数据 → 开始面试入口
- [ ] 配置页：选岗位/难度/轮次 → 开始
- [ ] 面试页：首题展示 → 文字回答 → AI 反馈/追问/下一题
- [ ] 完成全部轮次 → 报告页（分数/雷达图/优点/待改进）
- [ ] 历史列表 → 详情回看 → 删除
- [ ] 统计页：趋势图 + 练习日历热力图（新功能）
- [ ] 快速练习：出题 → 文字回答 → AI 点评