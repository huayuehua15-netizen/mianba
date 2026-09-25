<template>
  <view class="page">
    <!-- 页头 -->
    <view class="page-head">
      <view class="page-head-main">
        <text class="page-head-title">选择岗位</text>
        <text class="page-head-meta">{{ list.length > 0 ? `共 ${list.length} 个岗位可选` : '搜索或浏览岗位' }}</text>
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
        hover-class="hover-press"
        @click="selectPosition(pos)"
      >
        <!-- 序号：mono 编辑式编号，列表排成「岗位目录」 -->
        <text class="pos-index">{{ String(idx + 1).padStart(2, '0') }}</text>
        <view class="pos-main">
          <text class="pos-name">{{ pos.name }}</text>
          <text class="pos-desc" v-if="pos.description">{{ pos.description }}</text>
          <view class="pos-foot">
            <text v-if="pos.category" class="pos-cat">{{ pos.category }}</text>
            <text class="pos-arrow">›</text>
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
import { ref, onMounted, onUnmounted } from 'vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getPositions } from '@/api/position'
import { ICONS } from '@/utils/svg-icons'

const keyword = ref('')
const category = ref('全部')
const list = ref([])
const loading = ref(true)
const loadError = ref(false)
const categories = ['全部', '技术', '产品', '运营', '市场', '专升本专业', '考研专业']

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
.page-head-meta {
  display: block;
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #888888;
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
/* 只保留横滑必需的 flex-shrink，其余交给全局 .chip。
 * 本地原实现用 `padding: 12rpx 24rpx` 撑高、没有固定 height，
 * 高度被 line-height 撑到约 87rpx，而宽度只有约 96rpx —— 实测渲染成 100×90 的
 * 近正方形，配上 pill 圆角就成了"圆球"，而不是胶囊。
 * 全局 .chip 是 height:68rpx + padding:0 40rpx + inline-flex 居中，高度可控。 */
.chip { flex-shrink: 0; }

/* 岗位列表 */
.position-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.position-item {
  padding: 28rpx 28rpx 28rpx 24rpx;
  display: flex;
  align-items: flex-start;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
}
/* mono 序号：压在卡片左侧，极浅黑几乎只是肌理 */
.pos-index {
  font-family: $font-mono;
  font-size: 24rpx;
  font-weight: $weight-bold;
  color: #C8C8C8;
  line-height: 1.2;
  width: 44rpx;
  flex-shrink: 0;
  padding-top: 4rpx;
  font-variant-numeric: tabular-nums;
}
.pos-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pos-name {
  font-size: 32rpx;
  font-weight: 700;
  color: #1A1A1A;
  line-height: 1.2;
  display: block;
  margin-bottom: 8rpx;
}
.pos-desc {
  font-size: 24rpx;
  color: #888888;
  line-height: 1.6;
  display: block;
  margin-bottom: 16rpx;
}
.pos-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 16rpx;
  border-top: 1rpx solid #EBEBEB;
  margin-top: 4rpx;
}
.pos-cat {
  font-size: 22rpx;
  color: #1A1A1A;
  background: $bg-fill;
  padding: 4rpx 14rpx;
  border-radius: $radius-pill;
  font-weight: 500;
}
.pos-arrow {
  font-size: 36rpx;
  color: #C8C8C8;
  line-height: 1;
  font-weight: 300;
}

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
