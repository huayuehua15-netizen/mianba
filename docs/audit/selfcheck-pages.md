# 面试核心三页 · 自审报告（只读审计）

- 审计日期：2026-10-11
- 审计范围（**仅这 3 个文件**，逐行读完）：
  - `client/src/pages/interview/index.vue`（1951 行，86,799 B）
  - `client/src/pages/report/index.vue`（1237 行，52,894 B）
  - `client/src/pages/history-detail/index.vue`（897 行，40,754 B）
- 审计方式：静态代码审计（只读）。**未运行、未真机验证、未修改任何源码。**
- 未读取的依赖（因此相关结论标注为「疑似」）：`store/modules/interview`、`api/interview`、`api/report`、`utils/audio`、`utils/nav`、`components/loading-overlay`、`components/voice-button`、`components/share-poster`、`pages.json`。
- 说明：本次未发现「无条件白屏」类缺陷；下表 P0 唯一一条是**用户作答文本被静默清空/覆盖**（按任务分级标准「数据丢失」= P0）。

## 结论速览

| 级别 | 数量 | 条目 |
| --- | --- | --- |
| P0 | 1 | P0-1 提交期间作答文本被静默清空/覆盖（三条竞态路径） |
| P1 | 3 | P1-1 页面销毁后异步续体仍强制跳转报告页；P1-2 报告页轮询配额被 onHide 消耗 → 永久遮罩死路；P1-3 历史详情页把评分降级场次显示为「0 分 D 级」 |
| P2 | 8 | 见下 |
| P3 | 7 | 见下 |

---

# P0

## P0-1 提交期间用户正在输入/已输入的作答文本被静默清空或覆盖

- **级别**：P0（数据丢失）
- **位置**：
  - `client/src/pages/interview/index.vue:727-735`（`sendAnswer` 乐观清空）
  - `client/src/pages/interview/index.vue:737-743`（isLoading 早退，不清空也不恢复）
  - `client/src/pages/interview/index.vue:760`（成功后续体无条件清空）
  - `client/src/pages/interview/index.vue:808-811`（失败后续体无条件覆盖）
  - `client/src/pages/interview/index.vue:254-271`（textarea 无 `:disabled`）
  - `client/src/pages/interview/index.vue:279-287`（发送键 loading 态仍可点击）
- **复现步骤**：
  1. 进入面试进行页，在输入框写入一段回答 A，点发送（或键盘「发送」）。
  2. 「面试官思考中...」出现期间（`isLoading === true`），在输入框继续输入回答 B。
  3. 再次点发送键（此时按钮只是变淡，仍可点；键盘「发送」同样有效）。
- **实际结果**：只弹一句 1.5s 的 toast「面试官正在思考，请稍候」，输入框里的 B **已被清空且无法找回**。
- **预期结果**：提交被拒绝时输入内容原样保留（或把发送键真正禁用 + 输入框禁用），用户不必重打。
- **证据**：

  `sendAnswer` 先调用异步函数（同步执行到第一个 `await` 前），**紧接着无条件清空输入**：

  ```js
  // index.vue:727-735
  const sendAnswer = () => {
    if (inputText.value.trim()) {
      submitAnswer(inputText.value)
      inputText.value = ''
      inputFocused.value = false
      // true = 不区分焦点/触摸来源
      uni.hideKeyboard({ complete: () => {} })
    }
  }
  ```

  `submitAnswer` 的守卫在第一个 `await` 之前同步 `return`，**不恢复任何内容**：

  ```js
  // index.vue:737-743
  const submitAnswer = async (answer) => {
    if (!answer || !answer.trim()) return
    // 防连点：AI 处理中不允许重复提交（否则轮次状态机会错乱）
    if (interviewStore.isLoading) {
      uni.showToast({ title: '面试官正在思考，请稍候', icon: 'none' })
      return
    }
  ```

  成功/失败两条续体同样无条件写 `inputText`（等待期间用户新输入的内容被覆盖）：

  ```js
  // index.vue:760
  inputText.value = ''
  ```
  ```js
  // index.vue:808-811
  // 失败时把输入内容还给用户，并恢复计时，避免「打了一半的字」随失败一起消失
  inputText.value = answer
  uni.showToast({ title: msg || '网络错误，请重试', icon: 'none' })
  if (interviewStore.config?.timer_enabled) startTimer()
  ```

  同一个 loading 态下，**模式钮被禁用、输入框与发送键没有**（不一致即为缺口）：

  ```html
  <!-- index.vue:238-243 模式钮：loading 时真正禁用 -->
  <view class="mode-btn" :class="{ disabled: interviewStore.isLoading }"
        @click="!interviewStore.isLoading && setMode(...)">
  ```
  ```html
  <!-- index.vue:254-271 textarea：无 :disabled 绑定 -->
  <textarea v-model="inputText" class="text-input" placeholder="输入你的回答..."
    :maxlength="2000" auto-height ... />
  ```
  ```html
  <!-- index.vue:279-287 发送键：loading 只是视觉变淡，@click 无条件 -->
  <view v-if="interviewStore.answerMode === 'text'" class="send-btn"
        :class="{ active: inputText.trim() && !interviewStore.isLoading, loading: interviewStore.isLoading }"
        hover-class="hover-press" @click="sendAnswer">
  ```
  ```scss
  /* index.vue:1942-1944 只有透明度，没有 pointer-events / disabled */
  .send-btn.loading { opacity: 0.55; }
  ```

- **可能原因**：`sendAnswer` 采用「乐观清空」策略（注释里把它当作防重的第一道防线），但异步续体（成功 760 行、失败 809 行、isLoading 早退 743 行）都把 `inputText` 当成「只属于本次提交」的变量，没有考虑等待期间用户会继续输入；同时 loading 态只做了视觉降级，未做交互禁用。
- **修复建议**（任一即可，建议 1+3 组合）：
  1. `sendAnswer` 不清空，改为提交成功后由续体清空（或提交前快照 `const pending = inputText.value`，清空后若失败则仅在 `inputText.value === ''` 时才回填）。
  2. 失败/早退路径回填前先判空：`if (!inputText.value.trim()) inputText.value = answer`。
  3. loading 期间给 textarea 加 `:disabled="interviewStore.isLoading"`、给发送键加 `pointer-events: none`（与模式钮 `.disabled` 同款），把「不能发」变成真的不能发。
  4. isLoading 早退时不要把用户输入当噪声：toast 文案补一句「内容已保留」。
- **回归测试点**：
  - 发送后立刻再次点击发送 → 无 toast、无清空、无重复提交。
  - 发送后（思考中）输入新内容再点发送 → 新内容仍在输入框。
  - 让接口失败（断网）→ 原回答回填；若期间已输入新内容，新内容不被覆盖。
  - 语音识别结果填入后立即发送 → 文本不丢。

---

# P1

## P1-1 页面销毁后异步续体仍会清空会话并强制跳转报告页；收尾 setTimeout 未登记清理

- **级别**：P1（主要功能错误 / 状态被外部动作劫持）
- **位置**：
  - `client/src/pages/interview/index.vue:764-782`（结束分支的嵌套 setTimeout）
  - `client/src/pages/interview/index.vue:1102-1110`（`onUnmounted` 清理清单里没有这两个 timer，也没有 destroyed 标记）
  - `client/src/pages/interview/index.vue:750-751`（await 续体没有「页面是否还在」判断）
- **复现步骤**（两条独立路径）：
  - 路径 A：提交一道回答 → 「面试官思考中...」→ 立刻点左上角返回并在确认弹窗点「确定」→ 停留在首页/历史页等待数秒。
  - 路径 B：AI 已给出结束语（`interviewEnded === true`），结束语还在逐字或处于 1.2s 停留窗口内 → 用户点返回并确认 → 停留在上一页等待。
- **实际结果**：数秒后当前页（用户已经回到的首页/历史页）被 `redirectTo` 成报告页；同时 `interviewStore.resetInterview()` 在页面销毁后执行，把会话状态清空。
- **预期结果**：页面一旦卸载，未完成的续体不再改动全局状态、不再发起跳转（或明确改为「回到该页才跳转」）。
- **证据**：

  结束分支把两次定时器裸挂在闭包里，句柄未保存：

  ```js
  // index.vue:773-782
  const typingMs = typingRemainingMs()
  // 打字剩余时长 + 至少 1.2s 停留：原实现立即清屏跳转，收尾发言永远看不见
  setTimeout(() => {
    isGenerating.value = true
    setTimeout(() => {
      interviewStore.resetInterview()
      replace(`/pages/report/index?id=${id}`, NAV.reveal)
    }, 1200)
  }, typingMs)
  ```

  `onUnmounted` 只清理了另外三个定时器，没有这两个，也没有任何「已销毁」标记：

  ```js
  // index.vue:1102-1110
  onUnmounted(() => {
    saveProgress()
    stopTimer()
    stopAudio()
    // 页面销毁清掉打字定时器：跳报告页后 setInterval 不能留在内存里继续跑
    clearTypingTimer()
    clearTimeout(scrollTimer)
    uni.setKeepScreenOn({ keepScreenOn: false })
  })
  ```

  续体在 await 之后直接改状态、发跳转（无守卫）：

  ```js
  // index.vue:751-764
  const result = await interviewStore.submitAnswer(answer, duration)
  ...
  if (interviewStore.interviewEnded) {
    const id = interviewStore.currentInterview?.interview_id
  ```

  路径 B 的「用户已离开」入口（确认后即卸载本页）：

  ```js
  // index.vue:853-860
  success: (res) => {
    if (res.confirm) {
      saveProgress()
      const pages = getCurrentPages()
      if (pages.length > 1) uni.navigateBack()
      else relaunch('/pages/index/index')
    }
  }
  ```

- **可能原因**：防重/收尾逻辑全部写在页面组件内，但把「页面存活」当成了隐含前提；`submitAnswer` 是在用户手势里发起、却在页面卸载后才 resolve 的长任务，续体没有做 `destroyed` 检查。
- **修复建议**：
  1. 增加 `let destroyed = false`，`onUnmounted` 置 true；`submitAnswer` 每次 `await` 之后、结束分支入口、两个 setTimeout 回调开头都 `if (destroyed) return`。
  2. 把两个 setTimeout 的 id 存进变量（`endTimer1/endTimer2`），在 `onUnmounted` 里 `clearTimeout`。
  3. 更彻底：结束流程改为「只在页面存活时跳转」，卸载即放弃跳转（报告入口已由 `interview_progress`/历史详情页承担）。
- **回归测试点**：
  - 提交后立即返回 → 等待 10s，确认页面不再自动跳转、`interviewStore` 状态不再被改动。
  - 结束语播放中返回 → 同上。
  - 正常不返回 → 结束语演完后 1.2s 仍能正常进报告页（不能把正常路径也拦掉）。

## P1-2 报告页：连续 onHide/onShow 会耗尽轮询配额，导致「生成报告中」遮罩永久覆盖错误态（死路）

- **级别**：P1（核心页面不可用 / 无出口的永久 loading）
- **位置**：
  - `client/src/pages/report/index.vue:284`（`showLoading` 恒真条件）
  - `client/src/pages/report/index.vue:481-503`（`pollRound` 在**排程**时自增）
  - `client/src/pages/report/index.vue:615-630`（`onHide` 只清 timer，不回退 `pollRound`；`onShow` 以 `pollRound < 6` 为恢复条件）
  - `client/src/pages/report/index.vue:14-22`（错误态与「重新加载」按钮被 `v-else-if` 排在遮罩之后）
- **复现步骤**：
  1. 进入报告页，报告尚未生成完（服务端还在异步生成，属于设计内的常见态）。
  2. 在轮询间隔内（2s/4s/6s/8s/8s）反复把小程序切到后台再切回来（或点「再练一次」后立刻返回），共 **5 次**。
  3. 回到报告页并等待。
- **实际结果**：页面永久停在「生成报告中 / 马上就好，正在撰写报告」遮罩上；`pollExhausted` 始终为 `false`，所以错误态与「重新加载」按钮永远不出现，用户只能靠系统返回键离开。
- **预期结果**：要么继续轮询直到拿到报告或真正耗尽，要么撤掉遮罩露出「报告还没准备好 + 重新加载」的可重试错误态。
- **证据**：

  遮罩条件：报告为空且「未耗尽」就恒为真：

  ```js
  // report/index.vue:284
  const showLoading = computed(() => loading.value || (!report.value && !pollExhausted.value))
  ```

  `pollRound` 在**排程时**自增，而 `onHide` 会把这个已排程的 timer 清掉 —— 配额被白白消耗：

  ```js
  // report/index.vue:490-502
  const delay = POLL_INTERVALS_MS[pollRound]
  pollRound += 1
  pollTimer = setTimeout(async () => {
    try {
      const data = await getReport(interviewId.value).catch(() => null)
      if (data) { report.value = data; return }
    } catch (e) { /* 继续轮询 */ }
    if (!report.value) pollReport()
  }, delay)
  ```
  ```js
  // report/index.vue:623-630
  if (!report.value && !pollExhausted.value && pollRound < POLL_INTERVALS_MS.length) {
    pollReport()
  }
  })
  onHide(() => {
    pageVisible.value = false
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
  })
  ```

  耗尽判定只在「下一次 pollReport 被调用」时才置位，而 `onShow` 的入口条件已经把这条路径堵死：

  ```js
  // report/index.vue:484-488
  if (pollRound >= POLL_INTERVALS_MS.length) {
    pollExhausted.value = true
    return
  }
  ```

  错误态在遮罩之后，遮罩恒真时不可达：

  ```html
  <!-- report/index.vue:5-22 -->
  <loading-overlay v-if="showLoading" ... />
  <view v-else-if="!report" class="state-block">
    ... <view class="state-btn primary" @click="loadData">重新加载</view>
  ```

- **可能原因**：把「排程次数」当成了「请求次数」，并在 `onHide` 里无条件取消未执行的排程，却没有把 `pollRound` 回退（也没记录「本轮是否已真正发出请求」）。
- **修复建议**：
  1. `onHide` 清 timer 时同步 `pollRound = Math.max(0, pollRound - 1)`；或改为在**请求真正发出时**才自增。
  2. `onShow` 的恢复条件改为 `!report && !pollExhausted`（不设 `pollRound` 上限），由 `pollExhausted` 单一控制出口。
  3. 兜底：`onShow` 里若 `pollRound >= 上限 && !report`，直接 `pollExhausted.value = true`，保证错误态一定可见。
- **回归测试点**：
  - 报告未就绪时切后台/回前台 5 次 → 仍能继续轮询，或至少露出错误态与「重新加载」。
  - 报告未就绪时切后台 1 次 → 回前台后按剩余退避档继续轮询（不从头开始）。
  - 轮询真正耗尽（等 36s）→ 错误态可见、点「重新加载」能重新开始轮询。

## P1-3 历史详情页把「评分降级」场次显示为「0 分 D 级」，与报告页的诚实口径冲突

- **级别**：P1（主要功能错误：把服务故障呈现成用户能力问题）
- **位置**：
  - `client/src/pages/history-detail/index.vue:93-102`（成绩卡无条件渲染 `total_score` 与 `grade`）
  - 对照实现：`client/src/pages/report/index.vue:326-335`（降级时 `totalDisplay` 返回 `'—'`）、`report/index.vue:365-367`（降级时不显示等级）、`report/index.vue:69-72`（「绝不能显示『0 分 D 级』」）
- **复现步骤**：
  1. 让 AI 评分服务全程不可用（或在后端构造 `scoring_degraded: true` 的报告），完成一场面试并生成报告。
  2. 打开报告页 → 显示「—」+「本次未能完成评分」。
  3. 从历史列表进入该场次的详情页。
- **实际结果**：详情页成绩卡显示「本场总分 **0** 分」并带一个 **D** 级徽章。
- **预期结果**：与报告页同口径 —— 不显示 0 分/等级，改为「本次未能完成评分」之类的说明。
- **证据**：

  ```html
  <!-- history-detail/index.vue:93-102 -->
  <view class="score-card" v-if="detail.status === 'completed' && detail.total_score != null">
    <view class="score-main">
      <text class="score-label">本场总分</text>
      <view class="score-row">
        <text class="score-num">{{ detail.total_score }}</text>
        <text class="score-unit">分</text>
        <view class="score-grade" :class="'g-' + (detail.grade || 'D')" v-if="detail.grade">
          <text class="score-grade-text">{{ detail.grade }}</text>
        </view>
  ```

  报告页对同一份数据做了降级保护（说明该数据形态真实存在）：

  ```js
  // report/index.vue:324-335
  const scoringDegraded = computed(() => !!report.value?.scoring_degraded)
  const totalDisplay = computed(() => {
    if (scoringDegraded.value) return '—'
    return safeScore.value === null ? '--' : safeScore.value
  })
  ```
  ```html
  <!-- report/index.vue:67-72 -->
  <!-- 降级说明：AI 全程不可用 → 一轮都没真正评上分。
       此时绝不能显示「0 分 D 级」——那是把我们的服务故障说成用户的能力问题 -->
  <view class="hero-degraded" v-if="scoringDegraded">
  ```

  详情页已有 `detail.report` 可用（同页 `:110` 就用它判断入口），但完全没读降级标记：

  ```html
  <!-- history-detail/index.vue:104-112 -->
  <view class="score-go" :class="{ 'is-off': !detail.report }" ... @click="goReport">
    <text class="score-go-text">{{ detail.report ? '查看完整报告' : '报告未生成' }}</text>
  ```

- **可能原因**：成绩卡是 v24 新增，口径只对齐了「分数来源」，没有对齐报告页 v31 才补上的 `scoring_degraded` 降级口径。
- **疑似说明**：我未读 `api/interview.js` 与后端，无法确认 `getInterviewDetail` 的返回体里是否带 `scoring_degraded`；但同页 `detail.report`、`detail.total_score`、`detail.grade` 均直接可用，说明详情接口确实会展开报告字段，`detail.report.scoring_degraded` 至少是可取的。
- **修复建议**：
  1. `v-if` 增加降级判断：`detail.status === 'completed' && detail.total_score != null && !isDegraded`，其中 `isDegraded = detail.scoring_degraded ?? detail.report?.scoring_degraded`。
  2. 降级时卡片改为「本次未能完成评分」+ 一句说明，并保留「查看完整报告」入口（报告页有完整解释）。
  3. 若详情接口未下发该字段，请后端补上（报告页已依赖它）。
- **回归测试点**：
  - 降级报告：报告页显示「—」，历史详情页不再出现 0 分/D 级。
  - 真实低分报告（如 55 分）：历史详情页仍正常显示 55 分 + D 级（不能把真实低分也藏掉）。
  - 部分轮次未评分（`unscored_rounds > 0` 但未降级）：分数照常显示。

---

# P2

## P2-1 恢复失败态下输入区仍可作答（可对着空气提交）

- **级别**：P2
- **位置**：`client/src/pages/interview/index.vue:53-68`（错误态与出口）、`interview/index.vue:225-288`（输入托盘无 `v-if`/禁用）
- **复现步骤**：用带 `id` 的链接进入面试页，且该会话在服务端已不存在或网络不可用 → 出现「这场面试没能恢复」→ 在输入框输入文字并点发送。
- **实际结果**：输入框、发送键完全可用（发送键会进入 active 态），提交后必然失败，只弹一句错误 toast。
- **预期结果**：恢复失败态下输入区应隐藏或整体禁用（该态本身已有「重新开始一场 / 返回首页」两个出口）。
- **证据**：

  ```html
  <!-- index.vue:53-62 错误态 -->
  <view v-if="interviewStore.rounds.length === 0 && !interviewStore.isLoading" class="empty-state">
    <template v-if="resumeFailed">
      <text class="empty-title">这场面试没能恢复</text>
  ```
  ```html
  <!-- index.vue:225-234 输入区：无 v-if，无 resumeFailed 判断 -->
  <view class="input-area">
    ...
    <view class="composer" :class="{ focused: inputFocused }">
  ```
  ```js
  // index.vue:1038-1041 注释已指出「输入框还亮着，用户能对着空气作答」，但只改了空态
  // 发生的假加载态；输入框还亮着，用户能对着空气作答。这里记下失败标记，
  // 由模板换成带出口的错误态。 */
  const ok = await resumeFromServer(routeId)
  if (!ok) resumeFailed.value = true
  ```
- **可能原因**：v24 修「假加载态」时只替换了空态分支，输入托盘是页面级常驻节点，未同步处理。
- **修复建议**：`<view class="input-area" v-if="!resumeFailed">`，或给 composer 挂 `.disabled`（`pointer-events: none; opacity: .5`）并给 `sendAnswer` 加 `if (resumeFailed.value) return`。
- **回归测试点**：恢复失败态下点击发送键/键盘发送 → 无请求发出；正常态不受影响。

## P2-2 结束语分支未校验 `interview_id`（兄弟路径有校验），可跳到 `id=undefined` 的报告页

- **级别**：P2
- **位置**：`client/src/pages/interview/index.vue:764-765`（无校验）对比 `interview/index.vue:906-910`（有校验并抛错）
- **复现步骤**：AI 返回结束语使 `interviewEnded === true`，而此时 `interviewStore.currentInterview` 为空（如恢复路径未写入/被并发清空）。
- **实际结果**：`replace('/pages/report/index?id=undefined')`；报告页因缺 id 直接进入「链接缺少场次信息」错误态；而本页已在 `:762` 删除 `interview_progress`、`:778` 清空会话 —— 用户再也回不到这份报告。
- **预期结果**：与「结束」按钮同款处理：拿不到 id 就提示并保留会话，不跳转。
- **证据**：

  ```js
  // index.vue:762-765
  try { uni.removeStorageSync('interview_progress') } catch (e) { /* 清理异常忽略 */ }
  // 流程结束（AI 给出了结束语）→ 进入报告页
  if (interviewStore.interviewEnded) {
    const id = interviewStore.currentInterview?.interview_id
  ```
  ```js
  // index.vue:906-910 兄弟路径的校验
  const result = await interviewStore.finishInterview()
  // 后端异常时 result 可能为空，直接读 .interview_id 会抛错，
  // 用户只会看到「生成中」卡住 —— 必须先校验再跳转
  const id = result?.interview_id || interviewStore.currentInterview?.interview_id
  if (!id) throw new Error('结束面试失败，请重试')
  ```
  报告页对缺 id 的处理（有出口，但报告丢失）：
  ```js
  // report/index.vue:445-451
  if (!interviewId.value) {
    loading.value = false; report.value = null; pollExhausted.value = true
    uni.showToast({ title: '链接缺少场次信息', icon: 'none' })
    return
  }
  ```
- **可能原因**：结束语分支写在 `submitAnswer` 里，与 `handleEndInterview` 是两条独立实现，加固只落在了后者。
- **疑似说明**：`currentInterview` 为空的触发条件我无法从这 3 个文件确认（需读 store），但**该分支缺校验是代码事实**，且与兄弟路径的加固程度不一致。
- **修复建议**：结束语分支同样 `if (!id) { uni.showToast(...); return }`，并**先跳转成功再清进度/清会话**（把 `:762` 的 `removeStorageSync` 移到跳转之前但在 id 校验之后）。
- **回归测试点**：构造 `currentInterview == null && interviewEnded == true` → 不产生 `id=undefined` 跳转，进度不被删除。

## P2-3 已结束的面试可被本地进度恢复成「可作答的活会话」，无结束态拦截

- **级别**：P2
- **位置**：`client/src/pages/interview/index.vue:1019-1029`（恢复 `interviewEnded`）、`interview/index.vue:938-953`（持久化 `interviewEnded`）、`interview/index.vue:225-288`（输入区不随结束态禁用）
- **复现步骤**：
  1. 一场面试走到 AI 给出结束语（`interviewEnded = true`）。
  2. 在跳转报告页之前离开本页（触发 `onUnmounted → saveProgress`，把 `interviewEnded: true` 写进 `interview_progress`）。
  3. 之后在无 `id` 的情况下重新进入面试页（分享链接掉参/清缓存后重进等 `onLoad` 支持的通路）。
- **实际结果**：页面顶部状态显示「已完成」，历史对话完整回放，但输入框仍可输入、发送键仍进入 active 态；提交必然被服务端拒绝，且没有任何「去看报告」的出口。
- **预期结果**：恢复出 `interviewEnded === true` 的会话时，应直接带 id 跳报告页（数据都在），或至少禁用输入并给出报告入口。
- **证据**：

  ```js
  // index.vue:1026-1028
  interviewStore.awaitingFollowUp = !!saved.awaitingFollowUp
  interviewStore.followUpIndex = typeof saved.followUpIndex === 'number' ? saved.followUpIndex : -1
  interviewStore.interviewEnded = !!saved.interviewEnded
  ```
  ```js
  // index.vue:951
  interviewEnded: interviewStore.interviewEnded
  ```
  ```js
  // index.vue:1069-1071：只有「连会话都没有」才判失败，已结束会话不在此列
  if (!routeId && !interviewStore.currentInterview && interviewStore.rounds.length === 0) {
    resumeFailed.value = true
  }
  ```
  模板里没有任何地方消费 `interviewEnded` 来决定输入区可用性（`statusText`/`statusClass` 只改文案与圆点色）：
  ```js
  // index.vue:671-675
  const statusText = computed(() => {
    if (interviewStore.isLoading) return '思考中'
    if (interviewStore.interviewEnded) return '已完成'
  ```
- **可能原因**：`interviewEnded` 只用于展示与「自动接播」判定，没有参与「本页是否可继续作答」的状态机。
- **疑似说明**：`interview_progress` 的写入时机（`onUnmounted` 无条件 `saveProgress`）是代码事实；「无 id 进入本页」的具体入口我未读首页/`pages.json`，故整条可达性标疑似。
- **修复建议**：`onLoad` 恢复分支末尾加：`if (interviewStore.interviewEnded && interviewStore.currentInterview?.interview_id) { replace('/pages/report/index?id=' + id, NAV.reveal); return }`；同时给输入区加 `v-if="!interviewStore.interviewEnded"`。
- **回归测试点**：带结束标记的进度恢复 → 直接进报告页或输入区禁用；进行中的进度恢复 → 行为不变。

## P2-4 报告页 `onHide` 只清当前 timer，in-flight 轮询结束后仍会重新排程（后台继续打接口）

- **级别**：P2
- **位置**：`client/src/pages/report/index.vue:492-502`（回调末尾无条件 `pollReport()`）、`report/index.vue:627-630`（`onHide` 只清 timer）
- **复现步骤**：报告未就绪时让一次轮询请求正好在 `onHide` 之后返回（例如切后台的瞬间）。
- **实际结果**：该请求返回后仍会 `pollReport()` 排下一轮，隐藏期间继续请求 `/report`，直到 `pollRound` 耗尽；与 `onHide` 注释声称的「停轮询」不符。
- **预期结果**：`onHide` 后不再发起新请求（需要 `hidden` 标记参与判定）。
- **证据**：

  ```js
  // report/index.vue:492-502
  pollTimer = setTimeout(async () => {
    try {
      const data = await getReport(interviewId.value).catch(() => null)
      if (data) { report.value = data; return }
    } catch (e) { /* 继续轮询 */ }
    // 还没好，继续下一轮
    if (!report.value) pollReport()
  }, delay)
  ```
  ```js
  // report/index.vue:617-630
  /* v31：回到前台且报告仍未就绪 → 继续轮询。
   * 与下面的 onHide 停轮询配对：原来只有 onUnload 会清 pollTimer，... */
  onHide(() => {
    pageVisible.value = false
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
  })
  ```
- **可能原因**：用「清 timer」表达「暂停」，但请求已在飞行中时清 timer 无效；续体没有检查页面可见性。
- **修复建议**：`let hidden = false`，`onHide` 置 true、`onShow` 置 false；`pollReport()` 开头 `if (hidden) return`；或在回调续体里判断 `pageVisible.value`（该 ref 已存在，可直接复用）。
- **回归测试点**：报告未就绪时切后台并保持 30s，抓包确认无新的 `/report` 请求；回前台后能继续轮询。

## P2-5 详情接口失败时「再练一次」退化为空配置页（v24 修复静默失效）

- **级别**：P2
- **位置**：`client/src/pages/report/index.vue:456-461`（`interviewInfo` 静默置 null）、`report/index.vue:510-521`（参数全部来自 `interviewInfo`）
- **复现步骤**：断网/接口 500 状态下打开报告页（报告本身命中缓存或稍后重试成功），点「再练一次」。
- **实际结果**：跳转 URL 无任何 query，落到「岗位为空、开始按钮 disabled」的空表单 —— 正是 `:505-509` 注释里声明已修复的问题。
- **预期结果**：详情拿不到时，要么禁用/隐藏「再练一次」，要么用 `report` 里可得的字段兜底（如岗位名/轮次）。
- **证据**：

  ```js
  // report/index.vue:456-461
  const [reportData, interviewData] = await Promise.all([
    getReport(interviewId.value).catch(() => null),
    getInterviewDetail(interviewId.value).catch(() => null)
  ])
  report.value = reportData || null
  interviewInfo.value = interviewData || null
  ```
  ```js
  // report/index.vue:510-520
  const practiceAgain = () => {
    const info = interviewInfo.value || {}
    const q = []
    if (info.position_name) q.push(`position_name=${encodeURIComponent(info.position_name)}`)
    ...
    go('/pages/interview-config/index' + (q.length ? '?' + q.join('&') : ''), NAV.quick)
  ```
- **可能原因**：修复依赖 `interviewInfo`，但该数据源本身是可失败的软依赖（`.catch(() => null)`），没有为「软依赖缺失」设计降级。
- **修复建议**：`if (!interviewInfo.value) { uni.showToast({ title: '暂时无法获取本场配置', icon: 'none' }); return }`；或从 `report` 里取岗位/轮次补进 query。
- **回归测试点**：详情接口失败时点「再练一次」→ 有明确提示（不跳空表单）；详情正常时仍带 4 个参数跳转。

## P2-6 打字机每 32ms 写一次响应式 `typedMap`，而模板每个气泡都读它 → 整个对话列表每拍重渲染

- **级别**：P2（长会话下打字卡顿，疑似）
- **位置**：`client/src/pages/interview/index.vue:412-417`、`interview/index.vue:481-484`、`interview/index.vue:535-551`；模板读取点 `interview/index.vue:94`、`:155`、`:204`
- **复现步骤**：完成 15 轮以上（含追问）的面试，让最后一条 AI 文本开始逐字揭示，观察滚动与输入响应。
- **实际结果**：每一次 tick 都会让 `typedText()` 在**所有**气泡上被重新求值（`typedMap` 是同一个 reactive 对象），整棵对话列表 vdom 每 32ms 重建一次；列表越长，单拍成本越高。
- **预期结果**：只有正在打字的那一条气泡需要更新。
- **证据**：

  ```js
  // index.vue:412-417
  const typedMap = reactive({})
  let typingTimer = null
  let typingKey = null
  ```
  ```js
  // index.vue:481-484：模板对每条气泡都调用它
  const typedText = (key, full) => {
    if (!full) return full
    return Object.prototype.hasOwnProperty.call(typedMap, key) ? typedMap[key] : full
  }
  ```
  ```js
  // index.vue:535-544：每 32ms 写一次
  typingTimer = setInterval(() => {
    const curStep = pos < 60 ? TYPE_CHARS_PER_TICK : step
    pos = Math.min(text.length, pos + curStep)
    typedMap[key] = text.slice(0, pos)
  ```
  ```html
  <!-- index.vue:94 / :155 / :204 —— 三个 v-for 内部都读了 typedMap -->
  <text>{{ typedText('r' + (idx + 1), round.question) }}</text>
  <text>{{ typedText(`r${idx + 1}-fu${fIdx + 1}`, fu.question) }}</text>
  <text>{{ typedText(`r${idx + 1}-end`, round.endingRemark) }}</text>
  ```
- **可能原因**：为了「数据源单一」把打字进度做成响应式对象，但读取面覆盖了全部气泡，Vue 的依赖收集无法把更新限定在当前气泡。
- **疑似说明**：未真机测量帧率，故只报「重渲染范围」这一代码事实，卡顿程度标疑似。
- **修复建议**：把「已揭示文本」做成 `computed` 的按 key 取值（如 `const typedTextOf = (key) => computed(...)` 不现实，可改为在 `rounds` 数据上打临时字段，仅对当前 key 写入），或用一个 `ref` 只存 `{ key, text }` 并把非当前气泡的渲染路径短路（`typedText` 先比较 key，非当前 key 直接返回 `full` 且不读取 `typedMap`——需要把 `typingKey` 也做成依赖源）。
- **回归测试点**：20 轮会话下打字流畅；打字结束后所有文本完整、无残留前缀。

## P2-7 历史详情页删除成功后的 `navigateBack` 定时器未清理，用户先手动返回会多退一层

- **级别**：P2
- **位置**：`client/src/pages/history-detail/index.vue:286-287`
- **复现步骤**：在详情页点「删除这条记录」→ 确认 → 在 500ms 内点自定义导航栏返回键（或系统返回）。
- **实际结果**：用户已经回到上一页，500ms 后 `uni.navigateBack()` 再次执行，把上一页也弹掉（从首页/历史页跳进来时会直接退到更前一层）。
- **预期结果**：页面销毁后不再执行返回动作。
- **证据**：

  ```js
  // history-detail/index.vue:284-287
  uni.hideLoading()
  delSheetVisible.value = false
  uni.showToast({ title: '已删除', icon: 'success' })
  setTimeout(() => uni.navigateBack(), 500)
  ```
  本文件没有任何 `onUnload`/`onUnmounted` 清理（全文仅 `onLoad`/`onReady`）：
  ```js
  // history-detail/index.vue:201
  import { onLoad, onReady } from '@dcloudio/uni-app'
  ```
- **可能原因**：删除成功后的返回是「延时返回」，但没有保存 timer id，也没有卸载清理。
- **疑似说明**：`navigateBack` 在页面已销毁后的确切行为我未真机验证，但「timer 未清理 + 无卸载守卫」是代码事实。
- **修复建议**：`let backTimer = null; backTimer = setTimeout(...)`；加 `onUnload(() => { if (backTimer) clearTimeout(backTimer) })`；更稳的做法是 `deleting` 期间禁用返回键。
- **回归测试点**：删除成功后立刻点返回 → 只退一层；不点返回 → 500ms 后自动回到列表。

## P2-8 `isLoading` 期间无页面级超时/取消出口（疑似，取决于 store 的 SSE 超时）

- **级别**：P2（疑似）
- **位置**：`client/src/pages/interview/index.vue:212-219`（思考气泡）、`interview/index.vue:740-743`（loading 期间禁止提交）、`interview/index.vue:275`（语音键禁用）、`interview/index.vue:282`（发送键视觉禁用）
- **复现步骤**：让后端 SSE 长时间不返回也不关闭（网络半开）。
- **实际结果**：页面停在「面试官思考中...」，输入/语音/发送全部不可用，页面内没有任何「取消 / 重试 / 退出本条」的出口（只能靠返回键离开，或等 store 内部超时）。
- **预期结果**：超过阈值（如 30s）给出可重试提示并解除 `isLoading`。
- **证据**：

  ```html
  <!-- index.vue:212-219 -->
  <view v-if="interviewStore.isLoading" class="thinking-bubble">
    <view class="thinking-dots">...</view>
    <text class="thinking-text">面试官思考中...</text>
  </view>
  ```
  ```js
  // index.vue:740-743：loading 期间提交被拒（无其它出口）
  if (interviewStore.isLoading) {
    uni.showToast({ title: '面试官正在思考，请稍候', icon: 'none' })
    return
  }
  ```
  页面内无 `AbortController`/`requestTask`/watchdog 相关代码（全文检索 `isLoading` 仅出现在模板与上述守卫处）。
- **疑似说明**：**未读 `store/modules/interview`**，无法确认 store 内部是否已有超时；若 store 已有超时兜底，本条可降为 P3。
- **修复建议**：页面侧加 watchdog（`isLoading` 变 true 时起 30s 计时，超时提示「AI 响应超时，请重试」并调用 store 的重置/中止动作），或在 store 侧保证任何失败路径都会把 `isLoading` 置回 false。
- **回归测试点**：模拟 SSE 挂起 → 30s 后输入恢复可用并给出重试提示。

---

# P3

## P3-1 结束语阶段计时器不停，计时芯片继续走秒

- **级别**：P3
- **位置**：`client/src/pages/interview/index.vue:227-230`（芯片）、`interview/index.vue:842-844`（只在换题时重启，无停止）
- **复现**：AI 给出结束语后停留在本页（逐字 + 1.2s 停留窗口）→ 观察底部计时。
- **实际结果**：`timer` 持续自增，界面显示还在计时，而本轮已无需作答。
- **预期**：`interviewEnded` 为 true 时停表。
- **证据**：
  ```js
  // index.vue:842-844
  watch(questionKey, () => {
    if (interviewStore.config?.timer_enabled) startTimer()
  })
  ```
  （无任何 `stopTimer()` 调用与 `interviewEnded` 关联；`stopTimer` 只在 `resetTimer`/`onUnmounted` 中被调用。）
- **修复建议**：`watch(() => interviewStore.interviewEnded, v => { if (v) stopTimer() })`。
- **回归测试点**：结束语出现后计时停止；下一题出现时重新从 0 开始。

## P3-2 切后台时计时器不暂停，回前台后作答时长偏小

- **级别**：P3
- **位置**：`client/src/pages/interview/index.vue:1097-1101`（`onHide` 只暂停音频与存进度）
- **复现**：作答中途切后台 60s 再回来，提交后看「用时 X 秒」。
- **实际结果**：`setInterval` 在小程序后台被挂起，`timer` 少算后台时长，写入 `answerDuration` 的秒数偏小。
- **预期**：要么把后台时间计入，要么在 `onHide` 停表、`onShow` 续表并明确口径。
- **证据**：
  ```js
  // index.vue:1097-1101
  onHide(() => {
    pauseAudio()
    saveProgress()
  })
  ```
  ```js
  // index.vue:825
  timerInterval = setInterval(() => { timer.value++ }, 1000)
  ```
- **修复建议**：`onHide` 记录 `hiddenAt`，`onShow` 用 `Date.now()` 差值补齐，或明确改为「只计前台时长」并在 UI 上不加解释（当前无解释）。
- **回归测试点**：后台 60s 后返回 → 用时读数与真实作答时长一致（或明确只计前台）。

## P3-3 切到语音模式时 `inputFocused` 可能残留，composer 保持聚焦样式

- **级别**：P3（疑似）
- **位置**：`client/src/pages/interview/index.vue:253-272`（textarea 在 `v-if` 中）、`interview/index.vue:234`（`:class="{ focused: inputFocused }"`）、`interview/index.vue:268-269`（`@focus/@blur`）
- **复现**：文字模式聚焦输入框 → 点模式钮切到语音 → 再切回文字。
- **实际结果**：textarea 被卸载时若 `blur` 未触发，`inputFocused` 仍为 true，composer 保持「抬升聚焦」阴影但实际未聚焦。
- **预期**：切模式时同步 `inputFocused.value = false`。
- **证据**：
  ```js
  // index.vue:815-817：setMode 不碰 inputFocused
  const setMode = (mode) => {
    if (interviewStore.answerMode !== mode) interviewStore.answerMode = mode
  }
  ```
- **疑似说明**：小程序 `v-if` 卸载原生 textarea 是否触发 `blur` 我未真机验证。
- **修复建议**：`setMode` 里加 `inputFocused.value = false`。
- **回归测试点**：文字↔语音反复切换 → composer 聚焦样式与实际焦点一致。

## P3-4 历史详情页 `onReady` 的 420ms 定时器未在卸载时清理

- **级别**：P3
- **位置**：`client/src/pages/history-detail/index.vue:426-431`
- **复现**：进详情页后 420ms 内立刻返回。
- **实际结果**：`enterVeil.value = false` 在已销毁组件上执行（Vue ref 写入，无报错、无可见影响）。
- **预期**：卸载时清掉。
- **证据**：
  ```js
  // history-detail/index.vue:426-431
  onReady(() => {
    // 420ms = 转场 300ms + onReady→动画开始的提前量(≈120ms)。
    setTimeout(() => { enterVeil.value = false }, 420)
  })
  ```
- **修复建议**：保存 id 并在 `onUnload` 清理（本页目前没有任何 `onUnload`）。
- **回归测试点**：快速进出详情页无残留白条、无控制台告警。

## P3-5 历史详情页「报告未生成」按钮仍是可点 + 带按压反馈

- **级别**：P3
- **位置**：`client/src/pages/history-detail/index.vue:104-112`、`history-detail/index.vue:725-729`（`.is-off` 样式）
- **复现**：`detail.report` 为空的已完成场次 → 点「报告未生成」。
- **实际结果**：有 `hover-press` 按压反馈且可点击（点击后弹 toast 兜底），样式注释写的是「不给『可以点』的错觉」，但交互未同步降级。
- **预期**：`is-off` 时去掉 `hover-class` 与 `@click`（或用 `pointer-events: none`）。
- **证据**：
  ```html
  <!-- history-detail/index.vue:104-112 -->
  <view class="score-go" :class="{ 'is-off': !detail.report }"
        hover-class="hover-press" @click="goReport">
    <text class="score-go-text">{{ detail.report ? '查看完整报告' : '报告未生成' }}</text>
  ```
- **修复建议**：`hover-class` 与 `@click` 都加条件绑定（`hover-class="{{detail.report ? 'hover-press' : 'none'}}"` 等价写法），或整体 `v-if` 分支拆开。
- **回归测试点**：报告未生成时点击无反馈；已生成时正常跳转。

## P3-6 报告页 `onLoad` 未对 `options` 兜底（另两页有）

- **级别**：P3
- **位置**：`client/src/pages/report/index.vue:598-599` 对比 `client/src/pages/interview/index.vue:1014`（`(options = {})`）与 `client/src/pages/history-detail/index.vue:296`（`(options = {})`）
- **复现**：理论上 `onLoad` 未收到参数对象时。
- **实际结果**：`options.id` 抛 TypeError，页面初始化中断。
- **预期**：与另两页一致，缺参走「链接缺少场次信息」错误态。
- **证据**：
  ```js
  // report/index.vue:598-599
  onLoad((options) => {
    interviewId.value = options.id
  ```
- **疑似说明**：uni-app 在 mp-weixin 下 `onLoad` 恒传对象，故实际不可达；仅为加固不一致。
- **修复建议**：`onLoad((options = {}) => { interviewId.value = options.id || '' })`。
- **回归测试点**：无参进入 → 错误态而非白屏。

## P3-7 历史详情页在「空对象响应」下落入「暂无轮次记录」而非错误态（疑似）

- **级别**：P3（疑似）
- **位置**：`client/src/pages/history-detail/index.vue:213-228`、`history-detail/index.vue:144`
- **复现**：`getInterviewDetail` resolve 出 `{}`（truthy 但无字段）。
- **实际结果**：`detail = {}` → 渲染出无岗位名、无轮次的页面 + 「这场面试暂无轮次记录」，无错误提示、无重试按钮（`loadError` 仍为 false）。
- **预期**：字段缺失应视为加载失败（走「加载失败 / 重新加载」）。
- **证据**：
  ```js
  // history-detail/index.vue:217-221
  const res = await getInterviewDetail(interviewId.value)
  detail.value = res || null
  rounds.value = (res?.rounds || []).map((r, i) => ({ ...r, no: String(i + 1).padStart(2, '0') }))
  if (!res) loadError.value = true
  ```
  ```html
  <!-- history-detail/index.vue:144 -->
  <view v-if="rounds.length === 0" class="empty-tip">这场面试暂无轮次记录</view>
  ```
- **疑似说明**：未读 `api/interview.js`，不确定业务层是否会把 `code != 0` 转成 reject；若一定 reject，本条不可达。
- **修复建议**：`if (!res || !res._id) { detail.value = null; loadError.value = true; return }`。
- **回归测试点**：构造空响应 → 显示错误态与重试按钮。

---

# 已核查但**未**发现问题的点（避免重复审计）

- **定时器清理**：`scrollTimer`（`:1108`）、`typingTimer`（`:1107`）、`timerInterval`（`:1104`）在面试页 `onUnmounted` 均已清理；报告页 `pollTimer`（`:611`）、`landTimer`（`:364`）已清理。唯一漏网的是 P1-1 的两个收尾 `setTimeout` 与 P3-4。
- **重复提交**：`handleEndInterview` 有 `isEnding` 守卫（`:888`）；`submitAnswer` 有 `isLoading` 守卫（`:740`）；历史详情页删除有 `deleting` 守卫（`:277`）。均存在。
- **三态齐全**：面试页有空态 + 恢复失败态 + 思考态；报告页有加载遮罩 + 错误态（含「重新加载/返回历史」）；历史详情页有加载中/加载失败（含「重新加载」）/空轮次提示。均有出口。
- **`v-for` key**：`rounds` 用 `idx`（`:77`）、`followUps` 用 `fIdx`（`:144`）、`dimensionBars` 用 `dim.key`（`:102`）、`strengths/weaknesses/suggestions` 用 `idx`（`:127/:142/:184`）、`history-detail` 轮次用 `round.round_number`（`:118`）。除报告页 `roundComments` 用 `item.round_number`（`:171`）我无法确认该字段是否恒存在外，其余均有稳定 key。
- **滚动到底**：`scrollToId` 采用「清空 → nextTick → 60ms 后赋值」的写法（`:386-393`），能重复触发；打字期间每 4 拍补滚（`:543-544`），收尾补一次平滑滚动（`:453-456`）。
- **JSON/SSE 分帧解析**：**不在这 3 个文件内**（在 `api/` 与 store），本次无法核查，见「未能验证项」。

---

# 未能验证项（需要读其它文件或真机）

1. **SSE 分帧 / `JSON.parse` 容错 / error 帧 / complete 帧 / 流截断处理** —— 全部在 `api/interview.js` 与 `store/modules/interview.js`，本次未读。页面侧只能看到「`result` 为空且未结束 → 回填输入并提示重试」这一层兜底（`interview/index.vue:754-759`），已实现。
2. **`isLoading` 是否会被卡死** —— 取决于 store 是否在所有失败/中止路径置回 false（见 P2-8）。
3. **`lastTyped.seq` 的取值规则**（是否可能为 0 导致 `if (!seq) return` 永久跳过，`interview/index.vue:558-563`）—— 需读 store。
4. **退出页面时是否中止在途 SSE** —— 页面侧没有任何 abort/requestTask 句柄（代码事实）；store 是否自持中止能力未知。这直接决定 P1-1 路径 A 的可达性。
5. **`detail` / `report` 的完整字段表**（`scoring_degraded`、`round_comments[].round_number`、`total_rounds`）—— 需读 `api/interview.js`、`api/report.js` 或后端。
6. **`loading-overlay` 是否拦截触摸** —— 决定 P1-2 期间用户能否误触底层内容；组件未读。
7. **`voice-button` 在 `disabled` 时是否真的不触发 `result`/`error`** —— 组件未读，故 P2-8/语音相关结论均未按缺陷计入。
8. **真机行为**：P1-1 的「销毁后跳转是否真的生效」、P2-7 的「销毁后 navigateBack 是否多退一层」、P3-3 的「卸载 textarea 是否触发 blur」—— 均为代码推演，未真机验证。
9. **`pages.json` 导航栏配置**（报告页用原生导航栏、面试页用自定义导航栏的假设来自注释）—— 未读配置文件。

---

# 附：本次审计读过的文件清单

| 文件 | 读取方式 | 行数 |
| --- | --- | --- |
| `client/src/pages/interview/index.vue` | 分段读完全文（1-400 / 400-849 / 849-1298 / 1298-1417 / 1418-1717 / 1718-1951） | 1951 |
| `client/src/pages/report/index.vue` | 分段读完全文（1-400 / 400-799 / 800-1237） | 1237 |
| `client/src/pages/history-detail/index.vue` | 分段读完全文（1-400 / 400-599 / 600-897） | 897 |

未读取任何其它源文件（遵守「只审这 3 个文件」的约束）；未修改任何源码。
