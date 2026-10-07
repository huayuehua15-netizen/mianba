/**
 * 生成噪点纹理 PNG（供小程序 <image> 使用）
 *
 * 为什么需要这张图：
 *   小程序 WXSS 不支持 SVG filter（feTurbulence），也无法在 CSS 里直接画颗粒，
 *   所以把 SVG feTurbulence 噪点在 Node 侧光栅化成 base64 PNG，再当作静态资源引用。
 *   颗粒是「编辑式 Noir」质感的核心：压在黑色 Hero 上，把塑料感的纯色渐变
 *   变成有呼吸的胶片质感。
 *
 * 输出：grain.png（白底透明颗粒，blend 到深色卡上做胶片噪点）
 */
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

// 检查是否有可用的图像库（sharp / canvas），没有就用纯 JS 生成
let outDir = path.resolve(__dirname, '../client/src/static')

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

/**
 * 纯 Node 生成噪点 PNG（无依赖）
 * 生成 size x size 的灰度噪点，用 zlib 压缩成合法 PNG
 *
 * 颗粒算法：纯随机会有「电视雪花」的细碎感；真实胶片颗粒是高频细粒 + 轻微团聚。
 * 所以先撒随机点，再做一次 3x3 box blur 让相邻颗粒略微聚团，最后归一化透明度。
 * 不用正弦波做低频——正弦在画面上会留下肉眼可见的规则条带，是「脏」的来源。
 */
function generateGrainPNG(size = 256, maxAlpha = 0.20) {
  const zlib = require('zlib')

  // 固定种子的伪随机（mulberry32），保证同一机器多次生成结果一致
  let seed = 20260617
  const rand = () => {
    seed |= 0
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  // 第一步：随机颗粒值
  const noise = new Float32Array(size * size)
  for (let i = 0; i < noise.length; i++) noise[i] = rand()

  // 第二步：3x3 box blur，制造轻微团聚（胶片颗粒不是纯白噪声）
  const blurred = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0
      let count = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy
          const xx = x + dx
          if (yy >= 0 && yy < size && xx >= 0 && xx < size) {
            sum += noise[yy * size + xx]
            count++
          }
        }
      }
      blurred[y * size + x] = sum / count
    }
  }

  // PNG 每行前置一个 filter byte（0 = None）
  const rowBytes = size * 4 + 1
  const raw = Buffer.alloc(rowBytes * size)
  for (let y = 0; y < size; y++) {
    raw[y * rowBytes] = 0
    for (let x = 0; x < size; x++) {
      // 轻微提亮中间值，让颗粒在低透明度下仍可见
      const v = Math.pow(blurred[y * size + x], 0.85)
      const a = Math.round(v * maxAlpha * 255)
      const idx = y * rowBytes + 1 + x * 4
      raw[idx] = 255
      raw[idx + 1] = 255
      raw[idx + 2] = 255
      raw[idx + 3] = a
    }
  }

  // 组装 PNG
  function crc32(buf) {
    let c = ~0
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i]
      for (let k = 0; k < 8; k++) {
        c = (c >>> 1) ^ (0xEDB88320 & -(c & 1))
      }
    }
    return (~c) >>> 0
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length, 0)
    const typeBuf = Buffer.from(type, 'ascii')
    const crcBuf = Buffer.alloc(4)
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
    return Buffer.concat([len, typeBuf, data, crcBuf])
  }

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8    // bit depth
  ihdr[9] = 6    // color type RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const idat = zlib.deflateSync(raw, { level: 9 })
  const iend = Buffer.alloc(0)

  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', iend)])
}

ensureDir(outDir)
const png = generateGrainPNG(256, 0.20)
const target = path.join(outDir, 'grain.png')
fs.writeFileSync(target, png)
console.log('grain.png written:', png.length, 'bytes ->', target)
