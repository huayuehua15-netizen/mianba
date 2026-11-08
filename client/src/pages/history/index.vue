<template>
  <view class="page">
    <!-- 状态栏占位 -->
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <!-- 自定义导航栏：编辑式左对齐大标题 + 场次概览 -->
    <view class="nav">
      <text class="nav-title">面试记录</text>
      <text class="nav-sub" v-if="listTotal > 0">共 {{ listTotal }} 场</text>
    </view>

    <!-- 未登录（主动退出过）：给登录入口，而不是「加载失败」死循环 -->
    <view v-if="needLogin" class="error-block">
      <text class="error-tip">登录后可查看你的面试记录与评分报告</text>
      <view class="btn-retry" hover-class="hover-press" @click="onLogin">去登录</view>
    </view>

    <!-- 失败重试 -->
    <view v-else-if="loadError && list.length === 0" class="error-block">
      <text class="error-tip">加载失败，请检查网络</text>
      <view class="btn-retry" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>

    <template v-else>
      <view class="list">
        <!-- v32：列表项错峰入场。
             改之前整列「啪」地一次出现（整页除了 nav 没有任何入场动效），
             而这是用户每次切到「历史」tab 都会看到的一屏。
             错峰 40ms/项、位移 12rpx、单行 0.24s —— 全部走全局 fadeUp 的刻度，
             不新增时长。上限 8 项（第 8 项之后不再后延）：条目再多也不该让
             用户等动画播完才能开始扫读。
             延迟值在 JS 里预算好（rows 的 enterStyle），模板只做绑定 ——
             WXML 表达式里不做运算，与全项目「模板只取值」的既有做法一致。
             hover-start-time="0" 维持原样：滚动列表里若用默认 50ms，
             手指划过时会有一串行被"点亮"，那是误触，不是反馈。 -->
        <view
          class="record"
          v-for="item in rows"
          :key="item._id"
          hover-class="hover-press"
          hover-start-time="0"
          hover-stay-time="80"
          :style="item.enterStyle"
          @click="goDetail(item._id)"
        >
          <view class="record-left">
            <!-- v32：标题截断补上——.record-pos 早就有 ellipsis 三件套，
                 但它所在的 .record-left 是 flex 列容器，子项默认 min-width:auto，
                 在「长岗位名 + 右侧分数」的组合下会先撑宽父容器再被整体裁掉，
                 表现为文字顶到分数上、或末尾那个"…"根本不出现。
                 给 .record-left 显式 min-width:0（已有）之外，标题自身也需要
                 max-width:100% 才能真正在 flex 内收缩。 -->
            <text class="record-pos">{{ item.position_name }}</text>
            <text class="record-meta">{{ item.interview_type }} · {{ item.completed_rounds }}/{{ item.total_rounds }} 轮 · {{ formatDate(item.started_at) }}</text>
          </view>
          <!-- 有分数：巨数字 + 段位方块徽章（与首页最近面试卡同款） -->
          <view class="record-result" v-if="item.total_score != null">
            <text class="result-num">{{ item.total_score }}</text>
            <view class="grade-badge" :class="'g-' + (item.grade || 'D')">
              <text class="grade-badge-text">{{ item.grade || 'D' }}</text>
            </view>
          </view>
          <!-- 无分数：状态点（进行中脉冲，与首页同语言） -->
          <view class="record-state" v-else>
            <view class="state-dot" :class="item.status"></view>
            <text class="state-text">{{ statusText(item.status) }}</text>
          </view>
        </view>
      </view>

      <empty-state v-if="!loading && list.length === 0" text="还没有面试记录">
        <!-- v32：空态给出口。
             改之前这里是一张面霸君 + 一句「还没有面试记录」就结束 ——
             用户认同了，但还得自己回想「那去哪开始」。
             空态的标准职责是「说明 + 下一步动作」，只做前一半等于把人丢在原地。
             复用全局 .btn-retry（黑实底 / 88rpx），与本项目其余错误态同一套按钮语言。 -->
        <view class="btn-retry" hover-class="hover-press" @click="goPractice">开始第一场</view>
      </empty-state>
      <!-- v32：加载中由一行文字换成骨架行 —— 本页首屏是一列等高长条，
           数据到达时整页从一行小字长高一屏、滚动位置重排，观感是"闪了一下"。
           骨架行先把版面按真实行高撑起来，数据到达时是填空而不是重排。 -->
      <view v-if="loading && list.length === 0" class="sk-list sk-wrap">
        <view v-for="i in 5" :key="'skr-' + i" class="sk-row">
          <view class="sk-row-left">
            <view class="skeleton sk-pos"></view>
            <view class="skeleton sk-meta"></view>
          </view>
          <view class="skeleton sk-score"></view>
        </view>
      </view>
      <view v-if="loadingMore" class="loading">加载更多...</view>
      <view v-else-if="list.length > 0 && !hasMore" class="end-tip">没有更多了</view>
    </template>

    <!-- 登录弹窗（全站统一，含协议勾选） -->
    <login-modal
      v-model:visible="loginVisible"
      :loading="loginLoading"
      :wx-fingerprint="wxFingerprint"
      @confirm="onLoginConfirm"
    />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow, onReachBottom, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList } from '@/api/interview'
import { useUserStore } from '@/store/modules/user'
// 日期格式化统一来源（P2 修复：原两页各自 toLocaleDateString，格式/平台表现不一致）
import { formatDate as formatDateUtil } from '@/utils/format'
import { go, NAV } from '@/utils/nav'
import LoginModal from '@/components/login-modal/login-modal.vue'

const userStore = useUserStore()
const list = ref([])
// 列表总数（接口返回的 total，用于标题概览「共 N 场」）
const listTotal = ref(0)
const loading = ref(true)
const loadingMore = ref(false)
const hasMore = ref(true)
const loadError = ref(false)
// 未登录（主动退出过）态：显示登录引导而不是「加载失败」
const needLogin = ref(false)
const PAGE_SIZE = 10

const statusBar = ref(44)
const initStatusBar = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    statusBar.value = win.statusBarHeight || 44
  } catch (e) {}
}
initStatusBar()

// onShow 节流：tab 页常驻，切来切去反复触发 onShow。1.5 秒内不重发，
// 避免与首页/统计页的请求一起把微信的 10 并发上限挤满、拖慢切页。
// 仅在已拿到列表后节流；失败态允许重试。
let lastLoadAt = 0
let hasLoaded = false
const loadData = async (force = false) => {
  const now = Date.now()
  if (!force && hasLoaded && now - lastLoadAt < 1500) return
  lastLoadAt = now
  hasLoaded = true
  loadError.value = false
  // 未登录（主动退出过）：不发注定 401 的请求，直接展示登录引导
  if (!userStore.isLoggedIn) {
    needLogin.value = true
    loading.value = false
    return
  }
  needLogin.value = false
  loading.value = true
  try {
    const res = await getInterviewList({ page: 1, page_size: PAGE_SIZE })
    list.value = res?.list || []
    listTotal.value = res?.total || 0
    hasMore.value = (res?.total || 0) > list.value.length
  } catch (e) {
    // 401 且无法自愈（主动退出过）：转登录引导；其余才按网络失败处理
    if (e?.authRequired) needLogin.value = true
    else loadError.value = true
  } finally {
    loading.value = false
  }
}

/* 登录引导：走全站统一的 <login-modal>（含协议勾选） */
const loginVisible = ref(false)
const loginLoading = ref(false)
/* 上次微信签发的 openid 指纹，用于弹窗展示"真实微信登录"凭证 */
const wxFingerprint = ref('')
try { wxFingerprint.value = uni.getStorageSync('wx_identity_fp') || '' } catch (e) {}
const onLogin = () => {
  if (userStore.isLoggedIn) { loadData(); return }
  loginVisible.value = true
}
const onLoginConfirm = async () => {
  if (loginLoading.value) return
  loginLoading.value = true
  try {
    const res = await userStore.wxLogin(true)
    if (!res || !userStore.isLoggedIn) {
      uni.showToast({ title: '登录未完成，请重试', icon: 'none' })
      return
    }
    loginVisible.value = false
    await loadData()
  } catch (e) {
    const msg = e?.message || e?.errMsg || ''
    uni.showToast({ title: msg && msg.length < 24 ? msg : '登录失败，请检查网络后重试', icon: 'none' })
  } finally {
    loginLoading.value = false
  }
}

const loadMore = async () => {
  if (loading.value || loadingMore.value || !hasMore.value) return
  const page = Math.floor(list.value.length / PAGE_SIZE) + 1
  loadingMore.value = true
  try {
    const res = await getInterviewList({ page, page_size: PAGE_SIZE })
    const more = res?.list || []
    if (more.length === 0) {
      hasMore.value = false
    } else {
      list.value = list.value.concat(more)
      listTotal.value = res?.total || list.value.length
      hasMore.value = (res?.total || 0) > list.value.length
    }
  } catch (e) {
    /* 加载更多失败必须让用户知道，并停止继续触发（P2 修复，2026-10-08）：
       旧实现是空 catch + 不收敛 hasMore，而 onReachBottom 每次触底都会调本函数 ——
       弱网/断网时用户看到的是「滑到底 → 转一下「加载更多」→ 什么都没有」，
       且可以无限重复触发（每次都静默失败一次）。同页首次加载失败是有错误态的，
       分页失败却完全无感，标准不一致。
       这里：提示一次 + 把 hasMore 置 false（用户可下拉刷新从头再来）。 */
    hasMore.value = false
    uni.showToast({ title: '加载更多失败，请下拉刷新重试', icon: 'none' })
  } finally { loadingMore.value = false }
}

const goDetail = (id) => go(`/pages/history-detail/index?id=${id}`, NAV.quick)
/* v32：空态出口。走「快速练习」（一题即开始）而不是首页/配置页 ——
 * 空态的用户此刻最想要的是"立刻做一场"，不是再选一遍岗位与轮次。
 * 失败必须给反馈：路由被拒时静默停在原地，按钮看起来就像坏了。 */
const goPractice = () => go('/pages/quick-practice/index', NAV.quick, {
  fail: () => uni.showToast({ title: '打开失败，请重试', icon: 'none' })
})

/* 日期统一走 utils/format 的手写补零实现（P2 修复）：
   旧实现用 `toLocaleDateString()`（无 locale），与首页卡片的
   `toLocaleDateString('zh-CN')` 格式不同且都依赖平台 Intl 支持 ——
   同一个面试日期在两页可能长得不一样，换机型还会变。 */
const formatDate = (d) => formatDateUtil(d)
const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

/* v32：列表渲染用的派生数据 = 原始行 + 入场延迟。
 * 为什么把延迟算在这里而不是模板内联：
 *   ① WXML 表达式能力有限（不能调 Math.min），一旦在模板里写运算，
 *     编译产物的可读性也会变差；
 *   ② 与项目既有做法一致 —— 序号、宽度、日期这类值一律在 JS 里算好，
 *     模板只做绑定（见 report 页的 dimensionBars / roundComments）。
 * 错峰 40ms/项、上限 8 项：单行 0.24s，第 8 项也在 0.56s 内起播，
 * 用户不会觉得"要等动画"。
 * ⚠️ 不能直接用 list.value.map 生成后交给 :key —— 这里保留 _id，
 * 且新增字段不改变对象身份之外的任何语义，不影响滚动位置。 */
const ENTER_STEP_S = 0.04
const ENTER_MAX_INDEX = 8
const rows = computed(() =>
  list.value.map((item, i) => ({
    ...item,
    enterStyle: { animationDelay: `${Math.min(i, ENTER_MAX_INDEX) * ENTER_STEP_S}s` }
  }))
)

onShareAppMessage(() => ({ title: '我的面试小屋 · AI 模拟面试，随时开练', path: '/pages/index/index' }))

/* v31 智能 onShow：原来每次切回本页都 loadData() → 重置为第 1 页。
 * 后果有两个，用户都能直接感觉到：
 *   ① 已滑到第 3 页（加载过多）时切去别的 tab 再回来 → 列表被打回第 1 页，
 *      已翻的内容消失，还要重新滑一遍；
 *   ② 页面整体高度骤变，滚动位置被顶回顶部。
 * loadData 里的 1.5s 节流挡不住「切走 5 秒再回来」这种情况（早过期了）。
 *
 * 现在：只在「没数据」或「第 1 页」时做全量重置；否则静默刷新第一页数据
 * （有新面试会插到最前面），但**保留已加载的页数与滚动位置**。 */
onShow(() => {
  if (!hasLoaded || list.value.length <= PAGE_SIZE) {
    loadData()
  } else {
    loadDataQuietly()
  }
})
/** 静默刷新：只把第 1 页的数据合到列表头部，不动分页状态、不动 hasMore */
const loadDataQuietly = async () => {
  if (!userStore.isLoggedIn) return
  try {
    const res = await getInterviewList({ page: 1, page_size: PAGE_SIZE })
    const first = res?.list || []
    if (!first.length) return
    // 已有 id 集合：只插入真正新的，避免整列表替换导致的高度抖动
    const seen = new Set(list.value.map((x) => x._id))
    const fresh = first.filter((x) => !seen.has(x._id))
    if (fresh.length) list.value = [...fresh, ...list.value]
  } catch (e) { /* 静默失败：不影响用户当前浏览的内容 */ }
}
onReachBottom(loadMore)
onPullDownRefresh(async () => { await loadData(true); uni.stopPullDownRefresh() })
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: #FFFFFF;
  /* v32：底部补安全区，并改用全站统一的 $safe-bottom-gap（112rpx）。
     tabBar 会占掉底部安全区，但列表滚到底时「没有更多了」这条发丝线
     在 iPhone 上离 Home 条太近，收尾像被顶住；用基座变量与其它页对齐。 */
  padding: 0 48rpx calc(#{$safe-bottom-gap} + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.page::before { display: none; }
.status-bar { width: 100%; }

/* 编辑式左对齐大标题 + 场次概览 */
.nav {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: 96rpx;
  padding: 0 4rpx;
}
.nav-title {
  font-family: $font-display;
  font-size: 44rpx;
  font-weight: 800;
  color: #1A1A1A;
  letter-spacing: -1rpx;
  line-height: 1.15;
}
.nav-sub {
  font-size: 22rpx;
  color: #888888;
  font-weight: 500;
  margin-top: 6rpx;
}

/* 列表：去掉白盒，通栏细线分隔的编辑式列表 */
.list {
  border-top: 1rpx solid #EBEBEB;
}
.record {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 34rpx 4rpx;
  border-bottom: 1rpx solid #EBEBEB;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
  /* v32：错峰入场（延迟由模板内联给出）。
     用 backwards 而非 both：结束帧不占 transform，
     否则 hover-press 的 scale 会被动画终态按死，整列行没有按压反馈。
     基准态 = 终态（不透明、无位移），减弱动效关掉 animation 时列表依然完整。 */
  animation: fadeUp $motion-base $ease-out backwards;
}
/* v31：删掉 .record:active —— 小程序 WXSS 不支持 :active 伪类，
   这条规则真机永不匹配，整个历史列表行此前零按压反馈。
   已改挂 hover-class="hover-press" + hover-start-time="0"（滚动列表即时响应）。 */

.record-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.record-pos {
  font-family: $font-display;
  font-size: 32rpx;
  font-weight: 700;
  color: #1A1A1A;
  line-height: 1.3;
  letter-spacing: -0.5rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* v32：截断真正生效需要的三件套 + 宽度约束。
     .record-left 上已有 min-width:0（父级可收缩），但 <text> 是块级子项，
     在无宽度约束时会先按内容撑开再被父级裁掉 —— 结果是
     ①末尾的"…"不出现（被裁在父容器之外）；②长标题把右侧分数挤到边缘。
     max-width:100% 让它老老实实在可用宽度内收缩，由自己出省略号。 */
  max-width: 100%;
  box-sizing: border-box;
}
.record-meta {
  font-size: 22rpx;
  color: #888888;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* v29：这行含「共 x/y 轮」「2026-10-08」等数字。列表滚动时若不用等宽数字，
     数字宽度会随内容变化让整行左右微抖 —— 统计页 .strip-num 早已加，这里补齐。 */
  font-variant-numeric: tabular-nums;
}

/* 有分数：巨数字 + 段位方块徽章（与首页最近面试卡同款，整站统一） */
.record-result {
  display: flex;
  align-items: center;
  gap: 14rpx;
  flex-shrink: 0;
}
.result-num {
  font-family: $font-display;
  font-size: 46rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -1.5rpx;
  font-variant-numeric: tabular-nums;
}
.grade-badge {
  width: 38rpx;
  height: 38rpx;
  /* 圆角收进刻度（11 是野生值），38rpx 方块上 12rpx 方圆感与 icon-tile 同源 */
  border-radius: 12rpx;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
}
.grade-badge-text {
  font-family: $font-display;
  font-size: 22rpx;
  font-weight: 900;
  color: #FFFFFF;
  line-height: 1;
}
/* 段位灰阶：S 纯黑最重，依次变淡。
 * v24 对比度修复：B(白字 #888=3.54:1)、C(白字 #C8C8C8=1.67:1) 双双击穿 AA 4.5:1，
 * C 级在真机上看就是「白字落在浅灰块上」＝像渲染错误。
 * 解法：灰阶递到足够浅时翻转文字色（深字），靠底色深浅继续表达段位高低——
 * 这是单色体系里唯一能同时保住「递减语义」与「可读性」的写法。
 * 同一份样式在 components/interview-card 也有一份，两处必须同步。 */
.grade-badge.g-S { background: $ink; }
.grade-badge.g-A { background: $ink-soft; }
.grade-badge.g-B { background: #6B6B6B; }
.grade-badge.g-C { background: $ash; }
.grade-badge.g-C .grade-badge-text { color: $ink; }
.grade-badge.g-D { background: $hint; }
.grade-badge.g-D .grade-badge-text { color: $ink; }

/* 无分数：状态点（进行中脉冲，与首页 resume/最近面试卡同语言） */
.record-state {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex-shrink: 0;
}
.state-dot {
  position: relative;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #C8C8C8;
}
.state-dot.completed { background: #1A1A1A; }
.state-dot.interrupted { background: #C8C8C8; }
.state-dot.in_progress { background: #1A1A1A; }
/* v31：波纹移到伪元素，只动 transform + opacity。
   原实现用 box-shadow spread 扩散 → 触发 paint；历史列表里
   进行中的卡片会一直播，是持续重绘源。 */
.state-dot.in_progress::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(26, 26, 26, 0.30);
  animation: pulseDot 1.8s $ease-out infinite;
}
.state-text { font-size: 22rpx; font-weight: 500; color: #888888; }

@keyframes pulseDot {
  0%   { transform: scale(1);   opacity: 0.55; }
  70%  { transform: scale(2.6); opacity: 0; }
  100% { transform: scale(2.6); opacity: 0; }
}

.loading { text-align: center; padding: 60rpx; color: $text-3; font-size: 24rpx; }

/* ===== 首屏骨架行（v32）=====
 * 行高照抄 .record 的真实构成（上下 padding 34rpx + 两行文字约 76rpx ≈ 148rpx），
 * 骨架 → 真内容的高度差控制在几 rpx 内，切换时列表不会整体跳一下。
 * 扫光质感来自 App.vue 的 .skeleton::after，这里只排版，不重复定义。 */
.sk-list { border-top: 1rpx solid #EBEBEB; }
.sk-row {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 34rpx 4rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.sk-row-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.sk-pos { width: 62%; height: 30rpx; }
.sk-meta { width: 84%; height: 22rpx; }
.sk-score { width: 76rpx; height: 44rpx; border-radius: $radius-sm; flex-shrink: 0; }
/* 到底提示：细线夹文字，编辑式收尾 */
.end-tip {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 44rpx 40rpx;
  color: #C8C8C8;
  font-size: 20rpx;
  letter-spacing: 2rpx;
}
.end-tip::before, .end-tip::after {
  content: '';
  flex: 1;
  height: 1rpx;
  background: #EBEBEB;
}

.error-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 40rpx;
}
.error-tip { font-size: 26rpx; color: #888888; margin-bottom: 32rpx; }
/* 重试按钮已改用全局 .btn-retry（见 App.vue），此处不再重复定义 */
</style>
