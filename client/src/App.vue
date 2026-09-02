<script setup>
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import { registerPrivacyInterceptor } from '@/utils/privacy'

const userStore = useUserStore()

/* === 全局 CSS 变量注入（关键）===
 * 微信小程序 WXSS 不会自动注入 --status-bar-height CSS 变量到 page，
 * 但所有页面 .page padding-top / nav-bar padding-top 都用了这个变量。
 * 不设置的话 calc(var(--status-bar-height) + 16rpx) 解析失败 → padding-top 为 0 → nav 被压扁。
 *
 * 兜底：App.vue style 里 page { --status-bar-height: 44px } 给个安全中间值。
 * 真机如有偏差，可后续在 onLaunch 里用 JS 动态覆盖。
 */

onLaunch(async () => {
  // 注册微信隐私授权拦截器：调用 chooseImage / 录音等隐私接口前，
  // 若用户未授权会统一弹窗（配合 manifest 的 __usePrivacyCheck__: true）
  registerPrivacyInterceptor()

  // 恢复本地登录态；未登录则静默走微信登录（真机/开发者工具均走真实 code2session）
  userStore.checkLogin()
  if (!userStore.isLoggedIn) {
    try {
      await userStore.wxLogin()
    } catch (e) {
      console.error('自动登录失败', e)
    }
  }
  // 拉取统计；若本地 token 已过期，fetchStats 内部会清掉登录态并返回 null，
  // 此时再补一次重新登录（换新 token 后重试一次，避免整段流程失败）
  if (userStore.isLoggedIn) {
    const stats = await userStore.fetchStats()
    if (!stats && !userStore.isLoggedIn) {
      try {
        await userStore.wxLogin()
        await userStore.fetchStats()
      } catch (e) {
        console.error('刷新登录态失败', e)
      }
    }
  }
})

onShow(() => {
})

onHide(() => {
})
</script>

<style lang="scss">
/* ===== 全局基础：白底马卡龙玻璃 v9 =====
   1. page 纯白底
   2. 极淡马卡龙圆形色块层 fixed 撑背景（让玻璃透出彩光）
   3. 玻璃面板：半透明白 + 1rpx 极浅紫灰描边 + 顶部 1px 高光 + blur
   4. 无渐变、无 glow、无阴影 */
page {
  position: relative;
  background-color: $bg-page;
  color: $text-1;
  font-family: $font-sans;
  font-size: 28rpx;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  /* 关键兜底：所有 .page padding-top / nav-bar 依赖这两个 CSS 变量 */
  --status-bar-height: 44px; /* iPhone X+ 安全值 44px（Android 普遍 24-32px 也够），后续可被 JS 覆盖 */
  --capsule-width: 87px;       /* 微信胶囊按钮实测宽度 */
  --capsule-height: 32px;      /* 微信胶囊按钮实测高度 */
}

/* 背景层：4 个超大超淡马卡龙色块（fixed），玻璃透出彩光 */
page::before {
  content: '';
  position: fixed;
  inset: 0;
  background:
    radial-gradient(circle at 12% 8%, rgba(255, 181, 197, 0.35) 0%, transparent 32%),
    radial-gradient(circle at 88% 18%, rgba(168, 216, 255, 0.32) 0%, transparent 36%),
    radial-gradient(circle at 18% 78%, rgba(200, 182, 255, 0.30) 0%, transparent 38%),
    radial-gradient(circle at 82% 82%, rgba(255, 233, 192, 0.30) 0%, transparent 36%);
  pointer-events: none;
  z-index: 0;
}

/* 工具类（.serif 是衬线巨数字工具类） */
.serif { font-family: $font-serif; font-weight: $weight-bold; }
.mono  { font-family: $font-mono; font-variant-numeric: tabular-nums; }

/* ===== 页面骨架 ===== */
.page-shell {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  padding: 48rpx 32rpx calc(64rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

/* ===== 通用容器 ===== */
.container {
  padding: $page-padding;
}

/* ===== 页头（tab 页统一） ===== */
.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 48rpx;
}
.page-head-title {
  font-family: $font-serif;
  font-size: 64rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.1;
  letter-spacing: -2rpx;
}
.page-head-meta {
  font-size: 26rpx;
  color: $text-3;
  padding-bottom: 8rpx;
}

/* ===== 区块标题 ===== */
.sec-title {
  font-family: $font-serif;
  font-size: 44rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.2;
  letter-spacing: -1rpx;
  margin-bottom: 28rpx;
}
.section-title { /* 旧名兼容 */
  font-family: $font-serif;
  font-size: 44rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.2;
  letter-spacing: -1rpx;
}
.sec-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 28rpx;
}
.sec-title-more {
  font-size: 26rpx;
  color: $accent;
}

/* ===== 玻璃面板（v9 核心） ===== */
.glass-panel {
  position: relative;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-lg;
  backdrop-filter: blur(20rpx) saturate(180%);
  -webkit-backdrop-filter: blur(20rpx) saturate(180%);
  box-shadow: $shadow-card;
}
/* 顶部 1px 高光线：玻璃边缘反光 */
.glass-panel::before {
  content: '';
  position: absolute;
  left: 24rpx;
  right: 24rpx;
  top: 0;
  height: 1rpx;
  background: rgba(255, 255, 255, 0.85);
  border-radius: 1rpx;
}

.card {
  @extend .glass-panel;
  padding: $card-padding;
  margin-bottom: 24rpx;
}

.card-section {
  @extend .glass-panel;
  padding: $card-padding;
  margin-bottom: 24rpx;
}

/* 底部固定栏：玻璃板 + 顶部描边 */
.glass {
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(20rpx) saturate(180%);
  -webkit-backdrop-filter: blur(20rpx) saturate(180%);
  border-top: 1rpx solid $border-glass;
  border-radius: 0;
}

/* ===== 信息图数据卡 ===== */
.stat-card {
  @extend .glass-panel;
  padding: 28rpx 24rpx;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.stat-card-num {
  font-family: $font-serif;
  font-size: 64rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -2rpx;
}
.stat-card-num.accent { color: $accent; }
.stat-card-num.gold { color: $warning; }
.stat-card-label {
  font-size: 22rpx;
  color: $text-3;
  margin-top: 12rpx;
  font-weight: $weight-medium;
  letter-spacing: 0.5rpx;
}

/* ===== 按钮（v9：主按钮浅紫填色，副按钮白底浅紫描边，禁渐变/禁 glow） ===== */
.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 96rpx;
  border-radius: $radius-xl;
  font-size: 32rpx;
  font-weight: $weight-bold;
  letter-spacing: 4rpx;
  transition: opacity $motion-fast $ease-smooth;
}
.btn:active {
  opacity: 0.7;
  transform: scale(0.985);
}

/* 主按钮：浅紫实底 + 极浅浮起阴影 */
.btn-primary {
  background: $accent;
  color: #FFFFFF;
  box-shadow: $shadow-pop;
}
.btn-primary.disabled {
  background: rgba(200, 182, 255, 0.4);
  color: #FFFFFF;
  opacity: 0.6;
  box-shadow: none;
}

/* 强调按钮：奶黄 */
.btn-accent {
  background: $cream;
  color: $text-1;
  box-shadow: 0 4rpx 16rpx rgba(255, 217, 160, 0.4);
}

/* 玻璃副按钮：白底 + 极浅紫描边 */
.btn-secondary {
  background: $bg-card;
  color: $text-1;
  border: 1rpx solid $border-glass-strong;
  backdrop-filter: blur(16rpx);
  -webkit-backdrop-filter: blur(16rpx);
}

/* 次级入口 */
.btn-soft {
  background: $accent-soft;
  color: $accent;
  border: 1rpx solid transparent;
}

/* 矮按钮 */
.btn-sm {
  height: 72rpx;
  font-size: 28rpx;
  letter-spacing: 2rpx;
  border-radius: $radius-md;
}

/* 文字按钮 */
.btn-ghost {
  background: transparent;
  color: $accent;
  font-size: 28rpx;
  letter-spacing: 0;
  height: auto;
  padding: 8rpx 0;
}

/* ===== 按压反馈 ===== */
.hover-press {
  opacity: 0.7;
  transform: scale(0.98);
  transition: all $motion-fast $ease-smooth;
}

/* ===== 选择芯片（玻璃 + 浅紫选中） ===== */
.chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 72rpx;
  padding: 0 32rpx;
  border-radius: $radius-pill;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  color: $text-2;
  font-size: 28rpx;
  transition: all $motion-fast $ease-smooth;
  backdrop-filter: blur(12rpx);
  -webkit-backdrop-filter: blur(12rpx);
}
.chip:active { opacity: 0.7; }
.chip.active {
  background: $accent;
  color: #FFFFFF;
  font-weight: $weight-bold;
  border-color: transparent;
  box-shadow: $shadow-pop;
}

/* ===== 列表行 ===== */
.list-row {
  display: flex;
  align-items: center;
  padding: 32rpx 0;
  border-bottom: 1rpx solid $border-glass;
}
.list-row:last-child { border-bottom: none; }
.list-row:active { opacity: 0.7; }
.list-row-main { flex: 1; min-width: 0; }
.list-row-title {
  font-size: 32rpx;
  font-weight: $weight-semibold;
  color: $text-1;
  line-height: 1.35;
}
.list-row-meta {
  font-size: 24rpx;
  color: $text-3;
  margin-top: 8rpx;
  line-height: 1.4;
}
.list-row-value {
  font-family: $font-serif;
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: $text-1;
  margin-left: 24rpx;
}
.list-row-arrow {
  font-size: 40rpx;
  color: $text-4;
  margin-left: 12rpx;
  line-height: 1;
}

/* ===== 输入框（玻璃） ===== */
.input-field {
  background: $input-bg;
  border: 1rpx solid $border-glass;
  border-radius: $radius-md;
  height: 96rpx;
  padding: 0 32rpx;
  font-size: 30rpx;
  color: $text-1;
}

/* ===== 巨数字 ===== */
.num-hero {
  font-family: $font-serif;
  font-size: 120rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -4rpx;
}
.num-xl {
  font-family: $font-serif;
  font-size: 88rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
  letter-spacing: -2rpx;
}
.num-lg {
  font-family: $font-serif;
  font-size: 56rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.num-label {
  font-size: 22rpx;
  color: $text-3;
  margin-top: 12rpx;
}

/* ===== 文本省略 ===== */
.text-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.text-ellipsis-2 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

/* ===== 标签徽章（马卡龙浅色系） ===== */
.tag {
  display: inline-flex;
  align-items: center;
  padding: 6rpx 16rpx;
  border-radius: $radius-sm;
  font-size: 22rpx;
  line-height: 1.5;
  font-weight: $weight-medium;
}
.tag-default { background: rgba(0, 0, 0, 0.04); color: $text-3; }
.tag-ink { background: $ink; color: #FFFFFF; }
.tag-primary { background: $accent-soft; color: $accent; }
.tag-success { background: $success-soft; color: #3F9466; }
.tag-warning { background: $warning-soft; color: #A87D2A; }
.tag-danger { background: $danger-soft; color: #C8526B; }
.tag-accent { background: $accent-soft; color: $accent; }

/* ===== 状态小圆点 ===== */
.status-dot {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  font-size: 22rpx;
}
.status-dot::before {
  content: '';
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
}
.status-dot.completed { color: $text-2; }
.status-dot.completed::before { background: $accent; }
.status-dot.in_progress { color: #5A8FB0; }
.status-dot.in_progress::before { background: $blue; }
.status-dot.interrupted { color: $text-3; }
.status-dot.interrupted::before { background: $text-4; }

/* ===== 药丸徽章 ===== */
.pill-badge {
  display: inline-flex;
  align-items: center;
  padding: 6rpx 18rpx;
  border-radius: $radius-sm;
  font-size: 22rpx;
  line-height: 1.5;
  font-weight: $weight-medium;
}
.pill-badge.ink { background: $ink; color: #FFFFFF; }
.pill-badge.accent { background: $accent-soft; color: $accent; }
.pill-badge.muted { background: rgba(0, 0, 0, 0.04); color: $text-3; }

/* ===== 入场动效 ===== */
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(20rpx); }
  to { opacity: 1; transform: none; }
}

.anim-in {
  animation: fadeUp $motion-base $ease-smooth both;
}

.anim-in.d1 { animation-delay: 0.04s; }
.anim-in.d2 { animation-delay: 0.08s; }
.anim-in.d3 { animation-delay: 0.12s; }
.anim-in.d4 { animation-delay: 0.16s; }
.anim-in.d5 { animation-delay: 0.20s; }
.anim-in.d6 { animation-delay: 0.24s; }

/* ===== 加载/思考动画 ===== */
@keyframes waveDot {
  0%, 80%, 100% { transform: scale(0.4); opacity: 0.4; }
  40% { transform: scale(1); opacity: 1; }
}

/* 骨架屏（白底浅紫灰） */
.skeleton {
  background: rgba(200, 182, 255, 0.2);
  border-radius: $radius-sm;
}

/* ===== 布局工具类 ===== */
.flex-center { display: flex; align-items: center; justify-content: center; }
.flex-between { display: flex; align-items: center; justify-content: space-between; }
.flex-col { display: flex; flex-direction: column; }
.flex-wrap { display: flex; flex-wrap: wrap; }
.flex-1 { flex: 1; }

.page-padding { padding-left: $page-padding; padding-right: $page-padding; }

/* 底部分隔线 */
.subtle-border {
  border-top: 1rpx solid $border-glass;
  padding-top: 20rpx;
  margin-top: 20rpx;
}

/* 顶部圆角分隔条 */
.top-curve {
  border-top-left-radius: $radius-xl;
  border-top-right-radius: $radius-xl;
}

/* ===== segmented（玻璃 + 浅紫滑块，无渐变） ===== */
.seg-bar {
  display: flex;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
  padding: 6rpx;
  backdrop-filter: blur(16rpx);
  -webkit-backdrop-filter: blur(16rpx);
}
.seg-item {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  font-size: 26rpx;
  color: $text-2;
  border-radius: $radius-pill;
  transition: all $motion-fast $ease-smooth;
}
.seg-item.active {
  background: $accent;
  color: #FFFFFF;
  font-weight: $weight-semibold;
  box-shadow: $shadow-pop;
}

/* 尊重系统的减弱动效偏好 */
@media (prefers-reduced-motion: reduce) {
  page, view, text, image, button, input, textarea, navigator, scroll-view, swiper, icon {
    animation: none !important;
    transition: none !important;
  }
}
</style>
