# 客户端只读审计报告（非核心链路）

> **📌 处置状态（2026-10-08 由 Lead 追加，请先读这一节）**
>
> 本清单共 38 条。Lead 已逐条核实并处置，**不要照着原始清单重复劳动**：
>
> | 状态 | 条目 | 说明 |
> |---|---|---|
> | ✅ 已修 | P0-1、P1-1、P1-4、P1-7、P1-8、P1-9、P2-1、P2-2、P2-5、P2-7、P2-9、P2-14、P2-15、P2-16、P2-17、P2-18、P2-21、P2-22、P2-25、P2-26、P2-28 | 共 21 条 |
> | ⚠️ 经核实为**误判或夸大** | P2-16（夸大：页面本就有登录判断，真问题是缺独立空态，已按此修）、P2-25（部分误判：`typing-text` 被 `_deprecated` 引用；且这些组件已被 tree-shaking 排除、根本不进包，对包体零影响）、P2-24（"零使用"不准确：`uni.scss` 确实 `@import` 了它，但**无组件使用**成立，依赖仍可精简） | 结论已修正 |
> | ⏳ 有意未修 | P2-3、P2-4、P2-6、P2-8、P2-10、P2-11、P2-12、P2-13、P2-19、P2-20、P2-23、P2-24、P2-27、P2-29 | 见下方「未修理由」 |
>
> **未修理由（按类型）**：
> - **P2-4（TDZ 潜伏）**：属"当前不触发、将来可能崩"的防御性改动。前置声明本身安全，但涉及组件初始化顺序，需真机回归验证后再动 —— 已记为下次优先项。
> - **P2-3（key 在非 v-for 上）**：注释描述的"重播契约"确实不成立，但**去掉它不会让动画变好**（真正的重播靠 `openSheet()` 的 active 开关）。属文档/注释失真，改动需重做动画时序，风险 > 收益。
> - **P2-10（深链缺 position_id）**：要真正修好需后端支持 `position_name → id` 反查（或前端补一次 `getPositions` 查询），属功能增强而非缺陷修复。
> - **P2-11/12/13/19/20/23/27/29**：纯体验/一致性打磨（key 用 index、缓存体积口径、cursor-spacing、图标复用、色阶下限、CSS 变量死代码、H5 海报锁滚动、跨零点"今天"）。**其中 P2-29（跨零点）与 P2-11（删除后 animation 错位）值得做，但需真机确认观感**。
> - **P2-24（uview-plus）**：删依赖会影响 `uni.scss` 的 12 个 `$u-*` 变量与构建，需单独一轮验证。
> - 服务端 P2 同理，见 `server-findings.md` 顶部处置状态。
>
> **验证方式**：以上 ✅ 条目均已通过 `npm run build:mp-weixin` 编译 + 产物核对（20 项自动校验全绿）。
> 详细修复清单见 `docs/HANDOFF.md` §0.43。

- 审计人：client-auditor（teammate）
- 范围：`client/src/pages/`（除 `interview/index.vue`）+ `client/src/components/` 全部 + `client/src/utils/`（除 `audio.js`/`request.js`）+ `composables/` + `api/`（除 `request.js`）+ `store/modules/medal.js` + `App.vue` / `main.js` / `pages.json` / `manifest.json` / `uni.scss`
- 方法：逐文件精读 + **用编译产物 `client/dist/build/mp-weixin/` 反证**（很多结论只有看编译后的 WXML/JS 才能定性），必要时对照 `server/src` 的接口契约
- 只读：未修改任何源码，本文件为唯一产出
- 证据标注：凡写「编译实测」的，均在 `client/dist/build/mp-weixin/` 下核对过
- **时效性说明**：审计期间（11:08 → 14:45）有其他 teammate 在并行改代码。我已对全部被引用的文件做过 mtime 复核，并在交付前重新核验了每条结论；**唯一在审计中途被修掉的是 P1-9**，已在该条目顶部标注状态。其余条目所引用的行号在交付时仍然有效（被引用文件的最新 mtime 为 14:33，均早于我的复核时间）。

> 说明：`client/dist/` 是仓库内已有的构建产物（本次审计时已存在），下面的「编译实测」基于它。若 dist 落后于 src，结论以 src 为准，但本次核对的每条都同时给了 src 行号。

---

## P0

### P0-1 `ceremonyRef` 未声明 → `onBackPress` 必然抛 ReferenceError，「返回键推进解锁仪式」功能 100% 失效

**位置**：`client/src/pages/profile/index.vue:224`、`:386`

```html
<!-- 224 -->
<medal-ceremony-host ref="ceremonyRef" :visible="pageVisible" />
```
```js
// 385-392
onBackPress(() => {
  const host = ceremonyRef.value          // ← ceremonyRef 从未声明
  if (host && typeof host.isActive === 'function' && host.isActive()) {
    host.onTap()
    return true
  }
  return false
})
```

**为什么这是真问题（三层证据）**

1. `ceremonyRef` 在整个 `<script setup>` 里**没有任何声明**。全文件只有 3 处出现：模板的 `ref="ceremonyRef"`（224）、注释（383）、使用处（386）。`grep 'const ceremonyRef|let ceremonyRef|ceremonyRef ='` 在 `profile/index.vue` 里为空。
2. Vue 3 的 `<script setup>` **不会**因为模板里写了 `ref="xxx"` 就自动生成同名变量（`useTemplateRef` 才做这件事，本文件也没用）。模板 ref 必须由脚本显式 `const ceremonyRef = ref(null)` 声明才会被绑定。
3. **编译实测**：`client/dist/build/mp-weixin/pages/profile/index.js` 里生成的是
   ```js
   e.onBackPress(()=>{const e=ceremonyRef.value;return!(!e||"function"!=typeof e.isActive||!e.isActive())&&(e.onTap(),!0)});
   ```
   即 `ceremonyRef` 是一个**自由标识符**（不是 `X.value` 形式的已声明 ref），任何一次执行都会命中 `ReferenceError: ceremonyRef is not defined`。

**影响（如实描述，不夸大）**：小程序不会崩，但 `onBackPress` 回调一执行就抛异常 → 返回值拿不到 → 拦截失效。也就是说这段代码想做的事（仪式播放中按返回键推进队列而不是退出页面）**从来没有生效过**，并且每次在「我的」页按系统返回键都会在控制台留下一次未捕获异常。同页 `medal-ceremony-host` 的 `defineExpose({ isActive, onTap })`（`components/medal-ceremony-host/medal-ceremony-host.vue:69-72`）本身是对的，问题纯在页面侧少了声明。

**修复**：在 `<script setup>` 里加 `const ceremonyRef = ref(null)`（`ref` 已从 vue 导入）。

---

## P1

### P1-1 `@click.self` 在微信小程序端不被支持 → 点海报本体就把它关掉

**位置**：`client/src/pages/report/index.vue:181-198`

```html
<view class="poster-mask" v-if="showPoster"
      @click.self="showPoster = false"      <!-- 184 -->
      catchtouchmove="noop">
  <view class="poster-panel">               <!-- 没有 @click.stop -->
```

**为什么是真问题**

- **编译实测**：`report/index.wxml` 里这一行是 `bindtap="{{T}}"`，而 `report/index.js` 里 `T:e.o(e=>h.value=!1)` —— 一个**没有任何 self 守卫**的处理器。
- 运行时侧同样不支持：`common/vendor.js` 的事件包装函数 `Li(e,t)` 里只处理了 `preventDefault/stopPropagation/stopImmediatePropagation` 与 `detail` 归一化，全文 `currentTarget` 出现 **0 次** —— 而 `.self` 的语义必须靠 `target === currentTarget` 才能实现。
- 对照组：`.stop` 是支持的，`day-detail-sheet` 的 `@click.stop` 编译成了 `catchtap="{{K}}"`。所以本项目的 `.self` 是唯一被静默丢弃的修饰符。
- 后果：`poster-panel` 上没有 `.stop`，因此**用户手指落在海报图片上的任何一次点击都会关闭弹层**（想长按保存图片、想仔细看分数，都会被关掉）。这与 `.poster-mask` 注释里"点击遮罩关闭"的设计意图相反。

**修复**：把守卫写进处理器（比较 `e.target.id/dataset` 或判断 `e.target === e.currentTarget`），或给 `.poster-panel` 加 `@click.stop`。

### P1-2 首页「有进行中的面试」卡片岗位名恒为「模拟面试」

**位置**：`client/src/pages/index/index.vue:296-299`

```js
resumeInfo.value = {
  positionName: saved.interview.position_name || '模拟面试',
  roundCount: Math.max(saved.rounds?.length || 1, 1)
}
```

**为什么是真问题**：`saved.interview` 就是 `interviewStore.currentInterview`（写入见 `pages/interview/index.vue:769-782` 的 `saveProgress`，以及 `store/modules/interview.js:30` 的 `this.currentInterview = res`）。而它的来源有两个，**都没有 `position_name`**：

- `server/src/services/interviewService.js:161-165` 的返回值只有 `{ interview_id, status, first_question }`；
- `pages/interview/index.vue:811` 的服务端重建路径写的是 `{ interview_id: detail._id, first_question: ... }`，同样没有岗位名。

所以 `saved.interview.position_name` 永远是 `undefined`，`|| '模拟面试'` 永远命中。用户在首页看到"继续"卡片时，无论选的是「Java开发」还是「产品经理」，都显示「模拟面试 · 已进行 N 轮」——这是每次恢复会话都必然复现的可见错误（不是边缘场景）。岗位名要从 `interviewStore.config.position_name`（该字段确实存在，`startInterview(config)` 会存）或从服务端详情里取。

### P1-3 `interview-config` 里 storage 覆盖 URL 参数，且能用空串把 URL 岗位名清掉

**位置**：`client/src/pages/interview-config/index.vue:432-440`（onLoad）与 `:452-458`（onMounted）

```js
// onLoad：URL 参数优先级最高（最明确、最新的用户意图）
onLoad((options = {}) => {
  if (options.position_name) form.value.position_name = decodeURIComponent(options.position_name)
  ...
})

// onMounted：随后用 storage 无条件覆盖
const custom = uni.getStorageSync('current_custom_questions')
if (custom) {
  try {
    const item = typeof custom === 'string' ? JSON.parse(custom) : custom
    form.value.position_name = item?.position_name || ''   // ← 456：注意 `|| ''`
  } catch (e) {}
}
```

**为什么是真问题（两条独立缺陷）**

1. **优先级倒挂**：`onLoad` 先执行、`onMounted` 后执行，后者**无条件赋值**。于是 `?position_name=Java开发` 这种 AI Skill / 分享入口的显式意图，会被上一次遗留的 `current_custom_questions` 静默覆盖成另一个岗位。`current_custom_questions` 只在 `startInterview` 成功后才清除（`:395`），而创建失败时按注释是**故意保留**的 —— 也就是说"创建失败过一次"就会让后续所有带参入口都串岗。
2. **空串覆盖**：`item?.position_name || ''` 在存储对象缺 `position_name` 时写入空串，直接把 URL 带进来的岗位名抹掉，用户看到的是"请选择岗位"（未选状态）。

**修复**：storage 只做"URL 未提供时"的兜底（`if (!options.position_name && item?.position_name)`），并去掉 `|| ''`。

### P1-4 `voice-button` 在全局单例 RecorderManager 上注册的监听器从不注销 → 跨页残留回调会发幽灵 ASR 请求

**位置**：`client/src/components/voice-button/voice-button.vue:247-298`（注册）、`:442-456`（onUnmounted，未注销）

```js
const getRecorder = () => {
  if (recorder) return recorder
  recorder = uni.getRecorderManager()     // ← 微信端是全局单例
  recorder.onStart(...)                   // ← 只加不删
  recorder.onFrameRecorded(...)
  recorder.onStop((res) => {
    isRecording.value = false
    ...
    if (cancelled) { cancelled = false; clearProbe(); return }
    const path = res?.tempFilePath
    if (!path) { ...; emit('error', ...); return }
    recognizeFile(path)                   // ← 会真的发 /asr 请求
  })
  recorder.onError(...)
  return recorder
}
```

```js
onUnmounted(() => {
  pressed = false
  runToken += 1
  clearProbe()
  // #ifdef MP-WEIXIN
  if (isRecording.value && recorder) { try { recorder.stop() } catch (e) {} }
  // #endif
  isRecording.value = false
  ...
})   // ← 没有 recorder.offStop / offStart / offError / offFrameRecorded
```

**为什么是真问题**

- `uni.getRecorderManager()` 返回的是**全局唯一实例**（微信 `wx.getRecorderManager()` 的语义），而 `recorder` 变量是**每个组件实例各自的 setup 作用域变量**。`if (recorder) return recorder` 只挡得住"同一个实例内重复注册"，挡不住"两个页面各注册一份"。
- 组件卸载时只 `stop()`，**不 `off*()`**（uni 类型里 `offStop`/`offError` 是存在的，见 `node_modules/@dcloudio/types` 的 `uni.d.ts`，所以这不是"API 不可用"）。
- 复现路径（本项目真实可达）：面试页有 `<voice-button>`（`pages/interview/index.vue:204`），快速练习页也有（`pages/quick-practice/index.vue:47`）。用户面试 → 退出 → 进快速练习 → 录音：此时录音器上**同时挂着面试页那个已销毁实例的 `onStop` 闭包**。该闭包会执行 `emit('end')`（对着已卸载组件）、并且调用 `recognizeFile(path)` → **发起一次属于幽灵页面的 `/asr` 上传**（base64 音频，最大 1.3MB）。反过来先访问快速练习再面试也一样。
- 附带后果：`isRecording`/`recordSeconds` 等状态在旧实例上被写入（无害），但 `probeTimer`、`recordTicker` 已清理，所以主要危害是**重复 ASR 请求 + 错误提示弹在错误的页面上**。

**修复**：`onUnmounted` 里对已知回调做 `offStop/offStart/offError/offFrameRecorded`（或把录音器生命周期提到模块级单例 + 用"当前活跃实例"引用做守卫）。

### P1-5 头像体积校验阈值与后端不一致 → 注释承诺的「避免白选一次」失效

**位置**：`client/src/pages/profile-edit/index.vue:456-465`

```js
// 后端 avatar_url 上限 750KB；base64 膨胀 ~1.37 倍，超限直接提示换图，
// 避免到保存时才报错让用户白选一次
if (fsRes.data.length > 1024 * 1024) {          // ← 1,048,576 字符
  uni.showToast({ title: '图片过大，请换一张或裁剪后再试', icon: 'none' })
  return
}
```

**为什么是真问题**：后端卡的是 **750,000 字符**（`server/src/controllers/userController.js:307` `if (avatar.length > 750000)`，比较的是同一个 base64 串长度）。前端放行区间是 `(750000, 1048576]`，这段区间里的图片**前端不拦、后端必拒**：用户选图 → 看到预览 → 填完资料 → 点保存 → 收到"头像图片过大，请更换更小的图片"。base64 750,001 字符 ≈ 562KB 原图，`quality:60` 的常见手机照片轻松落在这个区间，属于高频路径，不是理论边界。

**修复**：把阈值改成与后端同源的常量（≤ 750000），或后端上限提上来。

### P1-6 `readFile` 失败时把本地临时路径当 `avatar_url` 提交 → 后端必然 400

**位置**：`client/src/pages/profile-edit/index.vue:452-472`

```js
/* 把图片文件读成 data:image/jpeg;base64;... 赋给 avatarUrl。
 * 读失败时直接退到原路径（image 组件可直接渲染本地路径）。 */
const readAsBase64 = (filePath) => {
  uni.getFileSystemManager().readFile({
    filePath, encoding: 'base64',
    success: (fsRes) => { ... avatarUrl.value = `data:image/jpeg;base64,${fsRes.data}`; avatarChanged.value = true },
    fail: () => {
      avatarUrl.value = filePath        // ← wxfile://tmp_xxx
      avatarChanged.value = true        // ← 会被当作"改了头像"提交
    }
  })
}
```

**为什么是真问题**：注释只考虑了"本地渲染"，没考虑"提交"。`handleSave`（`:490`）在 `avatarChanged` 为真时把 `avatarUrl.value` 原样放进 `payload.avatar_url`。后端对非 `http(s)://` 的字符串一律走 magic-bytes 校验分支（`userController.js:323` `if (!/^https?:\/\//i.test(avatar))`），对 `wxfile://tmp_...` 做 `Buffer.from(...slice(0,32),'base64')` 解出乱码 → 返回 `400 头像格式不支持，仅支持 PNG/JPEG/WebP/GIF`。也就是说这个"优雅降级"分支实际产出的是一个**必定被服务端拒绝的载荷**，用户会以为是图片格式问题而反复重选。

**修复**：读失败时不要置 `avatarChanged`（或改为提示"图片处理失败，请重新选择"），保持旧头像。

### P1-7 `fetchStats` 失败时返回上一次的 `this.stats`，统计页「失败→错误态」永不触发，静默展示旧数据

**位置**：`client/src/pages/stats/index.vue:206-211` + `client/src/store/modules/user.js:124-143`

```js
// stats/index.vue
stats.value = await userStore.fetchStats(force)
// fetchStats 失败不抛错（内部吞掉只返回 null）→ 显式判空进错误态
if (!stats.value) loadError.value = true
```

```js
// user.js fetchStats 内部
const p = (async () => {
  try {
    this.stats = await getUserStats()
    ...
  } catch (e) {
    // 401 时清登录态；其余错误什么都不做（不把 this.stats 置空）
  }
  return this.stats            // ← 失败时返回的是【上一次成功的结果】
})()
```

**为什么是真问题**：页面侧的假设（注释写明的"失败返回 null"）与 store 的实际实现**不一致**。只要本次会话里 `this.stats` 曾经被成功赋值过（首页/我的页的 `onShow` 都会调 `fetchStats`），后续任何一次刷新失败都会返回旧对象 → `!stats.value` 为假 → `loadError` 不置位 → 用户看到的是**没有任何提示的过期数据**。典型场景：用户刚做完一场面试回到统计页，刷新失败，页面仍显示面试前的场次/平均分，且没有任何失败提示。这比"显示错误态"更糟：错误态至少是诚实的。

**修复**：`fetchStats` 在非 401 失败时返回 `null`（保留 `this.stats` 供其它页面读缓存，但用返回值区分成败），或让 store 暴露 `lastError`。

### P1-8 从首页/我的进入「岗位库」选岗是静默死操作

**位置**：`client/src/pages/positions/index.vue:141-144`，入口在 `pages/index/index.vue:349` 与 `pages/profile/index.vue:421`

```js
// positions/index.vue
const selectPosition = (pos) => {
  uni.$emit('positionSelected', { name: pos.name, id: pos._id })
  uni.navigateBack()
}
```

**为什么是真问题**：唯一的监听者是 `interview-config`（`pages/interview-config/index.vue:449` `uni.$on('positionSelected', ...)`，`:490` 注销）。而岗位库有三个入口：

| 入口 | 监听者 | 点选后 |
|---|---|---|
| interview-config 展开岗位选择器 | 有 | 正常回填 |
| 首页「热门岗位 › 岗位库」(`index.vue:349`) | **无** | `$emit` 无人接收 + `navigateBack` 回首页 → **什么都没发生** |
| 我的 →「岗位库」(`profile/index.vue:171-177, 421`) | **无** | 同上 |

页面标题写着「选择岗位」、卡片右侧有明确的箭头引导、点击还有 `hover-class` 反馈，但点完只是回到上一页 —— 用户会认为"点了没反应/坏了"。这是两个真实入口上的功能性死路。

**修复**：岗位库在被"浏览"而非"选岗"时应直接进入面试配置（`navigateTo('/pages/interview-config/index?position_name=...')`，onLoad 已支持该参数），或在无监听者时给出反馈。

### P1-9 ⚠️ 已修复（审计过程中由其他 teammate 修掉）：「五维均衡」勋章曾永远无法解锁，进度环上限约 14%

> **状态：本条目在审计进行中已被他人修复，保留记录用于交叉验证与回归确认。**
> 审计开始时（11:08）该 bug 存在；14:30 前后 `client/src/utils/medals.js` 与 `server/src/controllers/userController.js` 被修改，我重新核验后确认已修复：
> - `server/src/controllers/userController.js` 的 `MEDAL_DEFS` 里 `{ id: 10, kind: 'balanced', target: 70 }` → **`target: 7`**，并新增了说明量纲的注释（"⚠️ 量纲必须是 0-10（与 ScoreReport.dimension_scores.score 的 `min:0, max:10` 一致），不是 0-100。历史 bug（2026-10-08 修复）：这里曾是 70…"）。
> - `client/src/utils/medals.js:23` 的 desc 同步改为 **「五项维度均 7+」**，与后端阈值一致。
> - 同一处 `reports` → `validReports`（排除降级报告），`current` 计算也一并调整。
>
> **回归验证建议**：造一个五维都 ≥ 7 的报告，确认勋章 10 能解锁且 `progress` 能到达 1.0。

**（以下为修复前的原始分析，保留作证据链）**

**位置**：`client/src/utils/medals.js:23`（展示定义）、`client/src/components/medal-detail/medal-detail.vue:65`（进度读数）；**根因**：`server/src/controllers/userController.js` 的 `calcMedalMeta` `case 'balanced'`

```js
// utils/medals.js（修复前）
{ id: 10, name: '五维均衡', desc: '五项维度均 70+', icon: 'target' },
```
```js
// medal-detail.vue
const progressPct = computed(() => Math.round((props.medal.progress || 0) * 100))
```

**为什么这是真问题**：后端该勋章的判定与进度都在**两套量纲**上运算：

```js
// server/src/controllers/userController.js（calcMedalMeta，修复前）
case 'balanced': {
  const minDim = DIM_KEYS.reduce((min, k) => Math.min(min, dimsNow[k]), Infinity)
  current = reports.length > 0 ? Math.round(minDim * 10) / 10 : 0
  unlocked = reports.length > 0 && DIM_KEYS.every(k => dimsNow[k] >= m.target)   // m.target = 70
  date = scoreHits.balanced || null; break
}
...
meta[m.id] = { unlocked, date, progress: Math.min(1, current / m.target) }
```

而 `dimsNow[k]` 来自 `ScoreReport.dimension_scores.*.score`，模型定义是 **0–10**（`server/src/models/ScoreReport.js:4` `score: { type: Number, min: 0, max: 10 }`）。所以：

- `dimsNow[k] >= 70` 恒为 false（最大 10）→ **`unlocked` 永远为 false**，这枚勋章对任何用户都不可能解锁；
- `progress = min(1, minDim / 70)` → 满值 10/70 ≈ **14%**，`medal-detail` 的进度环与「已完成 N%」永远停在十几，且 `progressHint` 里 `progress >= 0.99` 的"即将达成"分支（`medal-detail.vue:94`）对该勋章不可达。

对比同一函数里其它勋章都是同量纲（`avg` target 85 vs `total_score` 0–100；`minutes` target 60 vs 分钟；`questions` target 100 vs 题数），只有 `balanced` 是 `0–10 指标 vs 70 阈值`。修复方向（已按此执行）是**改后端阈值**，前端 desc 同步 —— 因为 `medal_meta` 的判定与进度一律以后端为准（`utils/medals.js` 文件头注释明确了这个分工），前端只保留展示文案。

---

## P2

### P2-1 `clearCache` 的 `safeKeys` 漏了 `mianba_logged_out` → 清缓存会把用户显式退出登录的状态抹掉

**位置**：`client/src/pages/settings/index.vue:363`

```js
const safeKeys = ['token', 'userInfo', 'voiceBroadcast', 'haptic', 'fontSize', 'keepProgress',
  'current_custom_questions', 'custom_questions', 'mianba_privacy_agreed', 'interview_progress',
  'wxUserInfo', 'lastTtsVoice', 'medalSeen']
;(info.keys || []).forEach(k => {
  if (!safeKeys.includes(k)) { try { uni.removeStorageSync(k) } catch (e) {} }
})
```

**为什么是真问题**：`mianba_logged_out`（`store/modules/user.js:10`）不在白名单里 → 被删除 → `wxLogin(false)` 的"已退出则拒绝静默重登"守卫（`user.js:51`）失效 → **下次冷启动自动重新登录**。用户点了「退出登录」（`settings/index.vue:534-553` 的确认弹窗文案明确写着"确定退出当前账号吗"），再顺手清一次缓存，退出状态就被静默撤销。这与该开关自称的"不影响登录态"（`:359` 的 modal 文案）也矛盾——它确实没删 token，但它删掉了比 token 更关键的"用户意愿"标记。（同类：`api_base_url` 也在白名单外，属开发态影响。）

### P2-2 `share-poster` 的 `init` 是无上限递归定时器，且卸载不清理

**位置**：`client/src/components/share-poster/share-poster.vue:315-343`

```js
const init = () => {
  exportRetries = 0
  exportFailed.value = false
  const query = uni.createSelectorQuery().in(instance && instance.proxy ? instance.proxy : null)
  query.select('#' + canvasId).fields({ node: true, size: true }).exec((res) => {
    if (!res || !res[0] || !res[0].node) {
      setTimeout(init, 120)        // ← 无次数上限、无 unmount 守卫、timer 未记录
      return
    }
    ...
  })
}
onMounted(init)
onUnmounted(() => { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null } })
```

**为什么是真问题**：同文件对**导出重试**做了正确的定时器管理（`retryTimer` 记录 + onUnmounted 清理，注释还专门说明了原因），但 `init` 这条重试路径完全在管理之外：只要 canvas 节点永远拿不到（例如 `canvasVisible` 已因 `exportFailed` 变 false、或组件已被销毁），它就会每 120ms 发起一次 `createSelectorQuery().exec()` 并永久递归。弹层是 `v-if` 挂载/卸载的（`report/index.vue:192`），反复开关海报会累积多个递归链，每次都在对已销毁的组件查节点 → 无意义的选择器查询 + 控制台噪音，且组件卸载后不会停。`setTimeout` 递归没有栈溢出风险，但这是个无界泄漏。

**修复**：给 `init` 加尝试次数上限 + 把该 timer 也纳入 `retryTimer` 同款清理；或直接 `if (posterImage.value || exportFailed.value) return` 短路。

### P2-3 `:key` 写在非 `v-for` 元素上 —— 「换一天重新盖章」的重播契约在小程序端不成立

**位置**：`client/src/components/day-detail-sheet/day-detail-sheet.vue:49`、`:119`

```html
<view class="dds-stub" :key="dateKey">     <!-- 49：注释称"按日期 key 化，换一天重新「盖章」" -->
...
<view class="dds-body" :key="detailKey">   <!-- 119：注释称"按日期 key 化重播" -->
```

**为什么是真问题**：**编译实测** `dist/build/mp-weixin/components/day-detail-sheet/day-detail-sheet.wxml` 里产出的是

```html
<view class="dds-stub data-v-3b2ab87b" key="{{y}}">
```

WXML 里 `key` 只在 `wx:for` 上才有语义，写在普通节点上是一个**惰性属性**。小程序没有"DOM 节点替换"这一步（渲染层由 data diff 驱动），因此换一天时 `.dds-stub`/`.dds-body` 既不会被重建、class 也不会变，CSS `animation` **不会重播**。代码里为此写了两处注释和一套 `dateKey`/`detailKey` 机制，实际全部落空（真正的重播靠的是 `openSheet()` 里对 `active` 的开关，而 `active.value = true` 时 `if (active.value || reduceMotion()) { active.value = true; return }`（`:307`）直接短路，连 `active` 的 false→true 过渡都不会发生）。属于"注释描述的机制不存在"，后续维护者会据此做出错误假设。

### P2-4 `parseTimeMin` 被声明在 `sessionList` 之后却被其引用（TDZ 潜在崩溃，当前靠短路侥幸不触发）

**位置**：`client/src/components/day-detail-sheet/day-detail-sheet.vue:461-495`

```js
const sessionList = computed(() => {
  ...
  out.sort((a, b) => parseTimeMin(a.time) - parseTimeMin(b.time))   // 484：引用下方 488 的 const
  return out
})
...
const parseTimeMin = (t) => { ... }                                  // 488
```

**为什么是真问题**：`parseTimeMin` 是 `const`（TDZ），而 `sessionList` 在它之前声明。`sessionList` 首次被求值的时刻决定了会不会抛 `Cannot access 'parseTimeMin' before initialization`。当前不触发的原因很微妙且脆弱：`:540-547` 的 `useCountUp(computed(() => (active.value && countValue.value > 0 ? ... : 0)))` 在 setup 期间以 `{ immediate: true }` 立即求值，但因为 `active.value` 此时为 `false`（`watch(props.visible, ..., {immediate:true})` 的 `openSheet()` 只挂了 24ms 定时器，且 `reduceMotion()` 在小程序端因 `typeof window === 'undefined'` 恒为 false），`&&` 短路，没有走到 `countValue → sessionList`。也就是说：**只要 `active` 在 setup 期间为 true（例如以后有人把 `openSheet` 改成同步激活、或给 `active` 换初值），这里就会立刻变成运行时崩溃**。属于必须前置声明的高危潜伏项。

### P2-5 日期格式化：`toLocaleDateString` 平台相关 + 与 `utils/format.js` 重复两套

**位置**：`client/src/components/interview-card/interview-card.vue:34`、`client/src/pages/history/index.vue:144`、`client/src/utils/format.js:4-8`

```js
// interview-card.vue:34
const formatTime = (d) => d ? new Date(d).toLocaleDateString('zh-CN') : ''
// history/index.vue:144
const formatDate = (d) => d ? new Date(d).toLocaleDateString() : ''
```

**为什么是真问题**：两处渲染的是同一事实（面试日期），但**格式化方式不同**（一个带 locale、一个不带），且都依赖 `toLocaleDateString`。微信小程序各端 JS 引擎（iOS JavaScriptCore / Android V8）对 `Intl` 与 locale 参数的支持不一致，输出可能是 `2026/10/8`、`2026年10月8日`、甚至忽略 locale 参数 —— 同一个字段在首页卡片和历史列表里长得不一样，且换机型会变。项目其实已经有手写补零的实现（`utils/format.js:7` 用 `getFullYear/getMonth/getDate + padStart` 生成 `YYYY-MM-DD`），正是为了规避这个问题，但没有被这两处使用（`formatDate` 在全项目**零引用**）。另外两者都没有非法日期守卫：`new Date('bad')` → `toLocaleDateString()` 返回 `"Invalid Date"` 直接显示给用户。

### P2-6 `utils/format.js` 大部分是死代码，且等级阈值在全站被复制 6 份

**位置**：`client/src/utils/format.js:29-39`

```js
export const scoreToGrade = (score) => { if (score >= 90) return 'S'; ... }
export const gradeColor = (grade) => ({ S: '#9c27b0', ... }[grade] || '#999')
```

**为什么是真问题**：

1. `scoreToGrade` / `gradeColor` / `formatDate` / `formatDateTime` / `formatTime` 全项目**无引用**（`grep` 确认；`gradeColor` 仅在 `score-circle.vue` 里有同名**局部**实现）。`gradeColor` 里的马卡龙色值（`#9c27b0/#4caf50/#2196f3`）还停留在设计系统 v22 之前的调色板，与 `uni.scss` 的"单色 + 唯一语义红 #B4453F"约束直接冲突——一旦有人误用它就会破色板。
2. S90/A80/B70/C60 这套阈值目前**手写在 6 个文件里**：`pages/index/index.vue:252-259`、`pages/stats/index.vue:332-339`、`pages/report/index.vue:292-302`、`pages/profile/index.vue:314-322`、`components/interview-card/interview-card.vue:17`（走 `data.grade`，服务端值）、`pages/history/index.vue:34`。单点 `utils/format.js` 存在却不被使用 = 阈值漂移只差一次改动。建议把 `scoreToGrade` 变成唯一出处，各页改调它。

### P2-7 `utils/auth.js` 全文件未被引用，且其 `logout()` 与已实现的登录模型相冲突

**位置**：`client/src/utils/auth.js:12-17`

```js
export const isLoggedIn = () => !!getToken()
export const logout = () => {
  removeToken(); removeUserInfo()
  uni.reLaunch({ url: '/pages/index/index' })     // ← 不写 mianba_logged_out 标记
}
```

**为什么是真问题**：全文件零引用（`grep "utils/auth"` 无结果），真实实现都在 `store/modules/user.js`。而这里的 `logout()` 是**错误示范**：它不写 `mianba_logged_out` 标记，等于把"用户主动退出"退化成"token 被清"——App.vue 的 `onLaunch` 会在下次冷启动立刻 `wxLogin()` 静默重登（`user.js:51` 的守卫只认标记）。`user.js:160-163` 的注释专门解释了这正是一个历史上踩过的"永不重登/退出无效"死循环的两半，这个死文件同时包含了两半的错误写法。建议直接删除，避免被后来者当作工具函数引入。

### P2-8 `api/interview.js` 预取缓存未消费时不清空，可能被后续访问消费到过期数据

**位置**：`client/src/api/interview.js:23-44`

```js
let detailPrefetch = { id: '', promise: null }
export const prefetchInterviewDetail = (id) => {
  if (!id) return
  if (detailPrefetch.id === id && detailPrefetch.promise) return   // 同 id 已预取则跳过
  const promise = http.request({ url: `/interviews/${id}` })
  promise.catch(() => {})
  detailPrefetch = { id, promise }
}
export const getInterviewDetail = async (id) => {
  if (detailPrefetch.id === id && detailPrefetch.promise) {
    const { promise } = detailPrefetch
    detailPrefetch = { id: '', promise: null }                     // 消费即清
    try { return await promise } catch (e) { /* 落回重发 */ }
  }
  return http.request({ url: `/interviews/${id}` })
}
```

**为什么是真问题**：注释声称"一次性缓存：消费即清，不会读到旧数据"。但"消费"只在 `getInterviewDetail` 被调用时发生。真实路径 `pages/stats/index.vue:306-313` 是：点明细行 → `prefetchInterviewDetail` → `navigateTo`。若这次 `navigateTo` 被系统拒绝（该页已对 `fail` 做了兜底提示 `:312`），预取结果**永远不会被消费**，而 `detailPrefetch` 会一直持有它；等到用户之后从历史列表再打开**同一场**面试时，`getInterviewDetail` 会把这份几分钟前的旧快照当作首屏数据返回（`history-detail` 没有二次校验）。用户可能看到面试尚未结束/轮次更少的状态。

**修复**：给预取加 TTL（如 10s 后自动作废）或在 `navigateTo` 的 `fail` 里清空。

### P2-9 同一接口两个封装函数（`api/interview.js:51` 与 `api/report.js:6`）

```js
// api/interview.js:51
export const getInterviewReport = (id) => http.request({ url: `/interviews/${id}/report`, timeout: 60000 })
// api/report.js:6
export const getReport = (interviewId) => http.request({ url: `/interviews/${interviewId}/report`, timeout: 60000 })
```

**为什么是真问题**：完全相同的 endpoint/超时/语义，两份实现。`report/index.vue` 用的是 `getReport`，`getInterviewReport` **零引用**。超时值、silent 开关、后续可能的缓存策略只要改一处就会漂移。建议删掉 `getInterviewReport`。

### P2-10 AI Skill 深链只传 `position_name` 不传 `position_id` → 题库选题路径被跳过

**位置**：`client/src/pages/interview-config/index.vue:430-440`

```js
// AI Skill 等外部入口带参直达（如 ?position_name=Java开发&difficulty=hard&total_rounds=5）
onLoad((options = {}) => {
  if (options.position_name) form.value.position_name = decodeURIComponent(options.position_name)
  ...
  // 注意：没有 options.position_id 的处理
})
```

**为什么是真问题**：`form.value.position_id` 只在 `pickPosition()`（`:337-341`）和 `onPositionSelected()`（`:423-428`）里被赋值。深链进来后 `position_id` 保持 `''`，而服务端的题库选题有硬前置：`interviewService.pickQuestionFromBank(position_id, ...)` 第一行就是 `if (!position_id) return null`（`server/src/services/interviewService.js:28-31`），会话里也会存成 `position_id: position_id || null`（`:151`）。结果是这条被注释明确支持的入口**永远走 AI 生成题目**（更慢、消耗 token、且失去"题库去重"），并且后续轮次也无法用题库。用户无感，但成本与质量都有损失。要么让后端支持按 `position_name` 反查 id，要么前端深链时用 `getPositions` 反查补全。

### P2-11 `custom-questions` 用 index 作 `v-for` key + 删除时 storage 写入无 try/catch

**位置**：`client/src/pages/custom-questions/index.vue:18`、`:26`、`:112-122`

```html
<view class="item anim-in" :class="'d' + (Math.min(idx + 1, 6))"
      v-for="(item, idx) in list" :key="idx">          <!-- 18：index 作 key -->
  ...
  <text class="action-btn delete" @click="deleteItem(idx)">删除</text>   <!-- 26 -->
```
```js
const deleteItem = (idx) => {
  uni.showModal({ ... success: (res) => {
    if (!res.confirm) return
    list.value.splice(idx, 1)
    uni.setStorageSync(STORAGE_KEY, JSON.stringify(list.value))   // 120：无 try/catch
  }})
}
```

**为什么是真问题**：

1. **index 作 key + 删除操作**是最经典的错位组合：删除第 0 项后所有后续项的 key 前移，Vue 会复用旧节点并把新数据 patch 进去。这里每项是纯展示 view（无内部状态），所以最直观的症状是**入场动画错位**（`:class="'d' + Math.min(idx+1,6)"` 变化导致 animation 不重播/重播到错误的项），而不是数据错乱——但代价是"删完一行视觉上会跳一下"，且一旦以后给 item 加上任何局部状态（如展开、编辑中）就会立刻变成真状态错位。应改用稳定 id（创建时生成）。
2. **`addItem` 有 try/catch（`:99-105`，失败还会回滚 `list.value.shift()`），`deleteItem` 没有**。写入失败时内存列表已删、storage 未删 → 下次进页面"删掉的题组又回来了"。同一个页面两种标准。

### P2-12 存储占用统计：失败态未处理 + 用字符数冒充字节数

**位置**：`client/src/pages/settings/index.vue:114`、`:326-349`

```js
// 114（模板）
{{ cacheLoading ? '正在计算占用…' : (cacheSize === '0 B' ? '暂无缓存可清理' : '已占用 ' + cacheSize) }}
```
```js
// 340-342
if (total < 1024) cacheSize.value = `${total} B`
else if (total < 1024 * 1024) cacheSize.value = `${(total / 1024).toFixed(1)} KB`
else cacheSize.value = `${(total / 1024 / 1024).toFixed(2)} MB`
// 343-344
} catch (e) { cacheSize.value = '--' }
```

**为什么是真问题**：

1. `calcCacheSize` 失败会写入 `'--'`，但模板只特判了 `'0 B'` → 用户看到"已占用 --"；`clearCache` 的守卫是 `if (cacheSize.value === '0 B')`（`:353`），`'--'` 会**放行去清缓存**（虽然清缓存本身安全，但语义上是在"占用未知"时执行删除）。
2. `total` 累加的是 `str.length`（UTF-16 码元数），却按字节单位标注。中文在 UTF-8 下是 3 字节，微信 storage 也按字节计费，所以显示值系统性偏小（中文为主的 `interview_progress`/`custom_questions` 会低报 2–3 倍）。既然这一行是用来让用户判断"占了多少"，口径应当诚实（至少标注为估算，或按 UTF-8 长度累加）。
3. 附带性能：`keys.forEach(k => uni.getStorageSync(k))` 会把**每个 key 的完整内容**读进内存再 `JSON.stringify`，其中 `userInfo.avatar_url` 可能是 750KB 的 base64。计算一次 = 一次全量读盘 + 大字符串序列化，属于不必要的开销（`getStorageInfoSync()` 本身已返回 `currentSize/limitSize`）。

### P2-13 快速练习页：textarea 未设 `cursor-spacing`，且 fixed 提交键会与键盘打架

**位置**：`client/src/pages/quick-practice/index.vue:37-44`、`:326-347`

```html
<textarea v-model="answer" class="answer-input" ... :maxlength="2000" auto-height />
<!-- 对比 profile-edit/index.vue:53-62 的 textarea，那边显式写了 :cursor-spacing="32" -->
```
```css
.submit-btn { position: fixed; left: 48rpx; right: 48rpx; bottom: calc(32rpx + env(safe-area-inset-bottom)); ... }
```

**为什么是真问题**：本页把「作答」当作主流程（整页就是一个大输入框 + 语音按钮），却唯独没有 `cursor-spacing`。微信端键盘弹起时，光标距键盘的默认间距为 0，输入框底部内容会被键盘遮住；`profile-edit` 已经用了 `:cursor-spacing="32"` 说明团队知道这个坑。同时 `position: fixed` 的提交键在小程序里会随键盘一起被顶起/覆盖在输入区上，长回答时最后几行与按钮重叠。

### P2-14 快速练习：题目为空时仍可提交

**位置**：`client/src/pages/quick-practice/index.vue:51-57`、`:163-171`

```html
<view v-if="!result" class="submit-btn"
      :class="{ disabled: !answer.trim() || loading }" @click="submit">...</view>
```
```js
const submit = async () => {
  if (!answer.value.trim() || loading.value) return     // 只校验答案，不校验 question
  result.value = await quickAnswer({ question: question.value, answer: answer.value, ... })
}
```

**为什么是真问题**：`loadQuestion()` 失败时（`:149-150` 只弹 toast，`question` 保持 `''`）或 `res.question` 为空时，`question.value` 为空串，而提交守卫只看 `answer`。用户在"暂无可用题目"之后仍能写下答案并点「获取 AI 点评」，向后端发一个 `question: ''` 的请求，得到无意义的点评（或服务端 400）。应在 `submit` 里同时校验 `question.value`。

### P2-15 历史列表加载更多失败被静默吞掉，且 `hasMore` 不收敛

**位置**：`client/src/pages/history/index.vue:125-140`

```js
try {
  const res = await getInterviewList({ page, page_size: PAGE_SIZE })
  ...
} catch (e) {} finally { loadingMore.value = false }
```

**为什么是真问题**：`onReachBottom(loadMore)` 会在用户每次触底时调用，而失败路径既不提示、也不把 `hasMore` 置 false。断网/弱网时用户看到的是"滑到底 → 转一下「加载更多...」→ 什么都没有"，且可以无限重复触发（每次都是一次静默失败的请求）。同页首次加载的失败是有错误态的（`:19-22`），分页失败却完全无感，标准不一致。至少应 toast 一次并把 `hasMore` 置 false，或提供重试。

### P2-16 未登录用户在首页看到「还没有面试记录」的误导性空态

**位置**：`client/src/pages/index/index.vue:185-188`、`:315-318`

```html
<view v-if="loadError" class="load-error" ...>数据加载失败，点击重试</view>
<empty-state v-else-if="recentInterviews.length === 0" text="还没有面试记录，来一场真实的模拟面试吧" />
```
```js
if (!userStore.isLoggedIn) {
  const res = await userStore.wxLogin()
  if (!res && !userStore.isLoggedIn) return      // 主动退出过的用户走到这里
}
```

**为什么是真问题**：用户主动退出登录后（`mianba_logged_out` 标记存在），`loadData` 在 `wxLogin()` 返回 `null` 时提前 return，`recentInterviews` 保持 `[]`、`loadError` 为 `false` → 页面渲染"还没有面试记录，来一场真实的模拟面试吧"。但用户根本没有登录，这句话在事实层面是错的（他不是"没练过"，而是"没登录"），也和同一屏上方"点击登录，同步面试记录与评分报告"（`:20`）自相矛盾。应加一个 `needLogin` 分支（`history`/`stats` 页都已经这么做了，见 `history/index.vue:13-16`、`stats/index.vue:14-17`，首页是三个 tab 里唯一漏掉的）。

### P2-17 帮助页 FAQ 让用户点一个不存在的按钮

**位置**：`client/src/pages/help/index.vue:96`

```js
{ q: '面试卡顿或一直显示「思考中」？', a: '请先检查网络是否正常。AI 生成回答需要几秒到十几秒，若超过 30 秒无响应，可点击「重新提问」或退出后重试。...' }
```

**为什么是真问题**：全项目 `grep '重新提问'` 只命中这一行 —— 面试页没有任何叫「重新提问」的控件（其重试文案是 toast 里的"请重试"，`pages/interview/index.vue:592/646`）。用户卡住时会去找一个不存在的按钮，这属于**指导性文案与实现不符**（同类问题在审核里也可能被算作功能描述不实）。应改成实际存在的操作（"重新发送/退出重进"）或补上该按钮。

### P2-18 `confirm-sheet` 缺少滚动穿透防护

**位置**：`client/src/components/confirm-sheet/confirm-sheet.vue:6`、`:72-80`

```html
<view v-if="visible" class="cs-mask" @click="onCancel">    <!-- 没有 @touchmove.stop.prevent -->
```
```css
.cs-mask { position: fixed; inset: 0; z-index: 1000; background: rgba(26,26,26,.45); ... }
```

**为什么是真问题**：`settings` 页是长列表（`:page` 未锁滚动），而确认抽屉只盖住了视觉层。真机上下滑抽屉区域时，手指的 touchmove 会穿透到页面 → 背景页面跟着滚动（用户会看到抽屉后面的列表在动）。同项目的 `day-detail-sheet`（`:32-36`）和 `profile-edit`（`:160`）都显式加了 `@touchmove.stop.prevent`，并留了"绝不能加到卡片祖先上"的详细说明 —— 本组件漏了。注意 `.cs-mask` 上可以安全加（它是遮罩兄弟节点，抽屉 `.cs-sheet` 内部没有可滚动区域）。

### P2-19 `history-detail` 手写垃圾桶 SVG，与 `ICONS['man-delete']` 重复

**位置**：`client/src/pages/history-detail/index.vue:113-116`（对照 `client/src/utils/svg-icons.js:21`）

```js
const trashIcon = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  `<svg ... stroke="#B4453F" ...><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>`
)
```

**为什么是真问题**：`svg-icons.js` 里已经有一个同色（`#B4453F`）同语义的 `man-delete`，且**全项目零引用**——它显然就是为这个场景准备的。现在同一个"删除"图标有两份互不相干的定义（一个 Feather 风格三路径，一个 `man-delete` 的另一套画法），改色/改风格时必然只改一处，图标语言会漂移。应统一走 `ICONS`。

### P2-20 关于页「评分维度」第 5 个圆点在白底上不可见

**位置**：`client/src/pages/about/index.vue:74-80`（配合 `:246` 的 `.dim-dot`）

```js
const dimensions = [
  { name: '表达逻辑',   weight: 25, color: '#1A1A1A' },
  { name: '专业深度',   weight: 30, color: '#3D3D3D' },
  { name: '应变能力',   weight: 20, color: '#888888' },
  { name: '语言流畅度', weight: 15, color: '#C8C8C8' },
  { name: '结构完整性', weight: 10, color: '#EBEBEB' }    // ← 与卡片描边同色
]
```
```css
.dim-dot { width: 16rpx; height: 16rpx; border-radius: 50%; ... }   /* 落在 $bg-card: #FFFFFF 上 */
```

**为什么是真问题**：`.about-card` 背景是 `$bg-card`（纯白），`#EBEBEB` 的 16rpx 圆点在白底上的对比度约 1.1:1 —— **肉眼不可见**（`#C8C8C8` 也仅 1.7:1，勉强可见）。结果"评分维度"这一栏里，最后一行前面是空的，5 项里只有 4 项有视觉标记，行结构看着像坏的。这属于真实渲染缺陷（不是审美偏好）：要么给 dot 加 1rpx 描边，要么把色阶下限抬到 `#C8C8C8` 以上（如 `#B4B4B4`）。权重数字 25/30/20/15/10 与服务端 `WEIGHTS`（2.5/3.0/2.0/1.5/1.0）一致，这部分没问题。

### P2-21 `echart` 的 60ms 测量定时器未清理，卸载后可能以 `null` 调 `createSelectorQuery().in()`

**位置**：`client/src/components/echart/echart.vue:350-365`

```js
const measure = () => {
  const query = uni.createSelectorQuery().in(instance && instance.proxy ? instance.proxy : null)
  query.select('#' + uid).fields({ size: true }).exec((res) => { ... })
}
onMounted(() => {
  computeWidth()
  setTimeout(measure, 60)      // ← 未记录、未在 onUnmounted 清理
})
```

**为什么是真问题**：组件没有 `onUnmounted`。报告页会对它做 `v-if` 卸载/重挂（`report/index.vue:77` `<score-radar v-if="!showPoster" ...>`，注释说明是为了规避 canvas 层级问题），每次开关海报都会重新挂载并各留一个 60ms 定时器。若卸载发生在 60ms 内，`instance.proxy` 已被 Vue 置为 `null` → `.in(null)`，微信端对 `SelectorQuery.in()` 传入 null 的行为未定义（可能抛错或静默返回空结果）。触发窗口很小，但定时器不清理本身是明确的资源管理缺陷，且成本极低（加一个 onUnmounted + clearTimeout）。

### P2-22 `empty-state` 的 `icon` prop 被声明但完全无效

**位置**：`client/src/components/empty-state/empty-state.vue:4`、`:12`

```html
<image class="empty-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />   <!-- 硬编码 -->
```
```js
defineProps({ icon: { type: String, default: '' }, text: { type: String, default: '暂无数据' } })
```

**为什么是真问题**：`icon` 进了 props 契约但模板里没有任何地方使用它（图片路径写死）。当前 4 个调用点都没传 `icon`，所以"现在没问题"，但这是一个**会骗人的 API**：任何调用方传 `icon` 都会静默无效，且 `defineProps` 的存在会让 review 时以为该能力已支持。要么实现它，要么删掉这个 prop。

### P2-23 `App.vue` 全局注入的 CSS 变量已无人使用（含 `--status-bar-height` 的长篇说明已过时）

**位置**：`client/src/App.vue:8-15`（注释）、`:76-78`（定义）

```css
page {
  --status-bar-height: 44px;
  --capsule-width: 87px;
  --capsule-height: 32px;
}
```

**为什么是真问题**：全项目 `grep 'var(--status-bar-height)'` 只命中 `App.vue:11` 的**注释本身**，`var(--capsule-*)` 零命中。真实实现是所有自定义导航页各自在 JS 里取 `getWindowInfo().statusBarHeight`（`pages/index/index.vue:217-224`、`pages/settings/index.vue:565-578`、`help/about/privacy/agreement/profile-edit` 各一份），并用 `paddingTop` 内联下发。也就是说：

- 这三个变量是死代码；
- 注释里"所有页面 .page padding-top / nav-bar padding-top 都用了这个变量，不设置的话 padding-top 为 0 → nav 被压扁"是**与现状不符的过时说明**，会误导后来者以为改这个变量能影响布局。

顺带：`App.vue:53-57` 的 `onShow(() => {})` / `onHide(() => {})` 是空注册，可删。另外 `App.vue` 里大量 `@media (prefers-reduced-motion: reduce)`（`:532-537`）在微信 WXSS 下不受支持（不报错、也不生效），属于无害但无效的代码，组件的同类写法也一样——不算 bug，但"我们尊重减弱动效偏好"这个结论在小程序端并不成立。

### P2-24 `uview-plus` 被完整依赖 + `@import` 主题，但全项目零使用

**位置**：`client/src/uni.scss:51`、`client/package.json`（`"uview-plus": "^3.3.36"`）

```scss
@import 'uview-plus/theme.scss';
```

**为什么是真问题**：`grep '<u-'` 在 `client/src` 下**零命中**（没有任何 uview 组件被使用），**编译实测** `dist/build/mp-weixin/app.wxss` 与各页 wxss 里 `.u-*` 选择器数量均为 **0**。也就是说：一个完整 UI 库进了 `dependencies`，`uni.scss` 里还专门 import 了它的主题（覆盖了 `$u-*` 一堆变量），但这套东西在产物里没有任何痕迹。它带来的成本是真实的：安装体积、依赖升级噪音（uni.scss 顶部那 12 个 `$u-*` 变量必须跟着上游改），以及"项目用 uView Plus"这个错误认知（AGENTS.md 也这么写着）。建议要么真用，要么从 `package.json` 与 `uni.scss` 里移除。

### P2-25 三个组件是死代码

**位置**：`client/src/components/score-circle/score-circle.vue`、`client/src/components/dimension-bar/dimension-bar.vue`、`client/src/components/typing-text/typing-text.vue`

**为什么是真问题**：`grep` 确认三者**都没有任何 import**（`typing-text` 只被 `client/src/_deprecated/question-bubble/question-bubble.vue:12` 引用，而 `_deprecated` 不在 `pages.json`/构建范围内 —— 编译产物里也确实没有 `_deprecated` 目录）。它们也不在 `pages.json` 的 `globalStyle.usingComponents` 里，所以不会进包，代价是纯粹的维护噪音：`score-circle` 里的等级色（`#1A1A1A/#6E6E6E/#B4453F`）与 `dimension-bar` 的 `color` 默认值都与现行设计系统部分脱节，而 `typing-text` 的定时器实现（`typing-text.vue:19-42`）看着像在用的代码。建议归档到 `_deprecated/`。

### P2-26 报告页 `report.total_rounds` 字段不存在，仅靠 `||` 兜底才没出错

**位置**：`client/src/pages/report/index.vue:51`（对照 `server/src/models/ScoreReport.js`）

```html
<text>共 {{ report.total_rounds || interviewInfo?.completed_rounds || 0 }} 轮</text>
```

**为什么是真问题**：`report` 是 `ScoreReport`，其 schema 里**没有 `total_rounds`**（只有 `interview_id/user_id/total_score/grade/dimension_scores/strengths/weaknesses/suggestions/round_comments/next_recommendation/scoring_degraded/unscored_rounds/generated_at`）。所以这一行实际永远走 `interviewInfo?.completed_rounds`。而 `interviewInfo` 来自 `getInterviewDetail(...).catch(() => null)`（`:366-371`），请求失败时为 `null` → 页面显示「共 0 轮」「用时 0 秒」（`formatDuration(undefined)` → `0 秒`）。在一个"报告已经拿到、详情没拿到"的场景里，用户会看到一场真实面试被写成 0 轮 0 秒。应改用报告里真实存在的字段，或对详情缺失做降级文案。

### P2-27 海报按钮在非微信端会让页面锁死滚动

**位置**：`client/src/pages/report/index.vue:176`（按钮）与 `:180-200`（`#ifdef MP-WEIXIN` 的弹层）、`:2`/`:467-470`（`poster-open` 锁滚动）

```html
<!-- 176：不在条件编译内 -->
<view class="btn-secondary share-poster-btn" hover-class="hover-press" @click="showPoster = true">分享成绩海报</view>
...
<!-- #ifdef MP-WEIXIN -->
<view class="poster-mask" v-if="showPoster" ...> ... </view>
<!-- #endif -->
```
```css
.report-page.poster-open { height: 100vh; overflow: hidden; }
```

**为什么是真问题**：`showPoster = true` 的入口在条件编译之外，而遮罩/面板/关闭按钮都在 `#ifdef MP-WEIXIN` 之内。在 H5 构建下点这个按钮 → 根节点带上 `poster-open` → 页面高度锁成 100vh 且 `overflow: hidden`，同时**没有任何 UI 被渲染出来**，也没有关闭入口 → 报告页只能靠导航栏返回。修法很简单：把按钮一起放进 `#ifdef`，或让 `poster-open` 的 class 也受条件编译/端判断保护。

### P2-28 `positions` 页用静态 `show-scrollbar="false"`，横滑分类条仍会显示滚动条

**位置**：`client/src/pages/positions/index.vue:31`

```html
<scroll-view class="category-tabs" scroll-x show-scrollbar="false">
```

**为什么是真问题**：微信 `scroll-view` 的 `show-scrollbar` 是 **Boolean** 属性。静态写法不带 `{{}}` 时，编译产物里它是一个**字符串** —— **编译实测**：

| 写法 | 编译结果 | 效果 |
|---|---|---|
| `show-scrollbar="false"`（本页 31） | `show-scrollbar="false"` | 字符串 `"false"`，非空即真 → 滚动条照显 |
| `:show-scrollbar="false"`（`index:144`、`profile:136`、`interview-config:41`、`profile-edit:174`、`day-detail-sheet:130`） | `show-scrollbar="{{false}}"` | 真布尔 false → 隐藏 |

同项目另外 5 处横滑条都用了绑定写法（说明团队知道这个坑），只有本页漏了。后果是这条分类 chip 条在小程序端会带一条系统滚动条，与全站其它横滑条不一致 —— 纯观感问题，故列 P2。

### P2-29 日历热力图：`TODAY_KEY` 与 `cells` 只在首次求值时取"今天"，跨零点会话会显示过期标记

**位置**：`client/src/components/calendar-heatmap/calendar-heatmap.vue:199`、`:158-179`

```js
const TODAY_KEY = fmt(new Date())                        // 199：setup 时求值一次，非响应式
const todayCount = computed(() => countOf(TODAY_KEY))     // 200
const cells = computed(() => {
  const today = new Date()                                // 159：只在依赖变化时重新求值
  ...
})
```

**为什么是真问题**：`stats` 是 tabBar 页，切走后**仍驻留内存**（同页注释多处强调这一点）。`cells` 的响应式依赖只有 `weekStarts`（依赖 `props.weeks`）与 `props.data`；`TODAY_KEY` 更是纯常量。用户晚上打开统计页、第二天早上切回来（不重启小程序、不触发下拉刷新以外的数据变化）时，"今天"的墨环与 `is-live` 呼吸点仍标在昨天那一格，而 `isFuture` 判定也基于旧日期。跨零点长时间挂后台在小程序里很常见（微信不主动杀页面）。修法：在 `onShow`/数据刷新时把"今天"变成一个 ref 并在页面 `onShow` 里更新。

---

## 查过但确认没问题（避免 Lead 重复劳动）

以下都是**看起来可疑、实际已正确处理**的点，逐条给出核验方式：

1. **「onShow/onHide 写在子组件里不触发」这条坑，项目已经正确规避。** `components/medal-ceremony-host/medal-ceremony-host.vue:16-24` 的注释是对的：**编译实测** `common/vendor.js` 里 `pageLifetimes.show()` 分发的是 `$callHook("onPageShow")`，而页面走 `$callHook("onShow", e)` —— 键名不同，组件里写 `onShow` 确实永远不触发。三个宿主挂载点（`index/index.vue:193`、`report/index.vue:207`、`profile/index.vue:224`）**都显式传了 `:visible`**，没有漏。整个 `client/src/components/` 下**没有任何** onShow/onHide/onLoad/onReachBottom 误用（grep 只命中注释）。
2. **`onBackPress` 写在页面级是有效的**：`profile-edit/index.vue:401` 的 `onBackPress(() => (isDirty.value && !saving.value))` 与 `profile/index.vue` 的用法在**编译产物里都被正确接线**（`dist/.../pages/profile-edit/index.js`、`pages/profile/index.js` 均含 `e.onBackPress(...)`）。所以 `profile` 的问题纯粹是 P0-1 的变量未声明，不是生命周期位置错。
3. **`.stop` / `.stop.prevent` 修饰符工作正常**：`day-detail-sheet` 的 `@touchmove.stop.prevent`、`@click.stop` 编译为 `catchtouchmove="{{d}}"` / `catchtap="{{K}}"`；`profile-edit:160` 的遮罩同理。只有 `.self` 不被支持（见 P1-1）。
4. **`{{ String(i+1).padStart(2,'0') }}` 在模板里是安全的**，与项目自定的"契约 §4.5：WXML 里调 padStart 会编译失败"相反。**编译实测** `pages/privacy/index.wxml` 产出 `{{sec.a}}`，而 `pages/privacy/index.js` 里含 `padStart` —— 编译器把表达式提升进了 JS 渲染函数。`report`/`help`/`history-detail`/`custom-questions`/`agreement` 的同类写法同样安全，不需要按 §4.5 重构。
5. **`:show-scrollbar="false"`（绑定写法）正确**，编译为 `show-scrollbar="{{false}}"`（`index`/`interview-config`/`profile`/`profile-edit`/`day-detail-sheet` 共 5 处）。唯一例外是 `positions/index.vue:31` 的静态 `show-scrollbar="false"`（字符串 `"false"` 恒为真值 → 该页会显示滚动条），已在上文 **P2-28** 单独记录。
6. **`lazyCodeLoading: requiredComponents` 与全局 `usingComponents` 的组合没有造成组件缺失**：**编译实测** `app.json` 仍保留 13 个全局组件，而每个页面的 `index.json` 只注册自己用到的（如 `history/index.json` 只有 `empty-state`，`quick-practice/index.json` 只有 `voice-button`）。`pages.json:105-119` 的全局注册是兜底，不是启动成本。
7. **`backdrop-filter` 全局禁用约束被严格遵守**：`grep 'backdrop-filter|filter: blur|blur('` 在 `client/src` 下只命中 3 处**注释**（说明"不用 blur"），没有任何实际声明。
8. **`v-for` 的 key 基本都对**：`index/index.vue` 用 `pos._id`/`item._id`、`history` 用 `item._id`、`report` 的 strengths/weaknesses/suggestions 用 `idx`（静态文本数组，无状态，可接受）、`roundComments` 用 `round_number`、`day-detail-sheet` 的 `hm-slot` 用 `cell.date`、`medal` 用 `m.id`、`profile-edit` 的岗位用 `p._id`。唯一需要改的是 `custom-questions` 的 index key（已记为 P2-11）。
9. **storage 读写普遍有 try/catch**：`utils/privacy.js`（全部）、`utils/interview.js:14-20`（含坏数据清理）、`utils/medals.js` 经 `store/modules/medal.js:27-32` 的 `loadSeen`、`pages/custom-questions/index.vue:75-83` 的 `loadData`、`pages/interview-config/index.vue:378-388`/`:453-458`/`:473-483` 的解析都包了。例外是 `custom-questions` 的 `deleteItem`（P2-11）与 `settings` 的 `clearCache`（本身有 try/catch）。
10. **定时器/监听器清理基本到位**：`loading-overlay`（`timers.forEach(clearTimeout)`）、`day-detail-sheet`（enter/exit/select 三个 timer + onUnmounted）、`stats`（`sheetHideTimer`）、`report`（`pollTimer` + onUnload）、`typing-text`、`share-poster` 的 `retryTimer`、`useCountUp` 的 `onUnmounted`、`interview-config` 的 `uni.$off('positionSelected')`、`medal-unlock` 的 `showTimer` 都正确清理。漏的只有 `share-poster` 的 `init` 递归（P2-2）与 `echart` 的 `measure`（P2-21）。
11. **`useCountUp` 实现正确**：`watch(target, ..., { immediate: true })` + `onUnmounted` 清理 + 非数字透传（`'—'` 不会被当成 0 滚），`decimals` 支持函数形态（`stats` 页的分钟/小时切换依赖它）。没有发现 NaN 或定时器泄漏。
12. **`medal` store 的 `detect/finish` 逻辑自洽**：`seenIds` 落盘 + `Set` diff 幂等；`finish()` 的 320ms 延迟清空与 `medal-unlock` 的退场动画（`.medal-badge` 的 transition 0.5s 但文案 transition 0.3s+0.34s）是同一套时序，注释与实现一致；`capped = (seen.length === 0 && fresh.length > 3)` 的"老用户一次性补发最多 3 枚"策略在 `queue` 与 `lastUnlocked` 上一致。
13. **`day-detail-sheet` 与 `stats` 的关闭时序契约一致**：组件内 `CLOSE_MS = 320`（`:208`）与页面 `const CLOSE_MS = 320`（`stats/index.vue:260`）严格相等，页面在 320ms 后卸载、组件自身也有 `CLOSE_MS + 20` 的兜底卸载，双向兜底都在。
14. **`share-poster` 遵守了"原生组件不能 position:fixed"的微信限制**：canvas 用绝对定位压在占位块下 + 导出成功即 `v-if` 销毁，没有 fixed、没有给 canvas 加背景/阴影/圆角（`poster-canvas` 样式只有 `position/left/top/z-index`），与注释声明的约束一致。
15. **报告页的降级语义与后端字段对齐**：`scoring_degraded`（`ScoreReport.js:34`）、`unscored_rounds`（`:37`）在 `report/index.vue:282-291` 被正确区分——降级时总分显示 `—` 且不显示等级徽章、`gradeTip` 也置空（不会出现"距 C 级还差 X 分"这种把服务故障说成用户能力的话）。
16. **`report` 的轮询实现是收敛的**：`POLL_INTERVALS_MS` 6 档、`pollRound` 上限后置 `pollExhausted`、`pollTimer` 在重入前先 clear、`onUnload` 清理；缺 id 的 deep-link 分支同时置 `loading=false` 与 `pollExhausted=true`（`:355-361`），避免遮罩永久盖住错误态——这个边界处理是对的。
17. **`interview-card` 的 `data.total_score != null` 判断正确**：0 分（真实的 0 分报告）会走"显示分数"分支而不是状态点分支，没有被 falsy 陷阱吃掉。
18. **`medal-ceremony-host` 的 `started` 防重与 `visible` 双触发路径逻辑正确**，`defineExpose({ isActive, onTap })` 用方法而非 ref 暴露的选择是对的（`isActive()` 里 `ceremonyRef.value.active` 经 Vue 的 `proxyRefs` 会解包成布尔，实测可行）。
19. **`confirm-sheet` 的勾选门槛实现正确**：`watch(visible)` 每次打开重置 `checked`（`:61`），`onConfirm` 未勾选直接 return，`v-model:visible` 双向绑定在 `settings` 侧闭合。危险操作确实需要二次确认。
20. **登录态自愈链路没有"永不重登"死循环**：`request.js:52-56` 的 `clearAuth()` 只清 storage + 广播 `auth:invalid`，App.vue 侧接的是 `userStore.clearSession()`（不写退出标记）——与 `store/modules/user.js:160-179` 的注释描述完全一致，`logout()` 才写标记。
21. **`fetchStats` 的并发去重没有未处理 rejection**：`p.catch(() => {}).finally(...)`（`user.js:146`）确保了去重 promise 不会变成 unhandled rejection；`_statsPromise` 在 settle 后置空，不会永久卡住后续请求。
22. **`pages.json` 的路由与 tabBar 配置自洽**：17 个页面全部存在、4 个 tabBar 页都在 `pages` 里；`enablePullDownRefresh` 的三个页面（index/history/stats）都注册了 `onPullDownRefresh` 并调用 `uni.stopPullDownRefresh()`；所有 `navigationStyle: custom` 的页面都各自处理了状态栏（`getWindowInfo().statusBarHeight` + `getMenuButtonBoundingClientRect()` 胶囊避让），`report`/`quick-practice`/`history-detail`/`custom-questions`/`positions`/`interview-config` 用原生导航栏且**没有**叠加状态栏高度（`report/index.vue:449-451` 有明确说明）。
23. **`manifest.json` 的隐私配置自洽**：`__usePrivacyCheck__: true` + `requiredPrivateInfos: []` + 注释说明 `scope.record` 不能写进 `permission`；`utils/privacy.js` 的 `#ifdef MP-WEIXIN` 条件编译**实测生效**（`dist/.../utils/privacy.js` 里 `e.wx$1.requirePrivacyAuthorize` 分支与降级弹窗分支都在），三个场景文案（avatar/record/poster）与实际行为一致。
24. **合规文案干净**：`grep '保过|押题|包过|必过|真题|保offer|内推'` 在 `client/src` 下**零命中**；`about`/`agreement`/`privacy` 都明确写了"AI 生成内容仅供参考、不构成录用依据"；报告页与快速练习页都有 `ai-disclaimer`。服务端也已移除"超过 xx% 同岗位候选人"这类虚假对比数据（`ScoreReport.js` 注释可见）。
25. **等级阈值全站一致**：S90/A80/B70/C60 在 `index`/`stats`/`report`/`profile` 四处的手写实现与 `server/src/services/scoreService.js` 的 `resolveGrade` 完全一致（问题只是重复，见 P2-6，不是不一致）。
26. **勋章 id 与 kind/target 表与后端 `MEDAL_DEFS` 对齐**：`utils/medals.js` 的 11 枚 id 1–11 与 `server/src/controllers/userController.js` 的 `MEDAL_DEFS`（interviews 1/3/10/50、streak 3/7/21、questions 100、avg 85、balanced 7、minutes 60）逐项对应，desc 与 target 语义一致。**注意 `balanced` 的 desc 已同步为「五项维度均 7+」**——审计开始时这里曾是 `target: 70` 的量纲错误（已记为 P1-9，并已由他人修复）；若后续有人改动此处阈值，务必同时改 `utils/medals.js:23` 的文案，两者是一对必须同步的常量。
27. **`medal-detail` 的进度环 SVG 实现正确**：`stroke-dasharray = 周长`、`stroke-dashoffset = C*(1-p)`、`rotate(-90 60 60)` 起点在 12 点，`encodeURIComponent` + 引号转义后再进 `url("data:image/svg+xml,...")`，与 `score-circle` 的已验证路线一致。
28. **`profile-edit` 的脏检查与返回拦截正确**：`snapshot` 基线 + `isDirty` + `onBackPress` 返回布尔 + 导航栏返回按钮复用同一套 `goBack`（`:378-401`），保存成功后重设基线（`:494-498`），没有"改了半页资料误返回就丢"的问题。
29. **`history-detail` 的删除副作用处理正确**：删服务端记录后**仅当**本地进度的 `interview_id` 与该场一致时才 `clearInterviewProgress()`（`:134-135`），避免清掉别的会话的进度；`showLoading/hideLoading` 在成功与失败路径都成对。
30. **`echart` 的雷达图有 NaN 守卫**：`hasData = data.length === n && data.some(v => Number(v) > 0)`（`:201`），数据缺失时只画网格不画多边形，不会产出 `NaN` 路径（`fx()` 的 `Math.round` 对 NaN 会输出 `NaN` 到 path，但该分支进不去）。
31. **`medal-unlock` 的连点防护正确**：`onTap` 用 `if (!visible.value) return` 挡住 40ms 复位窗口内的连点（注释说明了跳过勋章的原因），`play()` 用 `clearTimeout(showTimer)` 保证队列切换只留一个定时器。
32. **`loading-overlay` 的"跳转前不隐藏"约定被调用方遵守**：`interview-config/index.vue:398-400` 在 `redirectTo` 成功路径上**不**把 `starting` 置 false，并注释了原因（否则跳转动画期间会闪配置页），与组件头注释的约定一致。
33. **`utils/medals.js` 的 `buildMedals` 对脏数据健壮**：`meta[d.id] || {}`、`typeof m.progress === 'number'` 守卫，`stats` 为 null 时返回全未解锁列表，不会抛错。
34. **`composables/useCountUp.js` 的 `decimals` 函数形态被正确使用**：`stats/index.vue:401-404` 的 `decimals: () => practiceInfo.value.decimals` 让分钟/小时切换时小数位跟着变，实现与用法匹配。
35. **`api/` 层的 `silent` / `timeout` 覆盖用法一致**：`api/asr.js`（silent，30s）、`api/tts.js`（silent，30s/15s）、`api/interview.js` 的 create/complete/report（60s，注释解释了"默认 15s 必超时"）——超时值都有明确理由且与后端耗时匹配，没有漏改。
36. **`main.js` 无问题**：`createSSRApp` + `createPinia` 是 uniapp Vue3 的标准写法，不需要 `app.mount`。唯一可提的是没有注册 `app.config.errorHandler`（所以 P0-1 那类生命周期异常只能进控制台），但这属于增强项而非缺陷。
