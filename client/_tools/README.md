# 项目工具脚本（一次性迁移 + 图标自检 + 两道强制守卫）

**日常开发不需要运行这些脚本**，但 `check_text_integrity.py` 与 `check_build_output.py`
是**例外**——它们是强制守卫，见下两节。

## ⚠️ 文字完整性守卫（改源码后强制）

```bash
python _tools/check_text_integrity.py
```

**任何批量改写源文件的脚本跑完后，无论它自报改了多少处，都必须紧接着跑一次本脚本。**
退出码非 0 = 发现严重损坏，先修文字再继续别的事。

原因：2026-09-15 发生过 `interview-config/index.vue` **整页 852 个中文字符被 1:1 替换成 `?`**
的事故，而**构建照常通过、页面结构完好**，靠用户截图才发现。详见 `docs/HANDOFF.md` §0.14。
**构建通过 ≠ 文字没坏**——验证"页面没坏"的唯一办法是查文案关键字是否在产物 wxml/js 里。

## ⚠️ 构建产物守卫（每次构建后强制）

```bash
npm run build:mp-weixin
python _tools/check_build_output.py
```

**构建返回码是 0 也不代表产物可用。** 2026-09-15 出现过一次「构建被中断」：
uni-app 已经把目录建好、`app.json` 也写了，但**静态资源一个都没拷进去** ——
微信开发者工具直接报 8 条 `app.json ["tabBar"]["list"][0]["iconPath"]: "static/tabbar/home.png" 未找到`。
连 `default-avatar.png`、`ip_mianba_smile.png` 也一起没了。

守卫的六项检查：

| # | 检查 | 能抓到的真实故障 |
| --- | --- | --- |
| 1 | 静态资源完整性 | 源码 + `pages.json` 的 `static/` 引用逐个解析；逐条模拟 app.json 的 tabBar 校验 |
| 2 | 产物污染 | `_backup*` / `_deprecated` / `.bak` 混进包（曾把 `_backup_tabbar_origin/` 放进 `src/static/`） |
| 3 | 页面完整性 | 页面数 vs `pages.json`；WXML < 600 字节 = 模板被编译器吞 |
| 4 | 产物文字完整性 | 连续问号 / 非 UTF-8（编码损坏） |
| 5 | 样式 token | 关键色值在位；被禁用的渐变是否回归 |
| 6 | JSON 合法性 + 空文件 | 全部 27 个 json 逐个解析（**页面级 `index.json` 也算**，漏过它导致微信报 Empty file is NOT a valid json）；全产物 0 字节文件扫描（构建被打断会留下成片的空文件） |

**守卫自身也要自检**：写完后人为删掉一个 tabbar 图标 + 一个页面 wxml，确认它真能报错
（`python _tools/check_build_output.py dist/_selftest`）。已验证能抓到——
否则就是又一次"工具骗人"。

### 两条纪律

- **备份目录绝不能放在 `src/static/` 下**。整个目录会被打进包；备份放 `_design_backup/`（`src/` 之外）。
- **构建被中断后必须完整重建**（`rm -rf dist/build/mp-weixin && npm run build:mp-weixin`），
  不要"补几个缺的文件"就算完——你没看到的地方可能还缺别的。

## 设计系统迁移（v22 单色化）

| 脚本 | 作用 | 状态 |
| --- | --- | --- |
| `repair_active.py` | 以损坏前的 `dist` 产物为基准，差分还原被误删的 16 处 `:active` 选择器 | 已完成 |
| `finalize_press.py` | 规范按压反馈格式，统一 `:active` 透明度与 `transform`，补齐 `transition` | 已完成 |

> `normalize_press.py`（早期版本）曾把单行 `:active` 规则的选择器一并替换掉，造成选择器丢失，
> **已删除**以避免误用；其功能由 `finalize_press.py` 正确实现。

## 文字损坏恢复（同类事故再发时用）

| 脚本 | 作用 |
| --- | --- |
| `recover_v2.py` | 「非 ASCII → `?`」损坏的恢复：**正向模拟**做等式验证 + **difflib 序列对齐**消歧 |
| `restore_comments.py` | 补回措辞与旧版有差异、无法自动匹配的代码注释 |
| `assess_recover.py` | 恢复可行性评估（只读，不写文件） |

**两个必须记住的坑：**
1. **不要用哈希匹配**。`<!-- ???? -->` 这类同形态不同文案的行会塌缩成一个键，导致张冠李戴
   （实测把「难度等级」填成了「面试类型」）。必须用**序列对齐**，靠相邻行锚定位置。
2. **还原后必须逐行通读**。哈希/对齐全部"通过"也不代表内容正确。
   另注意 ASCII 直引号（`"`）不会变成 `?`，会让该行的损坏形态与旧版不一致而漏配。

## 图标工作流（v28：Lucide 静态 + morphicons 动态）

> 2026-10-09 起，图标源改为 **Lucide**（Feather 的官方维护分支），
> 动态变形由 **morphicons** 纯核心驱动。下面这套脚本是新的单一事实来源；
> 下一节 v22 的 `morii-icons.draft.js` / `add_morii_icons.py` 流程已被取代（保留作追溯）。

### 为什么换 Lucide

原图标即 Feather 风格（24×24 / 描边 2 / round cap+join），Lucide 与之同族同网格。
实测 44 对图标光学尺寸**中位数比值 1.000**（旧 20.0×20.0 vs Lucide 20.0×20.0）。
另有 6 个图标（chevron-right/down、plus、minus、setting、setting-grid）**保留旧几何**，
因为项目手工调过尺寸，替换会回归 —— 逐条理由见 `gen-icons.mjs` 的 KEEP 注释。

### 脚本一览

| 脚本 | 作用 |
| --- | --- |
| `gen-icons.mjs` | Lucide 数据 → `src/utils/svg-icons.js`（base64 + 色值烘焙）。**幂等**，含完备性自检（不得丢图标） |
| `measure-icons.mjs` | 旧↔新图标**光学尺寸**逐个测量（解析法：贝塞尔精确极值 + 描边外扩），输出跳档清单 |
| `_morph-lib.mjs` | **生成器与验证器共用的变形逻辑**（PAIRS 定义 / 弹簧采样 / 序列化 / canonicalD） |
| `gen-morphs.mjs` | morphicons 纯核心 → `src/utils/morph-icons.js` 帧序列（构建期烘焙） |
| `verify-morphs.mjs` | 帧序列验证：端点**字符串精确相等**、中间帧在动、t 单调、页面↔帧**双向接入性** |
| `make-morph-preview.mjs` | 生成 `morph-preview.html`（双击即可在浏览器看动画，无需起服务） |
| `verify_morphs.py` | 目视接触印相 `morph-contact-sheet.png`（Pillow 栅格化，不依赖浏览器） |
| `make_icon_diff.py` | 旧↔新图标对照 `icons-before-after.png`，尺寸差 >15% 标红 |
| `_check_consistency.mjs` | **动画端点 ↔ 页面静态图标**同源性核对（防切换瞬间跳变） |
| `_check_dist_sync.mjs` | 产物 ↔ 源码 data URI **逐条一致** + 时间戳新鲜度 |
| `_check_preview.mjs` | 预览页帧序列与产物逐条一致 |
| `_check_new_icons.mjs` | 新增图标就绪 + 颜色变体必须同形 |
| `_check_no_text_arrows.mjs` | 全站无「文字符号当图标」残留（**剥注释后**判定） |
| `audit_icon_reuse.mjs` | 图标重复审计：区分**可复用符号**与**语义冲突** |
| `audit_fake_icons.mjs` | 「文字符号 / CSS 拼装」当图标用 的残留扫描 |
| `arrow_size_calibration.py` | 文字箭头 → 图标 的尺寸标定（墨迹等高） |
| `replace_text_arrows.mjs` | 批量把文字箭头换成 chevron 图标 |
| `gen_tabbar.py` | Lucide 线性图标 → tabBar PNG（81×81、透明底、双态） |
| `check_tabbar.py` | tabBar PNG 校验：合法性/尺寸/透明/对比度/pages.json 引用 |
| `tabbar_realsize_check.py` | tabBar 候选图标**真机尺寸**可读性对照 |
| `make_settings_icon_diff.py` | 设置页图标去重对照（修复前/后并排） |
| `_selftest_*.mjs` | 三个自检：测量算法（11 项）、变形库（26 项）、组件状态机（35 项） |

### 标准流程

```bash
cd client
# 1. 改图标（编辑 gen-icons.mjs 的 MAP / KEEP）→ 生成 + 量尺寸
node _tools/gen-icons.mjs && node _tools/measure-icons.mjs

# 2. 改变形对（编辑 _morph-lib.mjs 的 PAIRS）→ 生成 + 验证
node _tools/gen-morphs.mjs && node _tools/verify-morphs.mjs

# 3. 一致性 + 预览（改完页面后）
node _tools/_check_consistency.mjs
node _tools/make-morph-preview.mjs

# 4. 构建后必跑（含本文件开头两节的项目守卫）
npm run build:mp-weixin
node _tools/_check_dist_sync.mjs
python _tools/check_build_output.py
```

### 这套流程里踩过并已固化的坑

1. **`Spring` 没有 constructor**：`new Spring(k, c)` 会**静默忽略参数**（类字段默认 k=250/c=24），
   三个预设跑出完全相同的曲线。必须显式 `s.config(k, c)`。已由 `_selftest_morphlib.mjs` 反证覆盖。
2. **弹簧采样窗口不能拍脑袋**：固定 0.55s 而 snappy 约 0.24s 就收敛 → 前 3 帧吃掉 92% 位移、
   后 3 帧静止。改为按**真实收敛时间**采样，并对 x 取前缀最大值去回弹（保持单调）。
3. **首/末帧必须 canonical snap**：插值折线只是近似，实测"图标→帧"偏差达 2.1 网格单位
   （静止态缺笔）。首/末帧直接用 `canonicalD()` 的精确曲线。
4. **验证逻辑不能与实现各写一份**：曾把弹簧采样在生成器与验证器里各写一遍，改了生成器后
   验证器还在跑旧逻辑，报了 8 个假警报。现统一 import `_morph-lib.mjs`。
5. **几何度量有噪声地板**：同一曲线用不同密度采样，Hausdorff 就有 0.36~0.71 的差异；
   阈值定在噪声以下 → 全是假警报。**精确的性质要用精确的方法验**（字符串相等）。
6. **正则解析 JS 源码很脆弱**：抽文件后匹配 0 项、多行写法漏项，两次都导致脚本
   "静默产出空白图却报通过"。现改为让 node 直接导出 JSON，并强制"解析到 0 项就报错退出"。
7. **属性名正则要含数字**：`[a-zA-Z-]+` 匹配不到 `x1/x2/y1/y2`，`<line>` 坐标整条丢失，
   导致 order 图标被误测成 4.4 宽（真实 20）。已加回归用例。
8. **烘焙必须有人用**：小程序主包 2MB，帧序列是纯静态资源。曾烘 8 对 78KB 而只接入 3 对。
   现在 `verify-morphs.mjs` 做**双向**核对：用了的必须烘焙、烘焙的必须有人用。
9. **别用 `resize((w // 1, h // 1))`**：除以 1 是恒等变换，超采样画布压根没缩回去，
   成品 8 行图标糊成一团黑。绘制要统一在超采样空间，最后一次性缩回。
10. **"重复"不等于缺陷 —— 审计脚本必须区分**：`audit_icon_reuse.mjs` 第一版把所有重复
    都报成问题，结果把 `chevron-right`（每个可进入的列表行都该有）、`arrow-left`
    （每个页面的返回键）也报成缺陷。这类**可复用符号**的重复正是"一致性"，
    改得五花八门反而更糟。真正的问题是**语义不同却共用同一图标**
    （如设置页 ⓘ 同时表示"用户协议/登录方式/检查更新"）。现在用白名单区分两者。
11. **"文字符号当图标"要用剥注释后再判定**：`_check_no_text_arrows.mjs` 第一版按
    "行首是否以注释符号开头"过滤，但 HTML/CSS 注释是**跨行**的 —— 注释块第 2 行
    不以 `<!--` 开头，被误报成实际代码。必须先把注释整块剥掉再找。
12. **符号 ≠ 图标**：`audit_fake_icons.mjs` 第一版把隐私政策里
    "我的 → 设置 → 清空我的数据" 这类**正文路径说明**也报成问题（9/13 是误报）。
    那些箭头是**文字内容**，本来就该是文字。只有独立成模板节点
    （`<text ...>→</text>`）的才算 UI 图标。
13. **文字字符的墨迹 ≠ 字号**：把文字箭头换成图标时，字符 `›` 的墨迹高只占字号
    **36%**（36rpx 字号 → 墨迹仅 12.8rpx）。直接沿用 `font-size` 当图标尺寸会明显偏大。
    正确做法是按"墨迹等高"反推（见 `arrow_size_calibration.py`）。

## 图标工作流（morii-icon，v22 时期，已被上节取代）

### `morii-icons.draft.js` —— 图标注册表（单一事实来源）

供 `~/.workbuddy/skills/morii-icon/build-gallery.mjs` 渲染接触印相做目视自检。
内容 = 项目现有 31 个图标的**原始 SVG 内部标记**（从 `src/utils/svg-icons.js` 的 base64 解码）
+ 待新增图标。新增图标不带 `z_ref_` 前缀，便于与现有图标并排比对光学尺寸。

**扩充图标时的标准流程：**

```bash
# 1. 在 morii-icons.draft.js 里加/改图标（值 = <svg viewBox="0 0 24 24"> 内部标记）
# 2. 重新生成草稿（会重新从 svg-icons.js 解码现有图标）
python _tools/make_icon_draft.py

# 3. 渲染接触印相（浅色 + 深色两版）
node ~/.workbuddy/skills/morii-icon/build-gallery.mjs build _tools/morii-icons.draft.js \
  --out C:/Users/niu/AppData/Local/Temp/iconcheck

# 4. 渲染真实尺寸并排图（16/32/48px，浅+深），再用 Chrome 截图
python _tools/make_icon_detail.py
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu \
  --hide-scrollbars --force-device-scale-factor=1 --screenshot=<out>.png \
  --window-size=1080,640 "file:///C:/Users/niu/AppData/Local/Temp/iconcheck/detail2.html"

# 5. 目视确认后写入图标库（base64 + #1A1A1A 烘焙）
python _tools/add_morii_icons.py
```

| 脚本 | 作用 |
| --- | --- |
| `make_icon_draft.py` | 解码现有图标 + 新图标 → 生成 `morii-icons.draft.js` |
| `make_icon_check.py` | 生成浅/深两版接触印相页 + 真实尺寸并排页 |
| `make_icon_detail.py` | 生成 16/32/48px 细节终检页（浅 + 深） |
| `add_morii_icons.py` | 把新图标以 base64 + 家族包裹结构写入 `src/utils/svg-icons.js` |
| `make_delivery_check.py` | 用**产物真实图标数据**渲染奖章网格/刷新按钮，做交付前目视确认 |
| `replace_emoji.py` | 把 UI 中的 emoji 换成图标（已完成，保留作追溯） |

**为什么要绕这一圈**：小程序 `<image src="data:...">` 是独立文档，`currentColor` 无法穿透，
必须把色值烘焙进 SVG；而 `build-gallery.mjs` 期望的是**未烘焙的原始标记**，所以草稿与成品
是两份文件——草稿用 `currentColor` 便于双主题比对，成品用 `#1A1A1A` 供 `<image>` 使用。

## 环境备注

- 复杂脚本一律**写成文件再执行**：Git Bash 向 `python -c` / heredoc 传参会吞掉 `\s` 等转义，
  导致脚本静默匹配 0 项（本项目已多次踩到）。
- 批量改写 CSS 前必须回读文件确认；脚本自报计数不可信。
- `dist/build/mp-weixin` 可能被微信开发者工具占用：`rm -rf` / 改名会 `EPERM` 或
  `Device busy`。**不要与锁搏斗——直接原地覆盖构建**（构建器能写文件内容，
  实测 `npm run build:mp-weixin` 在被锁目录上照样 DONE）。构建完必须跑产物守卫，
  因为"被中断的构建"也会留下 0 字节的 app.json/app.wxss。

## 按钮/观感改动工作流（先量、先渲染对比，再动手）

| 脚本 | 作用 |
| --- | --- |
| `measure_cta_ratio.py` | 扫参考 APP 截图，量按钮 高/宽/圆角，输出"圆角/高"比值（本项目参考 = 0.31 方圆） |
| `audit_radius.py` | 全项目圆角 token 使用审计（改 token 前先看影响面） |
| `audit_buttons.py` | 全项目按钮类元素的 height/border-radius/background 审计（找几何不一致） |
| `make_btn_compare.py` | 渲染多方案真机尺寸对照页（A 现状 / B / C / D 参考量值），目视选定再改 |
| `make_btn_final.py` | 改后渲染"改前 vs 改后"对照 + 受 token 影响的其它按钮 |
| `fix_home_buttons.py` | 首页按钮对重做的执行脚本（已完成，保留作追溯） |

**圆角测量的坑**：圆角矩形顶行左边界在 `left + r`，往下收敛到 `left`。
所以 base 取**最小**左边界，半径 = 左边界降到 base 的行数。
（写成 `max` 会全部量出 0 —— 本项目踩过一次。）

## 同类缺陷扫描（改完页面跑一次）

| 脚本 | 作用 |
| --- | --- |
| `scan_inline_text.py` | 扫 `<text>` 上挂了只有 block 元素才生效的属性（垂直 padding / 宽高）。**扫产物而非源码**：SCSS 有嵌套，源码正则解析 `{}` 会错位；并自动排除 flex 子元素（flex item 会被 blockify，属性其实生效） |
| `icon_measure.py` | 图标光学尺寸测量台：把现有 + 待新增图标渲染成固定 cell 截图，用 PIL 测非白像素 bbox，输出"宽/高/偏心"，与家族基准自动比对是否跳档 |
| `icon_visual_check.py` | 图标目视验证页：40px 并排（与现有图标比）+ 真实尺寸 16/12px + 深色底（验证 `*-white` 变体必要性） |
| `make_verify_check.py` | 页面修复验证：把"修复前/后"并排渲染（如 inline vs block），让缺陷肉眼可见而不是靠口头保证 |
| `make_pages_check.py` | 多页面真机尺寸渲染自检（图标取**产物** base64，尺寸照抄编译后 WXSS） |

### 写扫描/测量脚本时必须先自检工具本身
一天内连续踩到三次"工具出错比不测更糟"：
1. 图标测量台把 cell 左下角的**红色编号**当成图标像素（灰度≈76，低于阈值 120）
   → 所有图标"宽度"虚高到 25~28，部分 cell 只测到标签（高 1.5）
2. 扫描器用 `\bheight` 匹配，把 **`line-height:1.2` 里的 height** 全算进来
   → 60+ 条误报，把真问题淹没
3. 同一扫描器没考虑 **flex 子元素被 blockify** → 20 条里 19 条"其实没问题"

**先用已知答案的样本跑一遍，确认工具的输出是对的，再看它报了什么。**

## 本轮的页面修复脚本（一次性，已完成）

| 脚本 | 作用 |
| --- | --- |
| `fix_help_faq.py` | FAQ 展开文字被裁：盒模型下沉到 `<view>` + 符号换图标 + 首末圆角 + 边距 token 化 |
| `fix_profile_mock.py` | 删除「我的」页 DEV_MOCK，改接真实 userInfo/stats，勋章真实化，签名持久化 |
| `add_icons_v22b.py` | 写入 9 个新图标（含 `check-white`）并顺手修 `star` 偏心；带结构与颜色校验 |
