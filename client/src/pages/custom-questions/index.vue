<template>
  <view class="page">
    <view class="add-btn" hover-class="hover-press" @click="showAdd = true">+ 新建自定义题目</view>

    <view class="list" v-if="list.length > 0">
      <view class="item" v-for="(item, idx) in list" :key="idx">
        <text class="item-name">{{ item.position_name }}</text>
        <text class="item-count">{{ item.questions.length }}道题</text>
        <view class="item-actions">
          <text class="action-btn" @click="useItem(item)">使用</text>
          <text class="action-btn delete" @click="deleteItem(idx)">删除</text>
        </view>
      </view>
    </view>

    <!-- 空状态：不再传 emoji（项目规范禁用彩色 Unicode 表情），组件已内置 IP 吉祥物图 -->
    <empty-state v-else text="还没有自定义题目，创建一个开始练习" />

    <!-- 新建弹窗：用原生遮罩层实现。
         原实现用 uView 的 <u-popup>，但 main.js 并未 app.use(uviewPlus)，
         组件没有注册进 usingComponents，真机上弹窗永远打不开。 -->
    <view v-if="showAdd" class="mask" @click="closeAdd">
      <view class="popup" @click.stop>
        <text class="popup-title">新建自定义题目</text>
        <input
          class="popup-input"
          v-model="newItem.position_name"
          placeholder="岗位/场景名称"
          maxlength="30"
          placeholder-style="color: #B8B4CA"
        />
        <textarea
          class="popup-textarea"
          v-model="newQuestionsText"
          placeholder="每行输入一道题目"
          placeholder-style="color: #B8B4CA"
          auto-height
        />
        <view class="popup-actions">
          <view class="popup-btn cancel" hover-class="hover-press" @click="closeAdd">取消</view>
          <view class="popup-btn confirm" hover-class="hover-press" @click="addItem">保存</view>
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
    // 本地数据可能被其他版本写坏，解析失败时降级为空列表，不能让页面崩掉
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
  const questions = newQuestionsText.value.split('\n').map(q => q.trim()).filter(Boolean)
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
    confirmColor: '#E63946',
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
/* 本页使用原生导航栏，不能再叠加 status-bar 高度，否则顶部出现双重空白 */
.page { padding: 24rpx 32rpx calc(48rpx + env(safe-area-inset-bottom)); }

.add-btn {
  background: $accent;
  color: #fff;
  text-align: center;
  padding: 24rpx;
  border-radius: $radius-md;
  font-size: 28rpx;
  font-weight: $weight-semibold;
  margin-bottom: 24rpx;
  box-shadow: $shadow-pop;
}

.list { display: flex; flex-direction: column; gap: 16rpx; }
.item {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-md;
  padding: 28rpx;
}
.item-name { font-size: 30rpx; font-weight: $weight-bold; color: $ink; display: block; }
.item-count { font-size: 24rpx; color: $text-3; margin-top: 8rpx; display: block; }
.item-actions { display: flex; gap: 32rpx; margin-top: 20rpx; }
.action-btn { font-size: 26rpx; color: $accent; font-weight: $weight-medium; }
.action-btn.delete { color: $danger; }

/* 原生遮罩弹窗 */
.mask {
  position: fixed;
  inset: 0;
  background: rgba(58, 58, 82, 0.35);
  display: flex;
  align-items: flex-end;
  z-index: 100;
}
.popup {
  width: 100%;
  background: #FFFFFF;
  border-radius: $radius-xl $radius-xl 0 0;
  padding: 40rpx 32rpx calc(32rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.popup-title { font-size: 32rpx; font-weight: $weight-bold; color: $ink; display: block; margin-bottom: 28rpx; }
.popup-input {
  background: $accent-soft;
  border-radius: $radius-sm;
  padding: 20rpx 24rpx;
  font-size: 28rpx;
  color: $ink;
  margin-bottom: 20rpx;
}
.popup-textarea {
  background: $accent-soft;
  border-radius: $radius-sm;
  padding: 20rpx 24rpx;
  font-size: 28rpx;
  color: $ink;
  min-height: 200rpx;
  width: 100%;
  box-sizing: border-box;
}
.popup-actions { display: flex; gap: 20rpx; margin-top: 32rpx; }
.popup-btn {
  flex: 1;
  text-align: center;
  padding: 24rpx;
  border-radius: $radius-md;
  font-size: 28rpx;
  font-weight: $weight-semibold;
}
.popup-btn.cancel { background: $accent-soft; color: $text-2; }
.popup-btn.confirm { background: $accent; color: #fff; box-shadow: $shadow-pop; }

.hover-press { opacity: 0.7; }
</style>
