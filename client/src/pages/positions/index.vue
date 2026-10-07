<template>
  <view class="page">
    <!-- 页头 -->
    <view class="page-head">
      <view class="page-head-main">
        <text class="page-head-title">选择岗位</text>
        <view class="page-head-rule"></view>
        <text class="page-head-meta">{{ list.length > 0 ? `共 ${list.length} 个岗位 · 题库 ${totalQuestions} 道` : '搜索或浏览岗位' }}</text>
      </view>
    </view>

    <!-- 搜索框 -->
    <view class="search-bar">
      <image class="search-icon" :src="ICONS['search']" mode="aspectFit" />
      <input
        v-model="keyword"
        class="search-input"
        placeholder="搜索岗位"
        placeholder-style="color: #C8C8C8"
        confirm-type="search"
        @confirm="loadData"
        @input="onInput"
      />
      <view v-if="keyword" class="search-clear" hover-class="hover-press" @click="clearKeyword">
        <view class="search-clear-bar search-clear-bar-1"></view>
        <view class="search-clear-bar search-clear-bar-2"></view>
      </view>
    </view>

    <!-- 分类 -->
    <scroll-view class="category-tabs" scroll-x show-scrollbar="false">
      <view class="category-inner">
        <text
          v-for="cat in categories"
          :key="cat"
          class="chip"
          :class="{ active: category === cat }"
          hover-class="hover-press"
          @click="selectCategory(cat)"
        >{{ cat }}</text>
      </view>
    </scroll-view>

    <!-- 列表 -->
    <view class="position-list" v-if="list.length > 0">
      <view
        class="position-item"
        v-for="(pos, idx) in list"
        :key="pos._id"
        hover-class="pos-press"
        @click="selectPosition(pos)"
      >
        <!-- 序号：大号描边数字，是列表的编辑式「目录」灵魂 -->
        <text class="pos-index">{{ String(idx + 1).padStart(2, '0') }}</text>
        <view class="pos-main">
          <view class="pos-head">
            <text class="pos-name">{{ pos.name }}</text>
            <!-- 题库量：必须写明「题库」，否则会与「面试轮次」混淆 ——
                 用户看到「30题」会以为这场面试要问 30 道，实际面试默认只问 8 轮，
                 30 是这个岗位背后可抽题的储备量 -->
            <text class="pos-count" v-if="pos.question_count"><text class="pos-count-label">题库</text>{{ pos.question_count }}</text>
          </view>
          <text class="pos-desc" v-if="pos.description">{{ pos.description }}</text>
          <!-- 技能标签条：把后端 key_skills 露出来，信息密度 ↑，不再是光秃秃一行 -->
          <view class="pos-skills" v-if="pos.key_skills && pos.key_skills.length">
            <text
              class="pos-skill"
              v-for="(skill, si) in pos.key_skills.slice(0, 4)"
              :key="si"
            >{{ skill }}</text>
            <text class="pos-skill pos-skill-more" v-if="pos.key_skills.length > 4">+{{ pos.key_skills.length - 4 }}</text>
          </view>
          <view class="pos-foot">
            <text v-if="pos.category" class="pos-cat">{{ pos.category }}</text>
            <view class="pos-go">
              <view class="pos-go-line"></view>
              <view class="pos-go-arrow">
                <image class="pos-go-icon" :src="ICONS['arrow-up']" mode="aspectFit" />
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 失败态 -->
    <view v-else-if="loadError" class="state-block">
      <text class="state-title">加载失败</text>
      <text class="state-tip">请检查网络后重试</text>
      <view class="retry-btn" @click="loadData">重新加载</view>
    </view>
    <empty-state v-else-if="!loading" text="没有找到相关岗位" />
    <view v-else class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getPositions } from '@/api/position'
import { ICONS } from '@/utils/svg-icons'

const keyword = ref('')
const category = ref('全部')
const list = ref([])
const loading = ref(true)
const loadError = ref(false)
const categories = ['全部', '技术', '产品', '运营', '市场', '专升本专业', '考研专业']

/* 题量合计：纯展示用，给「这个库有多大」一个具体体感 */
const totalQuestions = computed(() =>
  list.value.reduce((sum, p) => sum + (Number(p.question_count) || 0), 0)
)

let inputTimer = null
const onInput = () => {
  if (inputTimer) clearTimeout(inputTimer)
  inputTimer = setTimeout(() => loadData(), 300)
}
const clearKeyword = () => { keyword.value = ''; loadData() }

const loadData = async () => {
  if (inputTimer) { clearTimeout(inputTimer); inputTimer = null }
  try {
    loading.value = true
    loadError.value = false
    const params = {}
    if (keyword.value.trim()) params.keyword = keyword.value.trim()
    if (category.value && category.value !== '全部') params.category = category.value
    list.value = await getPositions(params) || []
  } catch (e) {
    loadError.value = true
    list.value = []
  } finally {
    loading.value = false
  }
}

const selectCategory = (cat) => { category.value = cat; loadData() }

const selectPosition = (pos) => {
  uni.$emit('positionSelected', { name: pos.name, id: pos._id })
  uni.navigateBack()
}

onMounted(loadData)
onUnmounted(() => { if (inputTimer) clearTimeout(inputTimer) })
</script>

<style lang="scss" scoped>
.page {
  padding: 24rpx 48rpx calc(48rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  background: #FFFFFF;
  box-sizing: border-box;
}
.page::before { display: none; }

/* 页头 */
.page-head { margin-bottom: 32rpx; }
.page-head-title {
  font-size: 56rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1.1;
  letter-spacing: -2rpx;
  display: block;
}
/* 短规则线：编辑式页头的标志性分隔，比一条满宽细线更考究 */
.page-head-rule {
  width: 56rpx;
  height: 4rpx;
  background: #1A1A1A;
  border-radius: 2rpx;
  margin: 20rpx 0 16rpx;
}
.page-head-meta {
  display: block;
  font-family: $font-mono;
  font-size: 22rpx;
  font-weight: $weight-medium;
  color: #A6A6A6;
  letter-spacing: 0.5rpx;
  font-variant-numeric: tabular-nums;
}

/* 搜索框：受光内亮边 + 浅填充，比纯灰底多一层「被嵌入」的精致 */
.search-bar {
  display: flex;
  align-items: center;
  height: 92rpx;
  padding: 0 28rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-pill;
  background: #F5F5F5;
  box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, 0.9), inset 0 -1rpx 2rpx rgba(26, 26, 26, 0.03);
}
.search-icon {
  width: 36rpx;
  height: 36rpx;
  margin-right: 16rpx;
  opacity: 0.5;
}
.search-input {
  flex: 1;
  font-size: 28rpx;
  color: #1A1A1A;
}
.search-clear {
  width: 36rpx;
  height: 36rpx;
  position: relative;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.search-clear-bar {
  position: absolute;
  width: 24rpx;
  height: 2rpx;
  background: #888888;
  border-radius: 1rpx;
}
.search-clear-bar-1 { transform: rotate(45deg); }
.search-clear-bar-2 { transform: rotate(-45deg); }

/* 分类 chip */
.category-tabs {
  white-space: nowrap;
  margin-bottom: 28rpx;
}
.category-inner {
  display: inline-flex;
  gap: 16rpx;
  padding: 4rpx 0;
}
/* 分类 chip：选中态由全局 .chip.active 提供（黑底白字），
 * 本页只补一个「按下回弹」的触感，让横滑选择有按下去的实感 */
.chip { flex-shrink: 0; }
.chip:active { transform: scale(0.94); }

/* 岗位列表 */
.position-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.position-item {
  position: relative;
  padding: 30rpx 28rpx 26rpx 22rpx;
  display: flex;
  align-items: flex-start;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  overflow: hidden;
  transition: transform 0.18s cubic-bezier(0.22, 0.61, 0.36, 1), border-color 0.18s ease;
}
/* 卡片顶部发丝高光：极浅的一道亮线，是「纸面被光扫过」的质感来源 */
.position-item::before {
  content: '';
  position: absolute;
  top: 0;
  left: 24rpx;
  right: 24rpx;
  height: 1rpx;
  background: linear-gradient(90deg, transparent, rgba(26, 26, 26, 0.10), transparent);
  pointer-events: none;
}
.pos-press {
  transform: scale(0.97);
  border-color: $border-glass-strong;
}
/* 序号：大号描边数字 + 极浅填充兜底（-webkit-text-stroke 在部分 Android 不渲染）。
   它是「岗位目录」的编辑式灵魂：字号逼近标题，但用描边压住自己，不抢正文 */
.pos-index {
  font-family: $font-mono;
  font-size: 56rpx;
  font-weight: $weight-heavy;
  line-height: 1;
  width: 72rpx;
  flex-shrink: 0;
  padding-top: 2rpx;
  color: rgba(26, 26, 26, 0.07);
  -webkit-text-stroke: 2rpx rgba(26, 26, 26, 0.20);
  font-variant-numeric: tabular-nums;
  letter-spacing: -2rpx;
}
.pos-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pos-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 10rpx;
}
.pos-name {
  font-size: 34rpx;
  font-weight: $weight-bold;
  color: $ink;
  line-height: 1.2;
  letter-spacing: -0.5rpx;
}
/* 题库量：mono 数字 + 「题库」前缀。
   前缀不能省 —— 只写「30题」会被误读成「这场面试问 30 道」 */
.pos-count {
  font-family: $font-mono;
  font-size: 26rpx;
  font-weight: $weight-bold;
  color: $ink;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  flex-shrink: 0;
}
.pos-count-label {
  font-size: 20rpx;
  font-weight: $weight-medium;
  color: #A6A6A6;
  margin-right: 6rpx;
  font-family: inherit;
}
.pos-desc {
  font-size: 24rpx;
  color: #8C8C8C;
  line-height: 1.55;
  display: block;
  margin-bottom: 16rpx;
}
/* 技能标签条：把岗位的技术栈露出来，让卡片的「信息浓度」配得上它的体量 */
.pos-skills {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-bottom: 18rpx;
}
.pos-skill {
  font-size: 20rpx;
  font-weight: $weight-medium;
  color: $ink-soft;
  background: $bg-fill;
  padding: 6rpx 16rpx;
  border-radius: $radius-pill;
  line-height: 1.3;
}
.pos-skill-more {
  color: #A6A6A6;
  background: transparent;
}
.pos-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 16rpx;
  border-top: 1rpx solid #EFEFEF;
  margin-top: 2rpx;
}
.pos-cat {
  font-size: 22rpx;
  color: $ink;
  background: $bg-fill;
  padding: 5rpx 16rpx;
  border-radius: $radius-pill;
  font-weight: $weight-medium;
}
/* 右侧引导：短横线 + 黑色箭头圆钮，替代原来光秃秃的 › */
.pos-go {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.pos-go-line {
  width: 28rpx;
  height: 2rpx;
  background: #D8D8D8;
  border-radius: 1rpx;
}
.pos-go-arrow {
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: linear-gradient(180deg, #333333, #161616);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.14), 0 3rpx 8rpx rgba(26, 26, 26, 0.22);
  flex-shrink: 0;
}
.pos-go-icon {
  width: 22rpx;
  height: 22rpx;
  transform: rotate(45deg);
}
.pos-press .pos-go-line { background: #1A1A1A; }

.state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 0;
}
.state-title { font-size: 32rpx; color: #1A1A1A; font-weight: 700; }
.state-tip { font-size: 24rpx; color: #888888; margin-top: 10rpx; }
.retry-btn {
  margin-top: 32rpx;
  padding: 20rpx 64rpx;
  border-radius: 50rpx;
  background: #1A1A1A;
  color: #FFFFFF;
  font-size: 28rpx;
  font-weight: 700;
}

.loading { text-align: center; padding: 100rpx; color: #888888; font-size: 26rpx; }
</style>
