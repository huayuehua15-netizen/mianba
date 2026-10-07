<template>
  <view class="score-radar">
    <echart :option="radarOption" :height="280" />
  </view>
</template>

<script setup>
import { computed } from 'vue'
import Echart from '@/components/echart/echart.vue'
import { getRadarOption } from '@/utils/charts'

const props = defineProps({
  // [{ name: '表达逻辑', score: 8 }]  score 取值 0-10
  scores: { type: Array, default: () => [] },
  // 标签下是否附分值：统计页开启，报告页不开启（默认 false，行为不变）
  showValue: { type: Boolean, default: false }
})

const radarOption = computed(() => {
  const list = props.scores || []
  const indicators = list.map((s) => ({ name: s.name, max: 10 }))
  const values = list.map((s) => s.score)
  return getRadarOption(indicators, values, { showValue: props.showValue })
})
</script>

<style lang="scss" scoped>
.score-radar {
  padding: 8rpx 0;
}
</style>
