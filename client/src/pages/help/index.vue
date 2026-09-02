<template>
  <view class="page">
    <!-- 顶部导航 -->
    <view class="nav">
      <view class="nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <text class="nav-title">帮助与反馈</text>
      <view class="nav-right"></view>
    </view>

    <view class="content">
      <!-- 页头 -->
      <view class="page-head">
        <text class="head-title">遇到问题了？</text>
        <text class="head-sub">先看看常见问题，不行就直接找我们</text>
      </view>

      <!-- 固定入口：联系客服 + 意见反馈 -->
      <view class="quick-actions glass-panel">
        <!-- open-type=contact 是微信原生「联系客服」会话，真实可用 -->
        <button class="qa-item" open-type="contact" hover-class="hover-press">
          <view class="qa-icon" style="background: #F3EEFF;"><image class="qa-icon-img" :src="ICONS['help-circle']" mode="aspectFit" /></view>
          <view class="qa-info">
            <text class="qa-title">联系微信客服</text>
            <text class="qa-desc">人工在线，工作日 9:00 - 21:00</text>
          </view>
          <text class="qa-arrow">›</text>
        </button>
        <button class="qa-item" open-type="feedback" hover-class="hover-press">
          <view class="qa-icon" style="background: #FFEAF0;"><image class="qa-icon-img" :src="ICONS['edit-pen']" mode="aspectFit" /></view>
          <view class="qa-info">
            <text class="qa-title">意见反馈</text>
            <text class="qa-desc">填写问卷，帮我们做得更好</text>
          </view>
          <text class="qa-arrow">›</text>
        </button>
      </view>

      <!-- 常见问题 -->
      <view class="faq-group">
        <text class="group-title">常见问题</text>
        <view class="faq-list glass-panel">
          <view v-for="(item, idx) in faqs" :key="idx" class="faq-item" @click="toggle(idx)">
            <view class="faq-q">
              <text class="faq-q-text">{{ item.q }}</text>
              <text class="faq-toggle">{{ openIdx === idx ? '−' : '+' }}</text>
            </view>
            <view class="faq-a" v-if="openIdx === idx">
              <text class="faq-a-text">{{ item.a }}</text>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { ICONS } from '@/utils/svg-icons'

const openIdx = ref(-1)
const toggle = (idx) => { openIdx.value = openIdx.value === idx ? -1 : idx }

const faqs = [
  { q: '面试卡顿或一直显示「思考中」？', a: '请先检查网络是否正常。AI 生成回答需要几秒到十几秒，若超过 30 秒无响应，可点击「重新提问」或退出后重试。连续多次失败请稍后再试。' },
  { q: '语音播报 / 语音作答用不了？', a: '语音能力依赖「微信同声传译」插件，需小程序管理员在公众平台开通插件服务后才会生效。未开通时系统会自动降级为纯文字作答，不影响面试流程。' },
  { q: '面试中途退出，进度会丢吗？', a: '不会。开启「保留面试进度」后，中途退出会自动保存当前进度，下次进入面试页可继续作答。该开关在「我的 → 设置 → 互动反馈」中可随时关闭。' },
  { q: '评分报告要多久生成？', a: '面试结束后 AI 需要逐个回顾你的作答并评分，通常需要 10-30 秒。若报告还没准备好，页面会提示重试；生成完毕后会自动展示。' },
  { q: '如何彻底删除我的数据？', a: '在「我的 → 设置 → 隐私与数据 → 清空我的数据」可一键删除全部面试记录与评分报告，该操作不可恢复，删除后云端同步清除。' },
  { q: '我的得分为什么这么低 / 分数怎么算？', a: '报告从表达逻辑、专业深度、应变能力、语言流畅度、结构完整性五个维度评分，由 AI 结合你的实际作答综合给出。具体维度得分与评语见报告页，可针对性练习提升。' }
]

// 页面栈没有上一页时兜底回 tab 页
const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}
</script>

<style lang="scss" scoped>
.page { min-height: 100vh; background: $bg-page; }

.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(var(--status-bar-height) + 16rpx) 24rpx 16rpx;
  background: $bg-page;
}
.nav-left { width: 56rpx; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-start; }
.nav-back-icon { width: 44rpx; height: 44rpx; display: block; }
.nav-title { font-size: 34rpx; font-weight: $weight-bold; color: $ink; }
.nav-right { width: 56rpx; flex-shrink: 0; }

.content { padding: 12rpx 32rpx 48rpx; }

.page-head { padding: 24rpx 8rpx 32rpx; }
.head-title {
  display: block;
  font-family: $font-serif;
  font-size: 56rpx;
  font-weight: $weight-black;
  color: $ink;
  letter-spacing: -1rpx;
  line-height: 1.1;
}
.head-sub { display: block; font-size: 24rpx; color: $text-3; margin-top: 12rpx; }

/* 快捷联系入口：button 默认样式清零 */
.quick-actions { border-radius: $radius-lg; overflow: hidden; margin-bottom: 32rpx; }
.qa-item {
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
.qa-item:last-child { border-bottom: none; }
.qa-item::after { border: none; }
.qa-item:active { background: rgba(200, 182, 255, 0.1); }
.qa-icon {
  width: 88rpx;
  height: 88rpx;
  border-radius: 28rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
  flex-shrink: 0;
}
.qa-icon-img { width: 44rpx; height: 44rpx; }
.qa-info { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.qa-title { font-size: 30rpx; font-weight: $weight-semibold; color: $ink; }
.qa-desc { font-size: 22rpx; color: $text-3; margin-top: 6rpx; }
.qa-arrow { font-size: 36rpx; color: $text-4; flex-shrink: 0; }

.faq-group { margin-bottom: 28rpx; }
.group-title {
  display: block;
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: $text-3;
  letter-spacing: 2rpx;
  padding: 0 8rpx 12rpx;
}
.glass-list { border-radius: $radius-lg; overflow: hidden; }
.faq-item { padding: 28rpx; border-bottom: 1rpx solid $border-glass; }
.faq-item:last-child { border-bottom: none; }
.faq-item:active { background: rgba(200, 182, 255, 0.08); }
.faq-q { display: flex; align-items: center; justify-content: space-between; }
.faq-q-text { font-size: 28rpx; color: $ink; font-weight: $weight-medium; flex: 1; padding-right: 16rpx; }
.faq-toggle { font-size: 32rpx; color: $accent; width: 32rpx; text-align: center; flex-shrink: 0; }
.faq-a { margin-top: 16rpx; }
.faq-a-text {
  font-size: 26rpx;
  color: $text-2;
  line-height: 1.7;
  background: $accent-soft;
  border-radius: $radius-sm;
  padding: 20rpx 24rpx;
}

.hover-press { opacity: 0.7; }
</style>