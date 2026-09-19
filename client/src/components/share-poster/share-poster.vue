<template>
  <view class="poster-wrap">
    <canvas
      type="2d"
      id="posterCanvas"
      class="poster-canvas"
      :style="{ width: W + 'px', height: H + 'px' }"
    ></canvas>
    <view class="poster-actions">
      <button class="pa-btn save" @click="saveToAlbum" hover-class="hover-press">保存到相册</button>
    </view>
    <text v-if="saving" class="poster-tip">生成中…</text>
  </view>
</template>

<script setup>
/**
 * 分享海报组件（微信小程序 Canvas 2D 原生绘制，黑+红强调）
 * v5 设计：黑底头部 + 黑色分数环 + 黑色维度条，零渐变零彩色背景。
 */
import { ref, onMounted, getCurrentInstance } from 'vue'
import { ensurePrivacyAuthorize } from '@/utils/privacy'

const props = defineProps({
  score: { type: Number, default: 0 },
  grade: { type: String, default: '' },
  positionName: { type: String, default: '' },
  dimensionScores: { type: Array, default: () => [] }
})

const W = 320
const H = 500
const canvasId = 'posterCanvas'
const instance = getCurrentInstance()
const saving = ref(false)

const getDpr = () => {
  try {
    const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
    return info.pixelRatio || 2
  } catch (e) {
    return 2
  }
}

const draw = (canvas) => {
  const dpr = getDpr()
  canvas.width = W * dpr
  canvas.height = H * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, W, H)

  const INK = '#1A1A1A'
  const ACCENT = '#6E6E6E'      // 次级信息（等级）：中灰，与主分数拉开层级
  const MUTED = '#F0F0F0'       // 底环/底带：中性浅灰（原为浅紫 #E8E5F0）

  // 白底
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  // 顶部黑色色带
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, W, 116)

  // 品牌标题
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText('面霸AI', 24, 44)
  ctx.font = '13px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText('AI 实时面试模拟 · 与AI共生', 24, 76)

  // 岗位名
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.font = 'bold 18px sans-serif'
  ctx.fillText(props.positionName || '综合面试', W / 2, 150)

  // 分数环（黑）
  const cx = W / 2
  const cy = 224
  const r = 46
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.strokeStyle = MUTED
  ctx.lineWidth = 10
  ctx.stroke()
  const start = -Math.PI / 2
  const end = start + (Math.PI * 2) * (Math.max(0, Math.min(100, props.score)) / 100)
  ctx.beginPath()
  ctx.arc(cx, cy, r, start, end)
  ctx.strokeStyle = INK
  ctx.lineWidth = 10
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 36px sans-serif'
  ctx.fillText(String(props.score), cx, cy - 6)
  ctx.font = '12px sans-serif'
  ctx.fillStyle = '#999999'
  ctx.fillText('总分', cx, cy + 22)
  if (props.grade) {
    ctx.fillStyle = ACCENT
    ctx.font = 'bold 14px sans-serif'
    ctx.fillText(props.grade + ' 级', cx, cy + 44)
  }

  // 五维条（黑色填充）
  let y = 300
  const labels = props.dimensionScores || []
  labels.forEach((d) => {
    const score = Number(d.score) || 0
    ctx.fillStyle = INK
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = '12px sans-serif'
    ctx.fillText(d.name, 24, y)
    const barX = 118
    const barW = W - 118 - 46
    ctx.fillStyle = MUTED
    ctx.fillRect(barX, y - 5, barW, 10)
    ctx.fillStyle = INK
    ctx.fillRect(barX, y - 5, barW * (Math.max(0, Math.min(10, score)) / 10), 10)
    ctx.fillStyle = INK
    ctx.textAlign = 'right'
    ctx.fillText(score + '/10', W - 24, y)
    y += 28
  })

  // 底部信息带：固定在画布最下方且与五维条保留下方留白的 14px 空隙，杜绝任何重叠
  const footerTop = H - 56
  // AI 免责声明：海报会被保存到相册脱离小程序传播，必须自带「AI 生成」标识，
  // 否则分数会被当作客观成绩二次传播（审核与合规要求）
  ctx.fillStyle = '#B8B8B8'
  ctx.font = '10px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('成绩由 AI 生成，仅供学习参考', W / 2, footerTop - 10)
  ctx.fillStyle = MUTED
  ctx.fillRect(0, footerTop, W, H - footerTop)
  const qx = 24
  const qy = footerTop + 8
  const qs = 40
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(qx, qy, qs, qs)
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.strokeRect(qx, qy, qs, qs)
  ctx.fillStyle = INK
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if ((i + j) % 2 === 0) ctx.fillRect(qx + 7 + i * 9, qy + 7 + j * 9, 6, 6)
    }
  }
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '13px sans-serif'
  ctx.fillText('微信搜索「面霸AI」', qx + qs + 16, qy + 12)
  ctx.fillText('立即开启模拟面试', qx + qs + 16, qy + 32)
}

let canvasNode = null
const init = () => {
  const query = uni.createSelectorQuery().in(instance && instance.proxy ? instance.proxy : null)
  query
    .select('#' + canvasId)
    .fields({ node: true, size: true })
    .exec((res) => {
      if (!res || !res[0] || !res[0].node) {
        setTimeout(init, 120)
        return
      }
      canvasNode = res[0].node
      draw(canvasNode)
    })
}

onMounted(() => {
  setTimeout(init, 100)
})

const saveToAlbum = async () => {
  if (!canvasNode) {
    uni.showToast({ title: '海报生成中', icon: 'none' })
    return
  }
  // 隐私门禁：写相册属隐私接口，走分场景授权说明（首次使用时弹出，用途文案与行为一致）
  const agreed = await ensurePrivacyAuthorize('poster')
  if (!agreed) return
  saving.value = true
  // 按 dpr 导出，避免保存到相册后海报发虚
  const dpr = getDpr()
  uni.canvasToTempFilePath({
    canvas: canvasNode,
    destWidth: W * dpr,
    destHeight: H * dpr,
    success: (r) => {
      uni.saveImageToPhotosAlbum({
        filePath: r.tempFilePath,
        success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
        fail: (e) => {
          if (String(e.errMsg || '').includes('auth')) {
            uni.showModal({ title: '需要相册权限', content: '请在设置中允许保存到相册后重试', showCancel: false })
          } else {
            uni.showToast({ title: '保存失败', icon: 'none' })
          }
        },
        complete: () => {
          saving.value = false
        }
      })
    },
    fail: () => {
      saving.value = false
      uni.showToast({ title: '生成失败', icon: 'none' })
    }
  })
}
</script>

<style lang="scss" scoped>
.poster-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20rpx;
}
.poster-canvas {
  display: block;
  border-radius: 16rpx;
}
.poster-actions {
  margin-top: 24rpx;
  width: 100%;
}
.pa-btn.save {
  background: $accent;
  color: #fff;
  border-radius: $radius-pill;
  font-size: 32rpx;
  font-weight: $weight-semibold;
  line-height: 2.6;
  box-shadow: $shadow-pop;
}
.pa-btn.save::after {
  border: none;
}
.poster-tip {
  margin-top: 12rpx;
  font-size: 22rpx;
  color: $text-3;
}
</style>