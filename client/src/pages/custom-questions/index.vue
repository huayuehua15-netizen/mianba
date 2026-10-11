<template>
  <view class="page">
    <!-- 页头 -->
    <view class="page-head">
      <view class="page-head-main">
        <text class="page-head-title">自定义题目</text>
        <text class="page-head-meta">把你常被问的题目组整理起来，反复练</text>
      </view>
    </view>

    <!-- 新建按钮：黑材质主按钮 + 受光内亮边 -->
    <view class="add-btn" hover-class="hover-press" @click="showAdd = true">
      <text class="add-btn-text">+ 新建题目组</text>
    </view>

    <!-- 列表 -->
    <view class="list" v-if="list.length > 0">
      <view class="item anim-in" :class="'d' + (Math.min(idx + 1, 6))" v-for="(item, idx) in list" :key="idx">
        <view class="item-head">
          <view class="item-badge"><text class="item-badge-text">{{ String(idx + 1).padStart(2, '0') }}</text></view>
          <text class="item-name">{{ item.position_name }}</text>
          <text class="item-count">{{ item.questions.length }}道题</text>
        </view>
        <view class="item-actions">
          <text class="action-btn" hover-class="hover-press" @click="useItem(item)">使用</text>
          <text class="action-btn delete" hover-class="hover-press" @click="deleteItem(idx)">删除</text>
        </view>
      </view>
    </view>

    <empty-state v-else text="还没有自定义题目，创建一个开始练习" />

    <!-- 新建弹窗：底部弹出，圆角抽屉 -->
    <view v-if="showAdd" class="mask" @click="closeAdd">
      <view class="popup" @click.stop>
        <view class="popup-handle"></view>
        <text class="popup-title">新建题目组</text>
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

/* 抽屉入场：从底部滑入，缓出不弹跳（全局未定义，页内补） */
@keyframes sheetUp {
  from { transform: translateY(100%); opacity: 0.6; }
  to   { transform: translateY(0); opacity: 1; }
}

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

/* 新建按钮：黑材质主按钮，受光内亮边 + 落影，比扁平黑多出「切削感」 */
.add-btn {
  height: 96rpx;
  margin-bottom: 24rpx;
  border-radius: $radius-btn;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 0.16),
    0 12rpx 28rpx rgba(26, 26, 26, 0.20);
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* v29：删掉 .add-btn:active —— 模板已挂 hover-class="hover-press"，且用的是同一组
   $press-* 值。值相同所以肉眼无差，但留着等于给后人一个「可以两处都写」的错觉
   （interview/voice-button 那两处就是照抄了它才叠出 0.94/0.92 的野生值）。 */
.add-btn-text {
  font-size: 30rpx;
  font-weight: $weight-bold;
  color: #FFFFFF;
}

/* 列表 */
.list { display: flex; flex-direction: column; gap: 16rpx; }
.item { padding: $sp-4; background: $bg-card; border: 1rpx solid $border-glass;
  border-radius: $radius-xl; }
.item-head {
  display: flex;
  align-items: center;
  margin-bottom: 20rpx;
}
/* mono 序号徽章：黑方块 + 白字，与全站深色点睛语言一致 */
.item-badge {
  width: 48rpx;
  height: 48rpx;
  border-radius: 12rpx;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: 16rpx;
}
.item-badge-text {
  font-family: $font-mono;
  font-size: 20rpx;
  font-weight: $weight-bold;
  color: #FFFFFF;
  line-height: 1;
  font-variant-numeric: tabular-nums;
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
  /* 扩热区：纯文字 28rpx 热区远低于指尖标准 */
  padding: $sp-2 0;
  transition: opacity $motion-fast $ease-out;
}
.action-btn:active { opacity: $press-opacity; }
/* 删除是破坏性操作，危险语义色与 history-detail / confirm-sheet 口径一致（原灰色抹掉了语义） */
.action-btn.delete { color: $danger; }

/* 弹窗 */
.mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: flex-end;
  z-index: 100;
  animation: fadeUp $motion-base $ease-out both;
}
.popup {
  width: 100%;
  background: #FFFFFF;
  border-radius: $radius-2xl $radius-2xl 0 0;
  padding: 20rpx 48rpx calc(40rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  box-shadow: $shadow-sheet;
  animation: sheetUp $motion-base $ease-out both;
}
/* 抽屉顶部的小把手：比标题更先告诉用户「这是个可下滑关闭的抽屉」 */
.popup-handle {
  width: 64rpx;
  height: 8rpx;
  border-radius: $radius-pill;
  background: $border-strong;
  margin: 0 auto 24rpx;
}
.popup-title {
  font-size: 36rpx;
  font-weight: 900;
  color: #1A1A1A;
  display: block;
  margin-bottom: 28rpx;
  line-height: 1.2;
  letter-spacing: -1rpx;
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
