<template>
  <view class="interview-card" hover-class="hover-press" @click="$emit('click')">
    <!-- 左侧主信息：职位名 + 单行副信息（类型 · 轮次 · 日期） -->
    <view class="card-main">
      <text class="position">{{ data.position_name }}</text>
      <view class="card-meta">
        <text class="meta-item">{{ data.interview_type }}</text>
        <text class="meta-sep">·</text>
        <text class="meta-item">{{ data.completed_rounds }}/{{ data.total_rounds }} 轮</text>
        <text class="meta-sep">·</text>
        <text class="meta-item">{{ formatTime(data.started_at) }}</text>
      </view>
    </view>
    <!-- 右侧结果：有分数显示「分数 + 段位徽章」，段位灰阶与历史页一致 -->
    <view class="card-result" v-if="data.total_score != null">
      <text class="result-num">{{ data.total_score }}</text>
      <view class="grade-badge" :class="'g-' + (data.grade || 'D')">
        <text class="grade-badge-text">{{ data.grade || 'D' }}</text>
      </view>
    </view>
    <!-- 无分数：退回状态点（进行中给脉冲，与首页 resume 条目同语言） -->
    <view class="card-state" v-else>
      <view class="state-dot" :class="data.status"></view>
      <text class="state-text">{{ statusText }}</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { formatDate } from '@/utils/format'
const props = defineProps({ data: { type: Object, required: true } })
defineEmits(['click'])
const statusText = computed(() => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[props.data.status] || props.data.status))
/* 日期统一走 utils/format 的手写补零实现（P2 修复）：
   旧实现用 `toLocaleDateString('zh-CN')`，与 history 页的 `toLocaleDateString()`
   格式不同且平台相关（同一字段换机型会变样）。 */
const formatTime = (d) => formatDate(d)
</script>

<style lang="scss" scoped>
/* 首页最近面试卡：浅填充无描边（card-flat 语言），与热门岗位的白底描边卡形成层次。
 * 只有首页使用此组件，样式调整不影响其他页面。 */
.interview-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 28rpx 32rpx;
  margin-bottom: 16rpx;
  border-radius: $radius-lg;
  background: $bg-muted;
  transition: opacity $motion-fast $ease-smooth, transform $motion-fast $ease-smooth;
}

/* v23：模板已挂 hover-class="hover-press"，删这份 :active 避免双份按压叠加 */

.card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }

.position {
  font-family: $font-display;
  /* v32：30 → 32rpx，与历史页 .record-pos 对齐。
     这两处是「同一张面试记录卡」在首页与历史页的两个实现（历史页那份是
     页面内联的，未抽组件），文案结构完全相同：岗位名 + 元信息 + 右侧分数徽章。
     此前只有岗位名字号差 2rpx（30 vs 32），从首页「最近面试」点「查看全部」
     跳历史页时，同一条记录的标题会肉眼缩一档。逐字对照过两处：
     字号、字重(700)、行高(1.3)、字距(-0.5rpx)、省略方式全部一致，
     差异仅此一项，故只改这一条，不引入新的共用变量（两处仍各自持有一份样式，
     历史页那份属 pages/* 归属他人，见 docs/ui-polish-system.md「归属他人」）。 */
  font-size: 32rpx;
  font-weight: 700;
  color: $text-1;
  line-height: 1.3;
  letter-spacing: -0.5rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-meta { display: flex; align-items: center; gap: 10rpx; }
.meta-item {
  font-size: 22rpx;
  color: $text-3;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.meta-sep { font-size: 20rpx; color: $text-4; flex-shrink: 0; }

/* 右侧分数：巨数字 + 段位方块徽章 */
.card-result { display: flex; align-items: center; gap: 14rpx; flex-shrink: 0; }
.result-num {
  font-family: $font-display;
  font-size: 46rpx;
  font-weight: 900;
  color: $text-1;
  line-height: 1;
  letter-spacing: -1.5rpx;
  font-variant-numeric: tabular-nums;
}
.grade-badge {
  width: $grade-badge-size;
  height: $grade-badge-size;
  /* 圆角收进刻度（11 是野生值）→ v32 抽为 $radius-badge：
     index / history / history-detail / custom-questions 五处同值 12rpx，
     抽成变量防止再漂。 */
  border-radius: $radius-badge;
  background: $ink;
  display: flex;
  align-items: center;
  justify-content: center;
}
.grade-badge-text {
  font-family: $font-display;
  font-size: 22rpx;
  font-weight: 900;
  color: #FFFFFF;
  line-height: 1;
}
/* 段位灰阶：S 纯黑最重，依次变淡，与历史页 record-grade 同源（走变量防漂移） */
.grade-badge.g-S { background: $ink; }
.grade-badge.g-A { background: $ink-soft; }
.grade-badge.g-B { background: #6B6B6B; }
.grade-badge.g-C { background: $ash; }
.grade-badge.g-C .grade-badge-text { color: $ink; }
.grade-badge.g-D { background: $hint; }
.grade-badge.g-D .grade-badge-text { color: $ink; }

/* 无分数时的状态点：进行中脉冲，与首页 resume 条目同源 */
.card-state { display: flex; align-items: center; gap: 12rpx; flex-shrink: 0; }
.state-dot {
  position: relative;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: $text-4;
}
.state-dot.completed { background: $ink; }
.state-dot.interrupted { background: $ash; }
.state-dot.in_progress { background: $ink; }
/* 脉冲环走伪元素，只动 transform + opacity —— 全在合成层，不触发重绘。
   v31 修正：原实现直接给 .state-dot 挂 box-shadow 动画，是本项目唯一
   在动画里动 box-shadow 的地方。box-shadow 的 spread 变化会触发 paint，
   而这张卡片在 tabBar 首屏常驻播放，等于持续重绘，低端机上会吃掉帧。 */
.state-dot.in_progress::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(26, 26, 26, 0.30);
  animation: pulseDot 1.8s $ease-out infinite;
}
.state-text { font-size: 22rpx; font-weight: 500; color: $text-3; }

@keyframes pulseDot {
  0%   { transform: scale(1);   opacity: 0.55; }
  70%  { transform: scale(2.6); opacity: 0; }
  100% { transform: scale(2.6); opacity: 0; }
}
</style>
