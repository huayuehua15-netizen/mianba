<template>
  <view class="page">
    <!-- 页头 -->
    <view class="page-head">
      <view class="page-head-main">
        <text class="page-head-title">自定义题目</text>
        <text class="page-head-meta">把你常被问的题目组整理起来，反复练</text>
      </view>
    </view>

    <!-- 新建按钮：v9 规范 .btn -->
    <view class="btn btn-primary add-btn" hover-class="hover-press" @click="showAdd = true">+ 新建题目组</view>

    <!-- 列表 -->
    <view class="list" v-if="list.length > 0">
      <view class="item glass-panel anim-in" :class="'d' + (Math.min(idx + 1, 6))" v-for="(item, idx) in list" :key="idx">
        <view class="item-head">
          <text class="item-name serif">{{ item.position_name }}</text>
          <text class="item-count">{{ item.questions.length }}道题</text>
        </view>
        <view class="item-actions">
          <text class="action-btn" hover-class="hover-press" @click="useItem(item)">使用</text>
          <text class="action-btn delete" hover-class="hover-press" @click="deleteItem(idx)">删除</text>
        </view>
      </view>
    </view>

    <empty-state v-else text="还没有自定义题目，创建一个开始练习" />

    <!-- 新建弹窗：v9 风格底部弹出 -->
    <view v-if="showAdd" class="mask" @click="closeAdd">
      <view class="popup glass-panel" @click.stop>
        <text class="popup-title serif">新建题目组</text>
        <text class="popup-label">岗位 / 场景</text>
        <input
          class="input-field popup-input"
          v-model="newItem.position_name"
          placeholder="比如：产品经理面试"
          maxlength="30"
          placeholder-style="color: #C8C8C8"
        />
        <text class="popup-label">题目（每行一道，单题 ≤ 500 字）</text>
        <textarea
          class="input-field popup-textarea"
          v-model="newQuestionsText"
          placeholder="每行一道题，如：你的优势是什么？；为什么选择我们公司？"
          placeholder-style="color: #C8C8C8"
          :maxlength="5000"
          auto-height
        />
        <view class="popup-actions">
          <view class="btn btn-secondary popup-btn" hover-class="hover-press" @click="closeAdd">取消</view>
          <view class="btn btn-primary popup-btn" hover-class="hover-press" @click="addItem">保存</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import EmptyState from '@/components/empty-state/empty-state.vue'

const STORAGE_KEY = 'custom_questions'

const list = ref([])
const showAdd = ref(false)
const newItem = ref({ position_name: '', questions: [] })
const newQuestionsText = ref('')

const loadData = () => {
  try {
    const saved = uni.getStorageSync(STORAGE_KEY)
    const parsed = saved ? (typeof saved === 'string' ? JSON.parse(saved) : saved) : []
    list.value = Array.isArray(parsed) ? parsed : []
  } catch (e) {
    list.value = []
  }
}

const closeAdd = () => { showAdd.value = false }

const addItem = () => {
  const name = (newItem.value.position_name || '').trim()
  if (!name) { uni.showToast({ title: '请输入名称', icon: 'none' }); return }
  // 单题限长 500 字：超长题会生成巨型 prompt、拖慢 AI 且触发后端内容安全分片检测；
  // 与作答框（2000 字）同思路做前端硬约束，后端另有兜底
  const questions = newQuestionsText.value
    .split('\n')
    .map(q => q.trim().slice(0, 500))
    .filter(Boolean)
  if (questions.length === 0) { uni.showToast({ title: '请输入至少一道题', icon: 'none' }); return }

  list.value.unshift({ position_name: name, questions })
  try {
    uni.setStorageSync(STORAGE_KEY, JSON.stringify(list.value))
  } catch (e) {
    uni.showToast({ title: '本地存储写入失败', icon: 'none' })
    list.value.shift()
    return
  }
  showAdd.value = false
  newItem.value = { position_name: '', questions: [] }
  newQuestionsText.value = ''
  uni.showToast({ title: '创建成功', icon: 'success' })
}

const deleteItem = (idx) => {
  uni.showModal({
    title: '删除',
    content: '确定删除这组题目吗？',
    confirmColor: '#B4453F',
    success: (res) => {
      if (!res.confirm) return
      list.value.splice(idx, 1)
      uni.setStorageSync(STORAGE_KEY, JSON.stringify(list.value))
    }
  })
}

const useItem = (item) => {
  uni.setStorageSync('current_custom_questions', JSON.stringify(item))
  uni.navigateTo({ url: '/pages/interview-config/index' })
}

onMounted(loadData)
</script>

<style lang="scss" scoped>
/* 本页使用原生导航栏，不能再叠加 status-bar 高度 */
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

/* 新建按钮 */
.add-btn { margin-bottom: 24rpx; }

/* 列表 */
.list { display: flex; flex-direction: column; gap: 16rpx; }
.item { padding: $sp-4; background: $bg-card; border: 1rpx solid $border-glass;
  border-radius: $radius-xl; }
.item-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 20rpx;
}
.item-name {
  font-size: 32rpx;
  font-weight: 700;
  color: #1A1A1A;
  line-height: 1.2;
  flex: 1;
  min-width: 0;
}
.item-count {
  font-size: 22rpx;
  color: #888888;
  flex-shrink: 0;
  margin-left: 16rpx;
  background: $bg-fill;
  padding: 4rpx 14rpx;
  border-radius: $radius-pill;
}
.item-actions {
  display: flex;
  gap: 32rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid #EBEBEB;
}
.action-btn {
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: 600;
}
.action-btn.delete { color: #888888; }

/* 弹窗 */
.mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: flex-end;
  z-index: 100;
}
.popup {
  width: 100%;
  background: #FFFFFF;
  border-radius: $radius-xl 40rpx 0 0;
  padding: 40rpx 48rpx calc(40rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.popup-title {
  font-size: 36rpx;
  font-weight: 900;
  color: #1A1A1A;
  display: block;
  margin-bottom: 28rpx;
  line-height: 1.2;
}
.popup-label {
  display: block;
  font-size: 22rpx;
  color: #888888;
  margin-bottom: 12rpx;
  margin-top: 8rpx;
  font-weight: 600;
  letter-spacing: 0.5rpx;
}
.popup-label:first-of-type { margin-top: 0; }
.popup-input { margin-bottom: 8rpx; }
.popup-textarea {
  min-height: 220rpx;
  width: 100%;
  box-sizing: border-box;
  font-size: 28rpx;
  line-height: 1.6;
  padding-top: 20rpx;
  padding-bottom: 20rpx;
  height: auto;
}
.popup-actions {
  display: flex;
  gap: 20rpx;
  margin-top: 32rpx;
}
.popup-btn { flex: 1; height: 88rpx; }

</style>
