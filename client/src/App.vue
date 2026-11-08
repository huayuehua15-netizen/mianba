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

  /* ===== 启动时自动检查更新（2026-10-12 新增）=====
   * 为什么必须有这个（而不是只靠设置页那个手动按钮）：
   *   微信小程序的更新机制是「启动时静默检查 → 下载新包 → **下次冷启动生效**」。
   *   如果代码里不注册 onUpdateReady，用户可能长期停留在旧版本 ——
   *   而手动点「检查更新」只有在"小程序一直没被杀掉（热启动）"时才查得到，
   *   刚冷启动完点往往查不到（微信尚未同步）。所以**自动检查才是主路径**。
   *
   * 体验设计：这里**不弹窗打断**（用户刚打开小程序，弹"发现新版本"很烦），
   *   只做静默下载 + 标记；真正的"是否重启"询问交给设置页的手动入口。
   *   若确实需要强制更新，微信会在下次冷启动自动应用新包。
   *
   * 只在正式版启用：开发版/体验版每次重新编译都被视为新版本，
   *   会在调试时反复触发 applyUpdate 导致页面重启、影响调试
   *   （设置页 checkUpdate 里有同样的判断，原因一致）。 */
  try {
    let envVersion = ''
    try {
      const account = uni.getAccountInfoSync()
      envVersion = (account && account.miniProgram && account.miniProgram.envVersion) || ''
    } catch (e) {}
    if (envVersion === 'release' && typeof uni.getUpdateManager === 'function') {
      const um = uni.getUpdateManager()
      /* 有新版本且下载完成：静默等待用户下次冷启动自动生效。
         不弹窗 —— 启动瞬间的弹窗打断感很强，且用户往往选"稍后"，反而推迟更新。
         设置页仍保留手动检查 + 弹窗确认的路径。
         ⚠️ 这里**不写 console.log**：本项目规范要求提交前无调试输出，
             且自动更新是后台行为，用户与审核都无需看到日志。 */
      um.onUpdateReady(() => {})
      // 下载失败不打扰用户：微信会在下次启动重试
      um.onUpdateFailed(() => {})
    }
  } catch (e) {
    // 更新检查失败绝不能影响启动流程
  }

  // 登录态自愈：任何接口 401 时（token 过期/被顶号），除了清 storage，
  // 还要清掉 store 内存里的 token，否则 isLoggedIn 一直为 true、wxLogin 也放行不了重新登录。
  // 关键：走 clearSession 而非 logout——logout 会写「已退出」标记，把「token 过期」
  // 误标成「用户主动退出」，之后 wxLogin(false) 被永久拒绝，形成「永不重登」死循环。
  // 监听由 request.js 的 clearAuth() 广播，注册一次（App 单例）。
  uni.$on('auth:invalid', () => userStore.clearSession())

  /* 恢复本地登录态。
     ⚠️ 不再在启动时静默 wxLogin()（2026-11-07 合规改造）：
        旧实现用户一打开小程序、什么都没点，就用 code 换 openid 并建档、
        签发 JWT —— 未征得同意先建立用户身份标识，且用户点「登录」时
        账号早已存在，表现为「转个圈就好了」，看不到任何授权动作。
        现在只有各页「微信一键登录」按钮传 force=true 才会首次建档。
     wxLogin(false) 内部已有守卫：未授权用户直接返回 null，不会建档。
     已授权过的老用户 token 过期时仍可静默重登（保住登录态自愈）。 */
  userStore.checkLogin()
  if (!userStore.isLoggedIn) {
    try {
      await userStore.wxLogin()
    } catch (e) {
      console.error('登录态恢复失败', e)
    }
  }
  // 拉取统计；若本地 token 已过期，fetchStats 内部会清掉登录态并返回 null，
  // 此时再补一次重新登录（仅对已授权用户生效，换新 token 后重试一次）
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
/* ============================================================================
 * 全局基础 —— 单色极简 v22（对标：小鸡专注）
 * 层次只靠两件事：1rpx hairline 描边 / 浅填充底。禁用重阴影与彩色阴影。
 * ========================================================================== */

/* 全局统一缓动变量：让按压反馈的进入与回弹同速，避免"跳变" */
page {
  position: relative;
  background-color: $bg-page;         /* 纯白：不可改暖色，否则过度滚动区域露色 */
  color: $text-1;
  font-family: $font-sans;
  font-size: 28rpx;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
  --status-bar-height: 44px;
  --capsule-width: 87px;
  --capsule-height: 32px;
}

/* 文本选中/长按不选中（小程序手感） */
view, text { -webkit-user-select: none; user-select: none; }

/* ===== 工具类 =====
 * .serif 为历史命名，现已改为无衬线展示体（宋体在小程序端会发脏，已废弃）。
 */
.serif { font-family: $font-display; font-weight: $weight-heavy; }
.mono  { font-family: $font-mono; font-variant-numeric: tabular-nums; }

/* ===== 展示级字阶（参考 APP：粗体 + 轻微负字距，收紧才显精致） ===== */
.display-xl { font-size: 88rpx;  font-weight: $weight-heavy; letter-spacing: -2rpx;   line-height: 1.05; color: $text-1; }
.display-lg { font-size: 64rpx;  font-weight: $weight-heavy; letter-spacing: -1.5rpx; line-height: 1.08; color: $text-1; }
.display-md { font-size: 48rpx;  font-weight: $weight-bold;  letter-spacing: -1rpx;   line-height: 1.18; color: $text-1; }
.display-sm { font-size: 36rpx;  font-weight: $weight-bold;  letter-spacing: -0.5rpx; line-height: 1.25; color: $text-1; }

/* ===== 页面骨架 ===== */
.page-shell {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  padding: $sp-6 $page-padding calc($sp-7 + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.container { padding: $page-padding; }

/* ===== 页头（tab 页统一） ===== */
.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: $sp-6;
}
.page-head-title {
  font-family: $font-display;
  font-size: 64rpx;
  font-weight: $weight-heavy;
  color: $text-1;
  line-height: 1.08;
  letter-spacing: -1.5rpx;
}
.page-head-meta {
  font-size: 26rpx;
  color: $text-3;
  padding-bottom: 8rpx;
}

/* ===== 区块标题 ===== */
.sec-title {
  font-family: $font-display;
  font-size: 44rpx;
  font-weight: $weight-heavy;
  color: $text-1;
  line-height: 1.2;
  letter-spacing: -1rpx;
  margin-bottom: $sp-4;
}
.section-title { /* 旧名兼容 */
  font-family: $font-display;
  font-size: 44rpx;
  font-weight: $weight-heavy;
  color: $text-1;
  line-height: 1.2;
  letter-spacing: -1rpx;
}
.sec-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: $sp-4;
}
.sec-title-more {
  font-size: 26rpx;
  color: $text-3;
}

/* ===== 面板 / 卡片 =====
 * 两种层次手段，同一张页面里只选一种，不要混用：
 *   .glass-panel / .card  → 白底 + 1rpx hairline（有边界感的"容器"）
 *   .card-flat            → 浅填充无描边（更柔和的"分组"）
 */
.glass-panel {
  position: relative;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}

.card {
  @extend .glass-panel;
  padding: $card-padding;
  margin-bottom: $sp-4;
}

.card-section {
  @extend .glass-panel;
  padding: $card-padding;
  margin-bottom: $sp-4;
}

/* 浅填充卡：无描边，参考 APP 的"轻分组" */
.card-flat {
  background: $bg-muted;
  border-radius: $radius-xl;
  padding: $card-padding;
  margin-bottom: $sp-4;
}

/* 底部固定栏 */
.glass {
  background: #FFFFFF;
  border-top: 1rpx solid $border-glass;
  border-radius: 0;
}

/* 底部抽屉 */
.sheet {
  background: $bg-card;
  border-radius: $radius-2xl $radius-2xl 0 0;
  box-shadow: $shadow-sheet;
  padding-bottom: env(safe-area-inset-bottom);
}

/* 图标底座（参考 APP 的小方块图标容器） */
.icon-tile {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72rpx;
  height: 72rpx;
  border-radius: $radius-md;
  background: $bg-fill;
  flex-shrink: 0;
}
.icon-tile.lg { width: 96rpx; height: 96rpx; border-radius: $radius-lg; }
.icon-tile.ink { background: $ink; }
.icon-tile .tile-icon { width: 40rpx; height: 40rpx; }

/* ===== 信息图数据卡 ===== */
.stat-card {
  @extend .glass-panel;
  padding: $sp-4 $sp-3;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.stat-card-num {
  font-family: $font-display;
  font-size: 64rpx;
  font-weight: $weight-heavy;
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
  margin-top: $sp-2;
  font-weight: $weight-medium;
}

/* ===== 按钮 =====
 * 参考 APP：主按钮纯黑实底方圆形，字重 700，无阴影、无字距（中文加字距会显松散）。
 */
.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 104rpx;
  border-radius: $radius-btn;
  font-size: 32rpx;
  font-weight: $weight-bold;
  letter-spacing: 0;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
}

/* 主按钮：纯黑实底 */
.btn-primary {
  background: $ink;
  color: #FFFFFF;
  box-shadow: none;
}
/* 禁用态（v24 对比度修复）：原 $bg-fill-strong(#EBEBEB) 底 + $text-4(#C8C8C8) 字
   = 1.4:1，读作「界面坏了」而不是「还没选岗位」。改用浅填充底 + $text-3，
   既保留「明显不可点」的灰，又让按钮上的字真正可读（灰底 3.5:1）。 */
.btn-primary.disabled {
  background: $bg-fill-strong;
  color: $text-3;
  box-shadow: none;
  transform: none;
}

/* 次要按钮：浅填充，无描边（参考 APP 的次级操作） */
.btn-secondary {
  background: $bg-fill;
  color: $ink;
}

/* 描边按钮：白底 + hairline（参考 APP 的"左滑取消"类弱操作） */
.btn-outline {
  background: transparent;
  color: $text-2;
  border: 1rpx solid $border-glass;
  letter-spacing: 0;
}

.btn-soft {
  background: $accent-soft;
  color: $accent;
}

.btn-accent {
  background: $ink;
  color: #FFFFFF;
  box-shadow: none;
}

.btn-sm { height: 80rpx; font-size: 28rpx; border-radius: $radius-btn; }
.btn-lg { height: 112rpx; font-size: 34rpx; }

.btn-ghost {
  background: transparent;
  color: $text-3;
  font-size: 28rpx;
  letter-spacing: 0;
  height: auto;
  padding: $sp-2 0;
}

/* ===== 按压反馈（全站唯一实现，页面不得再各自覆写） =====
 * 进入有过渡；配合基础类上的 transition，回弹同速 → 手感一致不生硬。
 * v23：参数收敛到 $press-* 变量（此前散见 8 组野生值）。
 * v29：补 .hover-press-strong 给大体量元素（hero 卡、大卡）。
 */
.hover-press {
  opacity: $press-opacity;
  transform: scale($press-scale);
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}

/* 大体量元素的按压：同一语义、更浅的幅度。
 * 0.72 对一张 88rpx 的小行是「明确按下去」，对一张占半屏的 hero 卡却像「界面卡了一下」——
 * 元素越大，同样的比例缩放读起来越重。两套值让首页 hero、报告页 hero、
 * 我的页 hero 的手感对齐，这是「跨页一致」最容易被忽略的一环。
 *
 * v31 补投影反馈：原设计里 hero 白胶囊按下时「投影收近」，那条声明写在
 * `.hero-cta:active` 里 —— 而小程序不支持 :active 伪类，它从未真正生效。
 * 删掉 :active 后若不补，等于静默丢掉一个原本想要的质感。
 *
 * ⚠️ 必须用「同元素双类」写法（`.hero-cta.hover-press-strong`）：
 * 小程序的 hover-class 是把类加到**目标元素自身**，不是它的祖先。
 * 所以 `.hover-press-strong .hero-cta`（后代选择器）永远匹配不到 ——
 * 两者是同一个节点，不存在祖先关系。这里踩过一次坑，勿改回后代写法。
 *
 * 对照：`.hover-press .start-btn-arrow`（interview-config）能生效，
 * 是因为那里 .start-btn-arrow 确实是带 hover 类的 .start-btn 的子节点。
 * 只动 box-shadow 这个静态属性，不引入重绘动画。 */
.hero-cta.hover-press-strong {
  box-shadow: inset 0 1rpx 0 rgba(0, 0, 0, 0.06);
}
.hover-press-strong {
  opacity: $press-opacity-strong;
  transform: scale($press-scale-strong);
  transition: opacity $motion-base $ease-out, transform $motion-base $ease-out;
}

/* v31 同理补回「我的」页主 CTA 的按压投影（原写在 .main-btn:active，从未生效）。
   同样是同元素双类 —— 见上方说明。 */
.main-btn.hover-press-strong {
  box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, 0.10);
}

/* ===== 重试 / 错误按钮（全站统一） =====
 * 此前 history / history-detail / stats / positions 四处拷贝 50rpx 野生圆角、无按压态。
 * 四页现已统一引用本类（配合 hover-class="hover-press"）。
 */
.btn-retry {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 88rpx;
  padding: 0 $sp-7;
  border-radius: $radius-btn;
  background: $ink;
  color: #FFFFFF;
  font-size: 28rpx;
  font-weight: $weight-bold;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}

/* ===== 选择芯片 ===== */
.chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 68rpx;
  padding: 0 $sp-4;
  border-radius: $radius-pill;
  background: $bg-fill;
  color: $text-2;
  font-size: 26rpx;
  font-weight: $weight-medium;
  transition: background-color $motion-fast $ease-out, color $motion-fast $ease-out;
}
.chip.active {
  background: $ink;
  color: #FFFFFF;
  font-weight: $weight-bold;
}

/* ===== 列表行 ===== */
.list-row {
  display: flex;
  align-items: center;
  padding: $sp-4 0;
  min-height: 104rpx;
  box-sizing: border-box;
  border-bottom: 1rpx solid $border-glass;
  transition: opacity $motion-fast $ease-out;
}
.list-row:last-child { border-bottom: none; }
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
  font-family: $font-display;
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: $text-1;
  margin-left: $sp-3;
  font-variant-numeric: tabular-nums;
}
.list-row-arrow {
  font-size: 34rpx;
  color: $text-4;
  margin-left: 12rpx;
  line-height: 1;
  font-weight: $weight-regular;
}

/* ===== 输入框（浅填充无描边，参考 APP 做法） ===== */
.input-field {
  background: $input-bg;
  border-radius: $radius-md;
  height: 104rpx;
  padding: 0 $sp-4;
  font-size: 30rpx;
  color: $text-1;
}

/* ===== 巨数字 ===== */
.num-hero { font-family: $font-display; font-size: 120rpx; font-weight: $weight-heavy; color: $text-1; line-height: 1;   font-variant-numeric: tabular-nums; letter-spacing: -4rpx; }
.num-xl   { font-family: $font-display; font-size: 88rpx;  font-weight: $weight-heavy; color: $text-1; line-height: 1.05; font-variant-numeric: tabular-nums; letter-spacing: -2rpx; }
.num-lg   { font-family: $font-display; font-size: 56rpx;  font-weight: $weight-heavy; color: $text-1; line-height: 1.1;  font-variant-numeric: tabular-nums; }
.num-label { font-size: 22rpx; color: $text-3; margin-top: 12rpx; }

/* ===== 文本省略 ===== */
.text-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.text-ellipsis-2 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

/* ===== 标签徽章（默认走胶囊，与 chip 同语言） ===== */
.tag {
  display: inline-flex;
  align-items: center;
  padding: 6rpx 20rpx;
  border-radius: $radius-pill;
  font-size: 22rpx;
  line-height: 1.5;
  font-weight: $weight-medium;
}
.tag-default { background: $bg-fill; color: $text-3; }
.tag-ink { background: $ink; color: #FFFFFF; }
.tag-primary { background: $accent-soft; color: $accent; }
.tag-success { background: $success-soft; color: $success-deep; }
.tag-warning { background: $warning-soft; color: $warning-deep; }
.tag-danger { background: $danger-soft; color: $danger-deep; }
.tag-accent { background: $accent-soft; color: $accent; }

/* ===== 状态小圆点（单色阶，不再引入蓝色） ===== */
.status-dot {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  font-size: 22rpx;
  color: $text-3;
}
.status-dot::before {
  content: '';
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: $text-4;
}
.status-dot.completed { color: $text-2; }
.status-dot.completed::before { background: $ink; }
.status-dot.in_progress { color: $text-2; }
.status-dot.in_progress::before { background: $mauve; }
.status-dot.interrupted { color: $text-3; }
.status-dot.interrupted::before { background: $text-4; }

/* ===== 药丸徽章 ===== */
.pill-badge {
  display: inline-flex;
  align-items: center;
  padding: 6rpx 20rpx;
  border-radius: $radius-pill;
  font-size: 22rpx;
  line-height: 1.5;
  font-weight: $weight-medium;
}
.pill-badge.ink { background: $ink; color: #FFFFFF; }
.pill-badge.accent { background: $accent-soft; color: $accent; }
.pill-badge.muted { background: $bg-fill; color: $text-3; }

/* ===== 入场动效（位移克制到 12rpx，参考 APP 不会大位移"飘入"） ===== */
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(12rpx); }
  to   { opacity: 1; transform: none; }
}
/* 纯淡入：遮罩/浮层不该有位移（v23，此前遮罩错用 fadeUp）。
 * 定义在全局 app.wxss，页面/组件可直接 animation: fadeIn 引用
 * （实现：report 海报遮罩、loading-overlay 白屏） */
@keyframes fadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}

.anim-in { animation: fadeUp $motion-base $ease-out both; }

.anim-in.d1 { animation-delay: 0.03s; }
.anim-in.d2 { animation-delay: 0.06s; }
.anim-in.d3 { animation-delay: 0.09s; }
.anim-in.d4 { animation-delay: 0.12s; }
.anim-in.d5 { animation-delay: 0.15s; }
.anim-in.d6 { animation-delay: 0.18s; }

/* ===== 加载/思考动画 ===== */
@keyframes waveDot {
  0%, 80%, 100% { transform: scale(0.4); opacity: 0.4; }
  40% { transform: scale(1); opacity: 1; }
}

/* 骨架屏（中性灰，不带紫调）
   v31：此前 .skeleton 只有静态灰块且**全项目零使用**，页面加载期一律白屏。
   现补扫光动画 —— 静态灰块会显得"卡住"，缓慢扫过的高光才读作"在加载"。
   实现要点：扫光走伪元素 + translateX（合成层），
   不要用 background-position 做动画 —— 那会每帧触发重绘。 */
.skeleton {
  background: $bg-fill;
  border-radius: $radius-sm;
  position: relative;
  overflow: hidden;
}
.skeleton::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.75) 50%,
    rgba(255, 255, 255, 0) 100%);
  transform: translateX(-100%);
  animation: skShimmer 1.4s ease-in-out infinite;
}
@keyframes skShimmer {
  0%   { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
}
/* 骨架屏容器禁用按压反馈：它不是可点元素 */
.sk-wrap { pointer-events: none; }

/* ===== 布局工具类 ===== */
.flex-center { display: flex; align-items: center; justify-content: center; }
.flex-between { display: flex; align-items: center; justify-content: space-between; }
.flex-col { display: flex; flex-direction: column; }
.flex-wrap { display: flex; flex-wrap: wrap; }
.flex-1 { flex: 1; }

.page-padding { padding-left: $page-padding; padding-right: $page-padding; }

/* 分隔线 */
.subtle-border {
  border-top: 1rpx solid $border-glass;
  padding-top: $sp-3;
  margin-top: $sp-3;
}

/* 顶部圆角分隔条 */
.top-curve {
  border-top-left-radius: $radius-xl;
  border-top-right-radius: $radius-xl;
}

/* ===== segmented ===== */
.seg-bar {
  display: flex;
  background: $bg-fill;
  border-radius: $radius-pill;
  padding: 6rpx;
}
.seg-item {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  font-size: 26rpx;
  color: $text-2;
  border-radius: $radius-pill;
  transition: background-color $motion-fast $ease-out, color $motion-fast $ease-out;
}
.seg-item.active {
  background: $ink;
  color: #FFFFFF;
  font-weight: $weight-semibold;
}

/* ============================================================================
 * v32 跨页一致性收口 —— 以下全部为【新增类】，不修改上方任何既有规则
 * ============================================================================
 * 缘起：settings / about / help / privacy / agreement 这 5 个页面
 * 各自把「自定义导航栏」的 7 条 CSS 写了 5 遍，且有两页漏了左右留白。
 * 差别逐条列在 docs/ui-polish-system.md。这里只补「确实缺失的通用类」，
 * 不改动 .page-shell / .container / .card / .btn / .hover-press 等既有类 ——
 * 它们被全站 17 个页面依赖，任何改动都是回归风险。
 * ========================================================================== */

/* ===== 自定义导航栏（设置类页面共用）=====
 * 用法：
 *   <view class="pg-nav" :style="navBarStyle">
 *     <view class="pg-nav-side pg-nav-left" hover-class="hover-press" @click="goBack">
 *       <image class="pg-nav-back" :src="ICONS['arrow-left']" mode="aspectFit" />
 *     </view>
 *     <view class="pg-nav-center"><text class="pg-nav-title">标题</text></view>
 *     <view class="pg-nav-side pg-nav-right"></view>
 *   </view>
 *
 * 两个必须知道的约束：
 *   ① paddingTop / paddingRight 由页面通过 :style 注入（状态栏高度 + 微信胶囊宽度），
 *      必须是**模块级同步测量**，不能放 onMounted —— 否则首帧用兜底值、挂载后跳一下。
 *      5 个页面都已经这么做了，这里只是把样式收敛过来。
 *   ② 左右留白由宿主页面的 .page 提供（$page-padding）。导航栏自身不写左右 padding，
 *      否则会与页面留白叠加成两倍缩进。
 */
/* v33（2026-11-08）：导航栏改为**吸顶固定**。
 * 起因（用户反馈）：协议 / 隐私这类长文档页往下滚，返回键跟着内容滚走了，
 *   滚到中段想返回必须先滚回顶部 —— 导航栏本来就该常驻。
 *
 * 三个必须配套的点，缺一个就会出问题：
 *   ① position: fixed + z-index：脱离文档流、盖在内容之上；
 *   ② 页面必须有**等高占位块**（.pg-nav-hold），否则内容会钻到导航栏下面；
 *   ③ 背景必须是**实色**（$bg-page 白），不能透明 —— 否则滚动时文字从
 *      导航栏底下透出来（就是俗称的"穿透"）。这里再补一条 1rpx 底边线，
 *      滚动时内容与导航栏的分界才清楚。
 *
 * ⚠️ 为什么占位块高度要用 CSS 变量算：导航栏高度 = 状态栏(动态 px) +
 *    内容高($nav-side-h) + 下间距($nav-gap-bottom)。状态栏高度由页面通过
 *    :style 注入 paddingTop，占位块则读同一个值 —— 所以占位块也必须由
 *    页面注入 style（见各页 .pg-nav-hold 的 :style 绑定）。 */
.pg-nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: $nav-fixed-z;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 0;
  padding-bottom: $nav-gap-bottom;
  background: $bg-page;
  box-sizing: border-box;
  /* 滚动到内容下方时的分界：极浅的一条线，不用阴影（与全站"层次只靠描边"一致） */
  border-bottom: 1rpx solid transparent;
  transition: border-color $motion-fast $ease-out;
}
/* 内容滚上来后由页面给 .is-stuck 加一条分隔线（可选增强，见各页 onPageScroll） */
.pg-nav.is-stuck {
  border-bottom-color: $border-glass;
}

/* 占位块：与导航栏等高，把内容顶下来。高度由页面 :style 注入
   （paddingTop 相同 + 内容高 + 底间距）。 */
.pg-nav-hold {
  width: 100%;
  flex-shrink: 0;
}
.pg-nav-hold .pg-nav-hold-inner {
  height: $nav-side-h;
  margin-bottom: $nav-gap-bottom;
}

.pg-nav-side {
  /* 热区 $nav-side-h(88rpx = 44pt)：微信可点元素建议值。
     只放大热区，.pg-nav-back 仍是 44rpx —— 视觉零变化，纯可用性。 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 $nav-back-gap;
  box-sizing: border-box;
  height: $nav-side-h;
}
.pg-nav-left { justify-content: flex-start; padding-left: $page-padding; }
.pg-nav-right { width: $nav-hold-w; flex-shrink: 0; }

/* 返回键：箭头套一个 64rpx 圆形浅底，成为明确的「按钮」而不是悬空图标。
   收敛前是 44rpx 裸箭头直接贴左缘，视觉上像个飘着的小标记。 */
.pg-nav-back-tile {
  width: $nav-back-tile;
  height: $nav-back-tile;
  border-radius: 50%;
  background: $bg-fill;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color $motion-fast $ease-out, opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 按下态：浅底加深一档（$bg-fill → $bg-fill-strong），与全站按压语言一致 */
.pg-nav-back-tile.pressed { background: $bg-fill-strong; }
.pg-nav-back { width: $nav-back-size; height: $nav-back-size; display: block; }
.pg-nav-center {
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  /* 标题要居中于「状态栏以下的内容区」，而不是含状态栏的整块 ——
     否则标题会整体上移半个状态栏高度。
     页面把状态栏高度写进 --nav-pad-top（与 .pg-nav 的 paddingTop 同源），
     这里用它把上下留白对齐，标题就被压回内容区中央。 */
  padding-top: var(--nav-pad-top, 0px);
  padding-bottom: $nav-gap-bottom;
  box-sizing: border-box;
}
.pg-nav-title {
  font-size: $nav-title-size;
  font-weight: $weight-heavy;
  color: $text-1;
  letter-spacing: -0.5rpx;
}

/* ===== 页面底部安全区 =====
 * 放在滚动内容的最末尾，替代各页自己写的 .safe-bottom 占位。
 * 收敛前 5 页实测 64 / 112 / 124 / 144rpx 四档漂移（见 $safe-bottom-gap 注释）。 */
.page-safe-bottom { height: calc(#{$safe-bottom-gap} + env(safe-area-inset-bottom)); }

/* ===== 长文档排版（隐私政策 / 用户协议共用）=====
 * 这两页原本是同一份 CSS 的两份拷贝（约 95 行逐字相同，仅注释措辞有别）。
 * 抄两份的代价不是"文件大"，而是**改一处忘一处**：行高一改，
 * 从协议页跳到隐私页会看到同一个正文字号却松紧不同。
 * 收敛后两页只保留自己的 .page 与隐私页独有的 .contact-card。
 *
 * 行高 $reading-line(1.75)：中文长文 1.6~1.75 是可读性区间，
 * 收敛前 1.8 / 1.85 偏松、密集段落会散架。
 */
.doc-head { padding: $sp-3 0 $sp-5; }
.doc-head-title {
  display: block;
  font-size: $font-3xl;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.1;
  letter-spacing: -2rpx;
}
.doc-head-meta {
  display: block;
  margin-top: $sp-2;
  font-size: $font-sm;
  color: $text-3;
}

/* 引言：与正文之间用一条 hairline 分开，不再靠加大字号建立层级 */
.doc-lead {
  display: block;
  font-size: $font-md;
  color: $text-2;
  line-height: $reading-line;
  padding-bottom: $sp-6;
  border-bottom: 1rpx solid $border-glass;
}

.doc-section { padding: $sp-6 0 0; }
/* 节号：mono 数字序号，极浅，只作目录索引不抢视线 */
.doc-num {
  display: block;
  font-size: $font-xs;
  font-weight: $weight-bold;
  color: $text-4;
  font-variant-numeric: tabular-nums;
  letter-spacing: 1rpx;
}
.doc-title {
  display: block;
  margin-top: 6rpx;
  /* 34rpx 是原值（不是 $font-lg 32rpx 也不是 $nav-title-size —— 巧合同值，
     但语义不同，不借导航栏的令牌，避免将来改导航栏字号时误伤长文标题） */
  font-size: 34rpx;
  font-weight: $weight-heavy;
  color: $text-1;
  line-height: 1.3;
  letter-spacing: -0.5rpx;
}
.doc-body { margin-top: $sp-3; }
.doc-para {
  display: block;
  font-size: $font-md;
  color: $text-2;
  line-height: $reading-line;
  margin-bottom: $reading-gap;
}
.doc-para:last-child { margin-bottom: 0; }

/* 条目：圆点用 view 而不是 text —— text 是 inline，width/height 不生效 */
.doc-list { margin-top: $sp-2; }
.doc-item {
  display: flex;
  align-items: flex-start;
  margin-bottom: $reading-gap;
}
.doc-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: $ink;
  flex-shrink: 0;
  margin-top: 18rpx;
  margin-right: $sp-3;
}
.doc-text {
  flex: 1;
  font-size: $font-md;
  color: $text-2;
  line-height: $reading-line;
}

.doc-footnote {
  display: block;
  margin-top: $sp-5;
  font-size: $font-xs;
  color: $text-3;
  line-height: 1.7;
}

/* 尊重系统的减弱动效偏好 */
@media (prefers-reduced-motion: reduce) {
  page, view, text, image, button, input, textarea, navigator, scroll-view, swiper, icon {
    animation: none !important;
    transition: none !important;
  }
}
</style>
