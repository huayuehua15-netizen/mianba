# 核心三页 UI/UX 与动效打磨（v32）

> 范围：`pages/index/index.vue`（首页）、`pages/interview-config/index.vue`（面试配置）、
> `pages/quick-practice/index.vue`（快速练习）。
> 约束：单色极简（无彩色 / 无重阴影）、按压只走 `hover-class`、动效落在
> `$motion-fast|base|slow` + `$ease-out` 刻度内、尺寸 rpx、左右留白 `$page-padding`。
>
> 自检：`check-style.js` 三文件 SASS OK；`check-vue-script.js` 三文件
> SFC 解析 + script + 模板编译全部通过；`check_hover_audit` / `check_touch_target` /
> `check_ui_polish` / `audit_timers` / `check_dead_end` / `check_async_lifecycle`
> 均恢复到改动前基线（无新增问题）。

---

## 一、动效（共 11 条）

### 首页

**`pages/index/index.vue:130` — 快速练习入口条 `d3` → `d4`；`:142` 热门岗位 `d4` → `d5`；`:179` 最近面试 `d5` → `d6`**
入场序列原本**断档**：`d3` 被用了两次（「继续面试」条 + 「快速练习」条，两者互斥时看不出来，
同时出现时同一帧一起进场），随后 `d4`/`d5` 紧排，而 `d6` 从未使用。
现改为 hero→metrics→resume→quick→hot→recent 逐一递进，六档延迟全部用满。
意义：首屏是一份有阅读顺序的信息，不是一堆同时糊上来的卡片。

**`pages/index/index.vue:554` — 顶部 header 内缩 4rpx 撤掉**
`padding: 16rpx 4rpx 32rpx` 让头像/问候左缘落在 52rpx，而同页 `.metrics`/`.resume`/
`.sub-action` 都在 48rpx。同一屏两条左缘基线，眼睛能看出"错半个像素"。
配置页 `.cfg-mark` 也在 48rpx。现统一到 48rpx。

**`pages/index/index.vue:1114` — `.hot-inner` 左右 4rpx 内缩撤掉**
同一类问题：横滑卡片左缘被推到 52rpx，与上方各组内容不齐。卡片按压是
`scale(0.985)` 向内缩、且无外阴影，不需要左右呼吸位。

**`pages/index/index.vue:888` — `.meter-cursor` 的 `left` 过渡 `0.36s` → `$motion-base`**
仪表游标原本挂 `$motion-slow`。但这张卡是首屏骨架屏**原地替换**出来的：
数据到达那一刻游标要凭空跳到目标位，0.36s 缓出读作"卡了一下才滑过去"，
比数据本身到得还慢。改 `0.24s` 与 hero 入场同速，"数字出现 + 游标就位"成为同一次动作。

**`pages/index/index.vue:355` — 平均分接入 `useCountUp`（与统计页逐项对齐）**
这是本轮收益最高的一条。统计页的 `avgScore` 走 `useCountUp(duration 1000, decimals 1,
fps 32, delay 0)`，而首页**同一角色、同一区块主角**的 72rpx 巨数字是直接插值硬贴的 ——
数据到达那一帧从「—」瞬间跳成「82.4」，几十 rpx 的墨块面积凭空出现，读作"闪了一下"
而不是"读出来了"。现参数与统计页逐项一致，两个 tab 里这个数字的滚动节奏完全相同。
（原 `avgDisplay` computed 已并入，删掉避免留死代码。）

**`pages/index/index.vue:1012` — `.sub-icon` 呼吸光晕从 `box-shadow` 动画改为伪元素 `opacity` 动画**
原实现直接对 `.sub-icon` 的 `box-shadow` 做 keyframes。`box-shadow` 的 blur/spread
变化**每帧都要重新 rasterize**，而这段动画是 3.6s 无限循环、挂在 tabBar 首屏上的 ——
等于首屏常驻一个持续重绘源。本文件里 `.resume-dot` 早就因同一原因改成伪元素方案，
这里漏改了一处。现 `box-shadow` 静态不变、光晕挪到 `::before` 只动 `opacity`
（合成层运算，不触发重排重绘），视觉上仍是"一呼一吸"。
顺带把 `linear-gradient(180deg, #333, #161616)` 归位为 `$ink-gradient`（基座 155° 三色配方）。

**`pages/index/index.vue:63` — `.hero-cta` 上的 `hover-class` 撤掉，按压统一由 `.hero` 承担**
点击目标是整张 hero 卡（`@click` 在父级），而小程序里**触摸子节点会连带触发父节点的
`hover-class`**。原写法会同时跑两套按压：父级 `hero-press`(0.85/0.985) 叠加子级
`hover-press-strong`(0.85/0.985) ≈ 0.72/0.97 —— 按一下"缩两格"。
箭头右探的反馈改由父级驱动（`:826` 的 `.hero-press .hero-cta-arrow`）。

### 面试配置

**`pages/interview-config/index.vue:445` + `:817` — 选岗后的确认反馈（新微交互）**
原实现里 `pickPosition` 同一个 tick 既写入岗位名、又把 `expanded` 置 false ——
整个目录面板瞬间消失，而"被点的那一格变黑"（`.position-tile.active` 的墨材质 + `chipPop`）
**一次都没被人看见**。用户唯一能确认"选上了"的证据，是收起来之后选择器里那行字换了 ——
一次静默的文字替换。现在给那行字补一次 0.24s 的轻推（`translateY(6rpx)` + 淡入），
把"换成了"讲清楚。用 `ref` + 定时器驱动（非 `:key` 重挂，见下方"未实施"一节），
`onUnmounted` 里清定时器。

**`pages/interview-config/index.vue:846` — `.position-expanded` 补容器入场**
原先只有下方 `.position-tile` 有 stagger（`tileIn`），分类分段控件那一整条是**硬闪出来**的 ——
面板一展开，先是灰底分段条"啪"地出现，然后方格才逐个浮上来，两层节奏打架。
给容器一个 `$motion-fast` 纯淡入，让"面板开了"先发生、方格错落跟在其后，合成一层。

**`pages/interview-config/index.vue:951` — `.position-tile` 入场 `0.34s` + 自定义曲线 → `$motion-base` + `$ease-out`**
`0.34s` 与 `cubic-bezier(0.16, 1, 0.3, 1)` 是全站唯一一处越界刻度。方格阵列属于
"出现即到位"的批量内容，`0.24s` 比 `0.34s` 更干净 —— 78 个格子里最慢的那颗原先要等
288ms 延迟 + 340ms 动画。

### 快速练习

**`pages/quick-practice/index.vue:28`/`:187`/`:547` — 换题补一次入场（新微交互）**
原实现换题是纯文字替换：旧题消失、新题出现，中间零过渡，整个动作读作页面闪了一下。
现在新题落地时给卡片一次 8rpx / 0.24s 的轻推，**只动 `transform` 不动 `opacity`** ——
卡片里的 `.q-content` 自己有一条 0.45→1 的 opacity 过渡，两层 opacity 相乘会让题面
先暗一次再亮一次，读作闪帧。

**`pages/quick-practice/index.vue:97` — 结果卡三段错落入场（`d1`/`d2`/`d3`）**
原实现整卡只挂了一个 `.anim-in` —— 分数、点评、优点、建议、操作五块内容**同一帧整块淡入**，
读者在它稳定之前抓不到"先看哪"。分数是本页的结论，应第一个落定；优点/建议是支撑材料，
跟随其后。延迟复用全局 `.anim-in.d1~d3`（30/60/90ms），不另造数字。

**`pages/quick-practice/index.vue:38`/`:524` — 换题中图标持续旋转**
「换题中…」原本把 icon 用 `v-if` 直接摘掉，卡片上唯一的"在动"线索消失了 ——
而 AI 出题要 1~3 秒，这段时间界面完全静止。现改为图标常驻 + 旋转（0.9s/圈，
与 `loading-overlay` 同档节奏），视觉重量不变。

**`pages/quick-practice/index.vue:49`/`:542` — 换题期间旧题压暗至 0.45**
原实现点「换一题」后，卡片上的题面**一动不动**（只有右上角小字变了），用户容易以为
没点上，或把还亮着的旧题当成新题读。压暗是"这块内容正在被替换"的信号，与
`.q-refresh` 的文案同步，0.24s 过渡。

---

## 二、交互（共 7 条）

**`pages/index/index.vue:119` — 「继续面试」条 `hover-press-strong` → `hover-press`**
它是一张 60rpx 高的浅灰条，不是 hero 大卡。`-strong` 是给"占半屏的大体量元素"的刻度
（见 uni.scss v29 注释），用在这条上读作"没按到"。

**`pages/index/index.vue:560` — `.user-info` 补 `transition`**
本行挂了 `hover-class="hover-press"`（scale + opacity 双改），却**没有声明 transition** ——
按下去是"啪"地瞬切，松手也是瞬切。同页头部齿轮、快速练习入口条、热门岗位卡都有过渡，
只有这个"点头像"的主入口是硬的。

**`pages/index/index.vue:1187` — `.load-error`（错误态 + 未登录引导）补 `transition`**
整块都是重试热区，挂了 `hover-class` 却无过渡，与上条同类漏网。

**`pages/index/index.vue:161` — 热门岗位卡 `hover-start-time="0"`**
产物列表在横滑区域内。微信默认 `hover-start-time` 是 50ms，滚动时会产生按压误触发；
全站既有约定是「滚动列表内设 0」（见 `pages/history/index.vue:26` 同类写法）。

**`pages/interview-config/index.vue:177`/`:1148` — 轮次步进器到达边界时给出禁用态**
原先 3 轮时再点「−」、15 轮时再点「＋」都是**静默无反应**（`changeRounds` 里
`next` 超界直接 return）—— 按钮外观与可点时完全一样，用户读到的不是"到头了"
而是"点了没反应"，于是反复连点。现在到界的按钮自动变灰（`$bg-fill-strong` + `$text-4`），
`hover-class` 同时置 `none`。字色补了 transition，避免黑→灰瞬切（`:1132`）。

**`pages/interview-config/index.vue:89` — 岗位方格 `hover-start-time="0"`**
同首页热门岗位：78 格的阵列本身可滚动，需要即时响应。

**`pages/quick-practice/index.vue:616` — `.submit-btn` 补 `transition`**
本按钮挂了 `hover-class="hover-press"`，却没有声明 transition —— 按下去与回到可用态
都是一次瞬切。全站其它主按钮（`.btn` / `.start-btn` / `.lg-btn`）都声明了，只有这里漏。

---

## 三、布局（共 5 条）

**`pages/index/index.vue:639` — hero 下边距 `40rpx` → `$sp-6`(48rpx)**
基座第 4 条「区块间距 ≥48rpx」。hero 是首屏最大的块，却比下方"栏与栏"的 48rpx 还紧，
视觉上 hero 与数据区黏成一块。

**`pages/index/index.vue:983` — `.resume-sub` 单行截断**
岗位名是自由文本（78 个岗位里有「专升本-计算机科学与技术」这类长名）。原样换行会把
这条 60rpx 高的条撑成两行，右侧「继续」被推得上下不居中。

**`pages/index/index.vue:1162` — `.hot-name` 截断到 2 行**
卡片是定宽 220rpx 的横滑卡，`.hot-index` 又绝对定位压在右上角。不截断时长名会撑到 4 行，
同一排卡片高度被最高的那张拉齐，短名卡片下半截全是空白 —— 一排里出现三种卡高。

**`pages/index/index.vue:543` — `.page` 的 `padding: 0 48rpx 48rpx` → `0 $page-padding $sp-6`**
数值不变（48 = 48），改为引用基座变量，避免下一次刻度调整时本页漏跟。

**`pages/interview-config/index.vue:1279` — `.start-btn.disabled` 字色 `$text-4` → `$text-3`**
`#C8C8C8` on `#EBEBEB` = **1.4:1**。这正是 `App.vue` 的 `.btn-primary.disabled` 在
v24 已经修过的同一个缺陷（其注释原文：「读作界面坏了，而不是还没选岗位」）。
本页是当时漏改的两处之一，于是同一颗「开始面试」按钮在「未选岗位」和「额度耗尽」
两种禁用成因下，与首页主按钮的灰不是同一档灰。

---

## 四、一致性（共 5 条）

**`pages/quick-practice/index.vue:623` — `.submit-btn.disabled` 字色 `$text-4` → `$text-3`**
同上条。禁用态在按钮上的字是「获取 AI 点评」—— 用户必须读得出来才能理解"为什么点不动"。

**`pages/interview-config/index.vue:736` — `.cfg-no` 改用 `@include mono-index`**
与首页 `.section-title-no`、快速练习 `.section-index` 是同一个"栏目编号"角色。
此前本页手写 `600` 字重、缺 `font-variant-numeric`，与那两处的 `700` + `tabular-nums`
是三份拷贝，跨页切换时编号的粗细会跳一档。

**`pages/interview-config/index.vue:878` — `.cat-tab` 字号 `25rpx` → `$font-sm`(24rpx)**
`25rpx` 是全站唯一一处 `.cat-tab` 专属字号（紧挨的 `.type-tab` 是 26rpx、全局 `.chip`
也是 26rpx）。同一屏两种 chip 字号差 1rpx，读起来像没对齐。归到 `$font-sm`：
分类是次级筛选项，比岗位格(26rpx)低一档更合理。

**`pages/index/index.vue:826` — `.hero-press .hero-cta-arrow` 替代 `.hover-press-strong .hero-cta-arrow`**
原选择器依赖的 `hover-class` 已随双套按压问题一起撤除，不改这里箭头右探会**静默失效**
（这正是它在 v28→v31 两次改动中反复失效的同一个坑：选择器前缀必须与模板上真实挂的类一致）。

**三页禁用态收敛为同一配方**
`$bg-fill-strong` 底 + `$text-3` 字 + `box-shadow: none`，与 `App.vue` 的
`.btn-primary.disabled` 完全一致。此前三个主按钮（首页无、配置页 `$text-4`、
快速练习 `$text-4`）各写一遍。

---

## 五、建议但未实施

**1. 首页 hero 与「我的」页 hero 的按压刻度仍不统一**
`.hero-press`（本地类）与 `.hover-press-strong`（全局类）参数完全一致，但前者多带了
一条 `box-shadow` 收浅。若要彻底收口，需把「我的」页 hero 也改成本地类 —— 但
`.hero-press` 是本页私有，跨页复用需先把它提到 `App.vue`，属于全局样式改动，
超出本次三文件权限，且会牵动 `check_hover_audit` 的判定基线。**建议单独立项。**

**2. 快速练习的 `loading`（点评中）没有乐观骨架**
点「获取 AI 点评」后按钮文案变「点评中…」，但结果卡位置在 2~8 秒里是空白。
可加一个结果卡骨架（`.skeleton` 已在 App.vue 就绪，全项目目前仍零使用）。
**未实施原因**：需要预设结果卡内部结构（分数 / 点评 / 两个分区）的精确高度，
而我无法在本沙箱跑 uni 构建、无法目视校验真机排版；骨架高度猜错会让"长出来"
变成"跳一下"，反而比现在的空白更差。建议在能真机预览的环境里做。

**3. 配置页「今日额度」耗尽时，开始按钮的禁用原因不够显眼**
现有 `.quota-hint.empty` 已转 `$danger` 并加粗，但按钮本身只是变灰，用户未必把
"灰按钮"和"上方一行小字"联系起来。可考虑按钮文案直接改为「今日次数已用完」。
**未实施原因**：涉及业务文案与交互契约（后端 429 兜底路径也走同一按钮），
改动需同步 `docs/技术设计文档.md` 的错误契约，超出纯 UI 打磨范围。

**4. 首页 `.greeting` 42rpx/800 与 `.page-head-title` 56rpx/900 是两套页头语言**
首页是自定义导航页（`navigationStyle: custom`），其余页是原生导航栏，两者本就可以不同。
但问候语与「快速练习」这类页面标题如果将来想统一，需要先统一"首页到底算不算有一个页头"。
**未实施原因**：这是设计决策而非缺陷，本次不擅自改。

**5. 换题入场用 `ref` + 定时器而非 `:key` 重挂**
`:key="question"` 写法更 CSS-native，但小程序端 vdom 的 key 行为跨基础库不一致，
且换题期间卡片本就不该卸载（否则题目区会塌一下）。定时器方案行为可预期，
代价是多两条 `setTimeout`（已在 `onUnmounted` 清理）。若后续确认目标基础库
key 行为稳定，可迁移。

---

## 六、验证记录

```
node scripts/check-style.js                  # TARGET_PAGE=三页 → SASS OK ×3
node scripts/check-vue-script.js 三文件       # 全部通过（SFC + script + 模板）
node _tools/check_hover_audit.mjs            # 3 处，均为改动前既有（mask 类，非本次范围）
node _tools/check_touch_target.mjs           # FAIL 0 / WARN 1（.header-settings，既有且已用 ::after 补足）
node _tools/check_ui_polish.mjs              # 1 处（share-poster，非本次范围）
node _tools/audit_timers.mjs                 # 新增定时器均有 clearTimeout + onUnmounted
node _tools/check_dead_end.mjs               # 两页「失败分支:有 出口:有」
node _tools/check_async_lifecycle.mjs        # 全部具备存活守卫
```

> 注：`run-all-checks.js` 在本沙箱内不可用（它 spawn 子进程，触发 `spawn EPERM`），
> 故按任务要求逐个直接运行上列脚本。
>
> 另：调试过程中曾两次触发 `check_touch_target` 误报（`.hero 30×30`）。
> 原因是该脚本的正则 `\.hero(?![-\\w])[^{]*\{` 会跨越 `/* ... */` 注释匹配 ——
> 我在 CSS 注释里写的 `.hero` 字面量被当成了选择器。改写注释措辞后恢复基线。
> 这是脚本的既有脆弱点，建议后续给它的 CSS 扫描加一步注释剥离（`check_ui_polish.mjs`
> 已有 `stripBlockComments`，可直接借用）。
