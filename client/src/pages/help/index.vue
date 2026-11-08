<template>
  <view class="page" :style="pageStyle">
    <!-- 自定义导航栏：改用全局 .pg-nav（v32 跨页一致性收口，样式在 App.vue） -->
    <view class="pg-nav" :style="navBarStyle">
      <view class="pg-nav-side pg-nav-left">
        <view
          class="pg-nav-back-tile"
          :class="{ pressed: backPressed }"
          hover-class="none"
          @touchstart="backPressed = true"
          @touchend="backPressed = false"
          @touchcancel="backPressed = false"
          @click="goBack"
        >
          <image class="pg-nav-back" :src="ICONS['arrow-left']" mode="aspectFit" />
        </view>
      </view>
      <view class="pg-nav-center">
        <text class="pg-nav-title">帮助与反馈</text>
      </view>
      <view class="pg-nav-side pg-nav-right"></view>
    </view>

    <!-- 占位块：与 fixed 导航栏等高，避免正文被盖住 -->
    <view class="pg-nav-hold" :style="navHoldStyle">
      <view class="pg-nav-hold-inner"></view>
    </view>

    <view class="content">
      <!-- 页头 -->
      <view class="page-head">
        <text class="page-head-title">遇到问题了？</text>
        <text class="page-head-meta">先看看常见问题，不行就直接找我们</text>
      </view>

      <!-- 快捷联系入口：一张卡里两个入口，共用描边与圆角，避免两张零散小卡 -->
      <view class="quick-actions">
        <button class="qa-item" open-type="contact" hover-class="hover-press">
          <view class="qa-icon"><image class="qa-icon-img" :src="ICONS['help-circle-white']" mode="aspectFit" /></view>
          <view class="qa-info">
            <text class="qa-title">联系微信客服</text>
            <text class="qa-desc">人工在线，工作日 9:00 - 21:00</text>
          </view>
          <image class="qa-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
        </button>
        <button class="qa-item" open-type="feedback" hover-class="hover-press">
          <view class="qa-icon"><image class="qa-icon-img" :src="ICONS['edit-pen-white']" mode="aspectFit" /></view>
          <view class="qa-info">
            <text class="qa-title">意见反馈</text>
            <text class="qa-desc">填写问卷，帮我们做得更好</text>
          </view>
          <image class="qa-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
        </button>
      </view>

      <!-- 常见问题 -->
      <view class="faq-group">
        <view class="group-title">
          <text class="group-index">FAQ</text>
          <text class="group-title-text">常见问题</text>
          <view class="group-line"></view>
        </view>
        <view class="faq-list">
          <view v-for="(item, idx) in faqs" :key="idx" class="faq-item" hover-class="hover-press" :class="{ 'is-open': openIdx === idx }" @click="toggle(idx)">
            <view class="faq-q">
              <!-- 序号：mono 编号，把问题列表排成「目录」 -->
              <text class="faq-q-index">{{ String(idx + 1).padStart(2, '0') }}</text>
              <text class="faq-q-text">{{ item.q }}</text>
              <!-- 展开钮：收起是描边圆 + 黑加号，展开是黑材质圆 + 白减号，
                   状态变化有明确的形态反馈，不只是图标换一个。
                   v28：改用 morph-icon —— 加号↔减号之间播放 morphicons 烘焙的变形帧，
                   十字会"收拢"成一条横线，比硬切换多一层物理感。
                   帧序列用**项目自己的** plus/minus 几何（19 宽），
                   与全站静态 plus 严格同尺寸，切换时不会跳动。 -->
              <view class="faq-toggle" :class="{ on: openIdx === idx }">
                <morph-icon
                  class="faq-toggle-icon"
                  frames="plus-minus"
                  frames-alt="plus-minus-white"
                  :active="openIdx === idx"
                  :size="24"
                  :fallback="ICONS['plus']"
                  :fallback-alt="ICONS['minus-white']"
                />
              </view>
            </view>
            <!-- 答案：不套卡、不加竖线、不做凹陷。就是缩进的文字本身，
                 上方一条 hairline 与问题分开。克制即质感。
                 背景/圆角/内边距放在 view 上（block），text 只管文字。
                 text 是 inline，若把 padding 挂在它身上，垂直 padding 不撑开行盒，
                 文字会上下溢出被裁 —— 上一版就是这么坏的。
                 展开/收起：常驻 DOM + 内联 style 驱动 max-height/opacity 过渡。
                 不用 class 切换：小程序里同一渲染周期内「A 去 class + B 加 class」
                 时，渲染层常跳过过渡直接设终值——切问题时旧答案会"啪"地消失。
                 内联 style 每次都触发样式重算，收起就有过渡了。 -->
            <view
              class="faq-a-wrap"
              :style="{ maxHeight: openIdx === idx ? '600rpx' : '0', opacity: openIdx === idx ? 1 : 0 }"
            >
              <view class="faq-a">
                <text class="faq-a-text">{{ item.a }}</text>
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ICONS } from '@/utils/svg-icons'
// 显式引入：模板直接用了 <morph-icon>，原先靠 pages.json 的 globalStyle.usingComponents
// 才能工作。全局注册块已删除（14 个组件被注入全部 12 个页面，约 121KB 源码），
// 补 import 后由组件自身注册，行为不变且不再拖累其它 11 个页面。
import MorphIcon from '@/components/morph-icon/morph-icon.vue'

const openIdx = ref(-1)
const toggle = (idx) => { openIdx.value = openIdx.value === idx ? -1 : idx }

const faqs = [
  // P2 修复：原文案让用户去点「重新提问」，但全项目没有这个控件
  // （面试页的重试入口是失败 toast + 直接重新发送）。指导性文案必须与实现一致，
  // 否则用户卡住时会去找一个不存在的按钮。
  { q: '面试卡顿或一直显示「思考中」？', a: '请先检查网络是否正常。AI 生成回答需要几秒到十几秒，若超过 30 秒仍无响应，可退出面试页后重新进入，再重新发送你的回答。连续多次失败请稍后再试。' },
  { q: '语音播报 / 语音作答用不了？', a: '语音作答通过手机原生录音后上传服务端转写为文字，语音播报由服务端合成后播放。若无法使用，请检查是否已授予小程序麦克风权限（手机系统设置中允许），并确认网络正常。语音不可用时系统会自动降级为纯文字作答，不影响面试流程。' },
  { q: '面试中途退出，进度会丢吗？', a: '不会。开启「保留面试进度」后，中途退出会自动保存当前进度，下次进入面试页可继续作答。该开关在「我的 → 设置 → 互动反馈」中可随时关闭。' },
  { q: '评分报告要多久生成？', a: '面试结束后 AI 需要逐个回顾你的作答并评分，通常需要 10-30 秒。若报告还没准备好，页面会提示重试；生成完毕后会自动展示。' },
  { q: '如何彻底删除我的数据？', a: '在「我的 → 设置 → 隐私与数据 → 清空我的数据」可一键删除全部面试记录与评分报告，该操作不可恢复，删除后云端同步清除。' },
  { q: '我的得分为什么这么低 / 分数怎么算？', a: '报告从表达逻辑、专业深度、应变能力、语言流畅度、结构完整性五个维度评分，由 AI 结合你的实际作答综合给出。具体维度得分与评语见报告页，可针对性练习提升。' }
]

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

const navMetrics = ref({ statusBar: 44, capsuleGap: 96 })
const initNavMetrics = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    const statusBar = win.statusBarHeight || 44
    let capsuleGap = 96
    // #ifdef MP-WEIXIN
    try {
      const rect = uni.getMenuButtonBoundingClientRect()
      if (rect && rect.width > 0) capsuleGap = win.windowWidth - rect.left + 14
    } catch (e) {}
    // #endif
    navMetrics.value = { statusBar, capsuleGap }
  } catch (e) {}
}
/* v30：模块级同步初始化，保证首帧几何就是真值（见 about 页同处注释）。
   原先放 onMounted → 首帧用兜底值 → 整页"跳一下"、转场留错位残影。 */
initNavMetrics()
const navBarStyle = computed(() => ({
  paddingTop: navMetrics.value.statusBar + 'px',
  paddingRight: navMetrics.value.capsuleGap + 'px'
}))
/* ===== v33 吸顶导航配套 =====
 * backPressed：hover-class 在 fixed 元素上偶发不触发，改用 touch 事件自己控按压态。
 * navHoldStyle：占位块只注入状态栏高度，内容高与底间距由 WXSS 的 rpx 承担。
 * pageStyle：把状态栏高度写进 CSS 变量，供 .pg-nav-center 让标题在内容区居中。 */
const backPressed = ref(false)
const navHoldStyle = computed(() => ({
  paddingTop: navMetrics.value.statusBar + 'px'
}))
const pageStyle = computed(() => ({
  '--nav-pad-top': navMetrics.value.statusBar + 'px'
}))
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: $bg-page;
  padding: 0 $page-padding 0;
  box-sizing: border-box;
}
.page::before { display: none; }

/* 导航栏样式已收敛到 App.vue 的 .pg-nav（v32）—— 本页不再重复定义 */

/* v32：底部安全区改走 $safe-bottom-gap（原为字面量 48rpx + env()，
   5 个设置类页面里这一页最窄、about 最宽，跳转时会差一截）。
   留白统一放在 .content 的 padding-bottom，不再依赖页面 .page 的 padding。 */
.content { padding: $sp-1 0 calc(#{$safe-bottom-gap} + env(safe-area-inset-bottom)); }

/* 页头 */
.page-head { padding: $sp-2 0 $sp-4; }
.page-head-title {
  display: block;
  /* v32：56rpx/900/-2rpx 与 privacy / agreement 的 .doc-head-title 同值，
     现改走全局 .doc-head-title 的同一组令牌，避免以后再各自漂移 */
  font-size: $font-3xl;
  font-weight: $weight-black;
  color: $text-1;
  letter-spacing: -2rpx;
  line-height: 1.1;
}
.page-head-meta {
  display: block;
  font-size: $font-sm;
  color: $text-3;
  margin-top: 12rpx;
}

/* 快捷联系入口：一张卡里两个入口，黑材质图标块是深色点睛 */
.quick-actions {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  overflow: hidden;
  margin-bottom: $sp-6;
}
.qa-item {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  align-items: center;
  padding: 28rpx;
  border-bottom: 1rpx solid $border-glass;
  background: transparent;
  width: 100%;
  margin: 0;
  border-radius: 0;
  font-size: inherit;
  line-height: inherit;
  text-align: left;
}
.qa-item:first-child { border-radius: $radius-xl $radius-xl 0 0; }
.qa-item:last-child { border-bottom: none; border-radius: 0 0 $radius-xl $radius-xl; }
.qa-item::after { border: none; }
/* 图标块：黑材质托座 + 白色图标，与全站深色点睛语言一致。
   v32：渐变与双内亮边改走 $ink-gradient / $ink-edge（同值），
   此前是本页手抄的一份，与 help/about/profile 三处的黑材质同源却各写一遍。 */
.qa-icon {
  width: 80rpx;
  height: 80rpx;
  border-radius: $radius-md;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
  flex-shrink: 0;
  background: $ink-gradient;
  box-shadow: $ink-edge;
}
.qa-icon-img { width: 38rpx; height: 38rpx; }
.qa-info { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.qa-title { font-size: 30rpx; font-weight: $weight-bold; color: $text-1; }
.qa-desc { font-size: 22rpx; color: $text-3; margin-top: 6rpx; }
.qa-arrow { width: 15rpx; height: 15rpx; flex-shrink: 0; }

.faq-group { margin-bottom: 28rpx; }
/* 分组标题：mono 眉标 + 延伸线（与设置页同语言） */
.group-title {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 0 4rpx $sp-2;
}
.group-index {
  @include mono-index;
}
.group-title-text {
  font-size: $font-sm;
  font-weight: $weight-bold;
  color: $text-1;
  letter-spacing: 1rpx;
}
.group-line {
  flex: 1;
  height: 1rpx;
  background: $border-glass;
}
.faq-list {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  overflow: hidden;
}
.faq-item {
  padding: $sp-4;
  border-bottom: 1rpx solid $border-glass;
  transition: opacity $motion-fast $ease-out, background-color $motion-fast $ease-out;
}
.faq-item:first-child { border-radius: $radius-xl $radius-xl 0 0; }
.faq-item:last-child { border-bottom: none; border-radius: 0 0 $radius-xl $radius-xl; }
/* 展开项：整行底色微沉，状态变化可被余光感知 */
.faq-item.is-open { background: $bg-muted; }

.faq-q { display: flex; align-items: center; }
/* mono 序号：问题列表排成「目录」的质感来源。
   展开时序号变深——「这一条正开着」用最轻的手段提示 */
.faq-q-index {
  font-family: $font-mono;
  font-size: $font-xs;
  font-weight: $weight-bold;
  color: $text-4;
  margin-right: $sp-2;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  transition: color $motion-fast $ease-out;
}
.faq-item.is-open .faq-q-index { color: $ink; }
.faq-q-text {
  font-size: $font-md;
  color: $ink;
  font-weight: $weight-medium;
  flex: 1;
  padding-right: $sp-3;
  line-height: 1.45;
  /* 展开时问题加粗：读者扫到「哪条开着」不需要看图标 */
  transition: font-weight $motion-fast $ease-out;
}
.faq-item.is-open .faq-q-text { font-weight: $weight-bold; }

/* 展开钮：从「裸图标」升级为有形态的圆钮。
   收起 = 描边圆 + 黑加号（安静的存在）；展开 = 黑材质圆 + 白减号（状态锚点）。
   图标在 24 网格里主体约 19，容器 48rpx 时视觉尺寸约 24rpx。 */
.faq-toggle {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  border: 1rpx solid rgba(26, 26, 26, 0.10);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-sizing: border-box;
  transition: background $motion-base $ease-out, border-color $motion-base $ease-out;
}
.faq-toggle-icon { width: 24rpx; height: 24rpx; display: block; }
/* v32：展开态的黑材质改走 $ink-gradient + $ink-edge（同值，与 about/profile 同源；
   原实现是 hand-copied 的 linear-gradient(180deg,...) + 双内亮边 + 落影 ——
   全站 8+ 处拷贝已统一为斜向 155°，本页是漏网的一处）。 */
.faq-toggle.on {
  background: $ink-gradient;
  border-color: transparent;
  box-shadow: $ink-edge, 0 3rpx 8rpx rgba(26, 26, 26, 0.20);
}

/* 答案展开/收起：常驻 DOM，max-height 由内联 style 驱动（见模板注释）。
   高度上限 600rpx 覆盖最长答案（实测最长约 7 行 ≈ 330rpx，余量充足）；
   上限不能过大，否则收起时「高度从 600 走到实际内容高度」这段不可见位移
   会吃掉前半段过渡，观感像卡一下才动。透明度同步过渡，避免文字边缘先暴露。
   收起时透明度先走完（0.24s < 0.34s），文字淡出后高度再合拢，更干净。 */
.faq-a-wrap {
  max-height: 0;
  opacity: 0;
  overflow: hidden;
  transition:
    max-height 0.34s cubic-bezier(0.22, 0.61, 0.36, 1),
    opacity 0.24s ease-out;
}

/* 答案：不套卡、不加竖线、不做凹陷——克制即质感。
   一条 hairline 分开问与答，缩进与问题文字起点对齐，
   剩下的全交给排版：字号小一档、行高放松、颜色退一档。
   层级靠「问题在上、粗体；答案在下、更轻」的自然阅读顺序承担。 */
.faq-a {
  margin-top: 20rpx;
  margin-left: 36rpx;
  padding-top: 20rpx;
  border-top: 1rpx solid $border-glass;
}
/* v32：行高 1.8 → $reading-line(1.75)，与隐私政策/协议的正文同一档。
   可读性区间是 1.6~1.75，1.8 偏松、密集答案会散架。
   ⚠️ 字号**保持 26rpx 不动**：本页答案比法务页正文低一档是有意的层级差
   （问题 28rpx → 答案 26rpx 退一档），且 .faq-a-wrap 的 maxHeight
   是按最长答案 ~7 行 × 26rpx 估的 600rpx，加大会顶到上限。
   只收敛行高，不改设计意图。 */
.faq-a-text {
  display: block;
  font-size: 26rpx;
  color: $text-muted;
  line-height: $reading-line;
}

</style>
