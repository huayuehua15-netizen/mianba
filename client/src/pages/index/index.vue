<template>
  <view class="page">
    <!-- 状态栏占位 -->
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <!-- 问候头部：右侧为胶囊让位（paddingRight = 胶囊宽度 + 边距） -->
    <view class="header anim-in" :style="{ paddingRight: capsuleGap + 'px' }">
      <view class="user-info" @click="onUserInfoTap">
        <image class="avatar" :src="userStore.userInfo?.avatar_url || '/static/default-avatar.png'" mode="aspectFill" @error="onAvatarError" />
        <view class="user-detail">
          <text class="greeting">{{ greeting }}，{{ userStore.userInfo?.nickname || '同学' }}</text>
          <view class="streak-row" v-if="userStore.isLoggedIn">
            <text class="streak" v-if="userStore.stats?.streak_days">已连续练习 {{ userStore.stats.streak_days }} 天</text>
            <text class="streak muted" v-else>今天也来练习一题吧</text>
          </view>
          <view class="streak muted" v-else>点击登录，同步面试记录与评分报告</view>
        </view>
      </view>
      <view class="header-settings" @click="goSettings">
        <image class="settings-icon" :src="ICONS.setting" mode="aspectFit" />
      </view>
    </view>

    <!-- 继续上次面试 -->
    <view class="resume-card anim-in d1" v-if="resumeInfo" @click="goResume">
      <view class="resume-icon">
        <image class="resume-icon-img" :src="ICONS.mic" mode="aspectFit" />
      </view>
      <view class="resume-main">
        <text class="resume-title">有进行中的面试</text>
        <text class="resume-sub">{{ resumeInfo.positionName || '模拟面试' }} · 已进行 {{ resumeInfo.roundCount || 1 }} 轮</text>
      </view>
      <view class="resume-btn">继续</view>
    </view>

    <!-- 核心数据四格 -->
    <view class="stats-card anim-in d2">
      <view class="stat-item">
        <text class="stat-num">{{ userStore.stats?.total_interviews || 0 }}</text>
        <text class="stat-label">面试次数</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-num">{{ userStore.stats?.average_score || '--' }}</text>
        <text class="stat-label">平均分</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-num">{{ practiceHours }}<text class="stat-unit">h</text></text>
        <text class="stat-label">练习时长</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-num">{{ userStore.stats?.total_questions_answered || 0 }}</text>
        <text class="stat-label">答题总数</text>
      </view>
    </view>

    <!-- 主操作区：两个按钮都挂全局 .btn 拿几何（104rpx 高 / $radius-btn 方圆），
         只靠「实底 / 描边」区分主次。 -->
    <view class="action-area anim-in d3">
      <view class="btn main-btn" @click="goToConfig">
        <view class="main-btn-chip">
          <image class="main-btn-chip-icon" :src="ICONS['mic-white']" mode="aspectFit" />
        </view>
        <text class="main-btn-text">开始面试</text>
      </view>
      <view class="btn sub-btn" @click="goToQuickPractice">
        <text class="sub-btn-text">快速练习</text>
        <text class="sub-btn-tag">单题</text>
      </view>
    </view>

    <!-- 热门岗位 -->
    <view class="section anim-in d4" v-if="hotPositions.length > 0">
      <view class="section-header">
        <text class="section-title">热门岗位</text>
        <text class="section-more" @click="goToPositions">岗位库</text>
      </view>
      <scroll-view scroll-x class="hot-scroll" :show-scrollbar="false">
        <view class="hot-inner">
          <view
            v-for="pos in hotPositions"
            :key="pos._id"
            class="hot-card"
            @click="startFromHot(pos)"
          >
            <text class="hot-cat">{{ pos.category || '岗位' }}</text>
            <text class="hot-name">{{ pos.name }}</text>
            <text class="hot-go">去练习 ›</text>
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- 最近面试记录 -->
    <view class="section anim-in d5" v-if="recentInterviews.length > 0">
      <view class="section-header">
        <text class="section-title">最近面试</text>
        <text class="section-more" @click="goToHistory">查看全部</text>
      </view>
      <interview-card
        v-for="item in recentInterviews"
        :key="item._id"
        :data="item"
        @click="goToDetail(item._id)"
      />
    </view>

    <!-- 加载失败：给可重试的错误态，而不是把网络故障伪装成「还没有面试记录」 -->
    <view v-if="loadError" class="load-error" hover-class="hover-press" @click="loadData">
      <text class="load-error-text">数据加载失败，点击重试</text>
    </view>
    <empty-state v-else-if="recentInterviews.length === 0" text="还没有面试记录，来一场真实的模拟面试吧" />
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import InterviewCard from '@/components/interview-card/interview-card.vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getInterviewList } from '@/api/interview'
import { getPositions } from '@/api/position'
import { getInterviewProgress } from '@/utils/interview'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()

const statusBar = ref(44)
// 胶囊避让：首页是自定义导航页，右上角设置图标必须避开微信胶囊（原生层级在页面之上，
// 不避让会被胶囊盖住点不到）。与 settings/help 等页同一套几何。
const capsuleGap = ref(96)
const initStatusBar = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    statusBar.value = win.statusBarHeight || 44
    const rect = typeof uni.getMenuButtonBoundingClientRect === 'function' ? uni.getMenuButtonBoundingClientRect() : null
    if (rect && rect.left && win.windowWidth) capsuleGap.value = win.windowWidth - rect.left + 14
  } catch (e) {}
}
const recentInterviews = ref([])
const hotPositions = ref([])
const resumeInfo = ref(null)
// 列表加载失败标记：与「暂无记录」空态区分开，给重试入口
const loadError = ref(false)

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const practiceHours = computed(() => {
  const minutes = userStore.stats?.total_practice_minutes || 0
  return Math.round(minutes / 60) || 0
})

const onAvatarError = () => {}

const loadResume = () => {
  const saved = getInterviewProgress()
  if (!saved?.interview) return
  resumeInfo.value = {
    positionName: saved.interview.position_name || '模拟面试',
    roundCount: Math.max(saved.rounds?.length || 1, 1)
  }
}

const loadData = async () => {
  loadError.value = false
  try {
    if (!userStore.isLoggedIn) {
      const res = await userStore.wxLogin()
      if (!res && !userStore.isLoggedIn) return
    }
    await userStore.fetchStats()
    const [interviewRes, positionRes] = await Promise.allSettled([
      getInterviewList({ page: 1, page_size: 3 }),
      getPositions({})
    ])
    // 列表失败 ≠ 空列表：标错误态给重试（岗位卡失败可容忍，只隐藏该区块）
    if (interviewRes.status === 'rejected') loadError.value = true
    recentInterviews.value = interviewRes.value?.list || []
    const list = positionRes.value || []
    hotPositions.value = list.slice(0, 4)
  } catch (e) {
    loadError.value = true
    console.error('加载首页数据失败', e)
  }
  loadResume()
}

const onUserInfoTap = () => {
  if (userStore.isLoggedIn) return
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true)
    .then(() => userStore.fetchStats())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => { uni.hideLoading(); loadData() })
}

const goToConfig = () => uni.navigateTo({ url: '/pages/interview-config/index' })
const goToQuickPractice = () => uni.navigateTo({ url: '/pages/quick-practice/index' })
const goToHistory = () => uni.switchTab({ url: '/pages/history/index' })
const goToPositions = () => uni.navigateTo({ url: '/pages/positions/index' })
const goToDetail = (id) => uni.navigateTo({ url: `/pages/history-detail/index?id=${id}` })
const goResume = () => {
  // 带 id 进入：面试页会用服务端状态校验这场面试是否仍在进行，
  // 防止点「继续」掉进已在别端结束的幽灵会话
  const saved = getInterviewProgress()
  const id = saved?.interview?.interview_id || saved?.interview?._id
  uni.navigateTo({ url: id ? `/pages/interview/index?id=${id}` : '/pages/interview/index' })
}
const startFromHot = (pos) => {
  uni.setStorageSync('quick_position', JSON.stringify({ name: pos.name, id: pos._id }))
  uni.navigateTo({ url: '/pages/interview-config/index' })
}
const goSettings = () => uni.navigateTo({ url: '/pages/settings/index' })

onMounted(() => { initStatusBar() })
onShareAppMessage(() => ({ title: '我的面试小屋 · AI 模拟面试，随时开练', path: '/pages/index/index' }))
onShow(loadData)
onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  padding: 0 48rpx 48rpx;
  background: #FFFFFF;
}
.page::before { display: none; }
.status-bar { width: 100%; flex-shrink: 0; }

/* ===== 顶部问候 ===== */
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 4rpx 28rpx;
}
.user-info { display: flex; align-items: center; flex: 1; min-width: 0; }
.avatar {
  width: 96rpx;
  height: 96rpx;
  border-radius: 50%;
  margin-right: 20rpx;
  background: #F5F5F5;
  flex-shrink: 0;
  border: 3rpx solid #1A1A1A;
}
.user-detail { display: flex; flex-direction: column; min-width: 0; }
.greeting { font-size: 36rpx; font-weight: 800; color: #1A1A1A; letter-spacing: -0.5rpx; }
.streak-row { display: flex; align-items: center; margin-top: 8rpx; gap: 8rpx; }
.streak { font-size: 23rpx; color: #1A1A1A; }
.streak.muted { color: #888888; }
.header-settings {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  background: #F5F5F5;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.header-settings:active { background: $bg-fill-strong; }
.settings-icon { width: 36rpx; height: 36rpx; }

/* ===== 继续上次面试 ===== */
.resume-card {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  align-items: center;
  padding: 24rpx 28rpx;
  margin-bottom: 20rpx;
  border-radius: $radius-xl;
  background: #1A1A1A;
}
.resume-card:active { opacity: 0.6; }
.resume-icon {
  width: 72rpx;
  height: 72rpx;
  border-radius: $radius-md;
  background: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
  flex-shrink: 0;
}
.resume-icon-img { width: 38rpx; height: 38rpx; }
.resume-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.resume-title { font-size: 30rpx; font-weight: 700; color: #FFFFFF; }
.resume-sub { font-size: 23rpx; color: #888888; margin-top: 6rpx; }
.resume-btn {
  padding: 12rpx 32rpx;
  border-radius: $radius-pill;
  background: #FFFFFF;
  color: #1A1A1A;
  font-size: 26rpx;
  font-weight: 700;
}

/* ===== 数据四格 ===== */
.stats-card {
  display: flex;
  align-items: center;
  padding: 30rpx 20rpx;
  margin-bottom: 24rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
.stat-item { flex: 1; display: flex; flex-direction: column; align-items: center; }
.stat-num { font-size: 40rpx; font-weight: 900; color: #1A1A1A; line-height: 1.1; font-variant-numeric: tabular-nums; }
.stat-unit { font-size: 20rpx; color: #888888; font-weight: 400; }
.stat-label { font-size: 21rpx; color: #888888; margin-top: 8rpx; }
.stat-divider { width: 1rpx; height: 56rpx; background: #EBEBEB; }

/* ===== 主操作区 ===== */
.action-area { margin-bottom: $sp-4; }

/* 主按钮：黑键的立体感来自三样东西（均不引入彩色）——
 *   ① 纵向明度渐变 #333→#161616：黑键自己的受光面（顶部微亮、底部沉下去）
 *   ② 内亮边：全周 1rpx rgba(255,255,255,.13) + 顶部 2rpx rgba(255,255,255,.30)，
 *      相当于给键加一圈"倒角高光"
 *   ③ 落影 0 20rpx 48rpx rgba(26,26,26,.30)：让它明确浮在页面之上
 * 图标装进 56rpx 半透明白圆（mic 在 44rpx 框里只是几根细线，撑不起 104rpx 高的键）。 */
.main-btn {
  position: relative;
  overflow: hidden;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  color: #FFFFFF;
  gap: 14rpx;
  margin-bottom: $sp-3;
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 20rpx 48rpx rgba(26, 26, 26, 0.30);
}
.main-btn-chip {
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 2rpx 0 rgba(255, 255, 255, 0.22);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.main-btn-chip-icon { width: 30rpx; height: 30rpx; }
.main-btn:active {
  opacity: 0.88;
  transform: scale(0.98);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 8rpx 20rpx rgba(26, 26, 26, 0.30);
}
.main-btn-text { color: #FFFFFF; font-size: 32rpx; font-weight: $weight-bold; }

/* 副按钮：白键的体积感靠双层投影（贴地的一层 + 悬浮的一层），
 * 只用一根细线围白块（改前）在白页上没有"可以按"的暗示。 */
.sub-btn {
  background: $bg-card;
  border: 1rpx solid #E3E3E3;
  color: $ink;
  box-shadow:
    0 2rpx 6rpx rgba(26, 26, 26, 0.08),
    0 16rpx 44rpx rgba(26, 26, 26, 0.13);
}
.sub-btn:active {
  background: $bg-fill;
  box-shadow: 0 2rpx 6rpx rgba(26, 26, 26, 0.08);
}
.sub-btn-text { font-size: 32rpx; font-weight: $weight-semibold; color: $ink; }
.sub-btn-tag { font-size: 24rpx; font-weight: $weight-medium; color: $text-3; margin-left: 8rpx; }

/* ===== 区块通用 ===== */
.section { margin-bottom: 28rpx; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16rpx; padding: 0 4rpx; }
.section-title { font-size: 30rpx; font-weight: 700; color: #1A1A1A; }
.section-more { font-size: 24rpx; color: #888888; }

/* ===== 热门岗位横滑 ===== */
.hot-scroll { width: 100%; }
.hot-inner { display: flex; gap: 16rpx; padding: 4rpx 4rpx 8rpx; }
.hot-card {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  flex-shrink: 0;
  width: 220rpx;
  padding: 28rpx 24rpx;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  background: $bg-card;
  display: flex;
  flex-direction: column;
}
.hot-card:active { opacity: 0.6; }
.hot-cat {
  align-self: flex-start;
  font-size: 20rpx;
  color: #1A1A1A;
  background: $bg-fill;
  padding: 4rpx 14rpx;
  border-radius: $radius-pill;
  font-weight: 500;
}
.hot-name { font-size: 30rpx; font-weight: 700; color: #1A1A1A; margin-top: 16rpx; line-height: 1.3; }
.hot-go { font-size: 22rpx; color: #888888; margin-top: 16rpx; }

/* ===== 加载失败重试 ===== */
.load-error {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48rpx 0;
}
.load-error-text { font-size: 26rpx; color: #888888; }
</style>
