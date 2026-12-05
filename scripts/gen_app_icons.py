# -*- coding: utf-8 -*-
"""
生成 App 端图标（Android 各密度 / 自适应图标 / Google Play 商店图标 / iOS）

视觉沿用 VI 手册第 05 页「同心墨印 / Concentric Ink Seal」，与 make_assets.py
的 draw_concentric() 同源公式：
  ri = r * (0.34 + 0.18*i)   第 i 道同心弧半径
  ox = r * 0.055 * i         水平偏心
  oy = -r * 0.032 * i        垂直偏心
  线色 rgba(255,255,255,.55) 印于深墨圆底 #14110D

⚠️ 关键：手册第 01 条「外圆裁切 —— 圆形在容器内裁切，形成记录纸被裁边的
印刷感」。偏心弧的外延其实会超出墨圆边界（i=3 时 0.88r + 0.165r ≈ 1.045r），
所以必须先 clip 到墨圆内再画弧，溢出的部分被裁掉才是设计本意；
不裁会变成白线印在纸底上，看着像图标没对齐。

纸底取设计系统 $paper = #F7F6F3（不用纯白：图标要和页面底色同源）。

用法：
  <python> scripts/gen_app_icons.py
输出：client/src/static/app-plus/app-icons/

⚠️ 为什么必须放在 static/app-plus/ 而不是 static/app-icons/：
   uni-app 的 vite-plugin-uni/dist/plugins/copy.js:28-46 规定，
   `static/{平台名}/` 是平台专有目录，构建时只拷贝当前平台的那一份。
   放在 static/ 根下会被**所有**平台全量拷贝 —— 实测 24 个图标共 460KB
   会整个塞进微信小程序主包（主包上限 2048KB，占掉 36.5%），
   而微信端根本用不到这些图。放进 app-plus/ 后小程序产物回到基线。
"""
import os
from PIL import Image, ImageDraw, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "client", "src", "static", "app-plus", "app-icons")
os.makedirs(OUT, exist_ok=True)

PAPER = (247, 246, 243)        # $paper #F7F6F3
INK = (23, 19, 14)             # $ink   #17130E
STROKE = (255, 255, 255, 150)  # rgba(255,255,255,.55)
SS = 4                         # 超采样倍率


def draw_seal(im, cx, cy, r, n=4, width=3.0):
    """先铺墨圆，再把同心弧裁切在墨圆内叠加（手册第 01 条「外圆裁切」）。"""
    ImageDraw.Draw(im).ellipse((cx - r, cy - r, cx + r, cy + r), fill=INK)

    # 弧画在独立透明层上
    rings = Image.new("RGBA", im.size, (0, 0, 0, 0))
    rd = ImageDraw.Draw(rings)
    w = max(1, int(round(width)))
    for i in range(n):
        ri = r * (0.34 + 0.18 * i)
        ox = r * 0.055 * i
        oy = -r * 0.032 * i
        rd.ellipse((cx - ri + ox, cy - ri + oy, cx + ri + ox, cy + ri + oy),
                   outline=STROKE, width=w)

    # 用圆掩膜裁掉溢出墨圆的部分
    circle = Image.new("L", im.size, 0)
    ImageDraw.Draw(circle).ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    rings.putalpha(ImageChops.multiply(rings.split()[3], circle))

    im.alpha_composite(rings)


def render(size, r_ratio=0.30, n=4, transparent=False, stroke_px=None):
    """返回 size×size 的 PIL Image（已 LANCZOS 降采样）。"""
    S = size * SS
    bg = (0, 0, 0, 0) if transparent else PAPER + (255,)
    im = Image.new("RGBA", (S, S), bg)
    cx = cy = S / 2.0
    r = S * r_ratio

    # 线宽：以 1024 成品为基准的 3px，换算到超采样画布；小尺寸给一个下限防止糊
    if stroke_px is None:
        stroke_px = 3.0 * (size / 1024.0) * SS
    draw_seal(im, cx, cy, r, n=n, width=stroke_px)

    return im.resize((size, size), Image.LANCZOS)


def save(name, im):
    p = os.path.join(OUT, name)
    im.save(p, "PNG", optimize=True)
    print("  OK  %-32s %7d B  %dx%d" % (name, os.path.getsize(p), im.width, im.height))


print("生成 App 图标（同心墨印 / Concentric Ink Seal）：")

# ---------- 1. 主图标 1024（iOS 用；不透明，App Store 要求无 alpha） ----------
save("icon-1024.png", render(1024, r_ratio=0.30, stroke_px=3.0 * SS))

# ---------- 2. Android 各密度 ----------
# 小尺寸减弧数 + 加粗线（否则 48px 下 3 道 0.14px 的线全糊成一团）
ANDROID = [
    ("mdpi", 48, 2, 1.6), ("hdpi", 72, 3, 1.6),
    ("xhdpi", 96, 3, 1.5), ("xxhdpi", 144, 4, 1.2),
    ("xxxhdpi", 192, 4, 1.1),
]
for density, size, n, mul in ANDROID:
    sp = max(1.2, 3.0 * (size / 1024.0) * SS * mul)
    save("android-%s-%d.png" % (density, size),
         render(size, r_ratio=0.32, n=n, stroke_px=sp))

# ---------- 3. Google Play 商店图标 512（32-bit PNG，不透明） ----------
save("play-512.png", render(512, r_ratio=0.30, stroke_px=3.0 * (512 / 1024.0) * SS).convert("RGB"))

# ---------- 4. Android 自适应图标 108dp ----------
# 安全区：可见区是直径 72/108，但只有中央 66/108 保证不被裁 → 圆直径须 ≤ 66/108
# 108dp @ 4x = 432px → 安全圆直径 = 432 * 66/108 = 264 → r_ratio = 132/432 = 0.3056
ADAPTIVE = 432
save("adaptive-foreground-432.png",
     render(ADAPTIVE, r_ratio=0.3056, transparent=True, stroke_px=3.0 * (ADAPTIVE / 1024.0) * SS))
save("adaptive-background-432.png",
     Image.new("RGBA", (ADAPTIVE, ADAPTIVE), PAPER + (255,)))

# 圆形预览（部分启动器 / Play 商店圆形裁切）
rnd = Image.new("RGBA", (ADAPTIVE, ADAPTIVE), (0, 0, 0, 0))
mask = Image.new("L", (ADAPTIVE * SS, ADAPTIVE * SS), 0)
ImageDraw.Draw(mask).ellipse((0, 0, ADAPTIVE * SS - 1, ADAPTIVE * SS - 1), fill=255)
mask = mask.resize((ADAPTIVE, ADAPTIVE), Image.LANCZOS)
rnd.paste(render(ADAPTIVE, r_ratio=0.3056), (0, 0), mask)
save("adaptive-round-432.png", rnd)

# ---------- 5. iOS 全套 ----------
IOS = [20, 29, 40, 58, 60, 76, 80, 87, 120, 152, 167, 180, 1024]
for s in IOS:
    n = 2 if s <= 40 else (3 if s <= 76 else 4)
    sp = max(1.2, 3.0 * (s / 1024.0) * SS * (1.5 if s <= 76 else 1.0))
    save("ios-%d.png" % s, render(s, r_ratio=0.32, n=n, stroke_px=sp).convert("RGB"))

# ---------- 6. 启动图中心标记 ----------
save("splash-mark-256.png",
     render(256, r_ratio=0.40, transparent=True, stroke_px=3.0 * (256 / 1024.0) * SS))

print("\n输出目录: %s" % OUT)
print("共 %d 个文件" % len(os.listdir(OUT)))
