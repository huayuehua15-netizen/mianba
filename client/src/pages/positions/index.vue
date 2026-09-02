<template>
  <view class="page">
    <!-- 搜索框：改用原生 input。
         原实现用 uView 的 <u-search>，但 main.js 未注册 uview-plus，
         组件不会出现在 usingComponents 中，真机上搜索框根本不渲染。 -->
    <view class="search-bar">
      <input
        v-model="keyword"
        class="search-input"
        placeholder="搜索岗位"
        placeholder-style="color: #B8B4CA"
        confirm-type="search"
        @confirm="loadData"
        @input="onInput"
      />
      <text v-if="keyword" class="search-clear" @click="clearKeyword">×</text>
    </view>

    <view class="category-tabs">
      <text
        v-for="cat in categories"
        :key="cat"
        class="cat-tab"
        :class="{ active: category === cat }"
        @click="selectCategory(cat)"
      >{{ cat }}</text>
    </view>

    <view class="position-list" v-if="list.length > 0">
      <view class="position-item" v-for="pos in list" :key="pos._id" hover-class="hover-press" @click="selectPosition(pos)">
        <text class="pos-name">{{ pos.name }}</text>
        <text class="pos-desc" v-if="pos.description">{{ pos.description }}</text>
      </view>
    </view>

    <!-- 失败态与空态分开：请求失败时不能谎称「没有找到相关岗位」 -->
    <view v-else-if="loadError" class="state-block">
      <text class="state-title">加载失败</text>
      <text class="state-tip">请检查网络后重试</text>
      <view class="retry-btn" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>
    <empty-state v-else-if="!loading" text="没有找到相关岗位" />
    <view v-else class="loading">加载中...</view>
  </view>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getPositions } from '@/api/position'

const keyword = ref('')
const category = ref('全部')
const list = ref([])
const loading = ref(true)
const loadError = ref(false)
const categories = ['全部', '技术', '产品', '运营', '市场', '专升本专业', '考研专业']

let inputTimer = null
// 输入防抖：避免每敲一个字就打一次接口（列表接口在弱网下容易堆积请求）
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
  // 不要用 prevPage.$vm.xxx 直接改上一页实例：
  // 小程序端页面实例是 Page 对象，没有 $vm 属性，访问会抛 TypeError，
  // 导致选完岗位回退后配置页什么都没填上。改用全局事件总线回传。
  uni.$emit('positionSelected', { name: pos.name, id: pos._id })
  uni.navigateBack()
}

onMounted(loadData)
onUnmounted(() => { if (inputTimer) clearTimeout(inputTimer) })
</script>

<style lang="scss" scoped>
/* 本页使用原生导航栏，不能再叠加 status-bar 高度 */
.page {
  padding: 24rpx 32rpx calc(48rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  box-sizing: border-box;
}

.search-bar {
  position: relative;
  display: flex;
  align-items: center;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
  padding: 0 32rpx;
  height: 80rpx;
}
.search-input { flex: 1; font-size: 28rpx; color: $ink; }
.search-clear {
  font-size: 40rpx;
  color: $text-4;
  line-height: 1;
  padding-left: 16rpx;
}

.category-tabs { display: flex; flex-wrap: wrap; gap: 12rpx; margin: 24rpx 0; }
.cat-tab {
  padding: 12rpx 28rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-pill;
  font-size: 24rpx;
  color: $text-2;
}
.cat-tab.active {
  background: $accent;
  color: #fff;
  font-weight: $weight-semibold;
  border-color: transparent;
}

.position-list { margin-top: 16rpx; }
.position-item {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-md;
  padding: 28rpx;
  margin-bottom: 16rpx;
}
.pos-name { font-size: 30rpx; font-weight: $weight-bold; color: $ink; display: block; }
.pos-desc { font-size: 24rpx; color: $text-3; margin-top: 8rpx; display: block; line-height: 1.5; }

.state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 0;
}
.state-title { font-size: 30rpx; color: $ink; font-weight: $weight-semibold; }
.state-tip { font-size: 24rpx; color: $text-3; margin-top: 10rpx; }
.retry-btn {
  margin-top: 32rpx;
  padding: 18rpx 48rpx;
  border-radius: $radius-pill;
  background: $accent;
  color: #fff;
  font-size: 28rpx;
}
.loading { text-align: center; padding: 100rpx; color: $text-3; font-size: 26rpx; }
.hover-press { opacity: 0.7; }
</style>
