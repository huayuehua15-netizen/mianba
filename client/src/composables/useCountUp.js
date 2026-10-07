import { ref, watch, onUnmounted } from 'vue'

/**
 * 数字滚动动效（v7 微交互）
 * 数据从 0 缓动到目标值（easeOutCubic），非数字值（如 '--'）直接透传。
 *
 * 用法：
 *   const total = useCountUp(computed(() => stats.value?.total_interviews || 0))
 *   <text>{{ total }}</text>
 *
 * 说明：使用 setTimeout 驱动而非 requestAnimationFrame，
 * 兼容微信小程序主线程（无 rAF）；16ms ≈ 60fps。
 */
export function useCountUp(target, opts = {}) {
  const { duration = 800 } = opts
  // decimals 支持传函数：单位会在分钟/小时间切换的场景（练习时长）需要动态小数位
  const getDecimals = typeof opts.decimals === 'function' ? opts.decimals : () => (opts.decimals || 0)
  const display = ref(0)
  let timer = null

  const animateTo = (val) => {
    if (timer) clearTimeout(timer)
    const t = Number(val)
    // 非数字（'--' 等占位）直接显示原值
    if (Number.isNaN(t)) {
      display.value = val
      return
    }
    const start = Date.now()
    const decimals = getDecimals()
    const step = () => {
      const p = Math.min((Date.now() - start) / duration, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      display.value = Number((t * eased).toFixed(decimals))
      if (p < 1) timer = setTimeout(step, 16)
      else display.value = t
    }
    step()
  }

  watch(target, (v) => animateTo(v), { immediate: true })

  onUnmounted(() => { if (timer) clearTimeout(timer) })

  return display
}
