<template>
  <view class="page">
    <!-- 面试类型选择 -->
    <view class="form-section">
      <text class="form-label">面试类型</text>
      <view class="type-tabs">
        <view
          v-for="item in interviewTypes"
          :key="item.value"
          class="type-tab"
          :class="{ active: form.interview_type === item.value }"
          @click="form.interview_type = item.value"
        >
          {{ item.label }}
        </view>
      </view>
    </view>

    <!-- 目标岗位 -->
    <view class="form-section">
      <text class="form-label">目标岗位/专业</text>
      <view class="position-selector" @click="showPositionPicker = true">
        <text :class="['position-text', { placeholder: !form.position_name }]">
          {{ form.position_name || '请选择岗位' }}
        </text>
        <text class="arrow">›</text>
      </view>
      <!-- 热门岗位标签 -->
      <view class="hot-tags">
        <text
          v-for="pos in hotPositions"
          :key="pos"
          class="hot-tag"
          @click="selectPosition(pos)"
        >{{ pos }}</text>
      </view>
    </view>

    <!-- 难度选择 -->
    <view class="form-section">
      <text class="form-label">难度等级</text>
      <view class="difficulty-options">
        <view
          v-for="item in difficulties"
          :key="item.value"
          class="difficulty-option"
          :class="{ active: form.difficulty === item.value }"
          @click="form.difficulty = item.value"
        >
          <text class="diff-label">{{ item.label }}</text>
          <text class="diff-desc">{{ item.desc }}</text>
        </view>
      </view>
    </view>

    <!-- 轮次设置 -->
    <view class="form-section">
      <view class="form-row">
        <text class="form-label">面试轮次</text>
        <view class="stepper">
          <text class="step-btn" @click="changeRounds(-1)">-</text>
          <text class="step-value">{{ form.total_rounds }}</text>
          <text class="step-btn" @click="changeRounds(1)">+</text>
        </view>
      </view>
    </view>

    <!-- 回答方式 -->
    <view class="form-section">
      <view class="form-row">
        <text class="form-label">语音回答</text>
        <switch :checked="form.answer_mode === 'voice'" @change="toggleAnswerMode" color="#5B8FF9" />
      </view>
      <text class="form-hint">开启后可按住说话，AI实时识别文字</text>
    </view>

    <!-- 计时开关 -->
    <view class="form-section">
      <view class="form-row">
        <text class="form-label">每题计时</text>
        <switch :checked="form.timer_enabled" @change="form.timer_enabled = !form.timer_enabled" color="#5B8FF9" />
      </view>
    </view>

    <!-- 底部开始按钮 -->
    <view class="footer">
      <view class="estimate">预计用时 {{ form.total_rounds * 3 }} 分钟</view>
      <view class="btn-primary start-btn" :class="{ disabled: !canStart }" @click="startInterview">
        开始面试
      </view>
    </view>

    <!-- 岗位选择弹窗 -->
    <u-popup v-model="showPositionPicker" mode="bottom" border-radius="24">
      <view class="picker-content">
        <view class="picker-header">
          <text class="picker-title">选择岗位</text>
          <text class="picker-close" @click="showPositionPicker = false">关闭</text>
        </view>
        <u-search v-model="searchKeyword" placeholder="搜索岗位" :show-action="false" />
        <scroll-view scroll-y class="position-list">
          <view
            v-for="pos in filteredPositions"
            :key="pos._id"
            class="position-item"
            @click="selectPosition(pos.name)"
          >
            <text class="pos-name">{{ pos.name }}</text>
            <text class="pos-category">{{ pos.category }}</text>
          </view>
        </scroll-view>
      </view>
    </u-popup>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useInterviewStore } from '@/store/modules/interview'
import { getPositions } from '@/api/position'

const interviewStore = useInterviewStore()

const interviewTypes = [
  { label: '专升本', value: '专升本' },
  { label: '考研复试', value: '考研复试' },
  { label: '校园招聘', value: '校招' },
  { label: '社会招聘', value: '社招' },
  { label: '自定义', value: '自定义' }
]

const difficulties = [
  { value: 'easy', label: '简单', desc: '基础友好' },
  { value: 'medium', label: '中等', desc: '兼顾深度' },
  { value: 'hard', label: '困难', desc: '压力挑战' }
]

const hotPositions = ['Java开发', '前端开发', '产品经理', '新媒体运营', '会计学', '计算机科学与技术']

const form = ref({
  interview_type: '校招',
  position_id: '',
  position_name: '',
  difficulty: 'medium',
  total_rounds: 8,
  answer_mode: 'voice',
  timer_enabled: false
})

const showPositionPicker = ref(false)
const searchKeyword = ref('')
const positions = ref([])

const filteredPositions = computed(() => {
  if (!searchKeyword.value) return positions.value
  return positions.value.filter(p => p.name.includes(searchKeyword.value))
})

const canStart = computed(() => !!form.value.position_name)

const changeRounds = (delta) => {
  const next = form.value.total_rounds + delta
  if (next >= 3 && next <= 20) form.value.total_rounds = next
}

const toggleAnswerMode = (e) => {
  form.value.answer_mode = e.detail.value ? 'voice' : 'text'
}

const selectPosition = (name) => {
  form.value.position_name = name
  const pos = positions.value.find(p => p.name === name)
  form.value.position_id = pos?._id || ''
  showPositionPicker.value = false
}

const startInterview = async () => {
  if (!canStart.value) {
    uni.showToast({ title: '请选择目标岗位', icon: 'none' })
    return
  }
  try {
    uni.showLoading({ title: '正在准备面试...' })
    const payload = { ...form.value }
    // 若来自"自定义题目"，携带题目进入面试
    const custom = uni.getStorageSync('current_custom_questions')
    if (custom) {
      try {
        payload.custom_questions = JSON.parse(custom)
        payload.position_name = payload.custom_questions.position_name || payload.position_name
      } catch (e) { /* 忽略解析异常 */ }
      uni.removeStorageSync('current_custom_questions')
    }
    await interviewStore.startInterview(payload)
    interviewStore.answerMode = payload.answer_mode
    uni.hideLoading()
    uni.redirectTo({ url: '/pages/interview/index' })
  } catch (e) {
    uni.hideLoading()
    console.error('创建面试失败', e)
  }
}

onMounted(async () => {
  // 支持从"自定义题目"页直接带入岗位名称
  const custom = uni.getStorageSync('current_custom_questions')
  if (custom) {
    try {
      const item = JSON.parse(custom)
      form.value.position_name = item.position_name || ''
    } catch (e) { /* ignore */ }
  }
  try {
    const res = await getPositions({})
    positions.value = res || []
  } catch (e) {
    console.error('加载岗位失败', e)
  }
})
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; padding-bottom: 200rpx; }
.form-section { background: #fff; border-radius: 16rpx; padding: 28rpx; margin-bottom: 20rpx; }
.form-label { font-size: 28rpx; font-weight: 600; color: #1a1a1a; display: block; margin-bottom: 20rpx; }
.form-row { display: flex; justify-content: space-between; align-items: center; }
.form-hint { font-size: 22rpx; color: #999; margin-top: 12rpx; }
.type-tabs { display: flex; flex-wrap: wrap; gap: 16rpx; }
.type-tab { padding: 14rpx 28rpx; border-radius: 32rpx; background: #f5f6fa; font-size: 26rpx; color: #666; }
.type-tab.active { background: #5B8FF9; color: #fff; }
.position-selector { display: flex; justify-content: space-between; align-items: center; padding: 20rpx 0; border-bottom: 1rpx solid #f0f0f0; }
.position-text { font-size: 30rpx; color: #1a1a1a; }
.position-text.placeholder { color: #ccc; }
.arrow { font-size: 36rpx; color: #ccc; }
.hot-tags { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 20rpx; }
.hot-tag { padding: 10rpx 20rpx; background: #f0f5ff; border-radius: 24rpx; font-size: 22rpx; color: #5B8FF9; }
.difficulty-options { display: flex; gap: 16rpx; }
.difficulty-option { flex: 1; padding: 20rpx; border-radius: 12rpx; border: 2rpx solid #eee; text-align: center; }
.difficulty-option.active { border-color: #5B8FF9; background: #f0f5ff; }
.diff-label { font-size: 28rpx; font-weight: 600; color: #1a1a1a; display: block; }
.diff-desc { font-size: 22rpx; color: #999; margin-top: 6rpx; display: block; }
.stepper { display: flex; align-items: center; }
.step-btn { width: 56rpx; height: 56rpx; border-radius: 50%; background: #f5f6fa; display: flex; align-items: center; justify-content: center; font-size: 32rpx; color: #666; }
.step-value { width: 80rpx; text-align: center; font-size: 30rpx; font-weight: 600; }
.footer { position: fixed; bottom: 0; left: 0; right: 0; padding: 20rpx 24rpx 40rpx; background: #fff; box-shadow: 0 -2rpx 12rpx rgba(0,0,0,0.04); }
.estimate { text-align: center; font-size: 24rpx; color: #999; margin-bottom: 16rpx; }
.start-btn { height: 88rpx; display: flex; align-items: center; justify-content: center; }
.start-btn.disabled { opacity: 0.5; }
.picker-content { padding: 24rpx; max-height: 80vh; }
.picker-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20rpx; }
.picker-title { font-size: 32rpx; font-weight: 600; }
.picker-close { font-size: 28rpx; color: #999; }
.position-list { max-height: 60vh; }
.position-item { display: flex; justify-content: space-between; align-items: center; padding: 24rpx 0; border-bottom: 1rpx solid #f5f5f5; }
.pos-name { font-size: 28rpx; color: #1a1a1a; }
.pos-category { font-size: 22rpx; color: #999; }
</style>
