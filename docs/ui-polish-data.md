# 数据类页面 UI 打磨记录（v32）

> 范围：`pages/report`（评分报告）、`pages/stats`（统计）、`pages/profile`（我的）、`pages/history`（历史）。
> 只改这四个文件；设计基座（`uni.scss` / `App.vue` / 组件）只读不改。
> 守则复核：单色（无彩色）、`:active` 零使用、无 canvas / ECharts、动效时长收敛在 0.16 / 0.24 / 0.36 刻度内、尺寸用 rpx、左右留白 `$page-padding`。

---

## 一、动效

### 1. 报告页「数据揭晓」编排（本次最高优先级）

改之前：总分从 0 滚到目标值（900ms）是对的，但**雷达图与五维条在页面挂载的第 0 毫秒就已经是终值**。
五维条只有一段无延迟的 `scaleX(0→1)`，维度数字直接是 `toFixed` 静态值；等级徽章更是从第一帧就全不透明，
980ms 时才从 `opacity 0.55` 起播 —— 读起来是「已经在那儿了，然后暗一下再亮回来」，是闪烁不是浮现。
合起来就是「主角还在滚，配角已经全部就位」，没有节奏可言。

改之后的时间轴（全部挂在三个常量上，改一处即可整体挪动）：

| 时刻 | 事件 |
|---|---|
| 0.00s | 巨分 0 → 目标值（900ms 缓出）+ 各区块 fadeUp |
| 0.98s | 总分与等级徽章「落定」（回弹 + 徽章真正淡入） |
| 1.04s | 第 1 根五维条开始长，之后每根 +90ms |
| 1.04s | 对应维度数字从 0 滚到目标值（与自己的条同刻起） |
| 1.28s | 该维度 AI 评语淡入（+240ms：先看到「多少分」，再读「为什么」） |

- `report/index.vue:374-382` — 新增 `REVEAL_BASE_S`(1.04) / `DIM_STEP_S`(0.09) / `DIM_GROW_S`(0.36) 与 `revealDelay()` / `commentDelay()`。
  **为什么**：把「揭晓」从零散的内联延迟收敛成一条可读的时序。之前五维条的延迟是 `idx * 0.06`，
  从**页面挂载**起算 —— 与总分滚动毫无关系，所以「依次推进」这件事从来没真正发生过。
  错峰取 90ms（而非 60ms）：5 项、30fps 下 60ms 几乎读成同时。
  时长取 0.36s：这是设计系统的 `$motion-slow` 上限，数据生长也必须落在刻度内，不能自造长时长。
- `report/index.vue:479-492` — 新增 5 个 `useCountUp`（每个维度一个），delay 与自己的条逐字一致；
  新增 `dimRows` 把「静态事实（名字/宽度/评语）」与「滚动中的读数」合成同一对象。
  **为什么**：原来维度分是静态 `toFixed` —— 条还在从 0 长，数字已经到终值，两个部件没同步。
  用固定 5 个实例而不是 `v-for` 里动态建：`useCountUp` 内部用了 `watch`/`onUnmounted`，必须在 setup 顶层调用。
  读数合成进 `dimRows` 而不是模板里写 `dimScoreAnim[idx]`：WXML 表达式能力有限，全项目模板也一直是「只取值、不运算」。
- `report/index.vue:113-116` / `1080` — 五维条 `animationDelay` 改为绑定 `dim.barDelay`（绑定在 :115）；时长 0.7s → 0.36s。
- `report/index.vue:118` / `1098` — 维度读数补 `fadeUp` + 同一个 `barDelay`。
  **为什么**：条与数字同刻起、同节奏，读数与长度互相印证；`backwards` 保证减弱动效关掉动画时数字仍可见。
- `report/index.vue:123` / `1061` — 维度评语补 `fadeUp`，延迟 = 自己那根条 + 240ms。
  **为什么**：评语是「为什么是这个分」，属于揭晓的最后一层，晚于读数 240ms 才符合「结论 → 依据」的阅读顺序。
- `report/index.vue:38` / `867-889` — 等级徽章基准态改 `opacity: 0`，`.landed` 时才淡入（`gradeLand` 0.62s → 0.36s）。
  **为什么**：修「已在那儿 → 暗一下 → 亮回来」的闪烁；现在才是真正的「浮现」。
  安全兜底：`report/index.vue:399-421` 把 980 抽成 `LAND_DELAY_MS`，
  并在 `totalDisplay` 非数字时**直接置 `scoreLanded = true`** ——
  否则「有 grade 但无 safeScore」的历史脏数据会让徽章永久隐身（为修闪烁而引入消失，是最典型的踩法）。
- `report/index.vue:1277` — 底部 `.hero-score-row.landed` 的「落定」回弹 0.62s → 0.36s。
  **为什么**：与徽章同刻同长，两级元素在同一个 0.36s 里完成，读作「结果一起定下来了」。
- **刻意不做**：雷达图**没有**加延迟揭晓。
  它高 280px、紧贴首屏折叠线，若延迟到 1.04s 才淡入，用户先看到的是一整块空白 ——
  那是「没加载出来」而不是「正在揭晓」。揭晓感交给逐条推进的五维条（轨道常驻、条与读数依次到位），没有空洞。

### 2. 统计页：首屏骨架屏（替换一行「加载中...」）

- `stats/index.vue:42-68` / `1029-1085` — 加载态改成按真实版面排的骨架屏：
  主角区（眉栏 / 标签+徽章 / 巨号数字 / 刻度尺）→ 四格指标带 → 三张区块卡。
  **为什么**：本页首屏是「112rpx 巨号平均分 + 指标带 + 三张卡」，数据一到整页从一行小字**瞬间长高近两屏**，
  滚动位置与视觉焦点全部重排 —— 观感是「页面闪了一下」。骨架屏先把版面撑起来，数据到达时是**填空**而不是重排。
  骨架高度贴近真值（巨号 112rpx → 96rpx 块），切换跳跃最小。
  扫光质感复用 `App.vue` 的 `.skeleton::after`，不自造灰块 —— 全站只应有一套加载语言。

### 3. 统计页：刻度尺动画归到统一刻度

- `stats/index.vue:833` / `854` — `.hero-meter-fill` 与 `.hero-meter-cursor` 的 0.9s → `$motion-slow`(0.36s)。
  **为什么**：0.9s 属于「自造长时长」，比别处所有动效慢一倍以上，且与报告页五维条（0.36s）不同步 ——
  同一类「数据生长」在两个页面手感不同。时长统一后两页的条是同一种速度。
  游标与墨段必须同一条时长，否则会出现「条到了、珠子还在路上」。

### 4. 历史页：列表错峰入场

- `history/index.vue:37` / `306` — 列表项加 `fadeUp` 入场，`backwards`。
- `history/index.vue:224-233` — 新增 `rows` 计算属性，按索引预算 `enterStyle`（40ms/项，上限 8 项）。
  **为什么**：改之前整列「啪」地一次出现（整页除了 nav 没有任何入场动效），而这是每次切到「历史」tab 都会看到的一屏。
  延迟在 JS 里算好、模板只绑定：WXML 表达式不能做运算，全项目模板也一直是「只取值」。
  上限 8 项：条目再多也不该让用户等动画播完才能开始扫读。
  用 `backwards` 而非 `both`：否则动画终态会按死 `transform`，`hover-press` 的缩放将失效 —— 整列行没有按压反馈。

### 5. 历史页：骨架行

- `history/index.vue:82-92` / `449-471` — 加载态由文字改为 5 行骨架，行高照抄 `.record` 真实构成。
  **为什么**：同统计页，避免「一行小字 → 整屏列表」的高度突变。

### 6. 我的页：数字滚动

- `profile/index.vue:482-506` — 平均分 / 场次 / 练习时长 / 连续天数全部接入 `useCountUp`
  （900ms / fps 32 / 逐项错开 90ms）。
  **为什么**：改之前本页是三种数字形态并存 —— 平均分与三格统计是静态值，而**进度条却从 0 滚到位**；
  同一张卡里「条在动、数字不动」，像是没配合上。现在与统计页同一套刻度。
  `fps=32` 沿用 composable 注释里的实测结论：本页一次挂 4 个数字，60fps 会到 300+ 次/秒，低端安卓卡片会抽搐。
  降级口径不变：`statsLoadFailed` 时模板直接显示「—」，不经过 ref，不会出现「— 在跳」。

### 7. 报告页：Tab 切换不再硬切

- `report/index.vue:1172` — `.tab-content` 加 0.24s `fadeUp`（`backwards`）。
  **为什么**：原来点「改进建议」，下面一整块内容在同一帧被替换，除了 tab 胶囊变色没有任何「新内容来了」的信号。
  只加一层极短淡入即可 —— 它是切换反馈，不是入场表演。

---

## 二、交互

### 8. 统计页：三处空态的「出口」

- `stats/index.vue:171-181`（雷达）、`202-208`（趋势）、`215-228`（日历）— 空态都补了「去练一场」CTA。
- `stats/index.vue:335-357` — 新增 `goPractice()`，`navigateTo` 带 `fail` 提示。
- `stats/index.vue:996-1014` — `.empty-cta` 用全局按钮语言（黑实底 / 88rpx / `$radius-btn`）。
  **为什么**：三处文案都在说「完成一场面试……」，读完却断在这里 —— 用户认同了，但还得自己想「那要去哪做」。
  空态的标准职责是「说明 + 下一步动作」，只做前一半等于把人丢在原地。
  指向 `quick-practice`（一题即开始）而不是首页/配置页：此刻最想做的事是立刻做一道，不是再选一遍配置。
  三处共用同一个类，保证「去练一场」在全页长得完全一样。

### 9. 历史页：空态出口

- `history/index.vue:15-21` / `201-203` — 空态插槽里加「开始第一场」，复用全局 `.btn-retry`。
  **为什么**：原来是一张面霸君 + 一句「还没有面试记录」就结束，用户还得自己回想「那去哪开始」。

### 10. 统计页：日历空态判据修正（修一个真实的死胡同）

- `stats/index.vue:404-416` — 新增 `heatmapVisibleDays` / `heatmapEmptyText`。
- `stats/index.vue:215-228` — 空态判据由 `hasHeatmapData` 改为 `heatmapVisibleDays`。
  **为什么**：后端在「近 90 天无练习」时会**回退成全部历史**（`heatmap_range='全部记录'`），
  而 `calendar-heatmap` 只画 12 周（最近 82 天）。一份三个月前的数据全部落在窗口之外 ——
  网格里一格都不亮，但 `hasHeatmapData` 仍为 true，空态**不显示**：
  用户看到的是一张全空的日历 + 标题写着「全部记录」，没有任何解释。
  现在按窗口内实际有墨的天数判断，且两种成因分文案（「从没练过」/「这 12 周内没有」）。
  窗口算法与 `calendar-heatmap` 的 `weekStarts` 逐字一致（周一起、最后一列含今天、12 列），否则判据与网格会错位。

### 11. 统计页：刻度尺「数字与仪表互相矛盾」的 bug

- `stats/index.vue:652-668` — `barPct` 的 `watch` 补 `immediate: true`，并清理旧定时器。
  **为什么**：典型路径是 `App.vue` 的 `onLaunch` 已 `fetchStats()` 过，用户随后点「统计」tab ——
  本页首次挂载时 `avgScore` 从 setup 那一刻就不为 null，没有 `immediate` 这个 watch 永远不触发：
  「平均分 82.3 · A 级」亮着，下面刻度尺的游标却钉在最左边的 D 位、墨色填充一分为零。
  数字与仪表互相矛盾，是这页最伤可信度的一种错。同级页 profile 的同一段逻辑本来就带 `immediate`，是这里漏了。

### 12. 历史页：列表按压与截断

- `history/index.vue:37-45` — `hover-class="hover-press"` + `hover-start-time="0"` + `hover-stay-time="80"`（维持原值并注释原因）。
  **为什么**：滚动列表里若用默认 50ms 启动，手指划过会有一串行被「点亮」——那是误触，不是反馈。
- `history/index.vue:330-340` — `.record-pos` 补 `max-width: 100%`。
  **为什么**：`.record-left` 虽已有 `min-width: 0`，但 `<text>` 在无宽度约束时会先按内容撑开再被父级裁掉 ——
  结果是末尾的「…」不出现，长标题还会把右侧分数挤到边缘。加上后它才真正在可用宽度内收缩、由自己出省略号。

### 13. 我的页：勋章锁定态与已解锁的区分（纯单色）

- `profile/index.vue:1153-1170` — `.medal-disc` 未解锁底由 `$track(#F0F0F0)` 纯填充改为「白底 + 1rpx `$ash` 虚线描边」；
  `.medal-disc-on` 补 `border: none`。
  **为什么**：`#F0F0F0` 压在 `#FAFAFA` 的锁定卡上只差 6 个色阶，真机几乎融成一整块 ——
  看不出「这里本该有个徽章」。那不是克制，是没有。虚线是单色体系里表达「空位」最准确的语言，
  与已解锁的实心黑形成最干净的「空 / 实」对照，且仍是零彩色。
- `profile/index.vue:186-194` / `1218-1237` — 锁定卡底补一条 4rpx 墨色进度轨（宽度 = 真实 progress）。
  **为什么**：已知进度原来只有一行 20rpx 的百分比小字，读完仍不知道离达成还有多远。
  纯 `view` 实现，不用 `conic-gradient`（小程序支持不稳）、不用 canvas/SVG —— 横轨在任何机型渲染一致。
- `profile/index.vue:1208-1215` — `.medal-desc-progress` 提到 22rpx / `$text-2`。
  **为什么**：它是「目标还差多少」的唯一读数，与旁边那句「未解锁」不是同一个信息等级，不该同一号字同一种灰。
- `profile/index.vue:514-521` — `displayedMedals` 兜出 `progressPct`（0-100 整数）。
  **为什么**：这个值要在两处出现（百分比文字 + 进度轨宽度），算一次分发两处，才不会出现「写 62% 却画 63% 宽」的漂移。
  同时也遵守「模板不做运算」——原先模板里有两处 `Math.round(...)`。

### 14. 我的页：进度条去渐变

- `profile/index.vue:1047-1054` — `.grade-bar-fill` 由 `linear-gradient(90deg, #C8C8C8 → #1A1A1A)` 改为实心 `$ink`，时长 0.9s → `$motion-slow`。
  **为什么**：① 与统计页 `hero-meter-fill` 对齐 —— 那边已明确「数据条转实色，单色体系里渐变只留给黑材质卡，
  数据可视化不在豁免列」；② 灰起点的渐变让低分段的条看着「没填满/发虚」，而它表达的正是真实分位。

---

## 三、布局

### 15. 报告页：免责声明双重缩进

- `report/index.vue:1257-1262` — `.ai-disclaimer` 左右 48rpx → 0。
  **为什么**：`.report-page` 本身已有 `$page-padding`(48rpx)，这一行再写 48rpx 就是左右各 96rpx ——
  比同屏所有正文都窄一截，像被挤在中间的一列。免责声明是整页脚注，应与正文同宽、只是更小更淡。

### 16. 报告页：底栏与正文对不齐

- `report/index.vue:1274-1285` — `.footer` 左右 32rpx → `$page-padding`(48rpx)。
  **为什么**：底栏按钮比正文左缘内缩 16rpx，与 hero 卡、五维条、免责声明全对不上 —— 一屏之内两套左右留白。
  纵向 20/24rpx 保持不变：`.report-page` 底部预留的 276rpx 是按这些数值逐项加出来的。

### 17. 三个 tab 页：底部安全区

- `stats/index.vue:664-676` — 底部 `48rpx` → `calc($safe-bottom-gap + env(safe-area-inset-bottom))`。
- `history/index.vue:267-274` — 同上。
- `profile/index.vue:1375` — `.spacer-bottom` 的 `40rpx` → `$safe-bottom-gap`。
  **为什么**：三页滚到底的收尾留白在 iPhone 上离 Home 条太近，读不出「到这里结束了」。
  统一走基座刚收敛的 `$safe-bottom-gap`(112rpx)，不再每页一套数字 —— 散落的字面量正是「逐页漂移」的来源。

---

## 四、一致性

### 18. 统计页页头：与历史页统一

- `stats/index.vue:22-27` / `689-704` — 页头由「居中 34rpx 小标题 + 两侧空占位块」改为
  「左对齐 44rpx / 800 / -1rpx（`$font-display`）+ 一行 meta 副标题」，与 `history` 页同一条配方。
- `stats/index.vue:535-542` — 新增 `navSubText`（累计场次 + 平均分，读原始 `stats`）。
  **为什么**：同为 tab 页，切 tab 时标题会**换位置 + 换字号**（历史页 44rpx 左对齐 / 统计页 34rpx 居中），
  眼睛要重新找一遍标题。右上的微信胶囊本来就在右侧，左对齐标题天然不冲突。
  副标题必须读原始 `stats` 而不能读 `interviewCount`（那是从 0 滚上去的动画值，挂上去会把标题改写十几次）。

---

## 五、建议但未实施（有回归风险，故意留手）

1. **`calendar-heatmap` 的 12 周窗口**（`components/calendar-heatmap`，不在我的写权限内）
   建议把 `weeks` 与后端 `heatmap_range` 联动（回退「全部记录」时自动扩到 53 周），
   从根上消除「有数据但窗口外」的情况。本次只在页面侧补了判据与文案（见第 10 条），因为改组件会牵动
   `_tools/check_calendar_geometry.js` 与三处已验证过的几何参数（组件内注释明确记录过三次踩坑史，不宜动）。

2. **`day-detail-sheet` 的入场**（组件，不在权限内）
   遮罩 360ms / 卡片 400ms，略超 0.36s 刻度。但它与父级页面的 320ms 卸载时序（`CLOSE_MS`）硬耦合，
   单独改 400 会与父级「320ms 后卸载」产生跳切风险；要改必须父子两侧一起动，超出本次范围。

3. **`empty-state` 组件缺 CTA 槽位的默认样式**（组件，不在权限内）
   本次在 history 页通过默认插槽塞了按钮，能work，但空态 CTA 的排版语言（间距、按钮宽度）
   仍由各页面自己决定。建议后续在组件内提供 `<slot name="action">` + 统一间距。

4. **报告页 hero 的扫描光 8s / 头像光束 7s** 等
   属于「环境循环」而非入场动效，不适用 0.16/0.24/0.36 的刻度约束，故保留。

---

## 六、验证

```
node scripts/check-style.js      # 四个页面逐页编译（TARGET_PAGE 指定）
node scripts/check-vue-script.js pages/report/index.vue pages/stats/index.vue pages/profile/index.vue pages/history/index.vue
node _tools/check_hover_audit.mjs
node _tools/check_touch_target.mjs
node _tools/check_ui_polish.mjs
node _tools/check_dead_end.mjs
node _tools/audit_timers.mjs
```

结果（本次改动后）：

- SFC 解析 + script 编译 + 模板编译：**四个页面全部通过**；SCSS 逐页编译通过。
- `check_hover_audit`：3 处缺口全部在**改动范围之外**（`medal-unlock` / `custom-questions` / `profile-edit` 的遮罩），未新增。
- `check_touch_target`：FAIL 0（唯一 WARN 是首页的 `header-settings`，不在范围）。
- `check_ui_polish`：仅 1 处既有 wild-grey（`share-poster.vue:700`），未新增。
- `check_dead_end`：四个页面均「失败分支：有 / 出口：有」。
- `audit_timers`：无新增未清理的 `setInterval`。
- 模板内 `Math.*` 运算：**0 处**（原先 profile 有 2 处，已移到 JS）。

> 说明：本沙箱禁止 `npm run` 创建子进程（spawn EPERM），无法跑 uni 构建，
> 故以「进程内真实编译 SFC + 逐页 SCSS 编译」代替；真机观感仍需在开发者工具复核。
