<template>
  <text class="typing-text">{{ displayed }}</text>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  text: { type: String, default: '' },
  speed: { type: Number, default: 28 }
})

const displayed = ref('')
let timer = null

const start = () => {
  if (timer) clearInterval(timer)
  displayed.value = ''
  const full = props.text || ''
  let i = 0
  timer = setInterval(() => {
    displayed.value = full.slice(0, i)
    i++
    if (i > full.length) {
      clearInterval(timer)
      timer = null
    }
  }, props.speed)
}

onMounted(start)
watch(() => props.text, start)
onUnmounted(() => { if (timer) clearInterval(timer) })
</script>

<style lang="scss" scoped>
.typing-text {
  font-size: 28rpx;
  color: #1a1a1a;
  line-height: 1.6;
}
</style>
