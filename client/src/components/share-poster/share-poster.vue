<template>
  <view class="poster-wrap">
    <!-- 绘制画布：固定藏在屏幕外，只负责离屏绘制。
         ⚠️ 不能把画布直接放进弹层，也不能给它加 background / box-shadow / 圆角等视觉样式——
         canvas 2d 带这类样式在部分机型/基础库会脱离同层渲染，退化为原生层：
         内容错位、跟随页面滚动、fixed 弹层（z-index 999）盖不住它（v6 实锤）。
         弹层里只展示导出后的 <image>，普通组件不存在这些问题 -->
    <canvas
      type="2d"
      id="posterCanvas"
      class="poster-canvas"
      :style="{ width: W + 'px', height: H + 'px' }"
    ></canvas>

    <image
      v-if="posterImage"
      class="poster-img"
      :src="posterImage"
      mode="widthFix"
    />
    <view v-else class="poster-placeholder">
      <text class="poster-placeholder-text">正在生成海报…</text>
    </view>

    <view class="poster-actions">
      <button class="pa-btn save" @click="saveToAlbum" hover-class="hover-press">保存到相册</button>
    </view>
  </view>
</template>

<script setup>
/**
 * 分享海报组件（Canvas 2D 离屏绘制 → 导出图片 → <image> 展示）
 * v6.1 架构：画布固定在屏幕外（left:-9999px）只做绘制，draw 完立即 canvasToTempFilePath
 * 导出临时图片，弹层里只渲染 <image>。这层隔离挡掉了 canvas 原生层的全部怪象
 * （错位/滚动穿透/透底）。v6 视觉设计不变：黑头部品牌带 + 大留白圆角分数环 +
 * 描边等级胶囊 + 圆角药丸五维条 + 发丝线分区 + 品牌方块底部带，全图黑白灰三级色。
 */
import { ref, onMounted, getCurrentInstance } from 'vue'
import { ensurePrivacyAuthorize } from '@/utils/privacy'

const props = defineProps({
  score: { type: Number, default: 0 },
  grade: { type: String, default: '' },
  positionName: { type: String, default: '' },
  dimensionScores: { type: Array, default: () => [] }
})

// 画布逻辑尺寸（px）。W=300 与报告页弹层 .poster-panel(660rpx - 60rpx 内边距) 精确对齐
const W = 300
const H = 560
const canvasId = 'posterCanvas'
const instance = getCurrentInstance()
const saving = ref(false)
// 导出完成的临时图片路径：弹层展示与保存都用它
const posterImage = ref('')

const getDpr = () => {
  try {
    const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
    return info.pixelRatio || 2
  } catch (e) {
    return 2
  }
}

/* 圆角矩形路径（低版本基础库无 ctx.roundRect，手动 arcTo） */
const rr = (ctx, x, y, w, h, r) => {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const draw = (canvas) => {
  const dpr = getDpr()
  canvas.width = W * dpr
  canvas.height = H * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, W, H)

  // 色板：单色三级灰阶（与全站 ink 体系一致）
  const INK = '#1A1A1A'
  const SUB = '#666666'
  const MUTED = '#9B9B9B'
  const FAINT = '#BFBFBF'
  const TRACK = '#F2F2F2'
  const BAND = '#F7F7F7'
  const LINE = '#EFEFEF'
  const M = 24 // 统一左右页边距

  ctx.textBaseline = 'middle'

  // ===== 1. 头部品牌带（黑）：品牌 + 标语 + 日期 =====
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, W, 90)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.font = 'bold 24px sans-serif'
  ctx.fillText('面霸AI', M, 38)
  ctx.font = '11px sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.62)'
  ctx.fillText('AI 实时面试模拟', M, 66)
  const now = new Date()
  const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.fillText(dateStr, W - M, 38)

  // ===== 2. 场次 overline =====
  ctx.fillStyle = MUTED
  ctx.font = '11px sans-serif'
  ctx.textAlign = 'center'
  const posName = String(props.positionName || '综合面试').slice(0, 14)
  ctx.fillText(`模拟面试 · ${posName}`, W / 2, 118)

  // ===== 3. 分数环：细轨道 + 圆帽进度，居中 =====
  const cx = W / 2
  const cy = 218
  const r = 54
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.strokeStyle = TRACK
  ctx.stroke()
  const pct = Math.max(0, Math.min(100, Number(props.score) || 0)) / 100
  if (pct > 0) {
    const start = -Math.PI / 2
    ctx.beginPath()
    ctx.arc(cx, cy, r, start, start + Math.PI * 2 * pct)
    ctx.strokeStyle = INK
    ctx.stroke()
  }
  ctx.fillStyle = INK
  ctx.font = 'bold 42px sans-serif'
  ctx.fillText(String(props.score), cx, cy - 4)
  ctx.font = '10px sans-serif'
  ctx.fillStyle = FAINT
  ctx.fillText('综合评分', cx, cy + 22)

  // ===== 4. 等级胶囊：独立于环外下方，绝不压线 =====
  if (props.grade) {
    const pw = 60
    const ph = 24
    const px = cx - pw / 2
    const py = 296
    ctx.lineWidth = 1.5
    rr(ctx, px, py, pw, ph, ph / 2)
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.fillStyle = INK
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(`${props.grade} 级`, cx, py + ph / 2 + 0.5)
  }

  // ===== 5. 五维条：圆角药丸轨道 + 右对齐数值 =====
  let y = 348
  const trackX = 100
  const trackW = 136
  const labels = props.dimensionScores || []
  labels.forEach((d) => {
    const score = Math.max(0, Math.min(10, Number(d.score) || 0))
    const shown = Math.round(score * 10) / 10
    ctx.fillStyle = SUB
    ctx.font = '11px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(d.name, M, y)
    ctx.fillStyle = TRACK
    rr(ctx, trackX, y - 4, trackW, 8, 4)
    ctx.fill()
    if (score > 0) {
      ctx.fillStyle = INK
      rr(ctx, trackX, y - 4, Math.max(8, trackW * score / 10), 8, 4)
      ctx.fill()
    }
    ctx.fillStyle = INK
    ctx.textAlign = 'right'
    ctx.fillText(`${shown}/10`, W - M, y)
    y += 25
  })

  // ===== 6. 发丝线 + AI 免责声明（海报会脱离小程序传播，必须自带标识） =====
  ctx.strokeStyle = LINE
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(M, 472)
  ctx.lineTo(W - M, 472)
  ctx.stroke()
  ctx.fillStyle = FAINT
  ctx.font = '9px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('成绩由 AI 生成，仅供学习参考', W / 2, 490)

  // ===== 7. 底部信息带：品牌方块 + 引导文案 =====
  ctx.fillStyle = BAND
  ctx.fillRect(0, 506, W, H - 506)
  ctx.fillStyle = INK
  rr(ctx, M, 518, 30, 30, 8)
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 15px sans-serif'
  ctx.fillText('面', M + 15, 533)
  ctx.fillStyle = INK
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('微信搜索「面霸AI」', 64, 525)
  ctx.font = '10px sans-serif'
  ctx.fillStyle = MUTED
  ctx.fillText('立即开启模拟面试', 64, 543)
}

let canvasNode = null
let exportRetries = 0

// 绘制 → 导出临时图片。导出偶发失败（画布时序冲突）自动重试，最多 3 次
const exportPoster = () => {
  uni.canvasToTempFilePath({
    canvas: canvasNode,
    destWidth: W * getDpr(),
    destHeight: H * getDpr(),
    success: (r) => {
      posterImage.value = r.tempFilePath
    },
    fail: () => {
      if (exportRetries++ < 3) setTimeout(exportPoster, 300)
      else uni.showToast({ title: '海报生成失败，请关闭后重试', icon: 'none' })
    }
  })
}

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
      exportPoster()
    })
}

onMounted(init)

const saveToAlbum = async () => {
  if (!posterImage.value) {
    uni.showToast({ title: '海报生成中，请稍候', icon: 'none' })
    return
  }
  // 隐私门禁：写相册属隐私接口，走分场景授权说明（首次使用时弹出，用途文案与行为一致）
  const agreed = await ensurePrivacyAuthorize('poster')
  if (!agreed) return
  saving.value = true
  uni.saveImageToPhotosAlbum({
    filePath: posterImage.value,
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
}
</script>

<style lang="scss" scoped>
.poster-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.poster-canvas {
  /* 离屏画布：只在屏幕外存在，不加任何视觉样式（见模板顶部注释） */
  position: fixed;
  left: -9999px;
  top: 0;
}
/* 弹层里展示的是导出后的图片：普通组件，圆角/投影随便加，不会再有渲染怪象 */
.poster-img {
  display: block;
  width: 100%;
  border-radius: 16rpx;
  box-shadow: 0 4rpx 24rpx rgba(26, 26, 26, 0.08);
}
.poster-placeholder {
  width: 100%;
  /* 高度 = 图片等比高度（300×560），生成完成前后布局不跳动 */
  height: 1120rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #FAFAFA;
  border-radius: 16rpx;
}
.poster-placeholder-text {
  font-size: 24rpx;
  color: $text-3;
}
.poster-actions {
  margin-top: 24rpx;
  width: 100%;
}
.pa-btn.save {
  background: $ink;
  color: #fff;
  border-radius: $radius-pill;
  font-size: 32rpx;
  font-weight: $weight-semibold;
  line-height: 2.6;
}
.pa-btn.save::after {
  border: none;
}
</style>
