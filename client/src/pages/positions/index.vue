<template>
  <view class="page">
    <u-search v-model="keyword" placeholder="搜索岗位" :show-action="false" @search="loadData" />
    <view class="category-tabs">
      <text
        v-for="cat in categories"
        :key="cat"
        class="cat-tab"
        :class="{ active: category === cat }"
        @click="selectCategory(cat)"
      >{{ cat }}</text>
    </view>
    <view class="position-list">
      <view class="position-item" v-for="pos in list" :key="pos._id" @click="selectPosition(pos)">
        <text class="pos-name">{{ pos.name }}</text>
        <text class="pos-desc">{{ pos.description }}</text>
      </view>
    </view>
    <empty-state v-if="!loading && list.length === 0" icon="🔍" text="没有找到相关岗位" />
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import EmptyState from '@/components/empty-state/empty-state.vue'
import { getPositions } from '@/api/position'

const keyword = ref('')
const category = ref('')
const list = ref([])
const loading = ref(true)
const categories = ['全部', '技术', '产品', '运营', '市场', '专升本专业', '考研专业']

const loadData = async () => {
  try {
    loading.value = true
    const params = {}
    if (keyword.value) params.keyword = keyword.value
    if (category.value && category.value !== '全部') params.category = category.value
    list.value = await getPositions(params) || []
  } catch (e) { console.error(e) } finally { loading.value = false }
}

const selectCategory = (cat) => { category.value = cat; loadData() }
const selectPosition = (pos) => {
  const pages = getCurrentPages()
  const prevPage = pages[pages.length - 2]
  if (prevPage) {
    prevPage.$vm.form.position_name = pos.name
    prevPage.$vm.form.position_id = pos._id
  }
  uni.navigateBack()
}

onMounted(loadData)
</script>

<style lang="scss" scoped>
.page { padding: 24rpx; }
.category-tabs { display: flex; flex-wrap: wrap; gap: 12rpx; margin: 20rpx 0; }
.cat-tab { padding: 10rpx 24rpx; background: #f5f6fa; border-radius: 24rpx; font-size: 24rpx; color: #666; }
.cat-tab.active { background: #5B8FF9; color: #fff; }
.position-list { margin-top: 16rpx; }
.position-item { background: #fff; border-radius: 12rpx; padding: 24rpx; margin-bottom: 12rpx; }
.pos-name { font-size: 30rpx; font-weight: 600; color: #1a1a1a; display: block; }
.pos-desc { font-size: 24rpx; color: #999; margin-top: 6rpx; display: block; }
</style>
