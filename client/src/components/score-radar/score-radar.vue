<template>
  <view class="score-radar">
    <echart :option="radarOption" :height="260" />
  </view>
</template>

<script setup>
import { computed } from 'vue'
import Echart from '@/components/echart/echart.vue'
import { getRadarOption } from '@/utils/charts'

const props = defineProps({
  // [{ name: '表达逻辑', score: 8 }]  score 取值 0-10
  scores: { type: Array, default: () => [] }
})

const radarOption = computed(() => {
  const list = props.scores || []
  const indicators = list.map((s) => ({ name: s.name, max: 10 }))
  const values = list.map((s) => s.score)
  return getRadarOption(indicators, values)
})
</script>

<style lang="scss" scoped>
.score-radar {
  padding: 8rpx 0;
}
</style>
