# 参与贡献

先说清维护现状：**这是个人项目，单人维护**。我会读 Issue 和 PR，但不承诺响应时间。
提交前请看完下面几段，能省下我们两个人各一小时。

## 动手之前

- 想找 bug / 提新功能：先开 Issue 说清场景与预期，不要直接甩 PR。
- 看到「文档里没有但代码里有」的行为：**以代码为准**，并欢迎顺手改文档。
  `docs/技术设计文档.md` 是 as-built 事实来源，README 只是门面。
- 涉及 UI 的改动，请先读 `client/src/uni.scss` 文件头的六条铁律。
  这个项目的视觉语言是设计系统 v35「纸本朱砂·压印版」，**每页有自己的签名构图**，
  不要把 A 页的样式搬到 B 页。

## 环境

```bash
# 依赖：Node 20+；MongoDB 5+；Redis 7+
docker run -d --name mianba-mongo -p 27017:27017 mongo:7
docker run -d --name mianba-redis -p 6379:6379 redis:7-alpine

cp server/.env.example server/.env      # 至少填 JWT_SECRET / DATA_ENCRYPTION_KEY
cd server && npm install && npm run seed && npm run dev

cd client && npm install
cp .env.example .env                    # 填 VITE_DEV_API_BASE_URL
npm run dev:mp-weixin                   # 产物在 client/dist/dev/mp-weixin
```

没有 MongoDB 也能跑大部分前端逻辑：后端在 DB 不可用时会进降级模式，
业务接口返回 503 而不是挂 30 秒。

## 提交前必须全绿

```bash
cd client
npm run check:all        # 全量守卫（含耗时的 E2E）
npm run check:fast       # 只跑快的那批
```

它等价于 `node ../_tools/run-all-checks.js`，里面钉了 20 多项断言：
设计一致性（旧色/越权胶囊/未知 hex 必须全 0）、图标引用、死胡同页面、
路由与接口契约、异步生命周期、编译产物完整性等。

改 UI 还要跑产物守卫（它们已钉到 v35 基线，改样式前先读断言，别造成假红灯）：

```bash
npm run build:mp-weixin
node ../scripts/check-dist.js
node ../scripts/check-release-artifact.js
```

## 提交信息规范（与仓库历史保持一致）

格式是中文全角方括号 + 类型，**不用** `feat:` / `fix:`：

```
【修复】统计页四宫格在部分机型塌成一列（2×2 网格临界 100%）

范围: client
- 为什么改：真机上容器宽度恰好等于 100%，grid 判定为放不下两列
- 改了哪：.stat-grid 的 minmax 下限由 50% 改为 calc(50% - 8rpx)
- 怎么验证：iPhone SE / 小米 13 真机走查 + check-dist 产物断言
```

- 类型只取：【新增】【修复】【文档】【优化】【重构】【样式】【测试】【杂务】【部署】【回滚】【调整】
- 作用范围写在正文首行（`范围: server` / `范围: client` / `范围: server,client`）
- 破坏性改动在类型后加「·破坏性」
- 涉及口径变更（评分、限额、额度计算）必须在正文写清原因

`.githooks/commit-msg` 会拦不符合格式的提交信息。启用：

```bash
git config core.hooksPath .githooks
```

## 代码风格

- 注释用中文。这个项目大量注释在解释**为什么**（踩过什么坑），不是在复述代码。
  删注释等于删掉未来某个人的救命信息。
- 前端一律 `<script setup>`；小程序特有能力必须 `#ifdef MP-WEIXIN` 包裹。
- 不要引入第三方 UI 组件库、不要用 canvas 画图表（同层渲染会层级最高，遮罩盖不住），
  图表一律手写 SVG 经 `<image>` 渲染。
- 不要为不可能发生的场景加防御代码；边界（用户输入、外部 API）才校验。
- 所有异步必须有错误处理；但**失败要明确失败**——不要用 `|| 60` 这种「给个默认值」
  把故障伪装成正常（历史上真出过事，见 `docs/技术设计文档.md` 的 AI 通道章节）。

## 一个真实的反面例子

AI 调用失败时的兜底：曾经的实现是「主模型失败 → warn 一句 → 静默切备模型」，
结果主通道 token 过期几周都没人发现，用户拿到的全是兜底文案，
界面看起来完全正常。**现在要求**：失败就打 `logger.error` 带 model 与 baseUrl，
由业务层明确接管，绝不在服务层偷偷重试到另一个厂商。
