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
        <view class="record" v-for="item in list" :key="item._id" hover-class="hover-press" hover-start-time="0" @click="goDetail(item._id)">
          <view class="record-left">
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

      <empty-state v-if="!loading && list.length === 0" text="还没有面试记录" />
      <view v-if="loading && list.length === 0" class="loading">加载中...</view>
      <view v-if="loadingMore" class="loading">加载更多...</view>
      <view v-else-if="list.length > 0 && !hasMore" class="end-tip">没有更多了</view>
    </template>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onReachBottom, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList } from '@/api/interview'
import { useUserStore } from '@/store/modules/user'
// 日期格式化统一来源（P2 修复：原两页各自 toLocaleDateString，格式/平台表现不一致）
import { formatDate as formatDateUtil } from '@/utils/format'
import { go, NAV } from '@/utils/nav'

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

// 登录引导：显式登录（force 清「已退出」标记）后重新加载
const onLogin = () => {
  if (userStore.isLoggedIn) { loadData(); return }
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true)
    .then(() => loadData())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => uni.hideLoading())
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

/* 日期统一走 utils/format 的手写补零实现（P2 修复）：
   旧实现用 `toLocaleDateString()`（无 locale），与首页卡片的
   `toLocaleDateString('zh-CN')` 格式不同且都依赖平台 Intl 支持 ——
   同一个面试日期在两页可能长得不一样，换机型还会变。 */
const formatDate = (d) => formatDateUtil(d)
const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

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
  padding: 0 48rpx 48rpx;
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
