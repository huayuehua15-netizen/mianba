<template>
  <view class="page">
    <!-- 自定义导航栏：与全站一致（避让微信胶囊） -->
    <view class="nav" :style="navBarStyle">
      <view class="nav-side nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <view class="nav-center">
        <text class="nav-title">隐私政策</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <view class="content">
      <!-- 页头 -->
      <view class="head">
        <text class="head-title">隐私政策</text>
        <text class="head-meta">最近更新：{{ updatedAt }}</text>
      </view>

      <text class="lead">
        「我的面试小屋」是一款模拟面试练习工具。我们只收集为你提供练习与评分所必需的信息，
        不贩卖、不出租你的任何数据。下面是完整的说明。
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

      <!-- 联系方式：指向真实的客服入口，而不是留一个没人看的邮箱 -->
      <view class="contact-card">
        <text class="contact-title">还有疑问？</text>
        <text class="contact-desc">在「帮助与反馈」页可以直接联系微信客服，工作日 9:00 - 21:00。</text>
        <view class="contact-btn" hover-class="hover-press" @click="goHelp">
          <text class="contact-btn-text">前往帮助与反馈</text>
        </view>
      </view>

      <text class="footnote">本政策适用于「我的面试小屋」微信小程序。继续使用即表示你已阅读并理解上述内容。</text>
      <view class="safe-bottom"></view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ICONS } from '@/utils/svg-icons'

/* 更新日期写死成常量：改政策时同步改这里。
   不取 new Date() —— 那样每次打开都显示"今天更新"，等于没有信息量。 */
const updatedAt = '2026 年 9 月 19 日'

const sections = [
  {
    title: '我们收集哪些信息',
    paras: [
      '我们遵循「最少必要」原则，只收集运行本小程序所必需的信息：'
    ],
    items: [
      '微信授权信息：登录时通过微信开放能力获取你的 openid（用于识别账号）。若你授权，还会获取昵称与头像。',
      '你主动填写的内容：昵称、头像、个人简介、教育阶段、目标岗位，以及自定义题目。',
      '面试练习数据：面试记录、你的回答文本、AI 评分与点评报告。',
      '语音数据（仅在开启语音功能时）：录音会经安全通道上传至服务端转写为文字，用于生成面试对话与评分，音频文件转写完成后不长期保存。未开启语音功能时不采集。',
      '设备权限（仅在使用对应功能时申请）：相册/相机用于更换头像（读取你选取或拍摄的图片，图片将上传服务器存储）；麦克风用于语音作答；相册（仅写入）用于保存成绩海报，只写入海报图片、不读取相册内容。拒绝某项授权仅使对应功能不可用，不影响其他功能。',
      '必要的运行信息：用于日志排障的接口错误信息与设备型号，不含你的个人身份标识。'
    ]
  },
  {
    title: '这些信息用来做什么',
    paras: [
      '全部用于实现产品功能本身，不做其他用途：'
    ],
    items: [
      '识别你的账号，让你在不同设备上看到同一份练习记录。',
      '把你的回答交给 AI 生成评分与点评，并据此生成面试报告。',
      '按你选择的目标岗位匹配题目与面试官风格。',
      '统计你的练习进度（场次、时长、连续天数）并展示在「我的」页。'
    ]
  },
  {
    title: '信息的存储与保护',
    paras: [
      '你的数据存储在我们的服务器上，传输过程使用 HTTPS 加密，登录凭证采用带有效期的令牌（token），过期或退出登录后即失效。',
      '接口层对提交内容做类型与长度校验，防止被滥用为文件托管或注入通道。',
      '我们不存储你的微信密码——小程序也无法获取它。'
    ]
  },
  {
    title: '我们如何共享信息',
    paras: [
      '我们不会向任何第三方出售、出租或交换你的个人信息。仅在以下必要情形下会与服务提供方产生数据交互：'
    ],
    items: [
      '微信开放平台：用于微信登录与账号识别（openid）。',
      '云服务商（阿里云）：承载服务器、数据库，以及语音转写与语音合成服务，仅处理为提供服务所必需的数据。',
      'AI 模型服务：你的回答文本会被发送至模型服务以生成评分与点评，仅用于本次生成，不用于训练。'
    ]
  },
  {
    title: '你的权利',
    paras: [
      '你可以随时在「我的 → 设置」中行使以下权利：'
    ],
    items: [
      '查看与修改：在「编辑资料」中修改昵称、头像、简介、教育阶段与目标岗位。',
      '删除：在「隐私与数据 → 清空我的数据」中一键删除全部面试记录与评分报告。该操作不可恢复，删除后云端同步清除。',
      '注销账号：在「隐私与数据 → 注销账号」中删除账号本体，个人资料与全部数据将一并清除且不可恢复；注销后可重新登录并创建新账号。',
      '关闭可选功能：在「互动反馈」中关闭语音播报、震动反馈或面试进度保留。',
      '清除本地缓存：在「隐私与数据 → 存储与缓存」中清理本地数据（不影响账号与云端记录）。'
    ]
  },
  {
    title: '未成年人',
    paras: [
      '本产品面向求职与升学面试练习场景。若你未满 14 周岁，请在监护人陪同下使用，并由监护人阅读并同意本政策后再使用相关功能。'
    ]
  },
  {
    title: '政策的变更',
    paras: [
      '当产品功能或法规要求发生变化时，我们可能更新本政策，并在此页面标注新的更新时间。若涉及对你权利的实质性影响，我们会在小程序内以显著方式提示。'
    ]
  },
  {
    title: '联系我们',
    paras: [
      '如果你对本政策有任何疑问，或希望行使上述权利而操作上遇到困难，可以通过「帮助与反馈」页的微信客服入口联系我们。'
    ]
  }
]

const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}
const goHelp = () => uni.navigateTo({ url: '/pages/help/index' })

/* 导航栏几何（与全站同一套实测逻辑） */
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

/* 导航栏 */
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

/* 页头 */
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

/* 分节 */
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

/* 条目：小圆点 + 文本。圆点用 view 而不是 text ——
   text 是 inline，width/height 不生效（本项目踩过的坑）。 */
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

/* 联系卡 */
.contact-card {
  margin-top: $sp-7;
  background: $bg-fill;
  border-radius: $radius-xl;
  padding: $sp-5;
}
.contact-title {
  display: block;
  font-size: 30rpx;
  font-weight: $weight-bold;
  color: $text-1;
}
.contact-desc {
  display: block;
  margin-top: $sp-2;
  font-size: 26rpx;
  color: $text-2;
  line-height: 1.7;
}
.contact-btn {
  margin-top: $sp-4;
  height: 88rpx;
  border-radius: $radius-btn;
  background: $ink;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
.contact-btn-text {
  font-size: 30rpx;
  font-weight: $weight-bold;
  color: #FFFFFF;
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
