<template>
  <!-- 模型接入（BYOK，2026-12 开源版）
       版面意图：延续设置页「纸本目录」语言——分组序号 + 发丝线 + 凹槽输入，
       不引入新构图。页面的核心叙事只有一句：**你的 key 只存在本机**，
       因此隐私说明放在表单正上方，是内容而不是脚注。 -->
  <view class="page" :style="pageStyle">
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
        <text class="pg-nav-title">模型接入</text>
      </view>
      <view class="pg-nav-side pg-nav-right"></view>
    </view>
    <view class="pg-nav-hold" :style="navHoldStyle">
      <view class="pg-nav-hold-inner"></view>
    </view>

    <view class="content">
      <view class="masthead">
        <text class="mast-kicker">LLM SETUP</text>
        <text class="mast-ver">{{ byokMode ? 'BYOK' : 'FREE × ' + (freeRemaining >= 0 ? freeRemaining : '—') }}</text>
      </view>

      <!-- ① 免费体验额度 -->
      <view class="menu-group">
        <view class="group-title">
          <text class="group-index">01</text>
          <text class="group-title-text">免费体验</text>
          <view class="group-line"></view>
        </view>
        <view class="quota-row">
          <view class="quota-left">
            <text class="quota-num">{{ freeRemaining >= 0 ? freeRemaining : '—' }}</text>
            <text class="quota-unit">场</text>
          </view>
          <view class="quota-desc-wrap">
            <text class="quota-desc">内置模型免费体验共 5 场（含题目语音播报与语音作答识别），创建一场模拟面试扣 1 场，用完不自动恢复。</text>
          </view>
        </view>
        <text class="quota-note">{{ byokMode ? '已接入自己的模型：不再消耗免费场次，可不限次使用' : '这 5 场用完后，在下方填入自己的 API Key 即可继续无限使用' }}</text>
      </view>

      <!-- ② 接入自己的模型 -->
      <view class="menu-group">
        <view class="group-title">
          <text class="group-index">02</text>
          <text class="group-title-text">接入你的模型</text>
          <view class="group-line"></view>
        </view>

        <!-- 隐私承诺：这是本页最重要的一句话，放表单正上方 -->
        <view class="privacy-card">
          <text class="privacy-text">你的 API Key 只保存在本机（不存进数据库）；每次请求经 HTTPS 随请求头发给服务器，仅在本次请求中即时转发给模型厂商，用完即弃。服务器不存储、不写日志，开发者看不到你的密钥，也不会泄露。</text>
        </view>

        <!-- 厂商选择 -->
        <view class="chip-track">
          <view
            v-for="p in presets"
            :key="p.id"
            class="chip"
            :class="{ active: form.provider === p.id }"
            hover-class="hover-press"
            @click="selectProvider(p.id)"
          >
            <text class="chip-text">{{ p.label }}</text>
          </view>
        </view>
        <text class="preset-hint">{{ currentPresetHint }}</text>

        <!-- Base URL：仅自定义通道 -->
        <view v-if="form.provider === 'custom'" class="field">
          <text class="field-label">Base URL</text>
          <input
            class="field-input"
            :value="form.base_url"
            placeholder="https://…  OpenAI 兼容接口地址"
            placeholder-class="field-placeholder"
            @input="(e) => form.base_url = e.detail.value"
          />
        </view>

        <view class="field">
          <text class="field-label">API Key</text>
          <input
            class="field-input"
            :value="form.api_key"
            password
            placeholder="填入你在该平台创建的密钥"
            placeholder-class="field-placeholder"
            @input="(e) => form.api_key = e.detail.value"
          />
        </view>

        <view class="field">
          <text class="field-label">模型名</text>
          <input
            class="field-input"
            :value="form.model"
            :placeholder="modelPlaceholder"
            placeholder-class="field-placeholder"
            @input="(e) => form.model = e.detail.value"
          />
        </view>

        <view class="btn-track">
          <view class="btn ghost" hover-class="hover-press" @click="onTest">
            <text class="btn-ghost-text">{{ testing ? '测试中…' : '测试连接' }}</text>
          </view>
          <view class="btn solid" hover-class="hover-press" @click="onSave">
            <text class="btn-solid-text">保存并启用</text>
          </view>
        </view>
        <text v-if="activeLabel" class="active-line">当前已接入：{{ activeLabel }}</text>
      </view>

      <!-- ③ 语音服务（题目播报 + 语音作答识别） -->
      <view class="menu-group">
        <view class="group-title">
          <text class="group-index">03</text>
          <text class="group-title-text">语音服务</text>
          <view class="group-line"></view>
        </view>

        <!-- 百炼：同一把 Key 既能对话也能出语音，默认帮你打开 -->
        <view v-if="sameKeyVoice" class="switch-row" hover-class="hover-press" @click="form.voice_off = !form.voice_off">
          <view class="menu-text-wrap">
            <text class="menu-text">语音也用这把百炼 Key</text>
            <text class="menu-desc">{{ form.voice_off ? '已关闭：题目播报与识别仍走服务器内置语音通道' : '已开启：对话、播报、识别全部消耗你自己的百炼额度' }}</text>
          </view>
          <view class="switch" :class="{ on: !form.voice_off }"><view class="switch-dot"></view></view>
        </view>

        <!-- 其它厂商：本项目语音实现是 DashScope 协议，需另给一把百炼 Key -->
        <template v-else>
          <view class="field">
            <text class="field-label">百炼 Key（选填）</text>
            <input
              class="field-input"
              :value="form.voice.api_key"
              password
              placeholder="留空则语音走服务器内置语音通道"
              placeholder-class="field-placeholder"
              @input="(e) => form.voice.api_key = e.detail.value"
            />
          </view>
          <text class="voice-note">填了这把 Key 后，题目播报（cosyvoice）与语音作答识别（qwen3-asr）都走你自己的百炼额度；不填则语音走服务器内置语音通道（内置免费体验共 5 场模拟面试，不单独另算语音场次）。</text>
        </template>
      </view>

      <!-- ④ 恢复内置 -->
      <view class="menu-group">
        <view class="group-title">
          <text class="group-index">04</text>
          <text class="group-title-text">恢复内置</text>
          <view class="group-line"></view>
        </view>
        <view hover-class="hover-press" class="menu-item" @click="onClear">
          <view class="menu-text-wrap">
            <text class="menu-text">清除我的配置</text>
            <text class="menu-desc">回到内置模型通道（仍消耗免费场次）</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ICONS } from '@/utils/svg-icons'
import { LLM_PRESETS, getLlmConfig, saveLlmConfig, clearLlmConfig } from '@/utils/llm'
import { testLlmConfig } from '@/api/llm'
import { getDailyQuota } from '@/api/interview'

const presets = LLM_PRESETS
const form = ref({ provider: 'deepseek', api_key: '', model: '', base_url: '', voice: { api_key: '' }, voice_off: false })
const testing = ref(false)
const freeRemaining = ref(-1)
const byokMode = ref(false)
const activeLabel = ref('')

const currentPreset = computed(() => presets.find((p) => p.id === form.value.provider) || presets[0])
const currentPresetHint = computed(() => currentPreset.value.hint)
/* 模型输入框的占位文案。
   ⚠️ 这里必须用 computed 而不是把 {{ }} 直接写进 placeholder：
   静态属性不参与模板编译，真浏览器里会把
   "默认 {{ currentPreset.model || '必填' }}，可改" 原样显示到屏幕上（实测踩过）。 */
const modelPlaceholder = computed(() =>
  currentPreset.value.model ? `默认 ${currentPreset.value.model}，可改` : '必填'
)

/* 导航栏几何：与设置页同一套（initNavMetrics 模块级首帧真值，见设置页 v30 注释） */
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
const navHoldStyle = computed(() => ({ paddingTop: navMetrics.value.statusBar + 'px' }))
const pageStyle = computed(() => ({ '--nav-pad-top': navMetrics.value.statusBar + 'px' }))

const backPressed = ref(false)
const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

const selectProvider = (id) => {
  if (form.value.provider === id) return
  const keepKey = form.value.api_key
  // 切厂商时保留语音 Key（不同厂商都可能想复用同一把百炼语音 Key），但重置 voice_off
  form.value = { provider: id, api_key: keepKey, model: '', base_url: '', voice: { api_key: form.value.voice.api_key || '' }, voice_off: false }
}

/* 该厂商的 Key 能否直接用于语音（只有百炼可以） */
const sameKeyVoice = computed(() => !!currentPreset.value.voice_same_key)

const loadState = () => {
  const cfg = getLlmConfig()
  if (cfg) {
    form.value = {
      provider: cfg.provider,
      api_key: cfg.api_key,
      model: cfg.model,
      base_url: cfg.base_url || '',
      voice: { api_key: (cfg.voice && cfg.voice.api_key) || '' },
      voice_off: !!cfg.voice_off
    }
    const p = presets.find((x) => x.id === cfg.provider)
    const voiceTag = sameKeyVoice.value ? (cfg.voice_off ? '' : ' + 语音') : (cfg.voice && cfg.voice.api_key ? ' + 语音' : '')
    activeLabel.value = `${p ? p.label : cfg.provider} · ${cfg.model}${voiceTag}`
  } else {
    activeLabel.value = ''
  }
  byokMode.value = !!cfg
}

const loadQuota = async () => {
  try {
    /* ⚠️ api/request.js 已经把 {code,message,data} 解包成 data 本身再 resolve
       （对照 pages/interview-config 里直接用 q.remaining 的写法）。
       这里曾经写成 res.data.xxx，结果永远 undefined，页面显示「— / -1」——
       真浏览器走查时才发现。 */
    const d = await getDailyQuota() || {}
    if (typeof d.free_interview_remaining === 'number') freeRemaining.value = d.free_interview_remaining
    if (typeof d.byok === 'boolean' && !byokMode.value) byokMode.value = d.byok
  } catch (e) {
    /* 额度拿不到就不展示（— ），不打扰 */
  }
}

/* 组装待校验/待保存的配置；本地先挡一道格式问题，减少一次白跑网络。
   ⚠️ 不要在 cfg 的字面量里引用 cfg 自己（TDZ 会直接抛 ReferenceError），
   所以语音字段是建完对象再挂上去的。 */
const buildConfig = () => {
  const apiKey = (form.value.api_key || '').trim()
  const voiceKey = (form.value.voice.api_key || '').trim()
  const cfg = {
    provider: form.value.provider,
    api_key: apiKey,
    model: (form.value.model || currentPreset.value.model || '').trim(),
    base_url: (form.value.base_url || '').trim(),
    voice_off: !!form.value.voice_off
  }
  if (!cfg.api_key) return { error: '请先填写 API Key' }
  /* 与服务端 llmPresets.checkApiKey 同口径：格式不对的 Key 一旦存进本地，
     之后每个请求都会被 byok 中间件 400 拒绝 —— 提前在这里挡住，
     用户不用先「保存失败」再自己猜哪里填错了。 */
  if (cfg.api_key.length < 8 || cfg.api_key.length > 256 || /\s/.test(cfg.api_key)) {
    return { error: 'API Key 格式不正确（8-256 位，不含空格）' }
  }
  if (cfg.provider === 'custom' && !/^https:\/\/.+/.test(cfg.base_url)) {
    return { error: '自定义通道需填写 https:// 开头的 Base URL' }
  }
  if (!cfg.model) return { error: '请填写模型名' }

  if (sameKeyVoice.value) {
    // 百炼：默认复用对话那把 Key；用户主动关掉则显式传 false，服务端就不再继承
    cfg.voice = cfg.voice_off ? false : { api_key: apiKey }
  } else {
    if (voiceKey && (voiceKey.length < 8 || voiceKey.length > 256 || /\s/.test(voiceKey))) {
      return { error: '语音 Key 格式不正确（8-256 位，不含空格）' }
    }
    // 其它厂商：只有填了百炼 Key 才启用自带语音，否则继续走服务器内置额度
    cfg.voice = voiceKey ? { api_key: voiceKey } : null
    cfg.voice_off = false
  }
  return { cfg }
}

const onTest = async () => {
  if (testing.value) return
  const { error, cfg } = buildConfig()
  if (error) return uni.showToast({ title: error, icon: 'none' })
  testing.value = true
  try {
    /* check_voice：只有本次真的会用到自带语音时才测（否则白烧一次合成）。
       服务端返回 voice.tested / voice.ok，对话通了但语音失败时分开提示 ——
       用户仍然可以正常文字面试，不该报整体失败。 */
    const wantVoice = cfg.voice && cfg.voice !== false && cfg.voice.api_key
    const d = await testLlmConfig(Object.assign({}, cfg, { check_voice: !!wantVoice }))
    const v = (d && d.voice) || {}
    if (wantVoice && v.tested && v.ok === false) {
      uni.showModal({
        title: '对话可用，语音未通过',
        content: (v.message || '语音服务连接失败') + '\n\n你可以先保存：对话与评分正常，题目播报会暂时走服务器额度。',
        showCancel: false,
        confirmText: '知道了'
      })
    } else {
      uni.showToast({ title: wantVoice ? '对话与语音均可用' : '连接成功', icon: 'none' })
    }
  } catch (e) {
    // 服务端已脱敏（不含 key），原文透出便于定位（欠费/模型名错/key 错是三类高频）
    uni.showToast({ title: (e && e.message) || '连接失败，请检查配置', icon: 'none' })
  } finally {
    testing.value = false
  }
}

const onSave = () => {
  const { error, cfg } = buildConfig()
  if (error) return uni.showToast({ title: error, icon: 'none' })
  saveLlmConfig(cfg)
  loadState()
  uni.showToast({ title: '已启用你自己的模型', icon: 'none' })
}

const onClear = () => {
  clearLlmConfig()
  loadState()
  uni.showToast({ title: '已恢复内置模型', icon: 'none' })
}

onMounted(() => {
  initNavMetrics()
  loadState()
  loadQuota()
})
initNavMetrics()
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: $paper;
}

.content {
  padding: 0 40rpx 80rpx;
}

.masthead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 28rpx 8rpx 36rpx;
}
.mast-kicker {
  font-family: $font-mono;
  font-size: 24rpx;
  letter-spacing: 6rpx;
  color: $mauve;
}
.mast-ver {
  font-family: $font-mono;
  font-size: 24rpx;
  color: $verm;
}

.menu-group {
  margin-bottom: 56rpx;
}
.group-title {
  display: flex;
  align-items: center;
  margin-bottom: 28rpx;
}
.group-index {
  font-family: $font-mono;
  font-size: 22rpx;
  color: $verm;
  margin-right: 16rpx;
}
.group-title-text {
  font-size: 34rpx;
  font-weight: 600;
  color: $ink;
  margin-right: 24rpx;
}
.group-line {
  flex: 1;
  height: 1px;
  background: $rule;
}

/* 免费额度：读数 + 说明，票据式对位 */
.quota-row {
  display: flex;
  align-items: center;
  padding: 8rpx 8rpx 0;
}
.quota-num {
  font-family: $font-mono;
  font-size: 88rpx;
  font-weight: 700;
  color: $ink;
  line-height: 1;
}
.quota-unit {
  font-size: 26rpx;
  color: $mauve;
  margin-left: 12rpx;
}
.quota-desc-wrap {
  flex: 1;
  margin-left: 28rpx;
}
.quota-desc {
  font-size: 24rpx;
  line-height: 1.7;
  color: $ink-soft;
}
.quota-note {
  display: block;
  margin-top: 20rpx;
  padding: 0 8rpx;
  font-size: 22rpx;
  color: $mauve;
}

/* 隐私卡：暖次级面（票据语义），不是警示 */
.privacy-card {
  background: $paper-warm;
  border-left: 4rpx solid $verm;
  padding: 24rpx 28rpx;
  margin-bottom: 32rpx;
}
.privacy-text {
  font-size: 24rpx;
  line-height: 1.8;
  color: $ink-soft;
}

/* 厂商 chips：凹槽轨道 + 抽出白卡（与字号档位同一语言） */
.chip-track {
  display: flex;
  flex-wrap: wrap;
  background: $paper-sunken;
  padding: 12rpx;
  border-radius: 20rpx;
  margin-bottom: 16rpx;
}
.chip {
  padding: 14rpx 26rpx;
  border-radius: 14rpx;
  margin: 6rpx;
  background: transparent;
}
.chip.active {
  background: $paper-card;
}
.chip-text {
  font-size: 26rpx;
  color: $ink-soft;
}
.chip.active .chip-text {
  color: $ink;
  font-weight: 600;
}
.preset-hint {
  display: block;
  margin: 0 8rpx 28rpx;
  font-size: 22rpx;
  color: $mauve;
}

/* 字段：凹槽底 + 方圆角 */
.field {
  margin-bottom: 24rpx;
}
.field-label {
  display: block;
  font-size: 24rpx;
  color: $mauve;
  margin: 0 8rpx 12rpx;
}
.field-input {
  background: $paper-sunken;
  border-radius: 16rpx;
  padding: 26rpx 28rpx;
  font-size: 28rpx;
  color: $ink;
}
.field-placeholder {
  color: $ash;
}

/* 按钮：主键墨底反白，次键凹槽 */
.btn-track {
  display: flex;
  margin-top: 12rpx;
}
.btn {
  flex: 1;
  height: 88rpx;
  border-radius: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.btn + .btn {
  margin-left: 20rpx;
}
.btn.solid {
  background: $ink;
}
.btn-solid-text {
  color: $text-on-accent;
  font-size: 28rpx;
  font-weight: 600;
}
.btn.ghost {
  background: $paper-sunken;
}
.btn-ghost-text {
  color: $ink-soft;
  font-size: 28rpx;
}
.active-line {
  display: block;
  margin-top: 24rpx;
  padding: 0 8rpx;
  font-family: $font-mono;
  font-size: 22rpx;
  color: $mauve;
}

.menu-item {
  display: flex;
  align-items: center;
  padding: 26rpx 8rpx;
}
.menu-text-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.menu-text {
  font-size: 30rpx;
  color: $ink;
}
.menu-desc {
  font-size: 22rpx;
  color: $mauve;
  margin-top: 8rpx;
}

.hover-press {
  opacity: 0.72;
}
/* ===== ③ 语音服务：开关行与说明（只用 uni.scss 令牌，不引入新色值） ===== */
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
  padding: 24rpx 0;
  border-top: 1rpx solid $rule;
}

.switch {
  flex: none;
  width: 84rpx;
  height: 48rpx;
  border-radius: 24rpx;
  background: $paper-sunken;
  box-shadow: inset 0 2rpx 4rpx rgba(23, 19, 14, 0.08);
  padding: 4rpx;
  transition: background 0.2s ease;
}

.switch.on {
  background: $verm;
}

.switch-dot {
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  background: $paper-card;
  box-shadow: 0 2rpx 6rpx rgba(23, 19, 14, 0.18);
  transition: transform 0.2s ease;
}

.switch.on .switch-dot {
  transform: translateX(36rpx);
}

.voice-note {
  display: block;
  margin-top: 16rpx;
  font-size: 23rpx;
  line-height: 1.6;
  color: $ink-soft;
}
</style>
