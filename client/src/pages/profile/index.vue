<template>
  <view class="page">

    <!-- 状态栏 -->
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <!-- 顶部留白 -->
    <view class="spacer-top"></view>

    <!-- ===== Hero：头像 + 昵称 + 个性签名 ===== -->
    <view class="hero">
      <view class="avatar-ring" @click="onHeroTap">
        <view v-if="!effectiveAvatar" class="avatar-inner avatar-letter">
          {{ userStore.isLoggedIn ? avatarLetter : '?' }}
        </view>
        <image v-else class="avatar-inner avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
      </view>

      <view class="hero-info">
        <text class="name">{{ userStore.isLoggedIn ? (userStore.userInfo?.nickname || '微信用户') : '点击头像登录' }}</text>
        <text class="bio" v-if="userStore.isLoggedIn">{{ heroSubline }}</text>
      </view>

      <!-- 编辑按钮（小图标） -->
      <view class="edit-btn" @click="onEditTap" v-if="userStore.isLoggedIn">
        <image class="edit-icon" :src="ICONS['edit-pen']" mode="aspectFit" />
      </view>
    </view>

    <!-- ===== 个性签名：页面灵魂 =====
         bio 只在这一处展示（Hero 副标题已改为身份信息，不再重复 bio）。
         故意不做卡片：这一页从上到下全是圆角盒，签名再套盒子就和它们同类。
         改成通栏编辑式版面——用户的这句话是这页的标题，不是又一个字段。 -->
    <view
      class="signature-block"
      :class="{ 'is-empty': !hasSignature }"
      @click="onEditSignature"
      v-if="userStore.isLoggedIn"
    >
      <view class="sig-head">
        <text class="sig-label">个性签名</text>
        <view class="sig-edit">
          <image class="sig-edit-icon" :src="ICONS['edit-pen']" mode="aspectFit" />
          <text class="sig-edit-text">{{ hasSignature ? '编辑' : '去写一句' }}</text>
        </view>
      </view>
      <text class="sig-text">{{ hasSignature ? signatureText : '写下你的目标与心声，让每次练习都有方向' }}</text>
    </view>

    <!-- ===== 段位卡：当前水平 + 练习轨迹 =====
         三个数字并进黑卡：原先统计行裸在白底上（数字 36rpx），头顶是 214rpx 高的黑卡，
         比例 1:3，看着又小又脱节。并进来之后是同一构图，数字用白色放大到 40rpx。 -->
    <view class="grade-card" v-if="userStore.isLoggedIn">
      <text class="grade-card-eyebrow">当前段位</text>
      <view class="grade-card-main">
        <view class="grade-badge">
          <text class="grade-badge-text">{{ gradeText }}</text>
        </view>
        <view class="grade-meta">
          <text class="grade-meta-num">{{ avgScore }}<text class="grade-meta-unit">分</text></text>
          <text class="grade-meta-desc">{{ gradeDesc }}</text>
        </view>
      </view>
      <view class="grade-stats">
        <view class="stat-item">
          <text class="stat-num">{{ userStore.stats?.total_interviews || 0 }}</text>
          <text class="stat-label">场面试</text>
        </view>
        <view class="stat-divider"></view>
        <view class="stat-item">
          <text class="stat-num">{{ practiceDuration.num }}</text>
          <text class="stat-label">{{ practiceDuration.label }}</text>
        </view>
        <view class="stat-divider"></view>
        <view class="stat-item">
          <text class="stat-num">{{ userStore.stats?.streak_days || 0 }}</text>
          <text class="stat-label">连续天数</text>
        </view>
      </view>
    </view>

    <!-- ===== 成就勋章 ===== -->
    <view class="section" v-if="userStore.isLoggedIn">
      <view class="section-head">
        <text class="section-title">成就勋章</text>
        <text class="section-more">{{ unlockedCount }} / {{ allMedals.length }} 解锁</text>
      </view>

      <view class="medals-grid">
        <view class="medal" v-for="m in displayedMedals" :key="m.id" :class="{ 'medal-locked': !m.unlocked }">
          <!-- 已解锁：黑材质底座 + 白色图标，与解锁仪式里的徽章同款，强调「已赚到」。
               未解锁：普通灰底 + 黑色图标，只降透明度。 -->
          <view class="medal-icon" :class="{ 'medal-icon-on': m.unlocked }">
            <image class="medal-icon-img" :src="ICONS[m.unlocked ? `${m.icon}-white` : m.icon]" mode="aspectFit" />
          </view>
          <text class="medal-name">{{ m.name }}</text>
          <text class="medal-desc">{{ m.unlocked ? m.desc : '未解锁' }}</text>
        </view>
      </view>
    </view>

    <!-- ===== 主按钮 ===== -->
    <view class="main-action">
      <view class="main-btn" @click="onMainAction">
        <text class="main-btn-text">{{ userStore.isLoggedIn ? '开始今日练习' : '登录' }}</text>
      </view>
    </view>

    <!-- ===== 快捷入口 =====
         只放底部 tabBar 里**没有**的功能。
         原来这里是「记录 / 岗位 / 数据」，但「记录」(history) 和「数据」(stats)
         本身就是 tabBar 页面 —— 页内再放一遍，等于两个入口通向同一处，纯冗余。 -->
    <view class="sub-actions">
      <view class="sub-item" @click="goPositions">
        <view class="sub-icon-wrap">
          <image class="sub-icon-svg" :src="ICONS['briefcase']" mode="aspectFit" />
        </view>
        <text class="sub-label">岗位库</text>
      </view>
      <view class="sub-item" @click="goCustomQuestions">
        <view class="sub-icon-wrap">
          <image class="sub-icon-svg" :src="ICONS['order']" mode="aspectFit" />
        </view>
        <text class="sub-label">自定义题目</text>
      </view>
    </view>

    <!-- ===== 列表 ===== -->
    <view class="list">
      <view class="list-row" @click="goSettings">
        <text class="list-text">设置</text>
        <text class="list-arrow">›</text>
      </view>
      <view class="list-row" @click="goHelp">
        <text class="list-text">帮助与反馈</text>
        <text class="list-arrow">›</text>
      </view>
      <view class="list-row" @click="goAbout">
        <text class="list-text">关于我的面试小屋</text>
        <text class="list-arrow">›</text>
      </view>
    </view>

    <!-- 退出登录：卡片式 -->
    <view class="logout-card" @click="onLogout" v-if="userStore.isLoggedIn">
      <image class="logout-icon" :src="ICONS['log-out']" mode="aspectFit" />
      <text class="logout-text">退出登录</text>
    </view>

    <view class="spacer-bottom"></view>

    <!-- 成就解锁仪式：检测到新解锁的勋章时全屏弹出（fixed 定位，z-index 200）。 -->
    <medal-unlock ref="ceremonyRef" :queue="ceremonyQueue" @finish="onCeremonyFinish" />
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()
const avatarError = ref(false)

/* ===== 个性签名 =====
 * 就是用户资料里的 bio（后端 User.bio，maxlength 200），与「编辑资料」页的
 * 「个人简介」是同一个字段。
 * 上一版这里是个独立的本地 ref + showModal：只改内存、退出小程序即丢，
 * 而且与编辑页写的 bio 互不相干 —— 用户在编辑页写的东西，回「我的」页根本看不到。
 */
const signatureText = computed(() => userStore.userInfo?.bio || '')
const hasSignature = computed(() => !!signatureText.value.trim())

/* Hero 副标题：只放身份事实（教育阶段 · 目标岗位）。
   * bio 故意不在这里出现 —— 它由下方签名卡独占展示。原来 Hero 和签名卡
   * 各显示一遍 bio，签名卡就显得多余，而且单行截断把长句子切得没头没尾。 */
const heroSubline = computed(() => {
  const u = userStore.userInfo || {}
  const stage = u.education_stage || ''
  const n = Array.isArray(u.target_positions) ? u.target_positions.length : 0
  const parts = [stage, n ? `已选 ${n} 个目标岗位` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : '完善资料，解锁专属练习计划'
})

/* ===== 成就勋章 =====
 * 解锁条件全部来自真实 stats（后端 /user/stats）。上一版是写死的
 * unlocked: true/false，所以每个人看到的勋章状态一模一样，完全是装饰。
 */
const allMedals = computed(() => {
  const s = userStore.stats || {}
  const total = s.total_interviews || 0
  const avg = s.average_score || 0
  const streak = s.streak_days || 0
  const questions = s.total_questions_answered || 0
  return [
    { id: 1, name: '初次登场', desc: '完成首场面试', icon: 'flag', unlocked: total >= 1 },
    { id: 2, name: '持之以恒', desc: '连续练习 7 天', icon: 'flame', unlocked: streak >= 7 },
    { id: 3, name: '高分突破', desc: '平均分 90+', icon: 'star', unlocked: avg >= 90 },
    { id: 4, name: '百炼成钢', desc: '累计 50 场', icon: 'sword', unlocked: total >= 50 },
    { id: 5, name: '全能选手', desc: '累计作答 100 题', icon: 'trophy', unlocked: questions >= 100 },
    { id: 6, name: '表达大师', desc: '平均分 85+', icon: 'mic', unlocked: avg >= 85 }
  ]
})

const statusBar = ref(44)
try {
  const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
  statusBar.value = win.statusBarHeight || 44
} catch (e) {}

const effectiveAvatar = computed(() => {
  if (avatarError.value) return ''
  return userStore.userInfo?.avatar_url || ''
})
const avatarLetter = computed(() => {
  const n = userStore.userInfo?.nickname || ''
  return n ? n.trim().charAt(0).toUpperCase() : '面'
})
/* 练习时长：不足 1 小时显示分钟。
 * 上一版是 Math.round(minutes / 60)，练了 20 分钟会显示"0 小时"，像功能坏了。 */
const practiceDuration = computed(() => {
  const m = Math.round(userStore.stats?.total_practice_minutes || 0)
  if (m < 60) return { num: String(m), label: '分钟' }
  const h = m / 60
  return { num: h < 10 ? (Math.round(h * 10) / 10).toString() : String(Math.round(h)), label: '小时' }
})
const avgScore = computed(() => {
  const s = userStore.stats?.average_score
  return s && !Number.isNaN(s) ? s : '—'
})
const gradeText = computed(() => {
  const s = userStore.stats?.average_score
  if (!s || Number.isNaN(s)) return '—'
  if (s >= 90) return 'S'
  if (s >= 80) return 'A'
  if (s >= 70) return 'B'
  if (s >= 60) return 'C'
  return 'D'
})
const gradeDesc = computed(() => {
  const s = userStore.stats?.average_score
  if (!s) return '开始你的第一次'
  if (s >= 90) return '面霸级别，再接再厉'
  if (s >= 80) return '表现出色'
  if (s >= 70) return '稳步提升中'
  return '继续努力'
})
const unlockedCount = computed(() => allMedals.value.filter(m => m.unlocked).length)
const displayedMedals = computed(() => allMedals.value.slice(0, 6))

/* ===== 解锁仪式：新解锁检测 =====
 * 思路：把「当前已解锁的 id 集合」与「本地已看过（medalSeen）的 id 集合」做 diff，
 * 差集就是这次该播仪式的勋章。medalSeen 在首次拿到 stats 后写入，
 * 所以老用户升级到本版本后只会看到一次「补发」，之后每枚都按达成时机单独播。
 */
const SEEN_KEY = 'medalSeen'
const ceremonyQueue = ref([])
const ceremonyRef = ref(null)

const loadSeenIds = () => {
  try {
    const v = uni.getStorageSync(SEEN_KEY)
    return Array.isArray(v) ? v.filter(id => typeof id === 'number') : []
  } catch (e) { return [] }
}
const saveSeenIds = (ids) => {
  try { uni.setStorageSync(SEEN_KEY, ids) } catch (e) {}
}

// 取 stats 之后调。返回新增解锁的勋章队列（可能为空）。
const detectNewUnlocks = () => {
  const unlocked = allMedals.value.filter(m => m.unlocked)
  if (unlocked.length === 0) return []
  const seen = loadSeenIds()
  const seenSet = new Set(seen)
  const fresh = unlocked.filter(m => !seenSet.has(m.id))
  // 无论用户是否看完，都先把「已解锁」整体落盘：
  // 半路退出小程序也不会下次重复弹同一批。
  saveSeenIds(unlocked.map(m => m.id))
  return fresh
}

const checkAndPlayCeremony = () => {
  const fresh = detectNewUnlocks()
  if (fresh.length === 0) return
  ceremonyQueue.value = fresh.map(m => ({
    name: m.name,
    desc: m.desc,
    icon: m.icon,
    iconWhite: `${m.icon}-white`
  }))
  // 下一帧再 play：queue 是新赋值的，组件需要先渲染出新队列再驱动动画。
  setTimeout(() => ceremonyRef.value && ceremonyRef.value.play(0), 50)
}

const onCeremonyFinish = () => { ceremonyQueue.value = [] }

const onAvatarError = () => { avatarError.value = true }

const onHeroTap = () => {
  if (userStore.isLoggedIn) return uni.navigateTo({ url: '/pages/profile-edit/index' })
  uni.showLoading({ title: '登录中...', mask: true })
  userStore.wxLogin(true).then(() => userStore.fetchStats()).catch(() => uni.showToast({ title: '登录失败', icon: 'none' })).finally(() => uni.hideLoading())
}

// 主按钮：文案随登录态切换（「登录」/「开始今日练习」），点击行为也必须跟着切换。
// 旧实现无论登录与否都跳快速练习页，退出后点「登录」直接跳走，登录流程根本没触发。
const onMainAction = () => {
  if (userStore.isLoggedIn) return uni.navigateTo({ url: '/pages/quick-practice/index' })
  uni.showLoading({ title: '登录中...', mask: true })
  // force=true：清除「已退出登录」标记，重新走微信登录
  userStore.wxLogin(true)
    .then(() => userStore.fetchStats())
    .catch(() => uni.showToast({ title: '登录失败，请重试', icon: 'none' }))
    .finally(() => uni.hideLoading())
}
const onEditTap = () => uni.navigateTo({ url: '/pages/profile-edit/index' })
const onEditSignature = () => {
  uni.showModal({
    title: '编辑个性签名',
    editable: true,
    placeholderText: '写下你的目标和心声…',
    content: signatureText.value,
    success: async (res) => {
      if (!res.confirm) return
      // 与后端 User.bio 的 maxlength 200 对齐，避免超长被静默截断后与本地显示不一致
      const bio = (res.content || '').trim().slice(0, 200)
      if (bio === (userStore.userInfo?.bio || '')) return
      try {
        await userStore.saveProfile({ bio })
        uni.showToast({ title: '已保存', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: e?.message || '保存失败', icon: 'none' })
      }
    }
  })
}

const goCustomQuestions = () => uni.navigateTo({ url: '/pages/custom-questions/index' })
const goQuickPractice = () => uni.navigateTo({ url: '/pages/quick-practice/index' })
const goPositions = () => uni.navigateTo({ url: '/pages/positions/index' })
const goSettings = () => uni.navigateTo({ url: '/pages/settings/index' })
const goHelp = () => uni.navigateTo({ url: '/pages/help/index' })
const goAbout = () => uni.navigateTo({ url: '/pages/about/index' })

const onLogout = () => {
  uni.showModal({ title: '退出登录', content: '确定退出当前账号吗？', success: (res) => {
    if (!res.confirm) return
    try {
      userStore.logout()
      uni.removeStorageSync('wxUserInfo')
      uni.reLaunch({ url: '/pages/index/index' })
    } catch (e) { uni.showToast({ title: '操作失败', icon: 'none' }) }
  }})
}

onMounted(() => {})
onShow(() => {
  if (!userStore.isLoggedIn) return
  // 必须等 stats 拉回来再判解锁，否则用的是旧缓存，会漏掉刚刚达成的勋章。
  userStore.fetchStats()
    .then(() => checkAndPlayCeremony())
    .catch(() => {})
})
</script>

<style lang="scss" scoped>
/* ===== v23：黑白灰极简 + 个性签名 + 成就勋章 =====
   灵魂：让用户有自己的故事（签名）和成就（勋章）
*/

.page {
  min-height: 100vh;
  background: $bg-page;
  padding: 0 $page-padding;
  box-sizing: border-box;
  position: relative;
  z-index: 1;
}

page::before { display: none !important; }

.status-bar { width: 100%; }

.spacer-top { height: 32rpx; }

/* ===== Hero：头像 + 昵称 + 学校 + 编辑按钮 ===== */
.hero {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 24rpx 0;
}

.avatar-ring {
  width: 128rpx;
  height: 128rpx;
  border-radius: 50%;
  border: 4rpx solid #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #FFFFFF;
  overflow: hidden;
  flex-shrink: 0;
}
.avatar-inner {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.avatar-letter {
  font-size: 60rpx;
  font-weight: 800;
  color: #1A1A1A;
  line-height: 1;
}
.avatar-img { width: 100%; height: 100%; }

.hero-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.name {
  font-size: 36rpx;
  font-weight: 800;
  color: #1A1A1A;
  line-height: 1.2;
}
.bio {
  font-size: 24rpx;
  color: #888888;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edit-btn {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  background: #F5F5F5;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.edit-btn:active { background: $bg-fill-strong; transform: scale(0.975); }
.edit-icon {
  width: 28rpx;
  height: 28rpx;
}

/* ===== 个性签名：通栏编辑式 =====
   负 margin 顶到页面左右边缘，与全页圆角卡片节奏故意拉开。
   没有背景、没有圆角、没有描边卡片——分隔只靠一条顶部细线，
   这是杂志专栏式的处理，用户的话本身充当版面标题。 */
.signature-block {
  margin: 32rpx -#{$page-padding} 0;
  padding: 28rpx $page-padding 36rpx;
  border-top: 1rpx solid $border-glass;
  display: flex;
  flex-direction: column;
  gap: 22rpx;
  transition: opacity $motion-fast $ease-out;
}
/* 通栏块不做 scale 缩放（整条横边一起缩会很难看），只降透明度 */
.signature-block:active { opacity: 0.55; }
.sig-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sig-label {
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: $text-3;
  /* 小标签加字距是「刻意的克制」，廉价排版不做这一步 */
  letter-spacing: 2rpx;
}
.sig-edit {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 8rpx 4rpx;
}
.sig-edit-icon {
  width: 24rpx;
  height: 24rpx;
  opacity: 0.55;
}
.sig-edit-text {
  font-size: 24rpx;
  color: $text-2;
  font-weight: $weight-semibold;
}
/* 正文比 Hero 昵称(36rpx)还大——它是这页的主角，不是附属字段 */
.sig-text {
  display: block;
  font-size: 40rpx;
  color: $ink;
  font-weight: $weight-semibold;
  line-height: 1.6;
  letter-spacing: -0.3rpx;
}
/* 空状态：占位退淡，CTA「去写一句」提到近黑，引导补全 */
.signature-block.is-empty .sig-text {
  color: $text-4;
  font-weight: $weight-medium;
  font-size: 32rpx;
}
.signature-block.is-empty .sig-edit-text { color: $ink; }

/* ===== 段位卡 ===== */
.grade-card {
  margin: 24rpx 0;
  border-radius: $radius-xl;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  padding: 36rpx;
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 20rpx 48rpx rgba(26, 26, 26, 0.30);
}
.grade-card-eyebrow {
  display: block;
  font-size: 22rpx;
  color: #8C8C8C;
  font-weight: 500;
  letter-spacing: 0;
}
.grade-card-main {
  display: flex;
  align-items: center;
  gap: 24rpx;
  margin-top: 16rpx;
}
.grade-badge {
  width: 88rpx;
  height: 88rpx;
  border-radius: $radius-pill;
  background: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.grade-badge-text {
  font-size: 52rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
}
.grade-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.grade-meta-num {
  font-size: 44rpx;
  font-weight: 800;
  color: #FFFFFF;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.grade-meta-unit {
  font-size: 22rpx;
  color: #8C8C8C;
  font-weight: 500;
  margin-left: 4rpx;
}
.grade-meta-desc {
  font-size: 22rpx;
  color: #C8C8C8;
}

/* 统计并入黑卡：通栏分隔线（负 margin 顶到卡边）+ 白色数字。
 * 原先它们裸在白底上（36rpx/灰标签），与 214rpx 高的黑卡比例 1:3，又小又脱节。 */
.grade-stats {
  display: flex;
  align-items: center;
  margin: 28rpx -36rpx 0;
  padding: 26rpx 24rpx 0;
  border-top: 1rpx solid rgba(255, 255, 255, 0.14);
}
.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
}
.stat-num {
  font-size: 40rpx;
  font-weight: 800;
  color: #FFFFFF;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.stat-label {
  font-size: 22rpx;
  color: #8C8C8C;
}
.stat-divider {
  width: 1rpx;
  height: 44rpx;
  background: rgba(255, 255, 255, 0.16);
}

/* ===== 区块标题（成就勋章） ===== */
.section {
  padding: 32rpx 0 0;
}
.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 0 0 24rpx;
}
.section-title {
  font-size: 32rpx;
  font-weight: 800;
  color: #1A1A1A;
}
.section-more {
  font-size: 22rpx;
  color: #888888;
  font-weight: 500;
}

/* ===== 成就勋章网格 ===== */
.medals-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16rpx;
  padding: 0 0 32rpx;
}
/* 单色体系：中性浅填充卡，无描边、无内层色块。层次由留白与字重承担。 */
.medal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  padding: 28rpx $sp-2;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-lg;
}
/* 未解锁：保留同一张灰卡，只降透明度。
   不可改成白底——白底在白页面上卡片边界会整个消失，与已解锁卡不成一体。 */
.medal-locked {
  opacity: 0.4;
}
/* 图标底座只负责尺寸，不再叠底色（避免同色叠同色的无效装饰） */
.medal-icon {
  width: 52rpx;
  height: 52rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
/* 已解锁底座：与解锁仪式徽章同源的黑材质，是整页唯一的高对比实体，
   让「解锁/未解锁」在扫一眼时就能分清，而不是只靠透明度。 */
.medal-icon-on {
  width: 76rpx;
  height: 76rpx;
  margin: -12rpx 0 2rpx;
  border-radius: 50%;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 8rpx 18rpx rgba(26, 26, 26, 0.22);
}
.medal-icon-on .medal-icon-img {
  width: 44rpx;
  height: 44rpx;
}
.medal-icon-img {
  width: 100%;
  height: 100%;
}
.medal-name {
  font-size: 24rpx;
  color: #1A1A1A;
  font-weight: 700;
  margin-top: 4rpx;
}
.medal-desc {
  font-size: 20rpx;
  color: #888888;
  font-weight: 500;
}

/* ===== 主按钮 ===== */
.main-action {
  padding: 32rpx 0 24rpx;
}
.main-btn {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  height: 112rpx;
  border-radius: $radius-btn;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
}
.main-btn:active { opacity: 0.72; transform: scale(0.975); }
.main-btn-text {
  font-size: 34rpx;
  font-weight: 700;
  color: #FFFFFF;
  letter-spacing: 0;
}

/* ===== 次要入口 ===== */
.sub-actions {
  display: flex;
  justify-content: center;
  gap: 64rpx;
  padding: 0 0 40rpx;
}
.sub-item {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
}
.sub-item:active { opacity: 0.6; }
.sub-icon-wrap {
  width: 96rpx;
  height: 96rpx;
  border-radius: $radius-md;
  background: #F5F5F5;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sub-icon-svg {
  width: 48rpx;
  height: 48rpx;
}
.sub-label {
  font-size: 22rpx;
  color: #1A1A1A;
  font-weight: 500;
}

/* ===== 列表 ===== */
.list {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 0 28rpx;
}
.list-row {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  align-items: center;
  padding: 32rpx 0;
  border-bottom: 1rpx solid #EBEBEB;
}
.list-row:last-child { border-bottom: none; }
.list-row:active { opacity: 0.6; }
.list-text {
  flex: 1;
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: 500;
}
.list-arrow {
  font-size: 28rpx;
  color: #C8C8C8;
  font-weight: 300;
}

/* ===== 退出 ===== */
.logout-card {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  margin-top: 32rpx;
  height: 96rpx;
  border-radius: $radius-xl;
  background: $bg-card;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  border: 1rpx solid $border-glass;
}
.logout-card:active {
  background: #F5F5F5;
  opacity: 0.6;
  transform: scale(0.975);
}
.logout-icon {
  width: 36rpx;
  height: 36rpx;
}
.logout-text {
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: 500;
}

.spacer-bottom { height: 48rpx; }
</style>
