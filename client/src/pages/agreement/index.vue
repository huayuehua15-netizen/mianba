<template>
  <view class="page">
    <!-- 自定义导航栏：与全站一致（避让微信胶囊） -->
    <view class="nav" :style="navBarStyle">
      <view class="nav-side nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <view class="nav-center">
        <text class="nav-title">用户协议</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <view class="content">
      <!-- 页头 -->
      <view class="head">
        <text class="head-title">用户协议</text>
        <text class="head-meta">最近更新：{{ updatedAt }}</text>
      </view>

      <text class="lead">
        欢迎使用我的面试小屋。本协议是你与本小程序运营者之间关于使用本产品服务的约定。
        你开始使用本产品即视为已阅读并同意本协议；数据收集与保护规则另见《隐私政策》。
      </text>

      <view class="section" v-for="(sec, i) in sections" :key="i">
        <text class="sec-num">{{ String(i + 1).padStart(2, '0') }}</text>
        <text class="sec-title">{{ sec.title }}</text>
        <view class="sec-body">
          <text v-for="(p, j) in sec.paras" :key="j" class="para">{{ p }}</text>
          <view v-if="sec.items" class="item-list">
            <view v-for="(it, k) in sec.items" :key="k" class="item">
              <view class="item-dot"></view>
              <text class="item-text">{{ it }}</text>
            </view>
          </view>
        </view>
      </view>

      <text class="footnote">本协议适用于「我的面试小屋」微信小程序。若你不同意本协议的任何条款，请停止使用本产品。</text>
      <view class="safe-bottom"></view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ICONS } from '@/utils/svg-icons'

/* 更新日期写死成常量：改协议时同步改这里（与隐私政策页同一约定）。 */
const updatedAt = '2026 年 9 月 19 日'

const sections = [
  {
    title: '服务性质与范围',
    paras: [
      '「我的面试小屋」是一款学习辅助工具，通过 AI 大模型模拟面试官与你进行多轮对话练习，并生成五维评分报告。',
      '本产品提供的一切评分、点评、建议均为 AI 生成内容，仅供学习参考，不构成任何录用承诺、职业评价、职业规划建议或考试辅导保证。'
    ],
    items: [
      '本产品与微信、任何招聘平台、院校或用人单位均无关联，不代表任何面试官或招聘方的立场。',
      'AI 生成的评分不具有任何官方效力，真实招聘结果取决于招聘方的独立评估。'
    ]
  },
  {
    title: '账号与使用',
    paras: [
      '本产品通过微信授权登录，账号仅限本人使用。你可以随时在「设置」中退出登录或注销账号。'
    ],
    items: [
      '不得提交违反法律法规、危害国家安全、侵犯他人权益的内容（含昵称、头像、简介、题目与作答）。',
      '不得将本产品用于代考、作弊、代写等违背诚实信用原则的用途。',
      '不得利用技术手段批量调用接口、爬取数据或干扰服务正常运行。'
    ]
  },
  {
    title: 'AI 生成内容说明',
    paras: [
      '面试题目、追问、点评与评分由大模型自动生成，可能存在偏差或错误。请结合自身实际情况理性判断，针对性练习。'
    ],
    items: [
      '你对提交的内容（作答、自定义题目、个人资料）合法性负责。',
      '为保障内容安全，你提交的文本与 AI 输出会经过内容安全检测；命中违规的内容会被拒绝并提示修改。'
    ]
  },
  {
    title: '知识产权',
    paras: [
      '本产品的界面设计、题库组织与代码归运营者所有。你在使用中输入的内容（如自定义题目、作答文本）的权利归你本人，运营者仅为提供服务所必需而存储与处理，相关规则见《隐私政策》。'
    ]
  },
  {
    title: '数据的存储与删除',
    paras: [
      '你的面试记录与评分报告存储于运营者服务器，用于跨设备同步与历史回顾。你可以随时行使以下权利（操作路径见《隐私政策》）：'
    ],
    items: [
      '清空我的数据：一键删除全部面试记录与评分报告。',
      '注销账号：删除账号本体与全部数据，操作不可恢复。'
    ]
  },
  {
    title: '免责与责任限制',
    paras: [
      '因不可抗力、基础库变更、第三方服务（云服务、AI 模型服务）中断或升级维护导致服务暂时不可用的，运营者不承担由此产生的损失。',
      '对 AI 生成内容的准确性、完整性不作担保；你因依赖 AI 生成内容做出的决策，由你自行承担相应后果。'
    ]
  },
  {
    title: '协议的变更',
    paras: [
      '产品功能或法规要求变化时，本协议可能随之更新，并在本页面标注更新时间。若变更涉及你的重大权利，我们会在小程序内以显著方式提示。继续使用即视为接受更新后的协议。'
    ]
  },
  {
    title: '联系我们',
    paras: [
      '如果你对本协议有任何疑问，可以通过「帮助与反馈」页的微信客服入口联系我们。'
    ]
  }
]

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

/* 导航栏几何（与隐私政策页同一套实测逻辑） */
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
const navBarStyle = computed(() => ({
  paddingTop: navMetrics.value.statusBar + 'px',
  paddingRight: navMetrics.value.capsuleGap + 'px'
}))
/* v30：模块级同步初始化，保证首帧几何就是真值（见 about 页同处注释）。
   原先放 onMounted → 首帧用兜底值 → 整页"跳一下"、转场留错位残影。 */
initNavMetrics()
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: $bg-page;
}

/* 导航栏（与隐私政策页同款） */
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 0;
  padding-bottom: $sp-2;
  background: $bg-page;
  box-sizing: border-box;
  position: relative;
}
.nav-side {
  /* v30：热区 64→88rpx（32pt→44pt，微信可点元素建议值）。
     只放大热区，.nav-back-icon 仍是 44rpx —— 视觉零变化，纯可用性修复。 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 $sp-3;
  box-sizing: border-box;
  height: 88rpx;
}
.nav-left { justify-content: flex-start; padding-left: 0; }
.nav-right { width: 56rpx; flex-shrink: 0; }
.nav-back-icon { width: 44rpx; height: 44rpx; display: block; }
.nav-center {
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.nav-title {
  font-size: 34rpx;
  font-weight: $weight-heavy;
  color: $text-1;
  letter-spacing: -0.5rpx;
}

.content { padding: $sp-4 $page-padding 0; }

.head { padding: $sp-3 0 $sp-5; }
.head-title {
  display: block;
  font-size: 56rpx;
  font-weight: $weight-black;
  color: $text-1;
  line-height: 1.1;
  letter-spacing: -2rpx;
}
.head-meta {
  display: block;
  margin-top: $sp-2;
  font-size: 24rpx;
  color: $text-3;
}

.lead {
  display: block;
  font-size: 28rpx;
  color: $text-2;
  line-height: 1.8;
  padding-bottom: $sp-6;
  border-bottom: 1rpx solid $border-glass;
}

.section { padding: $sp-6 0 0; }
.sec-num {
  display: block;
  font-size: 22rpx;
  font-weight: $weight-bold;
  color: $text-4;
  font-variant-numeric: tabular-nums;
  letter-spacing: 1rpx;
}
.sec-title {
  display: block;
  margin-top: 6rpx;
  font-size: 34rpx;
  font-weight: $weight-heavy;
  color: $text-1;
  line-height: 1.3;
  letter-spacing: -0.5rpx;
}
.sec-body { margin-top: $sp-3; }
.para {
  display: block;
  font-size: 28rpx;
  color: $text-2;
  line-height: 1.85;
  margin-bottom: $sp-3;
}
.para:last-child { margin-bottom: 0; }

.item-list { margin-top: $sp-2; }
.item {
  display: flex;
  align-items: flex-start;
  margin-bottom: $sp-3;
}
.item-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: $ink;
  flex-shrink: 0;
  margin-top: 18rpx;
  margin-right: $sp-3;
}
.item-text {
  flex: 1;
  font-size: 28rpx;
  color: $text-2;
  line-height: 1.85;
}

.footnote {
  display: block;
  margin-top: $sp-5;
  font-size: 22rpx;
  color: $text-3;
  line-height: 1.7;
}
.safe-bottom { height: calc(#{$sp-7} + env(safe-area-inset-bottom)); }
</style>
