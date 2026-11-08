# UI 打磨报告 · v32 跨页一致性收口 + 通用组件打磨

> 范围：`client/src/App.vue`、`client/src/uni.scss`、`components/{confirm-sheet,loading-overlay,empty-state,interview-card}`、`pages/{settings,about,help,privacy,agreement}`
> 基线提交：工作区已含其他成员的并行改动；本报告只列**本人**改动的 11 个文件。
> 行号均为**改动后**的当前行号。

---

## 0. 守卫基线（改动前 / 改动后一致）

| 守卫 | 改动前 | 改动后 |
|---|---|---|
| `node scripts/check-style.js` | exit 0 | **exit 0** |
| `node scripts/check-vue-script.js` | exit 0 | **exit 0** |
| `node _tools/check_ui_polish.mjs` | exit 0，1 处（share-poster:700，非本人文件） | **exit 0，同一处** |
| `node _tools/check_touch_target.mjs` | exit 0，FAIL 0 / WARN 1（index `.header-settings`） | **exit 0，FAIL 0 / WARN 1，同一处** |
| `node _tools/check_hover_audit.mjs` | exit 0，3 处（medal-unlock / custom-questions / profile-edit 的 `.mask`） | **exit 0，同一 3 处** |

> 三个"非零条目"都是改动前既有的、且文件都不在本人的写权限范围内。**没有新增任何一条**，也没有让任何一条变差。

补充自检（不在要求清单内，但改了 5 个页面与 4 个组件，必须验）：
用进程内 `sass.compileString` 逐个编译 `App.vue` + 5 个页面 + 4 个组件的 `<style lang="scss">`，全部 `OK`；
用 `@vue/compiler-sfc` 编译全部 9 个 `.vue` 的 script + template，全部通过。

---

## 1. 全局反馈组件

### 1.1 `confirm-sheet` —— 只有进场没有退场（最高价值修复）

**问题（实测代码）**：模板原本是 `v-if="visible"`。父级把 `visible` 置 false 的瞬间整棵 DOM 被移除，
CSS 里哪怕写了退场过渡也**没有载体可播**。用户看到的就是「点开有滑出、关闭瞬间消失」。

修法不发明新机制，照搬本仓库 `medal-detail.vue` / `day-detail-sheet.vue` 已验证的自管挂载模式。

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `confirm-sheet.vue:31` | `v-if="visible"` → `v-if="mounted"` | DOM 生命周期交给组件自己，父级置 false 时不再立即卸载 |
| `confirm-sheet.vue:33` | 遮罩加 `:class="{ 'cs-in': active }"` | 类切换驱动 transition，进出场共用一组声明 |
| `confirm-sheet.vue:41` | 抽屉加 `'cs-sheet-in': active` | 同上 |
| `confirm-sheet.vue:120-192`（script） | 新增 `mounted` / `active` 状态机：`openSheet()`(`:141`)、`finishExit()`(`:150`)、`requestClose()`(`:161`)、`watch(visible, immediate)`(`:173-193`)、`onUnmounted`(`:195`) | 入场「先挂载初态 → 20ms 后转终态」；退场「转初态 → 380ms 后卸载」 |
| `confirm-sheet.vue:174-190` | `watch` 的关闭分支补 `clearEnter()` | **真实竞态**：`openSheet` 是「挂载 + 20ms 后 active=true」。若父级在这 20ms 窗口内把 `visible` 置回 false（快速连点开→关），不清进场定时器的话，它会在退场开始后把 `active` 又设回 true —— 抽屉「关到一半自己升回去」才被卸载。`requestClose` 已有 `clearEnter()`，但父级直接改 `visible` 这条路绕过了它 |
| `confirm-sheet.vue:216-240` | `animation: csFade/csUp` → `opacity/transform` + `transition` | keyframes 只在插入时播一次，无法承载退场 |
| `confirm-sheet.vue:398-415` | light 变体同步改造（`csPop` keyframes → transition） | light 也是同一个组件，不能只修一半 |

**副产物（同时修掉的真实缺陷）**：

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `confirm-sheet.vue:222` vs `:237` | 遮罩时长 `$motion-base`(240ms) → 与抽屉同为 `$motion-slow`(360ms) | **原实现遮罩 240ms、抽屉 360ms**：退场时遮罩先淡完、抽屉还挂在半空，最后一帧露出底层页面 —— 这正是"生硬消失"里最刺眼的那一下。现在两者同起同落 |
| `confirm-sheet.vue:83-88` + `:383-391` | 确认键新增 `busy` 态：左侧 24rpx 旋转点 + 文案换 `loadingText` | 注销/清空数据都要走一次网络，此前确认键毫无反馈，用户会再点两次 |
| `confirm-sheet.vue:184-189`（script） | `onConfirm`(`:191-195`) 在 `busy` 时直接 return | 不依赖父级的兜底判断，组件自身保证不重复提交 |
| `confirm-sheet.vue` props | 新增 `busy`(默认 false) / `loadingText`(默认「处理中…」) | **默认 false ⇒ 3 个既有调用点行为完全不变**，零回归 |

> `catchtouchmove` 防穿透：**原本就齐全**（遮罩 + 抽屉本体双挂），已核对与 `medal-detail` 同一套三层防护，未改动。
> 取消/确认的主次层级：原本就是「浅填充取消 + 灰→黑/红升起的确认」，语义正确，仅把裸色值换成 `$bg-fill` / `$bg-fill-strong` / `$text-1` / `$danger`。

### 1.2 `loading-overlay` —— "分阶段文案切换"的动画从来没生效过

**结论先说**：这个组件**不存在**"闪一下"的问题，不需要最小展示时长或延迟挂载。理由见下表（三个调用点全是长耗时）。
真正会闪的是 settings 页那两个原生 `uni.showLoading`，已在 1.4 处理。

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `loading-overlay.vue:18` | `<text class="loading-title" :key="currentTitle">` | **原注释是错的**：它写「Vue 在 currentTitle 变化时会重跑该节点的 animation，所以只加 CSS 就够」。实际上同一节点改文本**不会重建节点**，CSS 动画不会重播 —— 第一段文案进场播一次，之后 stages 换字全是硬切。加 `:key` 强制重建该文字节点 |
| `loading-overlay.vue:10` | 根节点加 `catchtouchmove="noop"` | 全屏遮罩期间底层页面仍在，滑动会带动背景滚动（遮罩看着静止、背后在动 = "卡住"）。与 confirm-sheet / medal-detail 做法对齐 |
| `loading-overlay.vue:19-21`（script 注释） | 新增「关于闪一下的核查结论」段落 | 记录三个调用点的实测时长窗口，避免后人重复排查同一件事 |
| `loading-overlay.vue` 样式 | 裸值 → 令牌：`#FFFFFF`→`$bg-page`、`#1A1A1A`→`$ink`、`32rpx/24rpx`→`$font-lg/$font-sm`、`font-weight:700`→`$weight-bold`；`inset: -20rpx` → 四个方向显式写 | `inset` 简写在部分小程序基础库上不吃；其余为设计令牌化，值不变 |
| `loading-overlay.vue` `titleIn` | 时长 `0.36s` 字面量 → `$motion-slow` | 与全站动效刻度同源 |

**关于"是否被 anywhere 使用"**：3 处，全部显式 import（非全局注册）——
`pages/interview/index.vue:299`（`isGenerating`，生成报告 6~25s）、
`pages/interview-config/index.vue:250`（`starting`，同步生成首题，AI 最长 60s）、
`pages/report/index.vue:5`（`showLoading`，轮询期恒真直到报告就绪或轮询耗尽）。
三个窗口都远大于任何"最小展示时长"，故**故意不引入延迟挂载**——那只会让每次都快 200ms 的操作变慢。

**退场仍不做淡出**（保留原设计意图并强化注释）：本组件的核心契约是「redirectTo 前不隐藏、随页面销毁消失」。
提前淡出会露出被 `resetInterview` 清空的底层页面，那比硬消失更糟。

### 1.3 `empty-state`

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `empty-state.vue:18` + `:68-73` | `.empty-slot` 去掉 `margin-top: 36rpx`，改由插槽内容自带 | 现网 4 个调用点（history / index / positions / custom-questions）**全都没传插槽**，于是每个空态下面都挂着一块 36rpx 的纯空白，点不动也调不掉。三页空态因此整体偏下 |
| `empty-state.vue:8-17`（模板注释） | 写明为什么**不**用 `$slots.default` 判定 | uni-app 在 mp-weixin 上把 `<slot>` 编译成 WXML 原生 slot，运行时 `$slots` 是否被填充依赖版本；判错时**未来第一个真正传插槽的调用方会静默丢内容**，比多留 36rpx 严重得多。改让留白由内容自己承担，零魔法零风险 |
| `empty-state.vue` 样式 | 嵌套 SCSS 拍平 + 裸值 → `$font-md` / `$weight-medium` / `$text-2` | 值不变，仅写法收敛 |

**"有没有页面各写一份"**：有 —— `pages/interview/index.vue:56` 手写了一个 `.empty-state`（CSS 在 `:1623` 起），
**不再是固定 IP 形象 + 一句话**的统一语言。这属于 `pages/*` 归属他人，已列入第 4 节。

### 1.4 `settings` 页的原生 `showLoading`（顺带修掉的第三套加载语言）

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `settings/index.vue:246-247` / `:259-260` | `confirm-sheet` 传 `:busy="deletingAccount"` / `:busy="clearingData"` | 见下 |
| `settings/index.vue:551` | 新增 `const clearingData = ref(false)` | `deletingAccount` 原本就有，`clearingData` 是新补的对应状态 |
| `settings/index.vue:601-604` | 注销：删掉 `uni.showLoading({title:'正在注销…', mask:true})` / `uni.hideLoading()` | ①原生胶囊浮在自己刚打开的底部抽屉**之上**，同一动作出现两层弹层，层级读不出来；②它盖住的正是用户刚点的那个确认键；③本项目加载语言是 loading-overlay（IP + 三点），原生胶囊是第三套 |
| `settings/index.vue:551-583` | 清空数据：同样删 `showLoading`，改 `clearingData` + `try/finally` | 同上；顺带把 `finally` 补上，异常路径也能复位 |

### 1.5 `interview-card`

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `interview-card.vue:70` | `.position` `font-size: 30rpx` → `32rpx` | 同一张"面试记录卡"有两份实现：首页用本组件、历史页是内联的 `.record-pos`。逐字对照过字号/字重/行高/字距/省略方式，**全一致，只差这 2rpx** —— 从首页「查看全部」跳历史页，同一条记录标题会肉眼缩一档 |
| `interview-card.vue:106` | `border-radius: 12rpx` → `$radius-badge` | 该值在 index / history / history-detail / custom-questions / interview-card 五处重复，抽成变量防再漂 |
| `interview-card.vue` `:56` 注释 | `:active` 移除说明保留不动 | 按压缩放（`hover-class="hover-press"` + 卡片自带 transition）**已达标**，未改动 |

---

## 2. 一致性收口：5 个设置类页面

### 2.1 自定义导航栏 —— 同一套 7 条 CSS 被写了 5 遍

收敛前逐页实测（返回箭头/热区/标题字号/左右内边距）：

| 页面 | nav-side 高 | 返回箭头 | 标题 | 左右内边距 |
|---|---|---|---|---|
| settings | 88rpx | 44rpx | 34rpx / 800 | 24rpx |
| about | 88rpx | 44rpx | 34rpx / 800 | 24rpx |
| help | 88rpx | 44rpx | 34rpx / 800 | 24rpx |
| privacy | 88rpx | 44rpx | 34rpx / `$weight-heavy` | `$sp-3` |
| agreement | 88rpx | 44rpx | 34rpx / `$weight-heavy` | `$sp-3` |

值本身是一致的（v30 已统一过一轮），但**一模一样的东西存在 5 份**，且硬编码与变量混用，
下一次调整必然只改到其中几份。现收敛为全局 `.pg-nav` 系列。

| 文件:行号 | 改了什么 |
|---|---|
| `App.vue:679-718` | **新增** `.pg-nav` / `.pg-nav-side` / `.pg-nav-left` / `.pg-nav-right` / `.pg-nav-center` / `.pg-nav-back` / `.pg-nav-title` |
| `settings/index.vue:14` | 模板改用 `.pg-nav*`（`:style="navBarStyle"` 保留）；删除本页 8 条 nav CSS |
| `about/index.vue:4` | 同上 |
| `help/index.vue:4` | 同上 |
| `privacy/index.vue:4` | 同上 |
| `agreement/index.vue:4` | 同上 |

> **状态栏高度适配未被削弱**：5 页的 `initNavMetrics()` 全部保持原样（模块级同步测量 + `getMenuButtonBoundingClientRect` 算胶囊宽度），
> 仍由 `:style="navBarStyle"` 注入 `padding-top` / `padding-right`。`.pg-nav` 只接管不含几何的那 7 条。
> 也**没有**把左右留白写进 `.pg-nav` —— 留白由宿主的 `.page` 提供，写进去会双倍缩进。

### 2.2 卡片圆角

| 文件:行号 | 改了什么 |
|---|---|
| `uni.scss:368` | 新增 `$radius-badge: 12rpx` |
| `uni.scss:369` | 新增 `$grade-badge-size: 38rpx` |
| `interview-card.vue:103-106` | `38rpx` / `12rpx` → 上述变量 |

**核查结论：5 个设置类页面的卡片圆角本来就全是 `$radius-xl`(48rpx)**（`about-card` / `menu-list` / `quick-actions` / `faq-list` / `contact-card`），
没有 24rpx 的例外。漂移不在圆角，而在**同层的行高与安全区**。

### 2.3 列表行高度与分隔线

| 页面 | 行 padding | 有效行高 | 分隔线 |
|---|---|---|---|
| settings `.menu-item` | 28rpx | ≈ 28+40+28 = **96rpx** | `1rpx solid #EBEBEB` |
| help `.qa-item` | 28rpx | ≈ 28+80+28 = **136rpx**（含 80rpx 图标块） | `1rpx solid #EBEBEB` |

核查结论：**两页的行高不同是因为内容不同**（settings 行是 64rpx 图标 + 双行文字，help 行是 80rpx 黑材质托座 + 双行文字），
不是同一个角色的两次手写。**没有强行拉平**——那会让 help 的黑托座被压扁。
真正需要统一的是分隔线颜色，已全部改为 `$border-glass`（值 `#EBEBEB` 不变）。

`App.vue` 的全局 `.list-row`（min-height 104rpx）**本批 5 个页面一个都没用**（全项目只有 `profile` 页用了，属他人归属），未改动。

### 2.4 正文行高与段落间距

| 文件:行号 | 改了什么 | 为什么 |
|---|---|---|
| `uni.scss:376` | 新增 `$reading-line: 1.75` | 可读性区间 1.6~1.75 |
| `uni.scss:377` | 新增 `$reading-gap: $sp-3`(24rpx) | 段间距下限 ≥24rpx |
| `uni.scss:390-394` | 新增 `@mixin reading-body` | 供结构不同于 `.doc-para` 的地方复用 |
| `pages/privacy` / `pages/agreement` | 行高 **1.85 → 1.75** | 偏松，密集法务段落会散架；同时 `.lead` 1.8 → 1.75 与正文齐一 |
| `about/index.vue:222-229` | `line-height: 1.75` → `$reading-line` | 值不变，只是不再各写一份 |
| `help/index.vue:343-354` | FAQ 答案行高 **1.8 → 1.75** | 同上；**字号 26rpx 特意不动**——那是「问题 28 → 答案 26 退一档」的有意层级，且 `.faq-a-wrap` 的 `maxHeight: 600rpx` 是按 26rpx×7 行估的，加大会顶到上限 |
| `privacy/index.vue:210` / `agreement`（全局 `.doc-para`） | `line-height: 1.85` → `$reading-line` | — |

段落间距统一为 `$sp-3`(24rpx)（原即 24rpx，改为令牌引用，值不变）。

### 2.5 底部安全区

收敛前实测「最后一个内容块到屏幕底」的留白（不含 `env()`）：

| 页面 | 收敛前 | 收敛后 |
|---|---|---|
| privacy | 64rpx（`.safe-bottom` = `$sp-7`） | **112rpx** |
| agreement | 64rpx（同上） | **112rpx** |
| about | 112rpx（`.page` padding） | 112rpx |
| help | 124rpx（`.page` 48 + `.content` 48 + …） | **112rpx** |
| settings | 144rpx（`.page` 48 + `.content` 48 + `.footer-space` 48，**三处叠加**） | **112rpx** |

| 文件:行号 | 改了什么 |
|---|---|
| `uni.scss:384` | 新增 `$safe-bottom-gap: $sp-9`(112rpx) |
| `App.vue:720` | 新增全局 `.page-safe-bottom`（`calc(#{$safe-bottom-gap} + env(safe-area-inset-bottom))`） |
| `privacy/index.vue:50` / `agreement/index.vue:41` | `.safe-bottom` → `.page-safe-bottom`，删掉两页各自的同名 CSS |
| `settings/index.vue:697,705` | `padding-bottom` 48 → `$safe-bottom-gap`；`.content` 去掉 48；删除 `.footer-space` 节点与 CSS |
| `about/index.vue:132,139` | `padding-bottom` 48 → `$safe-bottom-gap`；`.content` 末尾 48 去掉 |
| `help/index.vue:163` | `.content` 底部 48 → `$safe-bottom-gap` |

取值依据：**112rpx 是 about 页原本就在用的值**（中间档），改动面最小。

### 2.6 硬编码 → 令牌（只换写法，不改设计意图）

逐页清掉的设计令牌之外的字面量（全部同值替换）：

| 文件 | 替换 |
|---|---|
| `settings/index.vue` | `#FFFFFF`→`$bg-page/$bg-card`、`#1A1A1A`→`$text-1`、`#EBEBEB`→`$border-glass`、`#F5F5F5`→`$bg-fill`、`#888888`→`$text-3`、`#C8C8C8`→`$text-4`、`#FBEFEE`→`$danger-soft`、`24/28/32/40rpx`→`$font-sm/$font-md/$font-lg/$font-xl`、`800`→`$weight-heavy`、`500`→`$weight-medium`、`600`→`$weight-semibold`、`16/24/40/32rpx` 间距→`$sp-2/$sp-3/$sp-5/$sp-4` |
| `about/index.vue` | 同上；另 `linear-gradient(180deg,#333→#161616)` 保留（黑材质的一个本地变体，未与 `$ink-gradient` 的 155° 强行合并——会造成可见色差） |
| `help/index.vue:210-222,310-316` | `linear-gradient(180deg,…)` + 双内亮边 → **`$ink-gradient` + `$ink-edge`**（8+ 处已统一的配方，本页是漏网的拷贝）；时间刻度 `0.24s` → `$motion-base` |
| `pages/privacy` / `pages/agreement` | 旧 `head/lead/section/para/item/footnote` → 全局 `doc-*` 系列 |
| `loading-overlay` / `empty-state` / `confirm-sheet` / `interview-card` | 见第 1 节逐条 |

> help 页 `.faq-toggle.on` 的落影仍保留一条 `0 3rpx 8rpx rgba(26,26,26,0.20)`：
> 那是**状态锚点**而非卡片层次（全站"卡片无阴影"的口径针对 `.card` 一类容器），未并入 `$ink-shadow`。

### 2.7 privacy / agreement 去重（本轮单笔最大的结构性收敛）

| 文件:行号 | 改了什么 |
|---|---|
| `privacy/index.vue:174-227` | 样式块 **185 行 → 54 行**：删掉 nav/head/lead/section/sec-num/sec-title/sec-body/para/item-list/item/item-dot/item-text/footnote/safe-bottom 共 14 组规则，只留 `.page` / `.content` / 本页独有的 `.contact-card` 系列 |
| `agreement/index.vue:143-161` | 样式块 **130 行 → 15 行**：只剩 `.page`(`:155-158`) / `.content`(`:160`) |

**为什么值得做**：这两页原本是**逐字相同的两份拷贝**（仅注释措辞有别，`Compare-Object` 已核实）。
抄两份的代价不是文件体积，而是「改一处忘一处」—— 行高一改，从协议页跳到隐私页会看到同一字号却松紧不同，
而**没有任何守卫能发现这件事**。收敛后协议页样式块里不该有任何独有视觉，这才是它该有的样子。

---

## 3. App.vue / uni.scss 变更影响面（重点）

### 3.1 结论：**没有修改任何一条既有规则**

| 文件 | 操作 | 位置 |
|---|---|---|
| `App.vue` | **纯新增 174 行**（826 行 ← 652 行） | `653-822`，插在 `@media (prefers-reduced-motion)` 之前 |
| `uni.scss` | **纯新增 63 行**（394 行 ← 331 行） | `332-394`，文件末尾追加 |

逐行核对了 `App.vue` 与 `uni.scss` 的既有段落，**未改动/未删除/未重排任何一行**：
`.page-shell` `.container` `.page-head*` `.sec-title*` `.glass-panel` `.card` `.card-flat` `.glass` `.sheet` `.icon-tile` `.stat-card*`
`.btn*` `.hero-cta.hover-press-strong` `.main-btn.hover-press-strong` `.hover-press*` `.btn-retry` `.chip*` `.list-row*` `.input-field`
`.num-*` `.text-ellipsis*` `.tag*` `.status-dot*` `.pill-badge*` `@keyframes fadeUp/fadeIn/waveDot/skShimmer` `.skeleton*` `.sk-wrap`
`.flex-*` `.page-padding` `.subtle-border` `.top-curve` `.seg-*` `page{}` `view,text{}` `@media` 块 —— 全部原样。

`uni.scss` 既有变量（含 `$page-padding: 48rpx`、`$press-*`、`$ink-gradient`、`@mixin sec-heading/mono-index`）**一个都没动**。

### 3.2 新增内容的被依赖面

| 新增符号 | 被谁消费 | 若回退的影响 |
|---|---|---|
| `.pg-nav` + 6 个伴生类 | **仅** settings / about / help / privacy / agreement | 这 5 页导航栏样式消失 → 立刻可见。其余 12 页零影响 |
| `.page-safe-bottom` | **仅** privacy / agreement | 这 2 页底部少 112rpx。其余页面零影响 |
| `.doc-head` / `.doc-head-title` / `.doc-head-meta` / `.doc-lead` / `.doc-section` / `.doc-num` / `.doc-title` / `.doc-body` / `.doc-para` / `.doc-list` / `.doc-item` / `.doc-dot` / `.doc-text` / `.doc-footnote` | **仅** privacy / agreement | 这两页正文排版消失。其余页面零影响 |
| `$nav-side-h` `$nav-back-size` `$nav-back-gap` `$nav-title-size` `$nav-hold-w` `$nav-gap-bottom` | 仅 `.pg-nav*` | — |
| `$radius-badge` `$grade-badge-size` | 仅 `interview-card` | — |
| `$reading-line` `$reading-gap` `@mixin reading-body` | `about` / `help` / `.doc-*` | — |
| `$safe-bottom-gap` | `.page-safe-bottom` + settings / about / help 的 `.page` padding | — |

**命名冲突核查**：`pg-nav`、`doc-*`、`page-safe-bottom`、`$nav-*`、`$radius-badge`、`$reading-*`、`$safe-bottom-gap`、`@mixin reading-body`
在改动前于全仓 **0 命中**（`Select-String -SimpleMatch` 逐项确认），不存在与其它成员并行改动的撞名。

### 3.3 会**波及单页之外**的两条（必须点名）

1. **`App.vue` 全局 `.doc-*` 与页面级 `.page-head*` 无冲突** —— 核查过 `custom-questions` / `history-detail` / `positions` / `quick-practice` / `help`
   都在自己的 `<style scoped>` 里定义了 `.page-head` 系列（同样式重复 5 份），全局这组**没有** `.page-head`，故不会抢样式。
   `help` 页保留了 `.page-head` + `.page-head-title`，仅把字面量换成令牌（值不变）。

2. **`confirm-sheet` 的退场延迟 380ms 会延后 DOM 真正移除** —— 影响 3 个调用点：
   - `settings/index.vue:644-648` 的 `sheetLockStyle`（`page-meta` 滚动锁）看的是 `*SheetVisible` 布尔值，**不是 DOM**，滚动锁照旧在 `visible=false` 的瞬间解除。
   - 若用户在退场 380ms 内再次点开同一个抽屉：`watch` 会走 `openSheet()` 清掉 `exitTimer` 并重新入场，**不会卡死**（已按状态机推演：`openSheet` 首行就是 `clearEnter(); clearExit()`）。
   - `history-detail` / `profile` 两页只 `v-model:visible`，无其它副作用。

---

## 4. 发现但归属他人（未改）

以下问题都已定位到具体文件行号，但**文件不在本人写权限范围内**，按要求未改动，供 lead 汇总派发。

### 4.1 导航栏仍各写一份（同类问题，本次只收口 5 页）

| 文件 | 现状 | 建议 |
|---|---|---|
| `pages/profile-edit/index.vue:602-620` | 自己一套 `.nav*`；标题 **32rpx / `$weight-bold`(700)**（其余 8 处是 34rpx / 800），`padding-left: $sp-3`（其余为 0） | 迁到 `.pg-nav*`。注意会引入 2rpx 字号 + 100 字重的可见变化，需产品确认 |
| `pages/history-detail/index.vue:490-556` | 自己一套 `.nav*`，且有 `nav-bg` 擦出动画层、`margin: -24rpx -48rpx 8rpx` 负边距 | 不宜直接迁 `.pg-nav`（负边距与擦出动画是页面专属），可只统一标题/返回键尺寸 |
| `pages/stats/index.vue:679-704` | **tab 页变体**：`.nav` 是 column 布局、96rpx、`justify-content: flex-end`，标题 44rpx / 800 / -1rpx | 与返回型 `.pg-nav` 语义不同，正确做法是另立 `.pg-nav-tab` 变体而非合并 |
| `pages/history/index.vue:280-300` | 同款 tab 页变体（column、96rpx、无返回键） | 同上。两页标题已同值，切换 tab 时不会跳 |
| `pages/interview/index.vue`（`.nav-title`） | 30rpx / 600 / `max-width: calc(100% - 480rpx)` | 核心页，动前需回归测试 |

> ⚠️ 本节行号采集于本人改动期间，`stats` / `history` / `profile` 等页**同时有其他成员在改**，
> 具体行号可能已再次变动，派发时按文件内特征串（`.nav-title` / `.list-row`）检索，不要按行号硬定位。

`getMenuButtonBoundingClientRect` 那套几何计算在 **10 个文件**里重复
（about / agreement / help / history-detail / index / interview / privacy / profile / profile-edit / settings，
其中 index、interview、profile 各出现 2~3 次），技术设计文档 `1163 行` 也记了这条。
**建议抽成 `utils/navMetrics.js`**——但属于 `utils/`，且会同时动 10 个页面，超出本人权限。

### 4.2 空态各写一份

| 文件:行号 | 现状 |
|---|---|
| `pages/interview/index.vue:56`（CSS 在 `:1623`） | 手写 `.empty-state`，**不用 IP 形象**、不 import 组件 |

### 4.3 面试记录卡两份实现（本批只对齐了字号）

| 文件:行号 | 现状 |
|---|---|
| `pages/history/index.vue:306-441` | `.record` / `.record-pos` / `.result-num` / `.grade-badge*` / `.state-dot*` / `@keyframes pulseDot` 与 `components/interview-card` **近乎逐字重复**，源码注释自己也写了「两处必须同步」 | 
| | 建议把 `interview-card` 泛化为可传 `variant`（flat/row），或反过来把 `history` 的列表项也改用该组件 |

### 4.4 卡片层次与页面骨架的漂移（涉及 pages/*，未改）

| 文件:行号 | 现状 |
|---|---|
| `pages/profile/index.vue:996` | `border-radius: 28rpx`（野生值，刻度里应为 `$radius-md`(28rpx) 或 `$radius-xl`；**值与 `$radius-md` 一致，可直接换令牌**） |
| `pages/history-detail/index.vue:727` / `pages/custom-questions/index.vue:202` | `border-radius: 12rpx`（同 `$radius-badge` 值，但语义是卡片不是徽章，未强行合并） |
| `pages/profile/index.vue:1296` | 唯一使用全局 `.list-row` 的页面，但又在 scoped 里重写了 `padding: 30rpx 0`（全局是 `$sp-4 0` + `min-height: 104rpx`） |
| `pages/index/index.vue` / `pages/report/index.vue` / `pages/stats/index.vue` | 首页/报告/统计的黑材质 hero 各自手抄了一份 `linear-gradient` + 双内亮边（`$ink-gradient` 已存在但未用），与 help 页本轮修掉的是同一类问题 |
| `pages/positions/index.vue:250`、`pages/quick-practice/index.vue:379`、`pages/custom-questions/index.vue:151` | 各自定义 `.page-head-title`（56rpx/900/-2rpx），与全局 `.page-head-title`（64rpx/800/-1.5rpx）**同选择器不同值**；因 scoped 生效无 bug，但属同角色 4 种写法 |

### 4.5 守卫的既有告警（非本人引入）

| 守卫 | 条目 | 归属 |
|---|---|---|
| `check_ui_polish` | `components/share-poster/share-poster.vue:700` `background: #4A4A4A` 野生灰 | 海报组件自带独立纸面灰阶（守卫白名单里已为其豁免一批近色值，`#4A4A4A` 漏了） |
| `check_hover_audit` | `medal-unlock.vue:12` `.ceremony-mask` / `custom-questions/index.vue:34` `.mask` / `profile-edit/index.vue:175` `.mask` | 三处都是**遮罩层**，点击即关闭且无视觉按压需求 —— 属于守卫应豁免的形态，建议在 `check_hover_audit.mjs` 里加 `mask`/`-mask` 白名单（改守卫，不在本人权限） |
| `check_touch_target` | `index/index.vue` `.header-settings` 72×72rpx（36px） | 首页设置入口，补 `::after` 热区到 88rpx 即可 |

---

## 5. 未做但值得考虑（明确记录，非遗漏）

1. **`loading-overlay` 的最小展示时长**：核查后判定**不需要**（三个调用点全是 6s 以上的长操作），故未加。若将来出现"毫秒级成功"的调用点，应在调用方加，而不是改组件全局行为。
2. **`.pg-nav` 未覆盖 profile-edit / history-detail / stats**：这三页的导航栏有各自的结构性差异（负边距、擦出动画、tab 页布局），强行统一会引入可见变化，超出「只替换不改意图」的授权范围。
3. **`help` 页 FAQ 答案字号 26rpx 未提到 28rpx**：这是有意的层级差，且受 `maxHeight: 600rpx` 约束，属设计意图而非缺陷。
4. **`confirm-sheet` 的 `cancel` 事件**：`requestClose` 只发 `update:visible`，与旧契约严格一致（旧 `onCancel` 也只做这一件事）。虽然 3 个调用点都没监听 `cancel`，但没顺手补，避免"这个组件什么时候会 cancel"变得含糊。
5. **`empty-state` 的 `$slots` 条件渲染**：技术上可做，但 mp-weixin 上判错的后果（未来调用方静默丢内容）远重于收益（36rpx 留白），故改用"留白交给内容"的方案。
