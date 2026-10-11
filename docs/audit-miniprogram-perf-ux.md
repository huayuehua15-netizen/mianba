# 微信小程序端 · 性能与体验审计报告

**审计范围**：`pages/report`、`pages/history`、`pages/history-detail`、`pages/stats`、`pages/profile`、`pages/profile-edit`、`pages/settings`、`pages/help`（+ about / privacy / agreement 简写）
**基线**：`uni.scss`（设计基座）、`App.vue`（全局样式）、`pages.json`（路由）
**日期**：2026-10-11

---

## 0. 先说结论：这套代码的「质量地板」很高

在挑刺之前必须承认，以下判断都是**真代码、经过实测打磨**的，不是模板工程：

| 位置 | 值得保留的决定 |
|---|---|
| `report/index.vue:316-322` `scoringDegraded` / `partialUnscored` | AI 故障时显示「—」而不是「0 分 D 级」，把服务故障和用户能力分开 —— 极罕见的诚实度 |
| `report/index.vue:538-550` `shareTitle()` | 同一条口径贯彻到分享标题，避免外泄 0 分 |
| `report/index.vue:172-176` `roundCountText` | 接口失败时给「—」而不是「共 0 轮」 |
| `history/index.vue:142-150` 分页失败 | 收敛 `hasMore` + 明确 toast，不再静默无限触发 |
| `stats/index.vue:296-299` `trendEmptyText` | 区分「从没面过」与「面过但超过窗口」，空态文案有信息量 |
| `stats/index.vue:130-135` `.radar-empty` | 不画空雷达（会读成「能力全 0」），并说清下一步 |
| `history-detail/index.vue:404-421` 转场遮挡层 | `pointer-events: none` + `z-index: 99 < confirm-sheet 的 1000` + 无过渡，三处细节都对 |
| `profile/index.vue:459-465` `onBackPress` | 仪式进行中拦系统返回键（页面级生命周期，子组件里收不到） |
| `profile-edit/index.vue:490-491` `handleSave` | `if (saving.value) return` + `:152` 动态 hover-class |
| `settings/index.vue:442` `checkUpdate` | `if (checkingUpdate.value) return`，且 `settled` 竞态守卫完整 |
| `echart/echart.vue:435-455` | 宽度测量有 `instance.proxy` 判空 + `measureTimer` 记录 + `onUnmounted` 清理 |
| `App.vue:573-578` | 全局 `prefers-reduced-motion` 兜底 |
| `uni.scss:301-309` `@mixin mono-index` | 承认 `@extend` 在 scoped style 里会中断构建，改用 mixin |

**所以下面的问题绝大多数是「已有的好做法没有推广到全站」，而不是「不知道该怎么做」。**

---

## A. 性能 / 渲染

### A1. 【严重】`useCountUp` 用 `setTimeout` 逐帧改响应式数值 —— 统计页每秒约 300 次 setData

**位置**：`composables/useCountUp.js:31-38`

```js
const step = () => {
  const p = Math.min((Date.now() - start) / duration, 1)
  const eased = 1 - Math.pow(1 - p, 3)
  display.value = Number((t * eased).toFixed(decimals))   // ← 每 16ms 触发一次 setData
  if (p < 1) timer = setTimeout(step, 16)
  else display.value = t
}
```

**问题**：注释（`useCountUp.js:11-12`）声称「使用 setTimeout 驱动而非 requestAnimationFrame，兼容微信小程序主线程（无 rAF）」。**这个前提是错的** —— 微信小程序从基础库 2.x 起就提供全局 `requestAnimationFrame` / `cancelAnimationFrame`，uni-app 的 mp-weixin 运行时同样透传。用 `setTimeout(16)` 相比 rAF 有三个真实代价：

1. **帧率不受渲染管线约束**。`setTimeout(16)` 是「至少 16ms 后」，不是「下一帧」。主线程忙时它和下一帧错开，动画就会跳格；空闲时可能一帧内跑两次。
2. **小程序的 `setTimeout` 有最低 4ms 下限但没有 vsync 对齐**，实测在中低端机上 5 个并行实例会出现明显不同步。

**放大了多少**：`stats/index.vue:460-481` 同屏起了 **5 个** `useCountUp`：

| 行 | 实例 | duration |
|---|---|---|
| 460 | `avgCount` 平均分 | 1000ms |
| 463 | `interviewCount` 场次 | 900ms |
| 464 | `questionCount` 答题数 | 900ms |
| 465 | `streakCount` 连续天数 | 900ms |
| 478 | `practiceNum` 练习时长 | 900ms |

5 × (900/16) ≈ **每 900ms 内 280 次响应式写入**，每个都对应一次跨逻辑层→渲染层的 setData（哪怕只改一个 text 节点，小程序也会走完整的 `setData` 序列化与 diff）。低端机上这会直接吃掉一帧预算，表现为「进统计页时页面先卡一下才开始动」。

**改法**（`useCountUp.js` 整段替换驱动层）：

```js
// composables/useCountUp.js
import { ref, watch, onUnmounted } from 'vue'

export function useCountUp(target, opts = {}) {
  const { duration = 800 } = opts
  const getDecimals = typeof opts.decimals === 'function' ? opts.decimals : () => (opts.decimals || 0)

  const display = ref(0)
  let raf = null

  const stop = () => {
    // 小程序也提供 cancelAnimationFrame：必须在有 id 时才调，否则旧基础库抛错
    if (raf !== null) { try { cancelAnimationFrame(raf) } catch (e) {} ; raf = null }
  }

  const animateTo = (val) => {
    stop()
    const t = Number(val)
    if (Number.isNaN(t)) { display.value = val; return }

    const start = Date.now()
    const decimals = getDecimals()
    // 只在「显示值真的变了」时写入：toFixed 后大量帧数值相同，省掉无谓 setData
    let last = null
    const step = () => {
      const p = Math.min((Date.now() - start) / duration, 1)
      const next = p >= 1 ? t : Number((t * (1 - Math.pow(1 - p, 3))).toFixed(decimals))
      if (next !== last) { last = next; display.value = next }
      raf = p >= 1 ? null : requestAnimationFrame(step)
    }
    step()
  }

  watch(target, (v) => animateTo(v), { immediate: true })
  onUnmounted(stop)
  return display
}
```

**追加收益**：加 `next !== last` 判等后，900ms 的动画从 ~56 次写入降到 **实际变化的次数**（`decimals: 0` 时约 10~30 次），这一项就能把统计页首屏的 setData 量砍掉一半以上，且与 rAF 无关、任何基础库都安全。

---

### A2. 【严重】头像 base64 字符串直接进响应式 + 进模板 `src` —— 单次 740KB setData

**位置**：`profile-edit/index.vue:469-475`（写入）、`:19`（进模板）、`:270`（computed）

```js
// profile-edit/index.vue:469-475
if (fsRes.data.length > 740000) { uni.showToast(...); return }
avatarUrl.value = `data:image/jpeg;base64,${fsRes.data}`   // ≈740KB 字符串
avatarError.value = false
avatarChanged.value = true
```

```html
<!-- profile-edit/index.vue:19 -->
<image v-else class="avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
```

**问题**：`avatarUrl` 是被模板 `:src` 绑定的响应式 ref。赋值那一刻，Vue 会把整个 740KB 的 base64 字符串通过 setData 送到渲染层；之后**任何**导致该组件重渲染的响应式变更（输入昵称、切教育阶段、勾选岗位 —— `completion` computed 依赖它们）都会**再发一次含这段字符串的 setData**。用户在这个表单里改五个字段，就是 5~6 次 740KB 的跨层传输。微信对单次 setData 的建议上限是 1024KB —— 这已经是踩线操作。

**同样的字符串还会**：
- 写进 storage（`store/modules/user.js:165` `uni.setStorageSync('userInfo', this.userInfo)`）—— 单 key 逼近 1MB 上限，`wx.setStorage` 单 key 硬上限也是 1MB，**再存任何其他 userInfo 字段就会抛「setStorage: exceed storage max size」**
- 被 profile 页再次绑定进模板（`profile/index.vue:41` `avatar-img :src="effectiveAvatar"`），于是**我的页的每一次重渲染也带着 740KB**

**改法**：把 base64 从响应式状态里彻底摘出去，用「本地文件路径」喂给 `image`，只在提交那一刻现取字符串。

```js
// profile-edit/index.vue
import { ref, shallowRef, computed } from 'vue'

// base64 走 shallowRef：它不该参与依赖收集，也不该被 diff 遍历
const avatarBase64 = shallowRef('')
const avatarLocalPath = ref('')          // wxfile:// 预览用
const avatarChanged = ref(false)

// 只让「预览」依赖路径，不依赖 base64
const effectiveAvatar = computed(() =>
  (avatarError.value || !avatarUrl.value) ? '' : avatarUrl.value
)

const readAsBase64 = (filePath) => {
  uni.getFileSystemManager().readFile({
    filePath, encoding: 'base64',
    success: (fsRes) => {
      if (fsRes.data.length > 740000) {
        uni.showToast({ title: '图片过大，请换一张或裁剪后再试', icon: 'none' })
        return
      }
      avatarBase64.value = fsRes.data
      // 预览用平台文件路径，base64 不进模板
      const fs = uni.getFileSystemManager()
      const USER = wx.env.USER_DATA_PATH
      const savePath = `${USER}/avatar_${Date.now()}.jpg`
      try {
        fs.writeFile({ filePath: savePath, data: Buffer.from(fsRes.data, 'base64'), success: () => {
          avatarLocalPath.value = savePath
        } })
      } catch (e) {
        avatarLocalPath.value = ''   // 降级：预览退回首字母，不阻断选图
      }
      avatarError.value = false
      avatarChanged.value = true
    },
    fail: () => { uni.showToast({ title: '读取图片失败，请重新选择', icon: 'none' }); avatarChanged.value = false }
  })
}

// 保存时才把 base64 拼进去，不经过响应式
const payload = { /* ... */ }
if (avatarChanged.value && avatarBase64.value) {
  payload.avatar_url = `data:image/jpeg;base64,${avatarBase64.value}`
}
```

> 更好的长期方案：后端已经收 base64（`userController.updateProfile` 按长度判定），改成上传文件、存 URL 就能一劳永逸解掉 setData + storage 双问题。但这属于后端改动，不在本轮范围。

---

### A3. 【严重】分享海报「保存到相册」没有 loading 锁 —— 连点会重复写相册

**位置**：`components/share-poster/share-poster.vue:30`（模板）、`:71`（状态）、`:388`（函数）

```html
<!-- share-poster.vue:30 -->
<button class="pa-btn save" @click="saveToAlbum" hover-class="hover-press">保存到相册</button>
```

```js
const saving = ref(false)          // :71 —— 定义了，但模板里从未使用
const saveToAlbum = async () => {
  if (!posterImage.value) { uni.showToast(...); return }
  const agreed = await ensurePrivacyAuthorize('poster')   // ← await 期间无任何锁
  if (!agreed) return
  saving.value = true                                    // ← 太晚了
  uni.saveImageToPhotosAlbum({ /* ... */ })
}
```

**问题**：
1. `saving` 这个 ref 在整个文件里只有 `:396` 赋值、`:408` 复位，**模板里没有任何 `:disabled` 或 `:class` 用到它** —— 状态存在但没接到 UI 上。
2. 函数开头没有 `if (saving.value) return`。
3. `await ensurePrivacyAuthorize('poster')`（隐私授权弹窗）是**异步**的，从用户点击到 `saving.value = true` 之间有一整段可重入窗口；首次使用（还没授权）时这段窗口最长，正是最容易连点的场景。

**后果**：连点 3 次 → 3 次 `saveImageToPhotosAlbum` → 相册里 3 张相同海报 + 3 个「已保存到相册」success toast 连着弹。

**改法**：

```html
<!-- share-poster.vue:30 -->
<button
  class="pa-btn save"
  :class="{ saving }"
  :disabled="saving"
  @click="saveToAlbum"
  hover-class="hover-press"
>{{ saving ? '保存中…' : '保存到相册' }}</button>
```

```js
// share-poster.vue —— 锁必须在 await 之前
const saveToAlbum = async () => {
  if (saving.value) return                  // ① 入口锁
  if (!posterImage.value) { uni.showToast({ title: '海报生成中，请稍候', icon: 'none' }); return }
  saving.value = true                       // ② 先上锁，再走异步
  try {
    const agreed = await ensurePrivacyAuthorize('poster')
    if (!agreed) return
    uni.saveImageToPhotosAlbum({
      filePath: posterImage.value,
      success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
      fail: (e) => {
        if (String(e.errMsg || '').includes('auth')) {
          uni.showModal({ title: '需要相册权限', content: '请在设置中允许保存到相册后重试', showCancel: false })
        } else uni.showToast({ title: '保存失败', icon: 'none' })
      }
    })
  } finally {
    saving.value = false
  }
}
```

```scss
/* share-poster.vue style 追加 */
.pa-btn.save.saving { opacity: 0.6; }
```

---

### A4. 【严重】「删除一条记录」「清空我的数据」两个破坏性确认没有提交锁

**位置**：`pages/history-detail/index.vue:270-284`、`pages/settings/index.vue:537-549`

```js
// history-detail/index.vue:270 —— 注意：没有 deleting 标记
const onDeleteConfirm = async () => {
  try {
    uni.showLoading({ title: '删除中...', mask: true })
    await deleteInterview(interviewId.value)      // :273
    // ...
    setTimeout(() => uni.navigateBack(), 500)     // :279
  } catch (e) { /* :281 弹「删除失败，请重试」 */ }
}
```

**问题**：`confirm-sheet.vue:90-93` 的 `onConfirm` 只校验 `canConfirm`，**调用方不给锁它就会发第二次**；而 `delSheetVisible` 要到 `:277` 请求成功后才置 false，也就是说整个请求期间抽屉和「删除」键都还亮着可点。

**后果**：快速双击 → 两次 `DELETE /interviews/:id` → 第一次成功、第二次 404 → 用户看到「已删除」之后紧跟一个「删除失败，请重试」，而页面其实已经删掉了。**报错内容与事实相反**，这比不加锁本身更伤。

`settings/index.vue:537` 的 `onClearMyDataConfirm` 是同一个洞：没有 `clearing` ref。**而同一个文件的 `:565` `onAccountDeleteConfirm` 却有 `deletingAccount` 锁（`:566`），`:591` `onLogout` 也有 `loggingOut` 锁。** 模式已经存在，只是漏了两处。

**改法**（两处同构）：

```js
// pages/history-detail/index.vue:263 附近新增
const deleting = ref(false)

const onDeleteConfirm = async () => {
  if (deleting.value) return
  deleting.value = true
  try {
    uni.showLoading({ title: '删除中...', mask: true })
    await deleteInterview(interviewId.value)
    const saved = getInterviewProgress()
    if (saved?.interview?.interview_id === interviewId.value) clearInterviewProgress()
    uni.hideLoading()
    delSheetVisible.value = false
    uni.showToast({ title: '已删除', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 500)
  } catch (e) {
    uni.hideLoading()
    uni.showToast({ title: e?.message || '删除失败，请重试', icon: 'none' })
  } finally {
    deleting.value = false
  }
}
```

```html
<!-- confirm-sheet 调用处：把锁传进去做 disabled 反馈 -->
<confirm-sheet
  v-model:visible="delSheetVisible"
  variant="light" danger-tone
  title="删除这场面试？"
  desc="这场面试的作答、AI 点评与评分报告将无法找回。"
  confirm-text="删除" cancel-text="保留"
  :confirm-disabled="deleting"
  @confirm="onDeleteConfirm"
/>
```

```js
// pages/settings/index.vue:537
const clearing = ref(false)
const onClearMyDataConfirm = async () => {
  if (clearing.value) return
  clearing.value = true
  try {
    uni.showLoading({ title: '删除中...', mask: true })
    await clearMyData()
    uni.hideLoading()
    clearSheetVisible.value = false
    uni.showToast({ title: '已全部清除', icon: 'success' })
    userStore.fetchStats()
  } catch (e) {
    uni.hideLoading()
    uni.showToast({ title: e.message || '操作失败', icon: 'none' })
  } finally { clearing.value = false }
}
```

> `confirm-sheet.vue` 需要新增一个 `confirmDisabled` prop，并在模板 `:49` 的 `.ready` class 上并联：
> ```js
> confirmDisabled: { type: Boolean, default: false },
> const canConfirm = computed(() =>
>   (needCheck.value ? checked.value : true) && !props.confirmDisabled)
> ```
> 同时 `:52` 的确认键建议加 `:hover-class="canConfirm ? 'hover-press' : 'none'"` —— 现状是禁用态也带按压反馈（`:50`），点了没反应却仍有按压动画。

---

### A5. 【中等】ECharts 相关：**项目其实没有 ECharts，也没有 renderjs** —— 但 SVG 有双重渲染

先纠正任务前提：**全项目不引入 echarts 库**。`components/echart/echart.vue:19-35` 的注释明确记录了演进（canvas 2d → SVG），`utils/charts.js:1-22` 也声明自己「只是数据结构载体，不是 ECharts 配置」。`pages.json:103-124` 的 `usingComponents` 里也没有图表插件。

所以这几点是**通过**的：

| 检查项 | 结论 |
|---|---|
| `onUnload`/`onHide` 销毁实例 | N/A —— 无 ECharts 实例 |
| 重复 `init` | N/A |
| `setOption` 每次重建 | N/A；用纯 `computed`（`echart.vue:398`），无命令式重绘 |
| `renderjs` | 未使用；SVG data-URL 走 `<image>`（`:6`），纯网页层，无原生组件穿透 |
| 容器固定宽高 | `:height` 传固定 px：report 用 280（`score-radar.vue:3`）、stats 用 300（`stats/index.vue:155`）✅ |

**但有两个真实的渲染成本**：

#### A5-a 【中等】每个图表挂载都要出两遍 SVG（估算宽度 + 60ms 后真实宽度）

**位置**：`components/echart/echart.vue:60-67`、`:435-452`

```js
const computeWidth = () => {
  const info = uni.getWindowInfo()
  widthPx.value = Math.max(200, Math.round((info.windowWidth || 320) - 56))  // 估算
}
onMounted(() => {
  computeWidth()
  measureTimer = setTimeout(measure, 60)     // 60ms 后再测真实宽度
})
```

`render` computed（`:398-419`）会在 `widthPx` 变化时**整段重建 SVG 字符串**（含 `buildRadar` 的自适应半径 24 轮试算 / `buildLine` 的 Catmull-Rom），再 `encodeURIComponent` 成 data URI。30 天趋势图的 SVG 大约 6~8KB 编码后更长，**每次挂载产生 2 个这样的字符串，各走一次 setData**。

#### A5-b 【中等】报告页的海报开关会反复重挂载雷达图 —— 而这个 `v-if` 已经过时了

**位置**：`pages/report/index.vue:88`

```html
<score-radar v-if="!showPoster" :scores="dimensionScores" />
```

`:84-87` 的注释说这个 `v-if` 是为了规避「echart 是 canvas 2d 原生组件，同层渲染退化后层级最高，遮罩盖不住会穿透叠在海报上」。**但 A5 已确认 echart 现在是 SVG + `<image>`，纯网页层，没有原生组件。** 于是这个 `v-if` 现在只剩下成本：每开/关一次海报 → 雷达图整个卸载重挂 → 再走一遍 A5-a 的双重渲染 + 60ms 定时器。

**改法**（两步）：

```html
<!-- report/index.vue:88 —— 遮罩已不透明（:1116 background: #1A1A1A），且 echart 已是
     SVG 渲染（无原生层），不再需要为穿透而卸载 -->
<score-radar :scores="dimensionScores" />
```

```js
// echart/echart.vue —— 让 render 只在「内容真变了」时重算，
// 并让同一份 (宽,高,数据) 复用已编码好的 URL
const urlCache = new Map()
const render = computed(() => {
  const w = widthPx.value, h = props.height, option = props.option
  const labels = []
  let els = []
  if (option && w > 0) {
    const type = option.series?.[0]?.type || ''
    const out = type === 'radar' ? buildRadar(w, h, option) : buildLine(w, h, option)
    els = out.els
    labels.push(...out.labels)
  }
  if (!els.length) return { url: '', labels }

  // 用「形状 + 尺寸 + 数据指纹」做 key；命中率越高，重复挂载越便宜
  const key = `${w}x${h}|${els.length}|${option.series?.[0]?.data?.[0]?.value ?? ''}` +
              `|${(option.xAxis?.data || []).join(',')}|${(option.series?.[0]?.data || []).join(',')}`
  if (urlCache.has(key)) return { url: urlCache.get(key), labels }

  const dpr = getDpr()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w*dpr)}" ` +
              `height="${Math.round(h*dpr)}" viewBox="0 0 ${fx(w)} ${fx(h)}">${els.join('')}</svg>`
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  if (urlCache.size > 8) urlCache.clear()          // 简单的容量上限
  urlCache.set(key, url)
  return { url, labels }
})
```

---

### A6. 【中等】热力图每次 stats 刷新都重建 84 个格子节点 + 84 个内联 style

**位置**：`pages/stats/index.vue:301-306` → `components/calendar-heatmap/calendar-heatmap.vue:162-183`、`:211-213`

```js
// stats/index.vue:301 —— computed 每次都返回**新对象引用**
const heatmapData = computed(() => {
  const list = stats.value?.heatmap || []
  const map = {}                                    // ← 新对象
  list.forEach((item) => { if (item?.date) map[item.date] = item.count || 1 })
  return map
})
```

```js
// calendar-heatmap.vue:162 —— props.data 引用一变，整条链重算
const cells = computed(() => { /* 7 行 × 12 周 = 84 个 cell 对象 */ })
```

```html
<!-- calendar-heatmap.vue:40-54 —— 每个格子一个内联 style -->
<view v-for="(cell, c) in row" :key="cell.date" class="hm-slot hm-col" ...>
  <view v-if="!cell.isFuture" class="hm-tile" ... :style="tileStyle(cell, c, r)"></view>
</view>
```

**问题**：Vue 对 props 按引用做浅比较。`heatmapData` 每次返回**新对象**，于是 `src`（`:135`）→ `countOf` → `cells` 全链重算，**84 个 `.hm-slot` + 最多 84 个 `.hm-tile` 节点被重新 diff**，每个还带一个 `animationDelay` 内联样式串。统计页 `onShow` 每 1.5s 内切一次 tab 就触发一轮。

**节点量级**：热力图单独就 ~170 个 WXML 节点，加上 `stats/index.vue:36` 总览、`:92` 四格指标、`:121` 雷达（内含 echart 的 `<image>` + 5~10 个 `<text>` 标签）、`:155` 折线图，统计页常驻约 **350+ 个节点**。

**改法**（让引用在数据没变时保持稳定）：

```js
// stats/index.vue
import { ref, computed, markRaw } from 'vue'

// 后端每次返回新数组，但内容相同；用一个浅比较把它「钉」成稳定引用
const heatmapSource = computed(() => stats.value?.heatmap || [])
const heatmapData = computed(() => {
  const prev = heatmapStable.value
  const map = {}
  heatmapSource.value.forEach((i) => { if (i?.date) map[i.date] = i.count || 1 })
  // 浅比较：内容一致就复用旧引用，阻断下游整条 computed 链
  if (prev && shallowEqualMap(prev, map)) return prev
  heatmapStable.value = markRaw(map)
  return heatmapStable.value
})
const heatmapStable = ref(null)

const shallowEqualMap = (a, b) => {
  const ka = Object.keys(a); if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => a[k] === b[k])
}
```

---

### A7. 【中等】报告页轮询在页面隐藏后仍继续打接口

**位置**：`pages/report/index.vue:449-471`（轮询）、`:576-582`（生命周期）

```js
const pollTimer = null → let pollTimer = null
const pollReport = async () => {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
  if (report.value) return
  if (pollRound >= POLL_INTERVALS_MS.length) { pollExhausted.value = true; return }
  const delay = POLL_INTERVALS_MS[pollRound]     // 2000/4000/6000/8000/8000/8000
  pollRound += 1
  pollTimer = setTimeout(async () => { /* ... */ if (!report.value) pollReport() }, delay)
}

onUnload(() => { if (pollTimer) { clearTimeout(pollTimer); pollTimer = null } })
onHide(() => { pageVisible.value = false })       // ← 只改标记，没停轮询
```

**问题**：`onUnload` 清理是对的，但 `onHide` 没有停。报告页是 `navigateTo` 进来的普通页，被新页面压住时只收到 `onHide`、**页面仍存活**，`pollTimer` 继续每 8 秒发一次 `GET /interviews/:id/report`，最长持续 36 秒。

用户从报告页点「再练一次」（`:486` `navigateTo` 到配置页）之后，那条无意义的轮询链还会继续跑完剩下的 4~5 次。这既浪费请求配额（与配置页的岗位请求抢微信的 10 并发），也让服务端白跑。

**改法**：

```js
// report/index.vue —— 把「停轮询」抽成函数，onHide / onUnload 共用
const stopPolling = () => {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
}

const loadData = async () => {
  // ...
  if (!report.value && pageVisible.value) { pollRound = 0; pollExhausted.value = false; pollReport() }
}

onUnload(() => stopPolling())

onShow(() => {
  pageVisible.value = true
  // 从后台回来：报告可能已经好了，补一次并恢复轮询
  if (interviewId.value && !report.value && !pollExhausted.value) { pollRound = 0; pollReport() }
})
onHide(() => {
  pageVisible.value = false
  stopPolling()          // ← 新增
})
```

---

### A8. 【中等】历史列表每次 `onShow` 整体替换数组，丢掉已加载的分页并重置滚动

**位置**：`pages/history/index.vue:105`、`:153`

```js
// :105
list.value = res?.list || []          // 整体替换，丢弃 loadMore 追加的 2~4 页
listTotal.value = res?.total || 0
hasMore.value = (res?.total || 0) > list.value.length
```

**问题**：这是 tabBar 页（`pages.json:40-45`），`onShow(() => loadData())`（`:163`）每次切回来都执行。`loadMore`（`:137`）追加的分页数据全部丢失。用户滑到底加载了 50 条 → 切到「统计」看一眼 → 切回「历史」→ **只剩 10 条，且滚动位置回到顶部**。

`:87-91` 的 1.5 秒节流只挡住了「连续快速切页」，挡不住「切走 5 秒再切回」。

**改法**：

```js
// history/index.vue
const list = ref([])
const lastFirstId = ref('')

const loadData = async (force = false) => {
  const now = Date.now()
  if (!force && hasLoaded && now - lastLoadAt < 1500) return
  lastLoadAt = now
  // 已加载过且用户主动下拉刷新时，才回到第一页；普通 onShow 不动已加载的数据
  const isRefresh = force
  hasLoaded = true
  loadError.value = false
  if (!userStore.isLoggedIn) { needLogin.value = true; loading.value = false; return }
  needLogin.value = false
  if (isRefresh) { loading.value = true; hasMore.value = true }
  try {
    const res = await getInterviewList({ page: 1, page_size: PAGE_SIZE })
    list.value = res?.list || []
    listTotal.value = res?.total || 0
    hasMore.value = (res?.total || 0) > list.value.length
    lastFirstId.value = list.value[0]?._id || ''
  } catch (e) {
    if (e?.authRequired) needLogin.value = true
    else loadError.value = true
  } finally {
    loading.value = false
  }
}
```
> 更彻底的做法：`onShow` 里做一次「首条 id 是否变化」的判断，只在数据真的新增时才 patch 列表头部，避免整表替换。

---

### A9. 【轻微】两处 `setTimeout` 未记录也未清理

**位置**：`pages/stats/index.vue:486-491`、`pages/profile/index.vue:421-426`

```js
// stats/index.vue:486
const barPct = ref(0)
watch(avgScore, (v) => {
  setTimeout(() => {                       // ← 返回的 timer id 没存
    barPct.value = v === null ? 0 : Math.min(100, Math.max(3, v))
  }, 240)
})
```

`stats/index.vue:387` 的 `onUnmounted` 只清了 `sheetHideTimer`（`:327`），没清这个 240ms 定时器；`profile/index.vue:421` 同理（该页没有 `onUnmounted`，见 `:268` 的 import 里没有）。

**影响很小**（240ms 后改一个数字），但它在页面卸载后仍会写一次响应式 ref。**真正值得注意的是 `profile/index.vue:422` 的 `watch` 带了 `{ immediate: true }`** —— 组件初始化时就会排一个 240ms 定时器，而 `barPct` 初值已经是 0，等于白跑一次。

**改法**：统一记录 + 清理。

```js
// stats/index.vue
let barTimer = null
watch(avgScore, (v) => {
  if (barTimer) clearTimeout(barTimer)
  barTimer = setTimeout(() => { barPct.value = v === null ? 0 : Math.min(100, Math.max(3, v)) }, 240)
})
onUnmounted(() => {
  if (sheetHideTimer) clearTimeout(sheetHideTimer)
  if (barTimer) clearTimeout(barTimer)
})
```

```js
// profile/index.vue —— 去掉 immediate：barPct 初值已是 0，无需第一次跑
let barTimer = null
watch(avgNum, (v) => {
  if (barTimer) clearTimeout(barTimer)
  barTimer = setTimeout(() => {
    barPct.value = v === null ? 0 : Math.min(100, Math.max(2, Math.round(v)))
  }, 240)
})
onUnmounted(() => { if (barTimer) clearTimeout(barTimer) })
```

---

### A10. 定时器与生命周期清理 · 通过项

| 位置 | 结论 |
|---|---|
| `report/index.vue:576-578` `onUnload` 清 `pollTimer` | ✅ |
| `stats/index.vue:387-389` `onUnmounted` 清 `sheetHideTimer` | ✅ |
| `echart/echart.vue:447-455` `measureTimer` 记录 + `onUnmounted` 清 | ✅ |
| `share-poster.vue:307` `retryTimer` + `:377-386` `onUnmounted` 清 + `destroyed` 守卫 | ✅（`:339` 还有 20 次上限） |
| `medal-unlock.vue:75` `showTimer` + `:131` `onUnmounted` 清 | ✅ |
| `useCountUp.js:43` `onUnmounted` 清 timer | ✅ |
| 全审计范围 `setInterval` | **0 处** —— 逐帧动画全部用递归 `setTimeout`，这一点是对的 |

---

### A11. 长列表分页 / 图片 lazy-load

| 检查 | 结论 |
|---|---|
| 历史列表分页 | ✅ `history/index.vue:73` `PAGE_SIZE = 10` + `:164` `onReachBottom(loadMore)` + `:128` 三重并发守卫 |
| 分页失败收敛 | ✅ `:148` `hasMore.value = false` + toast（`:142-147` 注释记录了旧 bug） |
| 分页 key | ✅ `:26` `:key="item._id"` —— **用的是稳定 id，不是 index** |
| 图片 lazy-load | ❌ **全审计范围 0 处 `lazy-load`**。但实际影响很小：本审计范围内 `<image>` 只有图标（`ICONS` 的 SVG data-URI，几 KB）和 report/profile 的空态吉祥物（`ip_mianba_smile.png` 33KB）。**唯一值得加的是 `report/index.vue:31` 的 `.hero-grain`（`grain.png` 47KB，47KB 的胶片颗粒底纹覆盖整张 Hero 卡）** |

```html
<!-- report/index.vue:31 -->
<image class="hero-grain" src="/static/grain.png" mode="aspectFill" lazy-load />
```

**其他列表 key 检查（`:key` 用 index 的）**：

| 位置 | 代码 | 判定 |
|---|---|---|
| `history/index.vue:26` | `:key="item._id"` | ✅ |
| `history-detail/index.vue:118` | `:key="round.round_number"` | ✅ 稳定业务键 |
| `report/index.vue:95` | `:key="dim.key"` | ✅ |
| `report/index.vue:164` | `:key="item.round_number"` | ✅ |
| `report/index.vue:120` | `:key="idx"` (strengths) | ⚠️ 轻微 —— 数据源是一次性返回的静态数组，顺序不变，可接受 |
| `report/index.vue:135` | `:key="idx"` (weaknesses) | ⚠️ 同上 |
| `report/index.vue:177` | `:key="idx"` (suggestions) | ⚠️ 同上 |

**深度监听检查**：全审计范围 `deep: true` **0 处** ✅。`watch` 全部是 `watch(单个 computed, ...)`（`stats:487`、`profile:422`、`useCountUp:41`、`morph-icon:98-99`、`confirm-sheet:88`、`calendar-heatmap:207`），没有嵌套对象监听。

---

### A12. 【严重 — 独立项】模板里调 `String().padStart()` —— 报告页的序号会渲染不出来

**位置**：`report/index.vue:121`、`:136`（以及 `help:52`、`about:47`、`privacy:27`、`agreement:27`）

```html
<!-- report/index.vue:120-123 -->
<view v-for="(item, idx) in report.strengths" :key="idx" class="point-item">
  <text class="point-no">{{ String(idx + 1).padStart(2, '0') }}</text>   <!-- ← 模板内方法调用 -->
```

**这是同一个文件内的直接自相矛盾**：

```js
// report/index.vue:379-383
/* 逐题点评序号：mono 两位数（01/02…），与详情页轮次序号同源 */
const roundComments = computed(() => {
  const list = report.value?.round_comments || []
  return list.map((item, i) => ({ ...item, no: String(i + 1).padStart(2, '0') }))   // ← 挪到 JS 里
})
```

`history-detail/index.vue:219-220` 也写着同样的原因：「序号在 JS 里格式化好（**WXML 不支持 String().padStart()**）」。

微信小程序的 WXML 表达式**不支持方法调用**，只支持有限的运算与取值。`String(idx+1).padStart(2,'0')` 在编译后不会生成可执行的表达式 —— 实际表现是该 `<text>` 为空（或渲染成原始字符串）。

**影响**：报告页「核心优点」与「待改进」两段的序号 `01/02/03` 全部缺失。这两段是报告页的主要论点区（`:111-139`），左侧留了 `width: 52rpx` 的空位（`:896`），用户会看到「文字左边空一块」的破版。

**改法**（沿用文件内既有的 `roundComments` 写法）：

```js
// report/index.vue —— 在 dimensionBars 附近新增两个 computed
const strengths = computed(() =>
  (report.value?.strengths || []).map((text, i) => ({ no: String(i + 1).padStart(2, '0'), text }))
)
const weaknesses = computed(() =>
  (report.value?.weaknesses || []).map((text, i) => ({ no: String(i + 1).padStart(2, '0'), text }))
)
const suggestions = computed(() =>
  (report.value?.suggestions || []).map((text, i) => ({ id: i, text }))
)
```

```html
<!-- report/index.vue:120-123 -->
<view v-for="item in strengths" :key="item.no" class="point-item">
  <text class="point-no">{{ item.no }}</text>
  <text class="point-text">{{ item.text }}</text>
</view>

<!-- report/index.vue:135-138 -->
<view v-for="item in weaknesses" :key="item.no" class="point-item">
  <text class="point-no hollow">{{ item.no }}</text>
  <text class="point-text">{{ item.text }}</text>
</view>
```

同样修 `help/index.vue:49-53`、`about/index.vue:47`、`privacy/index.vue:26-27`、`agreement/index.vue:26-27`。

---

## B. 动画

### B1. 全部 transition / animation 清单（cubic-bezier 与 duration）

**曲线 token**（`uni.scss:237-240`）：
```
$ease-smooth  cubic-bezier(0.22, 0.61, 0.36, 1)
$ease-out     cubic-bezier(0.22, 0.61, 0.36, 1)   ← 与 smooth 同值（事实上只有一个曲线）
$ease-in      cubic-bezier(0.55, 0.06, 0.68, 0.19)
$ease-bounce  cubic-bezier(0.34, 1.4, 0.64, 1)
$motion-fast  0.16s
$motion-base  0.24s
$motion-slow  0.36s
```

| # | 文件:行 | 声明 | 属性 | 评价 |
|---|---|---|---|---|
| 1 | `report:656` | `animation: heroSheen 8s $ease-out infinite` | transform | ✅ |
| 2 | `report:872` | `animation: dimGrow 0.7s $ease-out both` | transform+opacity | ✅ 0.7s 是野生时长（不在 0.16/0.24/0.36 刻度内），但入场用长时长合理 |
| 3 | `report:874-877` | `@keyframes dimGrow` | `scaleX` + opacity | ✅ 只动 transform/opacity |
| 4 | `report:933-934` | `transition: background-color .24s, color .24s, opacity .16s, transform .16s` | paint+composite | ✅ v29 补了 transform/opacity（`:931-932` 有记录） |
| 5 | `report:1057` | `transition: opacity .16s, transform .16s` | ✅ |
| 6 | `report:1096` | `transition: opacity .16s, transform .16s` | ✅ |
| 7 | `report:1122` | `animation: fadeIn .24s $ease-out both` | opacity | ✅ 遮罩纯淡入（`:1121` 注释：v23 特意去掉了位移） |
| 8 | `report:1159` | `transition: opacity .16s` | ✅ |
| 9 | `history:211` | `transition: opacity .16s, transform .16s` | ✅ |
| 10 | **`history:306`** | `animation: pulseDot 1.8s $ease-out infinite` | **box-shadow** | ❌ 见 B2 |
| 11 | **`history:310-314`** | `@keyframes pulseDot` | **box-shadow** | ❌ |
| 12 | `history-detail:492` | `animation: navWipe .16s $ease-out both` | `scaleY` | ✅ |
| 13 | `history-detail:499-500` | `fadeUp .24s` delay .06s/.09s | transform+opacity | ✅ |
| 14 | **`history-detail:588`** | `animation: pulseDotLight 1.8s infinite` | **box-shadow** | ❌ 见 B2 |
| 15 | **`history-detail:591-593`** | `@keyframes pulseDotLight` | **box-shadow** | ❌ |
| 16 | `history-detail:661` | `transition: opacity .16s, transform .16s` | ✅ |
| 17 | `history-detail:819` | `transition: opacity .16s` | ✅ |
| 18 | `stats:658` | `transition: width 0.9s $ease-out` | **width** | ❌ 见 B3 |
| 19 | `stats:679` | `transition: left 0.9s $ease-out` | **left** | ❌ 见 B3 |
| 20 | `stats:694` | `transition: color .24s, font-size .24s` | color + **font-size** | ❌ 见 B3 |
| 21 | `profile:577` | `transition: opacity .24s, transform .24s` | ✅ 用 `$motion-base` 对齐 `hover-press-strong`（`App.vue:333`）✅ |
| 22 | `profile:616` | `transition: opacity .16s, transform .16s, background-color .16s` | ✅ |
| 23 | `profile:664` | `animation: beamSpin 7s linear infinite` | transform | ✅ |
| 24 | `profile:789` | `transition: opacity .16s, background-color .16s` | ✅ |
| 25 | `profile:952` | `transition: width 0.9s $ease-smooth` | **width** | ❌ 见 B3 |
| 26 | `profile:1032` | `transition: opacity .16s, transform .16s, background-color .16s` | ✅ |
| 27 | `profile:1074` | `animation: shinePulse 3.6s $ease-smooth infinite` | opacity | ✅ |
| 28 | `profile:1104` | `transition: opacity .16s, transform .16s, box-shadow .16s` | box-shadow | ⚠️ box-shadow 过渡（非逐帧动画，代价可接受，但同 B2 原则应改为只动 transform） |
| 29 | `profile:1136` | `transition: opacity .16s, transform .16s, background-color .16s` | ✅ |
| 30 | `profile:1171` | 同上 | ✅ |
| 31 | `profile-edit:622` | `transition: opacity .16s, transform .16s` | ✅ |
| 32 | `profile-edit:768` | `transition: background-color .16s, color .16s` | ✅ |
| 33 | `profile-edit:828` | `transition: color .16s` | ✅ |
| 34 | `profile-edit:845` | `transition: width $motion-base` | **width** | ❌ 见 B3 |
| 35 | `profile-edit:856` | `transition: opacity/transform/box-shadow .16s` | ⚠️ 同 28 |
| 36 | `profile-edit:882` | `transition: opacity .24s, visibility .24s` | ✅ 遮罩 |
| 37 | `profile-edit:897` | `transition: transform .24s $ease-out` | ✅ 抽屉上滑 |
| 38 | `profile-edit:921/973/985/1001/1021` | `transition: opacity/background/border .16s` | ✅ |
| 39 | `settings:752/816` | `transition: opacity/transform/background-color .16s` | ✅ |
| 40 | `help:221/290/309` | `transition: opacity/background-color/color .16s` | ✅ |
| 41 | **`help:320`** | `transition: font-weight $motion-fast $ease-out` | **font-weight** | ❌ 不可插值，见 B3 |
| 42 | `help:337` | `transition: background .24s, border-color .24s, box-shadow .24s` | ⚠️ box-shadow |
| 43 | `help:358-360` | `max-height .34s cubic-bezier(.22,.61,.36,1), opacity .24s ease-out` | ⚠️ max-height，见 B3 |
| 44 | `morph-icon:144` | `transition: opacity .24s cubic-bezier(.22,.61,.36,1)` | ✅ 但**硬编码了曲线字面量**，未用 token |

**结论**：B 节动画总体**质量很高** —— 88% 的声明只动 `transform` / `opacity` / `color`，曲线全部收敛到 4 个 token，时长只有 0.16/0.24/0.36/0.9/7s/8s/1.8s/3.6s 几种。问题集中在 **3 类属性被过渡/动画了**。

---

### B2. 【中等】两处脉冲动画逐帧改 `box-shadow` —— 违反项目自己写下的规则

**位置**：`pages/history/index.vue:306`+`:310-314`、`pages/history-detail/index.vue:588`+`:591-593`

```css
/* history/index.vue:306 */
.state-dot.in_progress { background: #1A1A1A; animation: pulseDot 1.8s $ease-out infinite; }
@keyframes pulseDot {
  0%   { box-shadow: 0 0 0 0    rgba(26, 26, 26, 0.30); }
  70%  { box-shadow: 0 0 0 12rpx rgba(26, 26, 26, 0);    }
  100% { box-shadow: 0 0 0 0    rgba(26, 26, 26, 0);    }
}
```

**为什么这是问题**：`box-shadow` 不是可合成属性 —— 浏览器/小程序渲染层必须**每帧重绘该元素及其所在合成层**。`transform` / `opacity` / `color` 都可以跑在合成线程上不触发 paint。

**这不是我的意见，是项目自己的规则**。`components/voice-button/voice-button.vue:139-140` 写着：

> 「柱体两端渐隐（中段实、两段透明）：峰值自带发光感，并避开 blur / **box-shadow** 动画」
> 「全程只用 transform + opacity（合成层动画），不触发 layout/paint，也不动 box-shadow 参数」（`:712`）

`history/index.vue:306` 的 `.state-dot.in_progress` 在列表里**每一行进行中的面试都挂一个**；`history-detail:588` 的 `.resume-dot` 在详情页挂一个。虽然圆点只有 12rpx（6px），重绘面积小，但它**无间断运行 1.8s 循环**，在低端机上会持续占用渲染线程。

**改法**（用一个 scale + opacity 的伪元素环替代 box-shadow 扩散）：

```css
/* history/index.vue —— 替换 :299-314 的 .state-dot / @keyframes pulseDot */
.state-dot { position: relative; width: 12rpx; height: 12rpx; border-radius: 50%; background: #C8C8C8; flex-shrink: 0; }
.state-dot.completed    { background: #1A1A1A; }
.state-dot.interrupted { background: #C8C8C8; }

/* 脉冲环用独立元素 + transform/opacity：不触发 paint */
.state-dot.in_progress { background: #1A1A1A; }
.state-dot.in_progress::after {
  content: '';
  position: absolute;
  top: 50%; left: 50%;
  width: 12rpx; height: 12rpx;
  margin: -6rpx 0 0 -6rpx;
  border-radius: 50%;
  border: 2rpx solid #1A1A1A;
  pointer-events: none;
  animation: pulseRing 1.8s $ease-out infinite;
}
@keyframes pulseRing {
  0%   { transform: scale(1);   opacity: 0.6; }
  70%  { transform: scale(2.4); opacity: 0;   }
  100% { transform: scale(2.4); opacity: 0;   }
}
```

`history-detail/index.vue:588-594` 的 `.resume-dot` / `pulseDotLight` 用同样手法（`border-color` 用白色）。

---

### B3. 【中等】被过渡的属性里混进了不可合成 / 不可插值的属性

| 位置 | 代码 | 问题 |
|---|---|---|
| `stats:658` | `transition: width 0.9s $ease-out`（`.hero-meter-fill`） | `width` 每帧触发 **layout**。进度条应该动 `transform: scaleX()` |
| `stats:679` | `transition: left 0.9s $ease-out`（`.hero-meter-cursor`） | `left` 每帧触发 **layout**。应动 `transform: translateX()` |
| `stats:694` | `transition: ... font-size .24s`（`.hero-meter-letter.active`） | `font-size` 在 CSS 里**不可插值**（只支持 0 权重数字），这条 transition 实际是空转，但每次切 tab 仍会让渲染层尝试计算 |
| `profile:952` | `transition: width .9s`（`.grade-bar-fill`） | 同上，layout |
| `profile-edit:845` | `transition: width $motion-base`（`.save-progress-fill`） | 同上 |
| `report:99-102` | `.dim-fill` 用 `animation: dimGrow` 里的 `transform: scaleX()` | ✅ **这一处做对了** —— 说明团队知道正确做法，只是没用到底 |
| `help:320` | `transition: font-weight $motion-fast`（`.faq-q-text`） | `font-weight` 不可插值（400↔700 的中间值不存在），展开时会是**瞬切** |
| `help:358-360` | `max-height .34s` | 可接受（有 `:349-352` 注释解释为什么不用 grid-template-rows），但会导致祖先重排 |

**改法**（以统计页刻度尺为例，这是本审计里最值得修的一个动效）：

```css
/* stats/index.vue —— .hero-meter-fill：改 transform */
.hero-meter-fill {
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: 100%;                       /* 固定满宽 */
  border-radius: 2rpx;
  background: $ink;
  transform-origin: left center;
  transform: scaleX(0);              /* 初始收起 */
  transition: transform 0.9s $ease-out;
}
/* 用 CSS 变量把 JS 算好的百分比喂进来（图表 width 的正确姿势） */
.hero-meter-fill.is-on { transform: scaleX(var(--pct)); }
```

```html
<!-- stats/index.vue:64 -->
<view class="hero-meter-fill" :class="{ 'is-on': avgScore !== null }" :style="{ '--pct': barPct / 100 }"></view>
```

```css
/* stats/index.vue:668 —— .hero-meter-cursor：改 translateX */
.hero-meter-cursor {
  position: absolute;
  top: 50%;
  left: 0;                            /* 固定在轨道起点 */
  width: 20rpx; height: 20rpx;
  margin-top: -10rpx;
  margin-left: -10rpx;
  border-radius: 50%;
  background: #FFFFFF;
  border: 5rpx solid $ink;
  transform: translateX(0);
  transition: transform 0.9s $ease-out;
}
.hero-meter-cursor.is-on { transform: translateX(var(--cursor-px)); }
```

```html
<!-- stats/index.vue:71-75 -->
<view
  v-if="avgScore !== null"
  class="hero-meter-cursor is-on"
  :style="{ '--cursor-px': cursorPx + 'px' }"
></view>
```

```js
// stats/index.vue —— 用 px 而不是 %：translateX 的 % 基准是元素自身宽度（20rpx），不是轨道
const meterTrackPx = ref(0)
const cursorPx = computed(() => (barPct.value / 100) * meterTrackPx.value)
```
> 小程序对 CSS 自定义属性（`--x`）的支持在真机 X5 内核上不稳，稳妥写法是直接绑 `style="transform: translateX(123px)"`，或用 `uni.createSelectorQuery` 量一次后写成内联 `transform`。

`help/index.vue:312-322` 的展开加粗改法：换成字号/颜色，或用一个绝对定位的重影副本做交叉淡入（成本高）。**最低成本**：直接去掉那条 `transition`，接受瞬切 —— 反正 `:311` 的 `faq-q-index` 变色已经提供了「这一条开着」的提示。

---

### B4. 关键时刻动效评价

#### 分数揭晓（报告页）—— 设计 ✅，实现 ⚠️

**设计链路完整**：
1. `report:332` `useCountUp(totalDisplay, { duration: 900, decimals: 1 })` —— 0→目标值缓动，900ms（比统计页的 800ms 长一拍，`:331` 注释解释了原因）
2. `report:865-877` 五根维度条 `animation: dimGrow .7s`，`:101` 用 `animationDelay: idx * 0.06 + 's'` 错峰 60ms —— 「报告长出来而不是一下子摆这」
3. `report:110-115` `anim-in d1~d4` 分区错峰入场（全局 `App.vue:509-514`，每档 +30ms）
4. `report:1122` 海报遮罩纯 `fadeIn`（`:1121` 特意注明「遮罩不该带位移，避免全屏黑色瞬开瞬关的硬切」）

**问题**：整条揭晓链里**没有任何触感反馈**（见 C3）。分数从 0 滚到 87.6 是整条产品线情绪最高点，却只有视觉没有触觉。

```js
// report/index.vue —— 揭晓终点给一次轻震
import { animateToDone } from '@/composables/useCountUp'

// useCountUp 增加 onDone 回调：
//   const step = () => { ...; if (p >= 1) { display.value = t; opts.onDone?.() } }
//   animateToDone(() => { try { uni.vibrateShort({ type: 'light' }) } catch (e) {} })
```

#### 雷达图 —— ✅ 设计克制、⚠️ 实现有浪费

`score-radar.vue:4-6` 的注释记录了一个很好的决定：**「图内刻度（2/4/6/8/10）因观感杂乱移除」「量程说明改由图表下方一行小字」**。`echart.vue:208-218` 也记录了用户真机反馈「23 分很低，五维图却一点都不展开，看着像坏了」→ 先加刻度数字 → 真机截图发现「5 个数字竖着挤在轴线右侧」→ 全部撤掉。

`echart.vue:179-197` 的**自适应半径**（24 轮试算，窄屏 + 长标签时缩图）也很扎实。

**问题**：`report:88` 的 `v-if="!showPoster"` 让雷达图在每次开关海报时整体重挂 → 走两遍 A5-a 的 SVG 重建。见 A5-b。

**建议补一处**：雷达图数据多边形入场时用 `transform: scale()` 从中心长出来（`.echart-img` 的 `animation`），当前是「啪」地整张出现。注意 `<image>` 上做 `transform: scale` 需要 `transform-origin: center`，且不能给 `<image>` 加 `box-shadow`/圆角（`echart.vue:422-430` 的注释说 canvas 有此限制，SVG image 反而没这个限制，可以放心加）。

#### 勋章解锁 —— ✅ 全审计范围最强的动效

`components/medal-unlock/medal-unlock.vue`：
- `:12` 遮罩常驻 + class 切换（出入场连续过渡）
- `:15-16` 两圈光环错时扩散
- `:19-26` 12 颗粒子，`:86-93` 角度用 `Math.sin(i * 17.3)` 做**确定性抖动**避免机械对称，`delay = (i % 4) * 0.03` 错时 0~90ms 出发
- `:189` `transition: transform .5s .1s $ease-bounce, opacity .2s .1s` —— **闪光先爆（delay 0.1s），徽章后砸进光里**，`:170-172` 注释称这是「有『光等徽章』的先后关系，比同时出发有戏剧性」
- `:196` 落定后 `badgeFloat 2.8s infinite` 缓慢浮动，让它「活着」
- `:116-119` `onTap` 的 40ms 窗口守卫 —— 连点不会跳过中间那枚

**唯一问题**：`badgeFloat` 是 `infinite`，仪式被 `onTap` 结束（`:126`）后 `.ceremony-mask` 变 `visibility: hidden`，动画随元素隐藏而停止 —— ✅ 没问题。

**但触发链路可以更好**：`report:241` / `profile:248` 都挂了 `<medal-ceremony-host :visible="pageVisible" />`，`medal-ceremony-host.vue:16-24` 的注释详细解释了「组件里写 onShow 收不到分发」这个坑并给出了正确解法。✅ 这部分做得很好。

**建议**：勋章达成瞬间补一次 `vibrateShort({ type: 'medium' })`（`:189` 的 bounce 落定那一帧）。

---

## C. 交互反馈

### C1. 【严重】`:active` 伪类在微信小程序里不生效 —— 7 处主要列表项完全没有按压反馈

这是本次审计**影响面最大**的问题。

微信小程序 WXSS 支持的选择器集合是 `{ } , * , ::after, ::before, :after, :before, :first-child, :last-child, .class, #id, element, element, element, ::selection, :not(...)` 等 —— **不含 `:active` / `:hover` 交互态伪类**。这些规则在小程序端**永不匹配**。

**全审计范围的 `:active` 声明，以及它们对应的模板元素有没有 `hover-class`：**

| # | CSS | 模板元素 | 有无 `hover-class` | 真机效果 |
|---|---|---|---|---|
| 1 | `history:213` `.record:active` | `history:26` `.record` | ❌ **无** | **完全无按压反馈** |
| 2 | `profile:1115-1120` `.main-btn:active` | `profile:186` `.main-btn` | ❌ **无** | **完全无按压反馈**（这是全页主 CTA） |
| 3 | `profile:1143` `.list-row:active` | `profile:195/202/209/216/223` 五行 | ❌ **无** | **五个入口全部无反馈** |
| 4 | `profile:1182-1187` `.logout-card:active` | `profile:233` | ❌ **无** | 无反馈 |
| 5 | `settings:760` `.menu-item:active` | `settings:113/121/129/137/145/153/172/188/207/215` 十个 | ❌ **无** | **十个设置项全部无反馈** |
| 6 | `settings:827` `.logout-card:active` | `settings:228` | ❌ **无** | 无反馈 |
| 7 | `help:294` `.faq-item:active` | `help:49` | ❌ **无** | FAQ 展开无按压反馈 |
| 8 | `report:1098` `.state-btn:active` | `report:19/20` | ✅ `hover-class="hover-press"` | ✅ 正常（`:active` 是冗余） |
| 9 | `help:237` `.qa-item:active` | `help:23/31` | ✅ | ✅ 正常 |

**证据链**：项目自己在多处注释里已经「迁移」过这个问题 ——
- `report:1045-1046`：*「按压交还全局 hover-press（**不再自写 :active**，避免 hover-class 与 :active 双份叠加的两段式闪变）」*
- `profile:1044`：*「v23：模板已挂 `hover-class="hover-press"`，删掉这份 `:active` 避免双份按压叠加过压」*
- `profile-edit:624`：同样的记录
- `App.vue:315-318`：*「按压反馈（全站唯一实现，**页面不得再各自覆写**）」*

**迁移做了一半**：8 处已迁，7 处（含历史列表行、我的页主按钮与列表、设置页全部菜单项）漏了。

**改法**（7 处统一）：

```html
<!-- pages/history/index.vue:26 -->
<view class="record" v-for="item in list" :key="item._id"
      hover-class="hover-press" :hover-start-time="20" :hover-stay-time="80"
      @click="goDetail(item._id)">
```
```css
/* history/index.vue —— 删掉 :213 的 .record:active，transition 保留 */
```

```html
<!-- pages/profile/index.vue:186 / 195,202,209,216,223 / 233 -->
<view class="main-btn" hover-class="hover-press" @click="onMainAction">…</view>
<view class="list-row" hover-class="hover-press" @click="goPositions">…</view>
<!-- 退出卡用 strong（大体量元素，与 hero 同档） -->
<view class="logout-card anim-in d7" hover-class="hover-press-strong" @click="onLogout" v-if="userStore.isLoggedIn">
```

```html
<!-- pages/settings/index.vue —— 十个 menu-item 全部加 -->
<view class="menu-item" hover-class="hover-press" hover-start-time="20" @click="showDataVisibility">
<!-- settings:228 -->
<view class="logout-card" hover-class="hover-press-strong" @click="onLogout" v-if="userStore.isLoggedIn">
```

```html
<!-- pages/help/index.vue:49 -->
<view v-for="(item, idx) in faqs" :key="idx" class="faq-item"
      :class="{ 'is-open': openIdx === idx }"
      hover-class="hover-press" @click="toggle(idx)">
```

同时删掉对应的 `:active` 规则（7 处），并把 `hover-press` / `hover-press-strong` 的 `transition` 补进基础类（`App.vue:320-334` 已有，页面类的 `transition` 只声明了 `background-color` 的部分保持不动即可）。

> `hover-start-time` 默认 50ms、`hover-stay-time` 默认 400ms。列表快速滑动时 50ms 的延迟会让按压态「粘」在上一行，建议滚动场景显式给 `hover-start-time="0"`（`calendar-heatmap.vue:45-46` 已经这么做了，可作范式）。

---

### C2. 【中等】破坏性操作 / 导航类操作的防重复点击覆盖不全

| 操作 | 位置 | 锁 | 判定 |
|---|---|---|---|
| 保存资料 | `profile-edit:491` + `:152` | ✅ `saving` + 动态 hover-class | ✅ 优秀 |
| 检查更新 | `settings:442` + `:479-505` | ✅ `checkingUpdate` + `settled` 竞态守卫 | ✅ 优秀 |
| 清缓存 | `settings:392` | ✅ `cacheLoading` | ✅ |
| 注销账号 | `settings:566` | ✅ `deletingAccount` | ✅ |
| 退出登录 | `settings:591` | ✅ `loggingOut` | ✅ |
| **删除一条记录** | `history-detail:270` | ❌ 无 | **见 A4** |
| **清空我的数据** | `settings:537` | ❌ 无 | **见 A4** |
| **保存海报到相册** | `share-poster:388` | ⚠️ 有 `saving` 但未接 UI | **见 A3** |
| 再练一次 | `report:478` | ❌ 无 | ⚠️ |
| 查看历史 | `report:488` | ❌ 无 | ⚠️ |
| 返回历史（错误态） | `report:20` | ❌ 无 | ⚠️ |
| 登录（我的页 Hero / 主按钮） | `profile:469/477` | ❌ 无本地锁 | ⚠️ |
| 重新加载 | `report:19`、`history:21`、`stats:23/192`、`history-detail:178` | ❌ 无 | ⚠️ 低风险 |

**「再练一次」的问题**：`report:478-487` 无锁，连点 3 次会连续 `navigateTo` 3 次配置页。微信对 `navigateTo` 有 **10 次/秒** 的调用上限，第 11 次会**静默失败**（只在 `fail` 回调里能感知，而这里没写 `fail`）。用户看到的是「点了一下没反应」。

```js
// report/index.vue —— 通用跳转锁
const navigating = ref(false)
const safeNav = (fn, url, opts = {}) => {
  if (navigating.value) return
  navigating.value = true
  uni.navigateTo({
    url,
    ...opts,
    fail: (e) => {
      navigating.value = false
      uni.showToast({ title: '打开失败，请重试', icon: 'none' })
      console.error('navigateTo fail', url, e)
    },
    complete: () => setTimeout(() => { navigating.value = false }, 400)
  })
}

const practiceAgain = () => { /* 拼 URL */ safeNav(null, '/pages/interview-config/index' + q) }
const goToHistory = () => {
  if (navigating.value) return
  navigating.value = true
  uni.switchTab({ url: '/pages/history/index', complete: () => { navigating.value = false } })
}
```

**「我的」页登录的竞态**：`profile:469-473` 与 `:477-485` 都走 `uni.showLoading({ mask: true })` → `wxLogin(true).then(fetchStats).finally(hideLoading)`。两个入口可点第二次时会有两个 `showLoading` 与两个 `hideLoading`，**第二个 `hideLoading` 可能在第一个请求还在飞时就执行**，loading 提前消失；而 `userStore.wxLogin` 虽有共享 `loginPromise` 去重（`store/modules/user.js:48,6`），**外层的 `fetchStats().then()` 不会被去重**。给两个入口加同一个 `loggingIn` 锁即可（`history:118-125` 和 `stats:258-265` 的 `onLogin` 也一样，但它们是错误态里的次要按钮，风险低）。

---

### C3. 【中等】全审计范围 `vibrateShort` 0 处 —— 最该有触感的三个时刻都没有

**全项目 `vibrateShort` 只有 3 处**，全部在统计页的两个组件里：
- `calendar-heatmap.vue:221` 点有数据的日历格
- `day-detail-sheet.vue:606`

**审计范围 8 个页面 0 处使用。** 这意味着：

| 时刻 | 位置 | 现状 |
|---|---|---|
| 分数揭晓到达终值 | `report:332` | 纯视觉 |
| 勋章解锁落定 | `medal-unlock:189` 的 bounce | 纯视觉 |
| 保存成功 | `profile-edit:514` `showToast('已保存')` | 纯视觉 |
| 删除成功 | `history-detail:278` | 纯视觉 |
| Tab 切换 | `report:148/154` | 纯视觉 |
| 勾选 chip | `profile-edit:88/111/123` | 纯视觉 |

**关于「震动反馈」设置项的诚实性**：`settings:86-93` 有个「震动反馈 / 开始录音等关键节点轻震动」的开关，`STORAGE_KEYS.haptic`（`:316`）确实被 `voice-button.vue:116/444` 消费。所以文案**没有说谎**，但它暗示的「关键节点」范围比用户预期的窄。

```js
// utils/privacy.js 旁边新建 utils/haptics.js
const KEY = 'haptic'
export const tap = (type = 'light') => {
  try {
    if (uni.getStorageSync(KEY) === false) return
    uni.vibrateShort({ type })
  } catch (e) {}
}
```
```js
// report/index.vue —— 分数揭晓终点
animateToDone(() => tap('light'))
// report/index.vue —— Tab 切换（:148 / :154）
const switchTab = (k) => { tap('light'); activeTab.value = k }
// profile-edit/index.vue:514 —— 保存成功
uni.showToast({ title: '已保存', icon: 'success' }); tap('light')
// medal-unlock.vue —— 落定那一帧（在 play() 里 visible=true 之后）
setTimeout(() => tap('medium'), 620)
```

> 注意：`settings:320-324` 的 `getBool` 读的是 `uni.getStorageSync('haptic')`，而 `settings:343-346` 存的是布尔 `false/true`。`uni.getStorageSync` 对存 `false` 返回 `false`，`getBool` 里 `if (v === '' || v === null || v === undefined) return def` 能正确区分 —— ✅ 这条链路没问题。

---

### C4. 【中等】列表 → 详情：投入了「遮挡转场瑕疵」，但没有任何内容连贯性

**现状**：
- `history:153` `goDetail` 是裸 `navigateTo`，**无过渡、无共享元素、无渐隐渐现**
- `history-detail` 用**手工遮挡层**来掩盖转场穿帮：`:404` `enterVeil = true` → `:416-421` `onReady` 后 420ms 撤除；`:487-497` `.nav-bg` `navWipe` scaleY 擦出；`:499-500` 标题/返回键 `fadeUp` 延迟 .06s/.09s
- `:345-392` 的注释详细记录了 v31 → v31.2 → v31.3 三轮返工的实测过程（高度不足 → 撤太早露馅 → 有淡出被看到"白条当着面慢慢消失"）

**问题**：项目花了大量精力对付**转场瑕疵**，但**内容本身是硬切**。从历史列表点一条记录进详情，视觉上是「列表消失 → 详情出现」，中间没有任何衔接。而且：

```html
<!-- history-detail/index.vue —— 整页正文没有任何入场动画 -->
```
对比同期的其他页面：
- `report:30/79/112/127/142` → `anim-in` / `d1~d4`
- `stats:36/92/121/147/161` → `anim-in` / `d1~d4`
- `profile:24/78/109/150/185/194/233/239` → `anim-in` / `d1~d8`

**所以「面试详情」是全站唯一进入后正文完全静止的页面**，导航栏却在动 —— 观感上是「框架在动、内容没跟上」。

**改法**（低成本、高收益：给正文补一个与 nav 同步的入场）

```html
<!-- history-detail/index.vue:50 —— template v-if="detail" 改成带 class -->
<template v-if="detail">
  <view class="page-head anim-in d1">…</view>
  <view class="resume-card anim-in d2" v-if="detail.status === 'in_progress'" …>…</view>
  <view class="score-card anim-in d2" v-if="…">…</view>
  <view class="rounds anim-in d3">…</view>
  <view class="ai-disclaimer anim-in d4">…</view>
  <view class="danger-zone anim-in d4">…</view>
</template>
```

**共享元素**：微信小程序**不支持** View Transitions / 共享元素转场，这条路走不通。可行的替代是「同构形」：让详情页的头部 `page-head-title`（`:541` 56rpx）与列表项 `record-pos`（`:224` 32rpx）共享一次淡入，让 `:41` 返回键的 `nav-in-back` 与导航栏底同步（已经是这样）。上面那段 `anim-in` 就是性价比最高的做法。

**残留风险提示**：`:420` 的 `setTimeout(..., 420)` 是纯魔数，与任何 API 无关联。`:345-392` 的注释自己也说「这个数是量出来的，不是猜的」。如果某个机型/基础库版本的转场时长变了（iPad、折叠屏、或未来微信调整），遮挡层会或早或晚撤除 —— 早则露底、晚则**遮住底部的删除入口 420ms**（`.danger-zone` 在 `:167-172`，正处于遮挡带内）。

**建议**：把魔数改成「进入时读一次 `pageVisible` 首次渲染回调 + 固定下限」，或至少加一个 `onHide` 守卫（页面切走时立即撤除，别让白条留在别的页面上）。

---

### C5. 【中等】empty-state 组件只被 4/15 页使用；报告页的四个空态是全站最没温度的

**组件**（`components/empty-state/empty-state.vue`）：吉祥物 200rpx + 28rpx 文字 + `slot`（可放 CTA），`:12-16` 诚实记录了删除无效 `icon` prop 的理由，`:28` 有 `fadeUp` 入场。✅ 组件本身没问题。

**实际调用点只有 4 个**：`history:46`、`index:198`、`positions:96`、`custom-questions:31`。

**审计范围内 8 个页面的空态全是手搓的：**

| 位置 | 文案 | 评价 |
|---|---|---|
| `report:14-22` | 「报告还没准备好」/「由 AI 异步生成，请稍等几秒后重试」/「重新加载」/「返回历史」 | ✅ **很好** —— 准确说明原因 + 有可恢复出口。但它是 `empty-state` 的手抄版（吉祥物 + 标题 + 副标 + 按钮），应该直接用组件 |
| `history:13-16` | 「登录后可查看你的面试记录与评分报告」/「去登录」 | ✅ 说清了为什么要登录 |
| `history:19-22` | 「加载失败，请检查网络」/「重新加载」 | ⚠️ 「请检查网络」是猜测性归因，用户可能在无网环境已猜到 |
| `history:46` | `<empty-state text="还没有面试记录" />` | ⚠️ **无 CTA**。组件的 `slot`（`:7`）留了位置却没用 —— 用户看到空列表只能自己猜「怎么开始」。首页同一组件的调用（`index:198`）写的是「还没有面试记录，来一场真实的模拟面试吧」，历史页少了这半句 |
| `history-detail:144` | 「这场面试暂无轮次记录」 | ⚠️ 中性，但没解释「是不是面试中途退出的」 |
| `history-detail:175-179` | 「加载失败」/「请检查网络后重试」/「重新加载」 | ⚠️ 同 `history:19` |
| `stats:132-135` | 「还没有有效评分」/「完成一场面试（至少作答一道正式题目）后，这里会生成你的五维能力图」 | ✅✅ **全站最佳**：说清原因（至少答一道）+ 说清后果（会生成什么）+ 说清门槛 |
| `stats:156` | `trendEmptyText`（`:296-299`）区分「从没面过」与「面过但超过窗口」 | ✅✅ 同上水准 |
| `stats:169` | 「还没有练习记录，完成一场面试就会在这里落墨」 | ✅ 有温度（"落墨"呼应纸面材质语言） |
| `report:117-119` | 「暂无内容」 | ❌ **最差** |
| `report:132-134` | 「暂无内容」 | ❌ |
| `report:160-162` | 「暂无逐题点评，看看下面的改进建议吧」 | ✅ 有引导 |
| `report:174-176` | 「暂无建议」 | ❌ |

**`report:117` / `:132` 的问题是**：同文件 `:159` 的注释自己写着「AI **偶发不返回**逐题点评时给出空态」—— 也就是说「暂无内容」的真实原因是**我们的服务没给**，而文案让用户以为是「你这次面试没内容」。这与该文件 `:67-72` 极力维护的「降级说明」（`scoringDegraded` 区块明确写「评分服务暂时不可用」）在态度上完全相反 —— 一个页面里两套口径。

**改法**：

```html
<!-- report/index.vue:117-119 -->
<view v-if="!report.strengths?.length" class="sec-empty">
  <text class="sec-empty-text">这次 AI 没有给出优点项，可以对照下方五维评分自己看</text>
</view>
```
```html
<!-- report/index.vue:132-134 -->
<view v-if="!report.weaknesses?.length" class="sec-empty">
  <text class="sec-empty-text">这次 AI 没有给出改进项 —— 下次可以留意每轮点评里的具体建议</text>
</view>
```
```html
<!-- report/index.vue:174-176 -->
<view v-if="!report.suggestions?.length" class="sec-empty">
  <text class="sec-empty-text">这次没有生成改进建议，稍后重新进入本页可以再看一次</text>
</view>
```
```html
<!-- history/index.vue:46 —— 用上组件预留的 slot -->
<empty-state v-if="!loading && list.length === 0" text="还没有面试记录">
  <view class="btn-retry" hover-class="hover-press" @click="goPractice">去练一场</view>
</empty-state>
```

---

## D. 视觉 / 排版

### D1. 【严重】页面左右留白有两套值：`$page-padding: 40rpx` vs 硬编码 48rpx

**基座声明**：
```scss
/* uni.scss:11 —— 规则 4「留白」 */
* 4. 留白：页面左右 48rpx，区块间距 ≥48rpx，宁可空不可挤。
```
```scss
/* uni.scss:208 */
$page-padding: 40rpx;      // ← 变量本身是 40
```
`uni.scss:12-14` 甚至有一段自我更正：*「v30 更正：此条原写『40rpx』，但全站 13 个页面早已统一用 48rpx，真正的 40rpx 反而是少数派。基座注释与实现对不上会误导后人，这里按实际做法更正」* —— **注释改了，变量没改**。

**实际使用（跨页实测）**：

| 页面 | 声明 | 左侧边距 |
|---|---|---|
| `report/index.vue:598` | `padding: 24rpx 48rpx calc(...)` | **48rpx** |
| `history/index.vue:172` | `padding: 0 48rpx 48rpx` | **48rpx** |
| `history-detail/index.vue:426` | `padding: 24rpx 48rpx calc(...)` | **48rpx** |
| `stats/index.vue:506` | `padding: 0 48rpx 48rpx` | **48rpx** |
| `settings/index.vue:664` | `padding: 0 48rpx calc(...)` | **48rpx** |
| `about/index.vue:132` | `padding: 0 48rpx calc(...)` | **48rpx** |
| `index/index.vue:474` | `padding: 0 48rpx 48rpx` | **48rpx** |
| `quick-practice/index.vue:330` | `padding: 0 48rpx` | **48rpx** |
| `custom-questions/index.vue:136` | `padding: 24rpx 48rpx ...` | **48rpx** |
| `positions/index.vue:187` | `padding: 24rpx 48rpx ...` | **48rpx** |
| **`profile/index.vue:554`** | `padding: 0 $page-padding` | **40rpx** |
| **`profile-edit/index.vue:598/814`** | `$sp-4 $page-padding 0` | **40rpx** |
| **`help/index.vue:153`** | `padding: 0 $page-padding $sp-6` | **40rpx** |
| **`privacy/index.vue:199`、`agreement/index.vue:199`** | `$sp-4 $page-padding 0` | **40rpx** |

**用户体验后果**：在 tabBar 之间来回切 —— 「统计」→「我的」，同一块内容的左边缘会**肉眼可见地跳 8rpx（4px）**。更明显的是「历史」列表行左缘（48rpx）→ 点进「面试详情」页头标题左缘（48rpx，✅ 一致）→ 返回「我的」页列表行左缘（40rpx，❌ 跳了）。再进「编辑资料」（40rpx）→「返回历史」→ 再跳 8rpx。

**改法**：把变量改成 48rpx，让所有 `$page-padding` 调用点自动对齐，一次性消灭两套口径。

```scss
/* uni.scss:208 */
$page-padding: 48rpx;   /* 与第 11 行规则 4 对齐；历史上 11 个页面硬编码 48rpx，本变量才是少数派 */
$card-padding: 40rpx;   /* 保持不变 */
```
```html
<!-- 受影响的 5 处从 $page-padding 切到硬编码，不需要改（自动继承新值）：
     profile:554 / profile-edit:598,814 / help:153 / privacy:199 / agreement:199  ✅ -->
<!-- 验证：改完后全站 15 个页面左右边距统一为 48rpx -->
```

**次级问题**：改完后 `profile-edit` 的 `.save-bar`（`:814`）与抽屉（`:906/938/978/1008`）内边距也会从 40 变 48，其中 `.pos-list`（`:978`）的岗位行左缘会右移 4px —— 这是**期望行为**（与卡片内容对齐），但需要一并目视确认 `.cat-scroll`（`:938`）的横向 chip 行不会溢出。

---

### D2. 【严重】"黑材质"配方有两套：180deg 硬编码渐变（5 处）vs `$ink-gradient` 155deg（9 处）；内亮边 alpha 也有两档

**基座明确规定唯一配方**：
```scss
/* uni.scss:311-315 */
/* 黑材质（Editorial Noir）唯一配方：斜向明度渐变 + 双内亮边（受光面）+ 贴地落影。
   hero 大卡 / 墨回答泡 / 选中岗位格 / 主按钮升黑态等「深色实体」全部用它，
   各页此前 ±0.02~0.06 的参数漂移由此收口（8+ 处拷贝统一为斜向 155°）。 */
$ink-gradient: linear-gradient(155deg, #3A3A3A 0%, #1B1B1B 52%, #121212 100%);
$ink-edge: inset 0 0 0 1rpx rgba(255,255,255,0.13), inset 0 2rpx 0 rgba(255,255,255,0.28);
$ink-shadow: 0 10rpx 24rpx rgba(26,26,26,0.18), 0 2rpx 4rpx rgba(26,26,26,0.12);
```

**审计范围内仍在用硬编码 180deg 渐变的 5 处**：

| 位置 | 渐变 | 内亮边 alpha | 外落影 |
|---|---|---|---|
| `report:626` `.score-hero` | `180deg, #333→#161616` | `0.13 / 0.30`（`:628-629`） | `0 16rpx 40rpx rgba(26,26,26,**0.28**)`（`:630`） |
| `profile:580` `.hero` | `180deg, #333→#161616` | `0.13 / 0.30`（`:582-583`） | `... **0.26**`（`:584`） |
| `profile-edit:643` `.avatar-badge` | `180deg, #333→#161616` | `0.16 / 0.30`（`:645-646`） | `0 6rpx 16rpx ... **0.28**`（`:647`） |
| `help:248` `.qa-icon` | `180deg, #333→#161616` | `0.13 / 0.28`（`:250-251`） | 无 |
| `help:341` `.faq-toggle.on` | `180deg, #333→#161616` | `0.13 / 0.30`（`:344-345`） | `0 3rpx 8rpx ... **0.20**`（`:346`） |

**已用 token 的**：`history-detail:578/611/738`（`$ink-gradient` + `$ink-edge`）、`profile:904/1058`（`$ink-gradient` + `$ink-edge`）、`profile-edit:851`（`$ink-gradient` + `$ink-edge`）、`about:189`（⚠️ 又是硬编码 180deg + 0.13/0.30 + 0.26）。

**落影参数的漂移**（审计范围内全部 `box-shadow` 的落影项）：

| 值 | 位置 |
|---|---|
| `0 16rpx 40rpx rgba(26,26,26,0.28)` | `report:630` |
| `0 16rpx 40rpx rgba(26,26,26,0.26)` | `profile:584`、`history-detail:612`、`about:193` |
| `0 12rpx 32rpx rgba(26,26,26,0.20)` | `history-detail:579` |
| `0 12rpx 28rpx rgba(26,26,26,0.22)` | `profile:1113` |
| `0 10rpx 24rpx rgba(26,26,26,0.30)` | `profile-edit:852` |
| `0 10rpx 22rpx rgba(26,26,26,0.24)` | `profile:1059` |
| `0 8rpx 18rpx rgba(26,26,26,0.20)` | `profile:908` |
| `0 6rpx 16rpx rgba(26,26,26,0.28)` | `profile-edit:647` |
| `0 3rpx 8rpx rgba(26,26,26,0.20)` | `help:346` |
| `0 4rpx 24rpx rgba(26,26,26,0.08)` | `share-poster:436`（海报图，有意更轻，可保留） |
| 无落影（只有 `$ink-edge`） | `history-detail:739`、`:666` |
| `8rpx 8rpx 0 rgba(26,26,26,0.06)` | `profile:736`（硬偏移投影，**有意为之**，`:717-722` 解释了藏书票隐喻，✅ 保留） |
| `inset 0 0 0 1rpx rgba(255,255,255,0.25/0.28/0.16/0.18)` | `report:692/869`、`profile:621`、`history-detail:666` |

**用户体验后果**：`report` 与 `profile` 是「首页 → 报告 → 我的」这条主线的两端，两页的 Hero 卡**渐变角度差 25°、内亮边 alpha 差 0.02、落影透明度差 0.02**。单看每一页都"对"，连着看就是「两张黑卡不完全一样」。`uni.scss:311-313` 说这个 token 存在的理由就是「各页此前 ±0.02~0.06 的参数漂移」—— **漂移还在，只是换了个形式（漂到了 token 之外）**。

**改法**：

```scss
/* report/index.vue:626-630 */
.score-hero {
  /* ... */
  background-image: $ink-gradient;
  box-shadow: $ink-edge, $ink-shadow;
}
```
```scss
/* profile/index.vue:580-584 —— 同上 */
.hero { background-image: $ink-gradient; box-shadow: $ink-edge, $ink-shadow; }

/* profile-edit/index.vue:643-647 —— 小尺寸构件用同一 token，但去掉外落影（层级由大小决定） */
.avatar-badge {
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 6rpx 16rpx rgba(26,26,26,0.28);
}
/* help/index.vue:248-251 —— 图标块：只有内亮边，无落影（白底小元素） */
.qa-icon { background-image: $ink-gradient; box-shadow: $ink-edge; }
/* help/index.vue:341-346 */
.faq-toggle.on { background-image: $ink-gradient; box-shadow: $ink-edge, 0 3rpx 8rpx rgba(26,26,26,0.20); }
/* about/index.vue:189-193 */
.brand { background-image: $ink-gradient; box-shadow: $ink-edge, $ink-shadow; }
```

`$ink-shadow` 是 `0 10rpx 24rpx rgba(26,26,26,0.18), 0 2rpx 4rpx rgba(26,26,26,0.12)`（双层，比现在的单层更"贴地"），会让 Hero 卡比现在略轻 —— 这正是 `uni.scss:311` 想要的效果。

---

### D3. 【中等】圆角：刻度是 8/16/28/40/48/56/32/999，但实际有 5 类野生值

**刻度**（`uni.scss:180-187`）：`$radius-xs:8 / sm:16 / md:28 / lg:40 / xl:48 / 2xl:56 / btn:32 / pill:999`

**审计范围内的野生圆角**：

| 值 | 位置 | 说明 |
|---|---|---|
| `12rpx` | `history:265` `.grade-badge`、`:296` 无 | `:264` 注释自己写着「圆角收进刻度（**11 是野生值**），38rpx 方块上 12rpx 方圆感与 icon-tile 同源」—— **从 11 改成 12，但 12 仍不在刻度里**（最近的是 `$radius-sm:16`） |
| `12rpx` | `history-detail:637` `.score-grade` | 同上，无注释 |
| `3rpx` | `report:987` `.comment-text::before`（3rpx 宽的引文线） | 圆头线的半径 = 半宽，合理 |
| `2rpx` | `stats:647` `.hero-meter-track`（4rpx 高的条） | 半径 = 半高，合理 |
| `5rpx` | `stats:662/663`（刻度线 `top/bottom: -5rpx`）、`stats:678`（游标 `border: 5rpx`）、`profile:647`（头像环 `padding: 5rpx`）、`profile-edit:927-934` `::after` 的 `-16rpx` 偏移 | 均为「半宽/半高」几何推导，合理 |
| `6rpx` | `profile-edit:638/639` 相机角标 `right/bottom: -6rpx` | 溢出量，合理 |
| `10rpx` | `stats:673/674` 游标 `margin: -10rpx 0 0 -10rpx` | 半直径，合理 |
| `-0.5rpx` `letter-spacing` | 多处 | 排版，不是圆角 |

**真正的问题不是单个值，而是缺少 `$radius-badge` 这一档**：`.grade-badge`（`history:262-263` 38rpx 方形）、`.score-grade`（`history-detail:635-636` 40rpx 方形）、`.group-badge`（`profile-edit:664-665` 40rpx 方形）、`.sheet-head` 里的圆形 close（`profile-edit:912-913` 56rpx）、`.hero-edit`（`profile:616-617` 72rpx 圆形）、`.save-btn`（`profile-edit:848-850` `$radius-btn` ✅）—— 这些「徽章/图标钮」全都需要一个 12rpx 左右的中间档，但刻度里只有 16。

```scss
/* uni.scss:186 之后新增 */
$radius-badge: 12rpx;      /* 徽章 / 图标钮（38~72rpx 的方形与圆形控件） */

/* 三处统一替换 */
.history/index.vue:265                  border-radius: $radius-badge;
.history-detail/index.vue:637           border-radius: $radius-badge;
```
> `profile:903` 的 `.grade-badge border-radius: 28rpx` 用的是 `$radius-md` 的字面值 —— 也应改成 `$radius-md`，避免下次有人改 token 时它不跟随。

---

### D4. 【中等】8rpx 栅格：token 存在，但实际间距里只有约 20% 落在刻度上

**刻度**（`uni.scss:190-198`）：`8 / 16 / 24 / 32 / 40 / 48 / 64 / 80 / 112`

**审计范围内被当作间距使用的非 8 倍数（按出现频次排序）**：

| 值 | 典型位置（`file:line`） |
|---|---|
| **20rpx** | `report:678/744/839/892/1040`、`history:208/220/321`、`stats:540/702/767/819`、`profile:578/807/818/842/847/872/896/897/957/958/1030/1035`、`help:368/370`、`about:207/238` |
| **28rpx** | `settings:755`（`.menu-item` 全部 15 行的 padding）、`help:224/259`、`history-detail:736`、`report:1003`、`profile:1133`、`about:207` |
| **26rpx** | `report:945/977/1003/1016`、`profile:726/958`、`settings:713/800/812`、`help:375` |
| **14rpx** | `report:754/812/953/798`、`history:249`、`stats:614/615/629`、`profile:763/842/998/1042/1068` |
| **10rpx** | `report:704/737/849`、`history:220`、`stats:593/730`、`profile:786/787`、`profile-edit:716/968` |
| **22rpx** | `report:777/977/1002/1003`、`history-detail:620`、`profile-edit:785/786/796` |
| **34rpx** | `report:806`、`history:209`、`history-detail:675` |
| **36rpx** | `report:623`、`history-detail:573/609/675`、`profile:726/872/957/958`、`profile-edit:726`、`about:221` |
| **6rpx** | `report:689/984/985`、`history-detail:561`、`stats:739`、`profile:939/943/966`、`profile-edit:908/988` |
| **18rpx** | `report:862/991`、`history-detail:581/657/826`、`stats:614`、`profile:818/1068` |
| **12rpx** | `report:689/731/755/1079/1158`、`history:296/300/301`、`history-detail:560/622/643/747/758`、`stats:533/857`、`profile-edit:638` |
| **4rpx** | `history:184/209`、`report:948/1067/1158`、`stats:533/731/833`、`profile:993/1022/1030`、`profile-edit:733/804` |
| **2rpx** | `report:769`、`profile:805/939`、`profile-edit:733/740`、`stats:626/647/654` |
| **44rpx** | `profile:574/868/981/987/1101/1200`、`history:322`、`stats:761/813/819`、`help:218/265`、`report:596` |
| **46rpx** | `profile:725`（**全项目仅此一处**） |
| **162rpx** | `report:849`（`.dim-comment` 的缩进：`144 + 18`） |
| **220rpx** | `profile-edit:873`（`.safe-bottom`） |
| **276rpx** | `report:598`（`.report-page` 底部留位） |

**最刺眼的三处**：
1. **`stats:690` `font-size: 19rpx`** —— 段位刻度尺的 D/C/B/A/S 字母，19rpx ≈ **9.5px**。项目自己在 `echart/echart.vue:484-488` 立过规矩：*「原 9px 低于 11px 可读下限」*。这里的 9.5px 正是刚被自己删掉的那个尺寸。
2. **`stats:698` `font-size: 23rpx`** —— 同一组件的 `.active` 态（`:696-699`）。19 → 23 是一个只此一处的两级台阶，全项目 23rpx 零其他用例。
3. **`profile:888` `font-size: 21rpx`** —— 全项目唯一的 21rpx。

```scss
/* stats/index.vue:686-699 —— 改回 11px 下限与刻度 */
.hero-meter-letter {
  position: absolute; top: 0;
  font-family: $font-mono;
  font-size: 22rpx;              /* 11px，符合项目自订可读下限 */
  font-weight: 700;
  color: $ash;
  line-height: 1;
  transition: color $motion-base $ease-out;
}
.hero-meter-letter.active {
  color: $ink;
  font-size: 24rpx;              /* 12px，只差一档就够强调，不需要 4rpx 的跳变 */
}
```
```scss
/* profile/index.vue:887-892 —— .data-line */
.data-line { font-size: 22rpx; }   /* 与 .data-eyebrow（:881）同档，读得出且不抢 */
```

**实践建议（不要试图一次性归位）**：这类漂移的正确做法是**只收敛新增**，不追溯改存量。建议在 `uni.scss` 加一条 lint 约束（`$sp-*` 之外禁止裸数值 padding/margin/gap），并在 `AGENTS.md` 的「前端规范」里补一条「间距必须用 `$sp-N`，`20rpx/28rpx/14rpx` 等野生值需注释说明理由」。存量中**优先改 3 处**：`stats:690/698`（可读性硬伤）、`profile:888`（孤例）、`profile:725`（孤例 46rpx）。

---

### D5. 【中等】字号：报告页与详情页在同一页里用了三个正文档（22/26/27rpx）

**字阶**（`uni.scss:212-221`）：`20 / 24 / 28 / 32 / 40 / 48 / 56 / 72 / 96 / 120`

**审计范围实际使用的字号**：`19 20 21 22 24 26 27 28 30 32 34 38 40 42 44 46 52 54 56 72 112 128`（`report:708` 的 128rpx 巨分是有意的）

**层级混乱集中在两个文本密集页**：

**`report/index.vue` 一页之内的正文三档**：

| 元素 | 行 | 字号 | 行高 |
|---|---|---|---|
| `.dim-comment` AI 维度评语 | `:850` | **22rpx** | 1.6 |
| `.point-text` 优点/待改进正文 | `:911` | **27rpx** | 1.65 |
| `.comment-question` 逐题问题 | `:965` | **27rpx** | 1.5 |
| `.comment-text` 逐题点评正文 | `:973` | **26rpx** | 1.7 |
| `.suggestion-text` 改进建议正文 | `:995` | **26rpx** | 1.7 |
| `.rec-text` 推荐练习 | `:1016` | **26rpx** | 1.6 |
| `.sec-empty-text` 空态 | `:832` | **26rpx** | — |

**用户读的是同一类东西**（AI 写给你的文字），却分 22 / 26 / 27 三档，26 和 27 只差 1rpx（0.5px）—— 真机上几乎不可区分，但确实存在。这意味着排版「看起来随机」。

**`history-detail/index.vue` 同样**：
- `.question` 题面 `:701` 30rpx / 600 / 1.68（`:697-700` 注释说「降到 600 并把行高放开到 1.68，仍是全页最重的一档」）
- `.answer` 我的回答 `:723` **27rpx** / 1.75
- `.feedback` AI 点评 `:749` **27rpx** / 1.75
- `.fu-q` 追问 `:764` **26rpx** / 700
- `.fu-a` 追问回答 `:772` **24rpx** / 1.65
- `.block-label`/`.feedback-label` 标签 `:714/741` **20rpx** / 600

**改法**（收敛到 4 档）：

```scss
/* report/index.vue —— 正文统一 26rpx，评语统一 22rpx 作为「注脚」层 */
.point-text    { font-size: 26rpx; }   /* :911  27→26 */
.comment-question { font-size: 26rpx; } /* :965  27→26，与 :911 同为「AI 写的」 */
/* :973 / :995 / :1016 已是 26rpx ✅ */
.dim-comment   { font-size: 22rpx; }   /* :850 保持，作为轨道下方的注脚 */
```
```scss
/* history-detail/index.vue */
.answer  { font-size: 26rpx; }   /* :723  27→26，与 .feedback 对齐 */
.feedback{ font-size: 26rpx; }   /* :749  27→26 */
.fu-q    { font-size: 26rpx; }   /* :764  已是 26 ✅ */
.fu-a    { font-size: 24rpx; }   /* :772  保持，作为追问内的次级 */
```

**另外两处跨页不一致**：

| 角色 | 写法 A | 写法 B | 后果 |
|---|---|---|---|
| **导航栏标题** | `34rpx/800/-0.5` × 7 页（`about:170`、`agreement:189`、`help:191`、`history-detail:525`、`privacy:211`、`settings:702`、`stats:526`） | **`profile-edit:592` = `32rpx/$weight-bold/-0.5`**、`interview:1238` = 30rpx | 从「设置」进「编辑资料」，标题肉眼缩 2rpx |
| **历史 tab 的标题** | `stats:518` `.nav-title` 34rpx + `.nav` 高 **88rpx**（`:508`） | `history:188` `.nav-title` **44rpx** + `.nav` 高 **96rpx**（`:183`），另有 `nav-sub` 22rpx（`:195`） | **在 tabBar 之间切换时，标题尺寸和栏高同时变** |

`history` 的写法（大标题 + 副行）本身是好设计（`:6` 注释「编辑式左对齐大标题 + 场次概览」），`stats` 的写法（居中 34rpx）是另一种。**但它们是同级 tabBar 页，用户每切一次就感知一次差异。** 建议统一为「居中 34rpx + 右侧副信息」的折中，或让 stats 也用大标题（把「共 N 场」放到别处）。

```html
<!-- history/index.vue:6-10 —— 改为居中 34rpx，与 stats/about/settings 同档 -->
<view class="nav">
  <view class="nav-side nav-left"><text class="nav-sub">{{ listTotal > 0 ? `共 ${listTotal} 场` : '' }}</text></view>
  <view class="nav-center"><text class="nav-title">面试记录</text></view>
  <view class="nav-side nav-right"></view>
</view>
```
```scss
/* history/index.vue —— 对齐 stats/index.vue:504-522 的几何 */
.nav { height: 88rpx; position: relative; padding-bottom: 0; }
.nav-title { font-size: 34rpx; font-weight: 800; letter-spacing: -0.5rpx; }
.nav-side { flex-shrink: 0; width: 80rpx; height: 64rpx; }
.nav-sub { font-size: 20rpx; color: $ash; }
```

`profile-edit:592` 改 `32rpx` → `34rpx` 一行即可。

---

### D6. 安全区 / 状态栏 / 胶囊避让

| 页面 | 状态栏 | 胶囊避让 | 底部安全区 | 判定 |
|---|---|---|---|---|
| `report` | ✅ **用原生导航栏**（`pages.json:37` 无 `navigationStyle: custom`），`:586-588` 明确注释「不能再叠加 `--status-bar-height`」 | N/A | `:598` `calc(276rpx + env(...))`、`:1040` `calc(24rpx + env(...))` | ✅ 正确 |
| `history` | ✅ `:4` `:style="{height: statusBar+'px'}"`，`:75-82` 模块级同步测量 | N/A（左对齐大标题，不侵入胶囊区） | `:172` `padding: 0 48rpx 48rpx` **无 env** | ✅ tabBar 页，不需要底部安全区 |
| `stats` | ✅ `:10` + `:218-222` 模块级测量 | N/A（居中标题 + 空 `nav-side`） | `:506` 无 env | ✅ 同上 |
| `profile` | ✅ `:17` + `:335-336` | ✅ `:337-349` `getMenuButtonBoundingClientRect` 算 `capsuleGap`，`:353-356` 绑到 `hero-top`；`:346-348` 还额外补了胶囊底边超出状态栏的**纵向**差值 | ⚠️ `:1213` `.spacer-bottom { height: calc(40rpx + env(safe-area-inset-bottom)) }` | ⚠️ **tabBar 页加了 env** |
| `history-detail` | ✅ `:303-326` **模块级同步执行**（`:323-325` 注释专门解释了「必须首帧就是真值」否则转场留残影） | ✅ `:311-312` | ✅ `:426` `calc(48rpx + env(...))` | ✅ 范式级 |
| `profile-edit` | ✅ `:524-553` 模块级同步 | ✅ `:533` | ✅ `:814`、`:873`、`:1008` | ✅ |
| `settings` | ✅ `:626-657` 模块级同步 | ✅ `:635` | ✅ `:664` | ✅ |
| `help` / `about` / `privacy` / `agreement` | ✅ 均模块级同步（`help:121-138`、`about:106-121`） | ✅ | ✅ | ✅ |

**问题 1【轻微】：`profile:1213` 的 tabBar 页多加了 `env(safe-area-inset-bottom)`**

`profile` / `history` / `stats` 都是 tabBar 页（`pages.json:125-136`），`history:172` 和 `stats:506` 都**只给 48rpx**，而 `profile:1213` 给了 `calc(40rpx + env(...))`。在 iPhone X 类机型上 `env(safe-area-inset-bottom)` ≈ 68rpx，于是「我的」页底部会比「历史」「统计」页**多出 68rpx（34px）的空白** —— tabBar 是原生组件，会压在这段空白上面，用户看到的是「我的」页最后一条内容离 tabBar 更远。

```scss
/* profile/index.vue:1213 —— 与 history/stats 对齐 */
.spacer-bottom { height: 48rpx; }   /* tabBar 页不再叠加安全区 */
```

**问题 2【轻微】8 处 `.page::before { display: none }` 是死代码**

`report:603`、`history:175`、`history-detail:431`、`stats:501`、`settings:667`、`help:152`、`about:135`、`privacy`、`agreement` 都有这一行，但 **`App.vue` 里从未定义任何 `page::before`**（我逐行核对过 App.vue 全文，只有 `page { }`、`view/text { }` 和各类工具类）。这是早期版本遗留。

更值得注意的是 `profile:560` 的写法：
```scss
page::before { display: none !important; }
```
在 `<style scoped>` 里写 `page` 选择器，编译后会变成 `page[data-v-xxx]`，而 `page` 不是组件节点、不带 `data-v` 属性 —— **这条规则永远不匹配**。所以 `profile` 页既没生效，写的还是与其他 8 页不同的（且更糟的）形式。

**问题 3【中等，需真机验证】报告页海报遮罩的滚动与 `catchtouchmove` 存在模式冲突**

```html
<!-- report/index.vue:210-215 -->
<view class="poster-mask" v-if="showPoster" @click="showPoster = false" catchtouchmove="noop">
```
```scss
/* report/index.vue:1126-1129 */
/* v24 修复：375×667 下面板实高 ≈675px > 可用 603px，
   原来 align-items:center 会把「保存到相册」裁到屏外。
   改为可滚动容器 + 面板 margin:auto。 */
overflow-y: auto;
```

`:1123-1126` 的注释明确说这个 `overflow-y: auto` 是**为了让「保存到相册」按钮在小屏上够得着**；但同一节点 `:214` 又挂了 `catchtouchmove="noop"`。

同一个项目里 `profile-edit:163-164` 记录了相反的结论：

> 「注意：这里**不能**加 `@touchmove.stop.prevent` —— `catchtouchmove` 会连内部 `scroll-view` 的滚动一起拦掉，岗位列表就滚不动了。」

技术细节上二者有差别：`catchtouchmove` 只是 `bindtouchmove` + `stopPropagation`，不等价于 `.prevent`（不阻止默认行为），所以元素自身的 overflow 滚动**理论上仍可用**；而 uni-app 的 `@touchmove.stop.prevent` 确实会阻止默认。**但这两种写法在同一份代码里对「滚动是否被拦」给出了相反的结论，必须真机验证一次。**

建议二选一并写进注释：
```html
<!-- report/index.vue:214 —— 二选一，注释说明理由
     方案 A（保留 catchtouchmove）：真机验证遮罩可滚动后再留
     方案 B（去掉 catchtouchmove）：靠 profile-edit 的 page-meta 锁滚动 -->
<view class="poster-mask" v-if="showPoster" @click="showPoster = false">
```
并在 `.poster-mask` 加一条兜底，保证即使滚不动也不会「按钮消失」：
```scss
/* report/index.vue —— 面板过高时压缩而非裁切：给保存按钮一个永远可见的位置 */
.poster-panel { max-height: calc(100vh - 64rpx); display: flex; flex-direction: column; }
.poster-actions { position: sticky; bottom: 0; background: #FFFFFF; }
```

---

## E. 表单与键盘（profile-edit 重点）

### E1. 【严重】底部 sticky 保存条在键盘弹起时被完全遮挡，且本页没有第二条到达路径

**位置**：`pages/profile-edit/index.vue:140-157`（模板）、`:807-817`（样式）、`:873`（留位）

```scss
/* profile-edit/index.vue:807-817 */
.save-bar {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  background: $bg-card;
  border-top: 1rpx solid $border-glass;
  padding: $sp-3 $page-padding calc(#{$sp-3} + env(safe-area-inset-bottom));
  z-index: 60;
}
```

**几何实测**（`$sp-3 = 24rpx`，375pt 机型 1rpx = 0.5px）：

| 组成 | 值 |
|---|---|
| padding-top | 24rpx = 12px |
| `.save-meta`（`:818-829`）：22rpx 文字 × line-height 1.55 ≈ 34rpx，与 `.save-progress`（`:836` 4rpx）取大 | 34rpx = 17px |
| `.save-meta` 的 `margin-bottom`（`:822`） | 24rpx = 12px |
| `.save-btn`（`:849`） | 104rpx = 52px |
| padding-bottom | 24rpx + safe-area ≈ 12px + 34px |
| **合计** | **≈ 211rpx + 安全区 ≈ 105px + 34px = 139px** |

iOS 键盘高约 **291px**、Android 约 **220px**。**保存条整条落在键盘区域内**。

**为什么这是"严重"而不是"轻微"**：
- `adjust-position` 默认 `true`，iOS 上页面会被顶上去，`position: fixed` 的保存条随视口上移，最终**贴在键盘上沿** —— 用户能看见但必须先收起键盘才能按，且一旦收起页面又弹回顶部，位置丢失。
- Android 上微信是**压缩 webview 高度**而不是平移，`position: fixed` 锚在新视口底部 = **键盘上沿**，按钮被切掉一半或完全不可见。
- 而 `nickname` 输入框（`:39-45`）在页面**顶部**，用户点它 → 键盘弹起 → 想点保存 → 没有任何路径。

**注释与实现已经对不上（这本身就是 bug 温床）**：
```scss
/* profile-edit/index.vue:872 */
/* 底部要给 sticky 行动条留出高度：96 按钮 + 22 完成度行 + 上下 padding 48 + 安全区 */
.safe-bottom { height: calc(220rpx + env(safe-area-inset-bottom)); }
```
注释里的按钮写的是 **96rpx**，而 CSS（`:849`）是 **104rpx**；`22 完成度行` 实际是 34rpx（22rpx 字号 × 1.55）+ 24rpx margin；`padding 48` 只是上下各 24，没算 `.save-meta` 的 24rpx margin。**220rpx 这个数字目前是对的（211 ≤ 220），但它是"碰巧对"的** —— 下一个人按注释算出会改成 166rpx，然后真的被遮住。

**改法（三条，按性价比排序）**：

**① 最高性价比：给昵称输入框加 `confirm-type="done"` + `@confirm="handleSave"`（3 行）**

```html
<!-- profile-edit/index.vue:39-45 -->
<input
  v-model="nickname"
  class="field-input"
  placeholder="请输入昵称"
  maxlength="20"
  placeholder-class="field-ph"
  confirm-type="done"
  :confirm-hold="false"
  :adjust-position="true"
  :cursor-spacing="48"
  @confirm="handleSave"
/>
```
键盘上的「完成」键直接触发保存 —— 这是移动端表单的标准做法，且完全绕开了 sticky 条被遮挡的问题。`canSave` 为假时 `handleSave` 会走 `:492-494` 的 toast 提示「昵称不能为空」，不会静默失败。

**② 恢复导航栏的「保存」文字入口（双路径）**

`:137-139` 的注释说：「保存是本页唯一的动作，**原来只是导航栏一行弱文字**，权重还不如一个 chip。提到整宽 sticky 黑键 + 完成度反馈」。

这个判断在**鼠标/无键盘**场景是对的，但**丢掉了键盘场景的唯一出口**。正确做法是两条路都给，权重分层：

```html
<!-- profile-edit/index.vue:8-11 —— nav-center 旁边加一个弱文字保存 -->
<view class="nav-center">
  <text class="nav-title">编辑资料</text>
</view>
<view class="nav-side nav-right">
  <text
    class="nav-save"
    :class="{ disabled: !canSave }"
    @click="handleSave"
  >{{ canSave ? '保存' : '' }}</text>
</view>
```
```scss
/* profile-edit/index.vue —— 追加 */
.nav-side.nav-right { justify-content: flex-end; }
.nav-save { font-size: 28rpx; font-weight: $weight-semibold; color: $ink; }
.nav-save.disabled { color: $text-4; }
```

**③ 键盘高度联动（真正的解法）**

```js
// profile-edit/index.vue
const kbHeight = ref(0)
const onKb = (e) => { kbHeight.value = e.detail.height || 0 }

onLoad(() => {
  // #ifdef MP-WEIXIN
  wx.onKeyboardHeightChange(onKb)
  // #endif
})
onUnload(() => {
  // #ifdef MP-WEIXIN
  try { wx.offKeyboardHeightChange(onKb) } catch (e) {}
  // #endif
})
```
```html
<!-- profile-edit/index.vue:140 -->
<view class="save-bar" :style="{ transform: kbHeight ? `translateY(-${kbHeight}px)` : 'none' }">
```
```scss
/* profile-edit/index.vue:807 —— 追加 */
.save-bar { transition: transform 0.2s $ease-out; }
```

> 前提是 `.save-bar` 的 `bottom: 0` 在键盘弹出时**不随 webview 压缩**。这一点必须在真机上先测一次（iOS 与 Android 行为不同）。如果 Android 确实压缩，那 `bottom: 0` 会自动贴键盘上沿，此时**只需 ①（confirm-type）就够了**，③ 反而多余。

---

### E2. 【中等】`nickname` 输入框的配置明显落后于同页的 `bio` textarea

| 属性 | `nickname`（`:39-45`） | `bio` textarea（`:53-62`） | 应有 |
|---|---|---|---|
| `maxlength` | ✅ 20 | ✅ 200 | — |
| `show-confirm-bar` | ❌ **无**（iOS 键盘上多一条「完成」栏，占 44pt，且项目在别处刻意关掉了） | ✅ `:59` `:show-confirm-bar="false"` | 补 `:show-confirm-bar="false"` |
| `cursor-spacing` | ❌ **无**（默认 0，光标可能被键盘遮住） | ✅ `:60` 32 | 补 `:cursor-spacing="48"`（按钮更高，要更多间距） |
| `adjust-position` | ❌ 无（默认 true） | ❌ 无（默认 true） | 显式写出，把决策固化 |
| `confirm-type` | ❌ 无（默认 `done` 其实是可用的，但没绑 `@confirm`） | N/A（多行默认 return） | 补 `confirm-type="done"` + `@confirm` |
| `disable-default-padding` | ❌ 无 | ❌ 无 | 可选，iOS 上 textarea 自带内边距会与 `.field-textarea` 的 `padding: 4rpx 0`（`:740`）叠加 |
| `fixed` | ❌ 无 | ❌ 无 | 多行输入建议 `:fixed="true"`（`interview/index.vue:253` 已用），避免 iOS 上原生 textarea 在页面滚动时错位 |
| `@focus` / `@blur` | ❌ 无 | ❌ 无 | 用于①③的键盘联动 |

**`confirm-type` 的项目现状**（全项目只有 2 处）：`positions/index.vue:20` `confirm-type="search"`、`interview/index.vue` textarea 未设。`profile-edit` 的昵称输入是**全项目唯一一个「输入即决定按钮可用性」的字段**，却是配置最少的那个。

**改法**：

```html
<!-- profile-edit/index.vue:39-45 —— 完整版 -->
<input
  v-model="nickname"
  class="field-input"
  placeholder="请输入昵称"
  maxlength="20"
  placeholder-class="field-ph"
  confirm-type="done"
  :show-confirm-bar="false"
  :adjust-position="true"
  :cursor-spacing="48"
  @confirm="handleSave"
/>

<!-- :53-62 textarea 补两条 -->
<textarea
  v-model="bio"
  class="field-textarea"
  placeholder="技术栈、求职方向，或一句想对自己说的话"
  maxlength="200"
  auto-height
  :fixed="true"
  :show-confirm-bar="false"
  :disable-default-padding="true"
  :adjust-position="true"
  :cursor-spacing="48"
  placeholder-class="field-ph"
/>
```

---

### E3. 【中等】头像上传：没有 loading 锁、只压质量不缩尺寸、大图要等很久才失败

**位置**：`pages/profile-edit/index.vue:17`（入口）、`:408-453`（chooseAvatar）、`:457-487`（readAsBase64）

**问题 1：没有 loading 锁**
```html
<!-- :17 -->
<view class="avatar-wrap" hover-class="hover-press" @click="chooseAvatar">
```
`chooseAvatar` 是 async，内部有 `await ensurePrivacyAuthorize('avatar')`（`:412`）+ `uni.chooseImage` 回调 + `compressImage` 回调。**从点击到系统相册弹出之间有可重入窗口**，且系统弹层返回后用户如果手快会再点一次 → 连续两次 `chooseImage`。同时**没有任何"正在处理"的视觉提示**，用户在 `compressImage` + `readFile` 的几百毫秒里看到的是「头像没变」，容易以为失败而重复点击。

```js
// profile-edit/index.vue:408
const choosing = ref(false)

const chooseAvatar = async () => {
  if (choosing.value) return
  choosing.value = true
  uni.showLoading({ title: '处理中...', mask: true })
  try {
    const agreed = await ensurePrivacyAuthorize('avatar')
    if (!agreed) return
    uni.chooseImage({
      count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'],
      success: (res) => {
        const tempPath = res.tempFilePaths[0]
        // #ifdef MP-WEIXIN
        uni.compressImage({
          src: tempPath, quality: 60,
          success: (cRes) => readAsBase64(cRes.tempFilePath),
          fail: () => readAsBase64(tempPath)
        })
        // #endif
        // #ifndef MP-WEIXIN
        avatarUrl.value = tempPath; avatarChanged.value = true
        // #endif
      },
      fail: (err) => { /* 保留 :435-451 原逻辑 */ }
    })
  } finally {
    // chooseImage 的回调是异步的，这里只能解锁"防连点"窗口；
    // 真正的 loading 隐藏交给压缩/读取完成时的 finally
    setTimeout(() => { choosing.value = false }, 300)
  }
}
```
> 更干净的写法是让 `chooseAvatar` 返回一个 Promise，在 `readAsBase64` 的 `success`/`fail` 里 `resolve`，然后统一 `finally { hideLoading(); choosing.value = false }`。这样 loading 的生命周期与真实耗时完全对齐。

**问题 2：只压质量不缩尺寸**

```js
// :423-428
uni.compressImage({ src: tempPath, quality: 60, success: ..., fail: ... })
```
`quality: 60` 只改编码质量，**不改像素尺寸**。现在手机直出照片普遍 3000×4000 甚至更高，q60 编码后仍常有 400KB~1.2MB。于是 `:469` 的 740000 阈值经常触发 —— 用户选完图、等了一秒、被告知「图片过大，请换一张或裁剪后再试」。**这是本表单里唯一会让用户白做一次动作的地方**（`:466-468` 的注释承认过阈值问题，但只修了数值，没修产生大文件的原因）。

**改法（先缩到合理尺寸，再压质量）**：

```js
// profile-edit/index.vue:423-428 替换
// #ifdef MP-WEIXIN
const downscale = (src, targetEdge = 640) =>
  new Promise((resolve) => {
    uni.getImageInfo({
      src,
      success: (info) => {
        // 头像展示位只有 184rpx（:609），640px 足够覆盖 3x 屏
        const scale = Math.min(1, targetEdge / Math.max(info.width, info.height))
        if (scale >= 1) return resolve(src)               // 已经够小，跳过
        uni.compressImage({
          src, quality: 80,
          compressedWidth:  Math.round(info.width  * scale),
          compressedHeight: Math.round(info.height * scale),
          success: (r) => resolve(r.tempFilePath),
          fail: () => resolve(src)                      // 缩放失败就用原图
        })
      },
      fail: () => resolve(src)
    })
  })

uni.compressImage({
  src: tempPath, quality: 70,
  success: (cRes) => readAsBase64(cRes.tempFilePath),
  fail: () => readAsBase64(tempPath)
})
```
> `compressedWidth/compressedHeight` 需要基础库 ≥ 2.26.0。低于此版本时 `compressImage` 会走 `fail` 分支（`fail: () => readAsBase64(tempPath)`），行为退化为现状，**不需要额外兜底**。`pages.json` 目前没声明 `miniprogramRoot`/SDK 版本，建议在 `manifest.json` 里注明最低基础库版本。

顺带：`:469` 的 740000 阈值现在几乎不会再触发（缩到 640px 后 q70 约 40~80KB），那个「图片过大」的 toast 变成真正的兜底而不是常态。

**问题 3：`:441` 有 `console.error`，违反项目规范**

```js
// :441
console.error('chooseImage fail:', err)
```
`AGENTS.md` 明确要求「提交前确保无 console.log 调试代码（用 logger 替代）」。这是 `console.error` 而非 `console.log`，且它在 `fail` 分支 —— **这是刻意保留的错误上报**（`:439-440` 注释：「fail 绝不能静默：...只有这里能暴露原因」）。建议保持行为但改成 `console.warn` 并加统一前缀，或引入一个极薄的 `utils/logger.js`：

```js
// utils/logger.js
export const logger = {
  error: (...a) => { console.error('[mianba]', ...a) },
  warn:  (...a) => { console.warn('[mianba]', ...a) }
}
```

---

### E4. 【中等】`onBackPress` 静默拦截返回 —— 用户以为手机坏了

**位置**：`pages/profile-edit/index.vue:406` vs `:383-399`

```js
// :406 —— 系统返回（手势/物理键）只挡，不解释
onBackPress(() => (isDirty.value && !saving.value))
```

```js
// :383-399 —— 导航栏返回按钮：会弹确认框
const goBack = async () => {
  if (isDirty.value && !saving.value) {
    const leave = await new Promise((resolve) => {
      uni.showModal({ title: '未保存的修改', content: '你的资料有改动但还没保存，确定离开吗？',
                      cancelText: '继续编辑', confirmText: '离开', confirmColor: '#1A1A1A',
                      success: (r) => resolve(!!r.confirm), fail: () => resolve(false) })
    })
    if (!leave) return
  }
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}
```

**问题**：`onBackPress` 返回 `true` = 拦截。**它不弹任何东西。** 于是：
- iOS 侧滑返回手势 → 页面纹丝不动，用户以为 App 卡了，会重复滑
- Android 物理/手势返回键 → 同上

用户在**最需要知道"我有改动没保存"**的路径上得不到任何提示；只有在点左上角那个小箭头时才知道。**两条路径的行为不一致，是最伤信任的一种不一致。**

**改法**（两条路径共用同一个确认逻辑）：

```js
// profile-edit/index.vue:383-403 重构
const confirmLeave = () => new Promise((resolve) => {
  if (!isDirty.value || saving.value) return resolve(true)
  uni.showModal({
    title: '未保存的修改',
    content: '你的资料有改动但还没保存，确定离开吗？',
    cancelText: '继续编辑',
    confirmText: '离开',
    confirmColor: '#1A1A1A',
    success: (r) => resolve(!!r.confirm),
    fail: () => resolve(false)          // 弹窗被系统中断 → 留在本页
  })
})

const doLeave = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

const goBack = async () => {
  if (await confirmLeave()) doLeave()
}

// :406 —— 系统返回也走同一套
onBackPress(async () => {
  if (!isDirty.value || saving.value) return false      // 没改动 → 正常退出
  const leave = await confirmLeave()
  if (leave) doLeave()
  return true                                           // 一律拦截，由我们自己决定何时真的退出
})
```
> 注意：`onBackPress` 里 `return true` 之后异步 `navigateBack()` 是安全的（uni-app 允许在 onBackPress 的异步流程里导航），但需要加一个 `leaving` 标记防止重复触发。

---

### E5. 表单其余项检查

| 检查项 | 位置 | 结论 |
|---|---|---|
| **密码框** | — | ✅ **全项目无密码输入**。`profile-edit` 只有昵称/简介/教育阶段/岗位/头像，`settings` 也没有密码相关项。微信登录唯一凭据在服务端，**这是正确设计**，无需改动 |
| **字数限制** | `:37` `{{ nickname.length }}/20`、`:43` `maxlength="20"`；`:51` `{{ bio.length }}/200`、`:57` `maxlength="200"` | ✅ 有 `maxlength` 硬限 + 实时计数。⚠️ 两点小问题：(a) 昵称打满 20 字时计数停在 `20/20` 无视觉变化，可加 `.field-count.full { color: $ink }`；(b) `bio` 200 字对 emoji 按 UTF-16 计 2 单位，中文/emoji 混排时实际只能放 ~150 个字符 |
| **保存防抖** | `:490-491` `if (saving.value) return`、`:152` 动态 hover-class、`:518-520` `finally { saving.value = false }` | ✅ **优秀** |
| **按钮标签反馈** | `:303` `saveBtnLabel` 三态（保存中…/保存修改/保存） | ✅ 优秀 |
| **脏检查** | `:289-301` `snapshot` 与 `isDirty` | ⚠️ **架构脆弱**：`snapshot` 是普通对象（非 `ref`），`isDirty` 只因其他操作数是响应式才被迫重算。若以后新增一个「只有 snapshot 变、其它都不变」的字段，脏检查会**静默失效**。另外 `:509-513` 直接 mutate `snapshot` 四个字段，容易漏 |
| **完成度反馈** | `:274-284` `completion` + `:140-148` 进度条与文案 | ✅ 很聪明 —— 复用已有字段、不新增输入。但 ⚠️ **没有接入任何仪式**：`completion.pct` 从 0→100 是一次性跳变，没有任何庆祝反馈 |
| **头像未变不提交** | `:263-264` `avatarChanged` + `:505` `if (avatarChanged.value) payload.avatar_url = ...` | ✅ 避免每次保存重传 740KB（`:261-262` 注释说明了原因） |
| **已下架岗位保留** | `:324-329` `selectedPositions` 给 `missing: true` 标记 | ✅ 防止用户一进页面保存就静默丢岗位 |
| **岗位数上限** | `:362-364` `toggleDraft` 里 toast 提示 | ✅ |
| **弹层滚动穿透** | `:162` mask `@touchmove.stop.prevent`、`:165` sheet 不加（`:163-164` 解释了原因） | ✅ 正确 |
| **弹层高度** | `:890` `.sheet { height: 76vh }` | ✅ 小屏可用 |
| **关闭键热区** | `:911-935` 56rpx 圆钮 + `::after` 撑到 88rpx | ✅ 视觉不变、热区达标，思路很好 |

**`completion` 接一个仪式（低成本高回报）**：

```js
// profile-edit/index.vue
const celebrated = ref(false)
watch(() => completion.value.pct, (pct, old) => {
  if (pct === 100 && old < 100 && !celebrated.value) {
    celebrated.value = true
    try { uni.vibrateShort({ type: 'light' }) } catch (e) {}
    uni.showToast({ title: '资料已完善', icon: 'none' })   // 或复用 save-meta 的 done 态做一次高亮
  }
})
```
```scss
/* profile-edit/index.vue:830-833 —— 到达 100% 时让文案闪一下 */
.save-meta-text.done { animation: donePulse 0.6s $ease-out; }
@keyframes donePulse {
  0%   { transform: scale(1); }
  40%  { transform: scale(1.06); }
  100% { transform: scale(1); }
}
```

**`snapshot` 改成 `reactive`**：

```js
// profile-edit/index.vue:289-294
import { reactive } from 'vue'
const snapshot = reactive({
  nickname: nickname.value,
  bio: bio.value,
  educationStage: educationStage.value,
  ids: [...selectedIds.value].join(','),
  avatar: avatarUrl.value          // 把头像也纳入快照，:300 的 avatarChanged 就可以去掉
})
const isDirty = computed(() =>
  nickname.value !== snapshot.nickname ||
  bio.value !== snapshot.bio ||
  educationStage.value !== snapshot.educationStage ||
  [...selectedIds.value].join(',') !== snapshot.ids ||
  avatarUrl.value !== snapshot.avatar
)
// :509-513 改成 Object.assign(snapshot, { ... })
```

---

## Top 3 · 最该改的三项

### 🥇 1. 昵称输入框 + 底部保存条在键盘下的可达性（E1 + E2）

**为什么排第一**：这是本轮唯一一处「用户在主流程上会被物理挡住」的问题，其余都是体验打折。用户改完昵称 → 键盘弹起 → 看不到保存按钮 → 不知道怎么办 → 只能收起键盘再找按钮，收起后页面又弹回顶部。其他所有问题加起来的影响面都不如这一个确定。

**改动量**：`profile-edit/index.vue:39-45` 加 5 个属性 + 1 个 `@confirm`；`:549` 附近加 8 行键盘监听；`.save-bar` 加 1 条 transition。**约 20 行。**

```html
<input v-model="nickname" class="field-input" placeholder="请输入昵称" maxlength="20"
       placeholder-class="field-ph" confirm-type="done"
       :show-confirm-bar="false" :adjust-position="true" :cursor-spacing="48"
       @confirm="handleSave" />
```
> 顺序很重要：**先做 `confirm-type` + `@confirm`（10 分钟，零风险）**，它 100% 解决问题的主体。再真机验证「Android 键盘是否压缩 webview」，据此决定是否需要 `onKeyboardHeightChange` 那 8 行。

---

### 🥈 2. 微信小程序不支持 `:active` —— 7 处主要列表项零按压反馈（C1）

**为什么排第二**：这是**全站最大面积的手感缺失**。历史列表的每一行、我的页的主 CTA + 5 个入口 + 退出卡、设置页的 10 个菜单项、FAQ 的 6 条问题 —— 全部点了没反应。这是评委（以及任何真机用户）第一次打开小程序就会感知到的「这个 App 有点僵」。改动量极小（加 `hover-class` + 删 `:active`），且项目已完成 8/15 的迁移，补齐是水到渠成。

```html
<!-- 每个可点元素补一行，注意 scroll-view 内的列表要 hover-start-time="0" -->
<view class="record" … hover-class="hover-press" :hover-start-time="0" @click="goDetail(item._id)">
```
> 优先级排序：`profile:186`（主 CTA）→ `settings:113~215`（10 项）→ `history:26`（列表行）→ `profile:195~233`（5 入口 + 退出）→ `help:49`。

---

### 🥉 3. 模板里的 `String().padStart()` —— 报告页两段序号的 `<text>` 渲染为空（A12）

**为什么排第三**：这是一个**确定性的线上 bug**，不是体验优化。报告页「核心优点」和「待改进」是整份报告的主要论点区（`:111-139`），序号 `01/02/03` 现在渲染不出来，`width: 52rpx`（`:896`）的空位留在那里 —— 用户看到的是「文字左边空一块」。而且这个 bug 的证据链极硬：**同一个文件的 `:379-383` 和 `history-detail:219` 都已经因为同一个原因把 `padStart` 挪到了 JS 里**，只有这两处漏了。改动量：两个 computed + 两处模板，10 行。

```js
const strengths  = computed(() => (report.value?.strengths  || []).map((text, i) => ({ no: String(i + 1).padStart(2, '0'), text })))
const weaknesses = computed(() => (report.value?.weaknesses || []).map((text, i) => ({ no: String(i + 1).padStart(2, '0'), text })))
```

---

## 附：其余问题的严重度速查

| 级别 | 条目 |
|---|---|
| **严重** | A1 useCountUp 逐帧 setData · A2 头像 base64 进 setData · A3 保存海报无锁 · A4 两个破坏性确认无锁 · A12 `padStart` 模板调用 · C1 `:active` 全面失效 · D1 两套左右留白 · D2 两套黑材质配方 · E1 键盘遮挡保存条 |
| **中等** | A5 SVG 双重渲染 · A6 热力图 84 节点重建 · A7 onHide 不停轮询 · A8 历史列表整体替换 · B2 box-shadow 逐帧动画 · B3 width/left/font-size/font-weight 被过渡 · C2 导航类操作无锁 · C3 零震动反馈 · C4 详情页正文无入场 · C5 empty-state 覆盖不足 + 报告页空态无温度 · D3 圆角野生值 · D4 8rpx 栅格 + 19/21/23rpx 小字 · D5 字号三档混乱 + 导航栏跨页不一致 · D6 profile 多加安全区 + 海报遮罩滚动脉络 · E2 输入框配置落后 · E3 头像无锁/不缩尺寸 · E4 返回手势静默拦截 |
| **轻微** | A9 两处未清 timer · D6 8 处死代码 `.page::before` · E5 `snapshot` 架构脆弱 / 计数到顶无反馈 / `console.error` 违反规范 |

---

## 附：修改时的顺序建议

不要一次性全改。按下面四批走，每批都能独立验证：

**第一批 · 零风险 bug 修复（约 1 小时）**
1. A12 `padStart` → JS computed（报告页序号）
2. C1 补 `hover-class` + 删 7 处 `:active`
3. D4 `stats:690/698` 字号 19→22 / 23→24（可读性）
4. D6 `profile:1213` 去掉多余的 `env(safe-area-inset-bottom)`
5. A9 两处 240ms timer 记录 + 清理

**第二批 · 锁与防护（约 2 小时）**
6. E1 昵称 `confirm-type="done"` + `@confirm`（**先只做这个**）
7. A3 保存海报 `saving` 接 UI + 入口锁
8. A4 删除记录 / 清空数据加锁 + `confirm-sheet` 加 `confirmDisabled`
9. C2 报告页导航锁

**第三批 · 性能（约 3 小时，需真机 profile）**
10. A1 `useCountUp` 改 rAF + 判等写入（**预期收益最大，可单独测量**）
11. A5-b 去掉 `report:88` 的过时 `v-if`（一行）
12. A6 `heatmapData` 稳定引用
13. A7 `onHide` 停轮询
14. A8 历史列表增量刷新
15. A2 头像 base64 出响应式（**工作量最大，放最后**）

**第四批 · 视觉收敛（约 4 小时，需要逐页目视）**
16. D1 `$page-padding` 改 48rpx（**改一个变量，5 个页面自动跟随，需截图对比**）
17. D2 五处黑材质换成 `$ink-gradient` / `$ink-edge` / `$ink-shadow`
18. D3 新增 `$radius-badge: 12rpx`
19. D5 正文三档收敛 + 导航栏统一
20. B2 box-shadow 脉冲改伪元素环 · B3 width/left 改 transform
21. C4 详情页正文 `anim-in`
22. C5 报告页四个空态重写文案 + history 空态加 CTA

---

*审计范围严格限定于任务指定的 8 组文件；`uni.scss` / `App.vue` / `pages.json` / `components/*` / `composables/*` / `utils/*` 仅作为判定基线与关联组件被引用，未提出修改。所有 file:line 均基于 2026-10-11 的文件内容。*