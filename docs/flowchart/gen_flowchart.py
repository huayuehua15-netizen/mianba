# -*- coding: utf-8 -*-
"""
面霸AI · 核心业务流程图生成器
输出：docs/业务流程图.svg 与 docs/业务流程图.png（同一份版面，两种渲染后端）
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.abspath(os.path.join(HERE, '..'))
OUT_SVG = os.path.join(DOCS, '业务流程图.svg')
OUT_PNG = os.path.join(DOCS, '业务流程图.png')

W = 3240
LEFT, RIGHT = 180, 3020
FONT = "'Microsoft YaHei','PingFang SC','Noto Sans SC','Hiragino Sans GB',sans-serif"
FONT_R = 'C:/Windows/Fonts/msyh.ttc'
FONT_B = 'C:/Windows/Fonts/msyhbd.ttc'

ACC = {1: '#2E4E6F', 2: '#2E4E6F', 3: '#2E4E6F', 4: '#2E4E6F', 5: '#2E4E6F', 6: '#2E4E6F'}
TAGC = {'端': '#6B7480', '服务端': '#6B7480', 'AI': '#6B7480', '数据': '#6B7480', '微信AI': '#6B7480'}
BG = '#FFFFFF'
INK = '#1F2A37'
MUTED = '#5A6675'
EDGE = '#8E98A5'
BAND_BG = '#F5F6F8'
BAND_BD = '#E2E5E9'
NAVY = '#2E4E6F'

# 旧配色 → 克制配色（单一主色 + 一个异常色），渲染时统一映射
CMAP = {
    '#64748B': '#55606E',   # 主线箭头
    '#2563EB': NAVY,        # 阶段一
    '#0D9488': '#4A6572',   # 阶段二
    '#7C3AED': NAVY,        # 阶段三
    '#EA580C': NAVY,        # 阶段四（核心循环）
    '#059669': NAVY,        # 阶段五
    '#DB2777': NAVY,        # 阶段六 / 闭环
    '#DC2626': '#9C4A3C',   # 异常分支
    '#16A34A': '#2F6B4F',   # 是 / 正向
    '#475569': '#4A5560',   # 标注文字
    '#0F172A': INK,
    '#94A3B8': '#8A929C',
    '#CBD5E1': BAND_BD,
}


def cmap(c):
    return CMAP.get(str(c).upper(), c)

POS = {}
NODES, EDGES, LABELS = [], [], []


def nh(lines):
    return 96 + 24 * len(lines)


def P(nid, x, y, w, tag, title, lines=(), accent='#2563EB', dashed=False):
    h = nh(lines)
    NODES.append(dict(kind='proc', x=x, y=y, w=w, h=h, tag=tag, title=title,
                      lines=list(lines), accent=accent, dashed=dashed))
    POS[nid] = dict(cx=x + w / 2, cy=y + h / 2, l=x, r=x + w, t=y, b=y + h, w=w, h=h)
    return POS[nid]


def D(nid, cx, cy, w, h, text, accent='#2563EB'):
    NODES.append(dict(kind='diamond', cx=cx, cy=cy, w=w, h=h, text=list(text), accent=accent))
    POS[nid] = dict(cx=cx, cy=cy, w=w, h=h, l=cx - w / 2, r=cx + w / 2, t=cy - h / 2, b=cy + h / 2)
    return POS[nid]


def A(pts, label=None, color='#64748B', dashed=False, width=2.4, head=True):
    EDGES.append(dict(pts=[tuple(p) for p in pts], color=color, dashed=dashed, width=width, head=head))


def LBL(x, y, text, color='#475569', size=17, bold=False):
    LABELS.append(dict(x=x, y=y, text=text, color=color, size=size, bold=bold))


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


# =========================================================================
# 版面：各阶段纵向区间
# =========================================================================
BAND_TITLES = {
    1: '触发与准入', 2: '面试配置与准入校验', 3: '会话创建与初始化',
    4: '实时对话循环（核心引擎）', 5: '五维评分与报告生成', 6: '数据回流与业务闭环',
}

y = 205
y2 = y + 780
y3 = y2 + 860
y4 = y3 + 800
y5 = y4 + 800
y6 = y5 + 580

BANDS_Y = [
    (1, 195, y + 710),
    (2, y2 - 30, y2 + 790),
    (3, y3 - 30, y3 + 520),
    (4, y4 - 30, y4 + 720),
    (5, y5 - 30, y5 + 500),
    (6, y6 - 30, y6 + 280),
]
# 阶段之间的连线走廊（各取两带之间的空档中线）
GAP12 = (BANDS_Y[0][2] + BANDS_Y[1][1]) / 2
GAP23 = (BANDS_Y[1][2] + BANDS_Y[2][1]) / 2
GAP34 = (BANDS_Y[2][2] + BANDS_Y[3][1]) / 2
GAP45 = (BANDS_Y[3][2] + BANDS_Y[4][1]) / 2
GAP56 = (BANDS_Y[4][2] + BANDS_Y[5][1]) / 2

BAND6_END = BANDS_Y[5][2]
LOOP_Y = BAND6_END + 62          # 闭环回路的走廊（在阶段六带下方）
SUP_Y = LOOP_Y + 118             # 支撑体系标题基线
SUP_END = SUP_Y + 150
H = SUP_END + 130

# ---------------------------------------------------------------- 阶段一
y1 = y
A1 = ACC[1]
P('A1', 180, y1 + 130, 320, '端', '小程序启动', ['onLaunch 注册隐私拦截器', '恢复登录态 → 拉取统计数据'], A1)
P('A2', 570, y1 + 130, 320, '端', '隐私授权拦截', ['头像 / 录音 / 海报分场景授权', '3s 超时降级为自定义弹窗'], A1)
D('D1', 1055, y1 + 200, 230, 150, ['本地 Token', '已登录？'], A1)
P('A5', 1245, y1 + 130, 320, '端', '首页 · 业务主入口', ['开始面试 / 快速练习 / 岗位库', '历史记录 / 数据看板'], A1)
P('A3', 935, y1 + 330, 330, '端+服务端', '静默登录', ['wx.login 取 code → 后端换 openid', '签发 JWT（7 天有效）'], A1)
D('D2', 1455, y1 + 400, 230, 150, ['登录', '成功？'], A1)
P('A4', 1630, y1 + 330, 330, '端', '退避重试 → 手动登录', ['网络类错误 800ms×n 退避重试', '仍失败：引导用户手动登录'], A1)
P('A6', 180, y1 + 545, 340, '微信AI', '微信 AI 生态入口', ['4 个原子 Skill 接口', 'HMAC 签名 + ±5 分钟时窗'], '#16A34A')
D('D3', 760, y1 + 615, 250, 140, ['openid', '可解析？'], '#16A34A')
P('A7', 950, y1 + 555, 320, '微信AI', '游客态处理', ['仅返回 navigate 跳转卡片', '引导进入小程序完成登录'], '#16A34A')
P('A8', 1390, y1 + 555, 340, '微信AI', '建档 / 复用用户', ['免 JWT，首次触达即建号', '直接创建会话，跳过配置页'], '#16A34A')

# ---------------------------------------------------------------- 阶段二
A2 = ACC[2]
P('B1', 180, y2 + 110, 340, '端', '面试配置（七项）', ['类型 / 岗位 / 难度 / 音色', '轮次 3–15 / 语音作答 / 计时'], A2)
D('D4', 700, y2 + 185, 220, 160, ['准入校验', '通过？'], A2)
P('B3', 860, y2 + 110, 330, '端', '读取自定义题目', ['本地 storage 暂存，只读不删', '创建成功后才清除'], A2)
P('B4', 1270, y2 + 110, 330, '端', '提交创建面试', ['POST /interviews（60s）', '每日 10 场免费额度'], A2)
D('D5', 1800, y2 + 185, 220, 160, ['创建', '成功？'], A2)
P('B6', 1960, y2 + 110, 330, '端', '进入面试进行页', ['redirectTo 面试会话页', '首题 TTS 已预合成就绪'], A2)
P('B2', 590, y2 + 340, 340, '端', '拦截与引导', ['未选岗位 → toast 提示', '未登录 → 弹窗引导登录', '额度耗尽 → 次日 0 点恢复'], A2)
P('B5', 1000, y2 + 340, 340, '端', '创建失败提示', ['toast 具体失败原因', '保留表单，可直接重试'], A2)
P('B7', 180, y2 + 555, 340, '端', '快速练习 · 单题', ['GET /practice/question', '题库优先（2078 题）→ AI 兜底'], A2)
P('B8', 590, y2 + 555, 340, 'AI', '单题 AI 点评', ['评分 + 点评 + 优点 + 建议', '不落库，仅本地展示'], A2)
P('B9', 1000, y2 + 555, 340, '端', '继续 / 转入完整面试', ['换一题 · 重新点评', '一键带参转入完整面试'], A2)

# ---------------------------------------------------------------- 阶段三
A3c = ACC[3]
P('C1', 180, y3 + 110, 340, '服务端', '内容安全检测', ['岗位名 + 自定义题目（≤20 题）', '本地敏感词 → 微信 msg_sec_check'], A3c)
P('C2', 590, y3 + 110, 340, '服务端', '题库锚定抽题', ['同岗位 / 同难度 / 题面去重', '排除当前题型，保证多样性'], A3c)
P('C3', 1000, y3 + 110, 340, 'AI', 'AI 生成首题', ['注入面试官人设 + 题库样本', '8s 超时 → 兜底开场题'], A3c)
D('D6', 1530, y3 + 185, 230, 160, ['首题输出', '合规？'], A3c)
P('C5', 1690, y3 + 110, 330, '服务端', 'TTS 预合成', ['首题音频预生成', '与客户端渲染并行'], A3c)
P('C6', 2090, y3 + 110, 330, '数据', '会话落库', ['Interview（in_progress）', '+ InterviewRound #1'], A3c)
P('C7', 2490, y3 + 110, 330, '数据', 'Redis 会话', ['interview:{id}，24h TTL', '轮次 / 已问题目 / 自定义题队列'], A3c)
P('C4', 1390, y3 + 340, 340, '服务端', '中性兜底开场题', ['替换为合规的自我介绍题', '保证用户看不到违规文案'], A3c)
P('C8', 2090, y3 + 340, 340, '服务端', '返回会话与首题', ['interview_id + first_question', '客户端进入面试页开始作答'], A3c)
P('C9', 180, y3 + 340, 340, '微信AI', 'AI Skill 直建会话', ['跳过配置页，复用同一条创建链路'], '#16A34A')

# ---------------------------------------------------------------- 阶段四
A4 = ACC[4]
P('E1', 180, y4 + 110, 320, '端', '用户作答', ['语音：录音 60s → ASR 转文字', '文字：输入 ≤2000 字'], A4)
P('E2', 560, y4 + 110, 330, '服务端', '输入校验 + 内容安全', ['≤5000 字 / 无意义占比 <20%', '本地敏感词 → msg_sec_check'], A4)
D('D7', 1080, y4 + 185, 190, 160, ['校验', '通过？'], A4)
P('E3', 1210, y4 + 110, 310, '服务端', '分布式锁', ['lock:answer:{id}:{round} 180s', '并发双提交串行化防重复计费'], A4)
P('E4', 1580, y4 + 110, 330, '服务端', '会话获取与轮次校验', ['Redis 命中直接用，未命中从库重建', '只接受「当前轮次」的作答'], A4)
P('E5', 1970, y4 + 110, 330, 'AI', 'AI 面试官判断', ['结构化 JSON：feedback_type /', 'content / round_score / comment'], A4)
P('E11', 2360, y4 + 110, 320, '服务端', '实时落库 + SSE 推送', ['回答与单轮评分写入 Round', 'SSE：message → complete'], A4)
D('D8', 2790, y4 + 185, 260, 180, ['feedback_type', '判定'], A4)
P('E6', 180, y4 + 460, 330, '服务端', '追问（每轮 ≤2 次）', ['追问计入同轮，不推进轮次', '附单轮五维评分与点评'], A4)
P('E7', 560, y4 + 460, 350, '服务端', '下一题 · 轮次 + 1', ['题库锚定出题 + 题型轮换', '未达总轮次时继续推进'], A4)
D('D9', 1080, y4 + 535, 220, 160, ['达到', '总轮次？'], A4)
P('E10', 1240, y4 + 460, 340, '服务端', '结束面试', ['生成报告 → 标记 completed', '进入阶段五评分链路'], A4)
P('E12', 1650, y4 + 460, 340, '服务端', 'AI 输出内容安全', ['命中风险替换为安全文案', '不中断面试流程'], A4)
P('E13', 2090, y4 + 460, 340, '服务端', '异常与降级支路', ['AI 失败 → 备模型 → 规则兜底', '轮次失步 → 服务端重建会话'], A4)

# ---------------------------------------------------------------- 阶段五
A5c = ACC[5]
P('F1', 180, y5 + 110, 340, '服务端', '触发结束', ['AI 判定 ending / 用户主动结束', 'POST /:id/complete'], A5c)
P('F2', 590, y5 + 110, 340, 'AI', '兜底轮补评', ['score_fallback 轮次重新打分', '补评失败则不计入统计'], A5c)
P('F3', 1000, y5 + 110, 350, '服务端', '五维加权算分（本地）', ['表达逻辑25% 专业深度30%', '应变20% 流畅15% 结构10% → 0–100 分'], A5c)
P('F4', 1420, y5 + 110, 340, 'AI', '生成点评文案', ['优势 / 不足 / 建议 / 逐题点评', 'AI 只出文案，分数由本地算'], A5c)
P('F5', 1830, y5 + 110, 340, '服务端', '批量内容安全', ['全部文案合并一次送检', '命中则替换为中性表述'], A5c)
P('F6', 2240, y5 + 110, 340, '数据', '报告落库', ['ScoreReport + 回写总分等级', 'S≥90 A≥80 B≥70 C≥60 D'], A5c)
D('D10', 1175, y5 + 372, 240, 160, ['有可计分', '轮次？'], A5c)
P('F7', 620, y5 + 300, 340, '服务端', '标记「未能完成评分」', ['前端显示「—」而非 0 分', '不把服务故障说成能力问题'], A5c)
P('F8', 1400, y5 + 300, 340, '服务端', '面试标记完成', ['completed + 时长统计', '清理 Redis 进行中会话'], A5c)
P('F9', 1820, y5 + 300, 380, '端', '评分报告页', ['总分 / 等级 / 五维雷达', '逐题点评 / 改进建议 / 进步对比', '分享海报 / 再练一次'], A5c)

# ---------------------------------------------------------------- 阶段六
A6 = ACC[6]
P('G1', 180, y6 + 110, 330, '端', '历史记录', ['列表 + 逐题回放', '未完成可继续作答'], A6)
P('G2', 570, y6 + 110, 330, '端', '数据看板', ['平均分 / 五维雷达 / 30 天趋势', '练习日历 / 连续天数'], A6)
P('G3', 960, y6 + 110, 330, '端', '成就勋章', ['11 枚勋章，达成日期可追溯'], A6)
P('G4', 1350, y6 + 110, 330, '端', '分享成绩海报', ['Canvas 自绘 → 保存到相册'], A6)
P('G5', 1740, y6 + 110, 340, '端', '再练一次', ['带岗位 / 难度 / 轮次参数', '回到面试配置页开新一场'], A6)
P('G6', 2140, y6 + 110, 340, '服务端', '隐私合规闭环', ['删除单场 / 清空数据 / 注销账号', '字段级加密存储'], A6)

# =========================================================================
# 连线
# =========================================================================
LOOP = '#DB2777'
FL = '#334155'

# --- 阶段一
A([(500, y1 + 178), (562, y1 + 178)])
A([(890, y1 + 178), (932, y1 + 178)])
A([(1170, y1 + 200), (1240, y1 + 200)])
A([(1055, y1 + 275), (1055, y1 + 305), (1100, y1 + 305), (1100, y1 + 330)])
LBL(1078, y1 + 300, '否', '#DC2626', 17, True)
A([(1265, y1 + 400), (1340, y1 + 400)])
A([(1570, y1 + 400), (1625, y1 + 400)])
LBL(1594, y1 + 386, '否', '#DC2626', 17, True)
A([(1455, y1 + 325), (1455, y1 + 300), (1455, y1 + 266)])
LBL(1470, y1 + 300, '是', '#16A34A', 17, True)
A([(1960, y1 + 400), (1960, y1 + 300), (1455, y1 + 300)], head=False)
A([(520, y1 + 600), (582, y1 + 600)])
A([(885, y1 + 615), (945, y1 + 615)])
A([(760, y1 + 545), (760, y1 + 520), (1555, y1 + 520), (1555, y1 + 560)])
LBL(1100, y1 + 509, '是 · 建档后直接创建会话（跳过配置页）', '#16A34A', 17, True)
A([(1055, y1 + 250), (1055, y1 + 288)], head=False)

# --- 阶段一 → 二
A([(1405, y1 + 266), (1405, GAP12), (350, GAP12), (350, y2 + 110)])
LBL(880, GAP12 - 14, '进入业务主流程', '#2563EB', 18, True)

# --- 阶段二
A([(520, y2 + 158), (562, y2 + 158)])
A([(810, y2 + 185), (855, y2 + 185)])
A([(1190, y2 + 158), (1265, y2 + 158)])
A([(1600, y2 + 158), (1688, y2 + 158)])
A([(1910, y2 + 185), (1955, y2 + 185)])
A([(700, y2 + 265), (700, y2 + 340)])
LBL(714, y2 + 308, '否', '#DC2626', 17, True)
A([(1800, y2 + 265), (1800, y2 + 300), (1170, y2 + 300), (1170, y2 + 340)])
LBL(1500, y2 + 289, '否', '#DC2626', 17, True)
A([(590, y2 + 400), (395, y2 + 400), (395, y2 + 200)], dashed=True, head=False)
LBL(500, y2 + 388, '修正后重新配置', '#0D9488', 16, True)
A([(520, y2 + 603), (562, y2 + 603)])
A([(930, y2 + 603), (992, y2 + 603)])
# 快速练习 → 完整面试：沿阶段带底部走廊绕回配置页
A([(1170, y2 + 627), (1170, y2 + 752), (395, y2 + 752), (395, y2 + 200)],
  dashed=True, head=False)
LBL(800, y2 + 740, '一键转入完整面试', '#0D9488', 16, True)

# --- 阶段二 → 三
A([(1435, y2 + 258), (1435, GAP23), (350, GAP23), (350, y3 + 110)])
LBL(880, GAP23 - 14, '服务端创建会话', '#7C3AED', 18, True)

# --- 阶段三
A([(520, y3 + 158), (582, y3 + 158)])
A([(930, y3 + 158), (992, y3 + 158)])
A([(1340, y3 + 158), (1418, y3 + 158)])
A([(1645, y3 + 185), (1685, y3 + 185)])
A([(2020, y3 + 158), (2082, y3 + 158)])
A([(2420, y3 + 158), (2482, y3 + 158)])
A([(1530, y3 + 265), (1530, y3 + 340)])
LBL(1544, y3 + 306, '否', '#DC2626', 17, True)
A([(1730, y3 + 400), (2260, y3 + 400), (2260, y3 + 230)], head=False)
LBL(1990, y3 + 388, '替换后继续', '#7C3AED', 16, True)
A([(2655, y3 + 258), (2655, y3 + 400), (2432, y3 + 400)], head=False)
A([(2260, y3 + 400), (2260, y3 + 340)], head=False)
A([(350, y3 + 400), (350, y3 + 158)], dashed=True, head=False, color='#16A34A')
LBL(350, y3 + 288, '汇入同一创建链路', '#16A34A', 16, True)

# --- 阶段三 → 四
A([(2260, y3 + 460), (2260, GAP34), (350, GAP34), (350, y4 + 110)])
LBL(1180, GAP34 - 14, '会话就绪，进入实时对话', '#EA580C', 18, True)

# --- 阶段四 主链
A([(500, y4 + 158), (552, y4 + 158)])
A([(890, y4 + 158), (982, y4 + 158)])
A([(1175, y4 + 185), (1205, y4 + 185)])
A([(1520, y4 + 158), (1572, y4 + 158)])
A([(1910, y4 + 158), (1962, y4 + 158)])
A([(2300, y4 + 158), (2352, y4 + 158)])
A([(2680, y4 + 158), (2730, y4 + 158)])
A([(1080, y4 + 265), (1080, y4 + 330), (163, y4 + 330), (163, y4 + 182), (180, y4 + 182)],
  color='#DC2626', dashed=True)
LBL(620, y4 + 318, '不通过 → 提示修改（超长 / 无意义 / 违规）', '#DC2626', 16, True)

# D8 三路分支（各占独立车道：370 / 410 / 445，互不交叉）
A([(2790, y4 + 275), (2790, y4 + 370), (355, y4 + 370), (355, y4 + 460)], color=A4)
LBL(950, y4 + 370, 'follow_up · 追问', '#EA580C', 17, True)
A([(2920, y4 + 185), (2995, y4 + 185), (2995, y4 + 410), (1080, y4 + 410), (1080, y4 + 455)], color=A4)
LBL(2050, y4 + 410, 'next_question · 下一题', '#EA580C', 17, True)
A([(2790, y4 + 95), (2790, y4 + 55), (3120, y4 + 55), (3120, y4 + 445), (1410, y4 + 445), (1410, y4 + 460)], color=A4)
LBL(2400, y4 + 445, 'ending · 结束', '#EA580C', 17, True)

# 回流到作答：追问 / 下一题 分别沿 x=265、x=215 回到作答节点底部
A([(265, y4 + 604), (265, y4 + 254)], color=A4)
LBL(275, y4 + 430, '追问回到作答', '#EA580C', 16, True)
A([(735, y4 + 604), (735, y4 + 690), (215, y4 + 690), (215, y4 + 254)], color=A4)
LBL(470, y4 + 678, '下一题回到作答', '#EA580C', 16, True)

# D9「达到总轮次？」：是 → 结束面试（向右）；否 → 回到「下一题」继续推进（向左，水平入 E7 右边）
A([(1190, y4 + 535), (1235, y4 + 535)])
LBL(1204, y4 + 521, '是', '#DC2626', 17, True)
A([(970, y4 + 535), (915, y4 + 535)], color=A4)
LBL(942, y4 + 521, '否', '#16A34A', 17, True)

# --- 阶段四 → 五
A([(1410, y4 + 606), (1410, GAP45), (350, GAP45), (350, y5 + 110)])
LBL(900, GAP45 - 14, '退出循环 · 进入评分', '#059669', 18, True)

# --- 阶段五
A([(520, y5 + 158), (582, y5 + 158)])
A([(930, y5 + 158), (992, y5 + 158)])
A([(1350, y5 + 158), (1412, y5 + 158)])
A([(1760, y5 + 158), (1822, y5 + 158)])
A([(2170, y5 + 158), (2232, y5 + 158)])
# F6 报告落库 → D10 判定计分口径
A([(2410, y5 + 258), (2410, y5 + 372), (1295, y5 + 372)])
LBL(2350, y5 + 360, '报告就绪 → 判定计分口径', '#059669', 16, True)
# D10 左 → F7（否：无可计分轮次）
A([(1055, y5 + 372), (790, y5 + 372), (790, y5 + 396)])
LBL(1015, y5 + 352, '否', '#DC2626', 17, True)
# F7 → F8
A([(960, y5 + 348), (1230, y5 + 348)])
# D10 下 → F8（是：正常计分）
A([(1175, y5 + 452), (1175, y5 + 490), (1570, y5 + 490), (1570, y5 + 396)])
LBL(1230, y5 + 478, '是 · 正常计分', '#16A34A', 17, True)
# F8 → F9
A([(1570, y5 + 348), (1630, y5 + 348)])

# --- 阶段五 → 六
A([(2010, y5 + 396), (2010, GAP56), (350, GAP56), (350, y6 + 110)])
LBL(950, GAP56 - 14, '成绩沉淀为长期数据', '#DB2777', 18, True)

# --- 阶段六
for a, b in [('G1', 'G2'), ('G2', 'G3'), ('G3', 'G4'), ('G4', 'G5'), ('G5', 'G6')]:
    A([(POS[a]['r'], POS[a]['cy']), (POS[b]['l'], POS[b]['cy'])])

# --- 业务闭环主回路
# 关键：闭环线走阶段六带下方的走廊，不穿过阶段六节点的标题。
A([(POS['G5']['cx'], POS['G5']['b']), (POS['G5']['cx'], LOOP_Y), (115, LOOP_Y),
   (115, POS['B1']['cy']), (POS['B1']['l'], POS['B1']['cy'])],
  color=LOOP, dashed=True, width=5.5)
LABELS.append(dict(x=112, y=(LOOP_Y + POS['B1']['cy']) / 2,
                   text='业务闭环：一场面试的产出，反哺下一场练习',
                   color=LOOP, size=23, bold=True, vertical=True))

SUP = [
    ('内容安全双层防护', ['本地敏感词 → 微信 msg_sec_check', '用户输入与 AI 输出双向过滤']),
    ('全链路容错降级', ['主备模型切换 / JSON 重试 1 次', 'Redis 降级 / 兜底文案不中断']),
    ('数据加密与合规', ['AES-256-GCM 字段级加密', '数据可删除、账号可注销']),
    ('限流 · 配额 · 过载保护', ['每用户滑动窗口限流', '每日 10 场 / 上游过载友好降级']),
    ('鉴权与身份', ['JWT + tokenVersion 单点作废', '微信 AI 走 HMAC 签名校验']),
]
SW_ = (RIGHT - LEFT - 4 * 40) / 5


# =========================================================================
# 文本自适应：按节点宽度收缩字号，保证任何一行都不溢出方框
# =========================================================================
def _measure(text, size, bold=False):
    from PIL import ImageFont
    f = ImageFont.truetype(FONT_B if bold else FONT_R, max(6, int(round(size))))
    return f.getlength(text)


def fit_nodes():
    for nd in NODES:
        if nd['kind'] == 'proc':
            avail = nd['w'] - 40
            tf, lf = 23.0, 18.0
            tw = _measure(nd['title'], tf, True)
            if tw > avail:
                tf = max(14.0, tf * avail / tw)
            if nd['lines']:
                lw = max(_measure(l, lf) for l in nd['lines'])
                if lw > avail:
                    lf = max(13.0, lf * avail / lw)
            nd['tf'], nd['lf'] = tf, lf
        else:
            avail = nd['w'] * 0.62
            f = 20.0
            lw = max(_measure(t, f, True) for t in nd['text'])
            if lw > avail:
                f = max(13.0, f * avail / lw)
            nd['tf'] = f


# =========================================================================
# SVG 渲染（扁平、克制的文档风格）
# =========================================================================
def emit_svg():
    out = []
    out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
               f'font-family="{FONT}">')
    out.append('''<defs>
<marker id="ah" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
  <path d="M 0.4 0.8 L 9.2 5 L 0.4 9.2 z" fill="context-stroke"/>
</marker>
</defs>''')
    out.append(f'<rect width="{W}" height="{H}" fill="{BG}"/>')

    # ---- 页眉：白底 + 细分隔线，像正式文档的抬头，而不是彩色 banner
    out.append(f'<text x="{LEFT}" y="76" font-size="42" font-weight="700" fill="{INK}">'
               f'面霸AI 核心业务流程图</text>')
    out.append(f'<text x="{LEFT}" y="116" font-size="21" fill="{MUTED}">'
               f'AI 实时对话式面试模拟微信小程序　|　从触发准入到数据回流，形成完整业务闭环</text>')
    for i, t in enumerate(['2026 微信小程序开发大赛作品', '主题：与 AI 共生',
                           '技术栈：uniapp · Node.js · MongoDB · Redis · DeepSeek/混元']):
        out.append(f'<text x="{RIGHT}" y="{52 + i * 30}" font-size="19" fill="{MUTED}" '
                   f'text-anchor="end">{esc(t)}</text>')
    out.append(f'<line x1="{LEFT}" y1="146" x2="{RIGHT}" y2="146" stroke="{INK}" stroke-width="2"/>')

    # ---- 阶段带：浅灰底 + 细边框 + 左侧深色编号，不使用彩色填充
    for n, y0, y1 in BANDS_Y:
        out.append(f'<rect x="{LEFT-28}" y="{y0}" width="{RIGHT-LEFT+56}" height="{y1-y0}" rx="4" '
                   f'fill="{BAND_BG}" stroke="{BAND_BD}" stroke-width="1.5"/>')
        out.append(f'<rect x="{LEFT-28}" y="{y0}" width="4" height="{y1-y0}" fill="{NAVY}"/>')
        out.append(f'<text x="{LEFT+6}" y="{y0+36}" font-size="22" font-weight="700" fill="{NAVY}">'
                   f'{n}</text>')
        out.append(f'<text x="{LEFT+34}" y="{y0+36}" font-size="24" font-weight="700" fill="{INK}">'
                   f'{esc(BAND_TITLES[n])}</text>')

    for e in EDGES:
        d = 'M ' + ' L '.join(f'{p[0]:.1f} {p[1]:.1f}' for p in e['pts'])
        dash = ' stroke-dasharray="11 7"' if e['dashed'] else ''
        mk = ' marker-end="url(#ah)"' if e['head'] else ''
        out.append(f'<path d="{d}" fill="none" stroke="{cmap(e["color"])}" stroke-width="{e["width"]:.1f}" '
                   f'stroke-linejoin="miter" stroke-linecap="butt"{dash}{mk}/>')

    for nd in NODES:
        if nd['kind'] == 'proc':
            # 方角 + 细边 + 无阴影：正式的流程框
            dash = ' stroke-dasharray="9 6"' if nd['dashed'] else ''
            out.append(f'<rect x="{nd["x"]}" y="{nd["y"]}" width="{nd["w"]}" height="{nd["h"]}" '
                       f'fill="#FFFFFF" stroke="{EDGE}" stroke-width="1.6"{dash}/>')
            out.append(f'<line x1="{nd["x"]}" y1="{nd["y"]+34}" x2="{nd["x"]+nd["w"]}" y2="{nd["y"]+34}" '
                       f'stroke="{BAND_BD}" stroke-width="1.2"/>')
            tc = cmap(TAGC.get(nd['tag'], MUTED))
            out.append(f'<text x="{nd["x"]+14}" y="{nd["y"]+23}" font-size="15" fill="{tc}">'
                       f'{esc(nd["tag"])}</text>')
            out.append(f'<text x="{nd["x"]+nd["w"]/2}" y="{nd["y"]+72}" font-size="{nd["tf"]:.1f}" '
                       f'font-weight="700" fill="{INK}" text-anchor="middle">{esc(nd["title"])}</text>')
            for i, ln in enumerate(nd['lines']):
                out.append(f'<text x="{nd["x"]+nd["w"]/2}" y="{nd["y"]+102+i*24}" font-size="{nd["lf"]:.1f}" '
                           f'fill="{MUTED}" text-anchor="middle">{esc(ln)}</text>')
        else:
            cx, cy, w, h = nd['cx'], nd['cy'], nd['w'], nd['h']
            pts = f'{cx} {cy-h/2} {cx+w/2} {cy} {cx} {cy+h/2} {cx-w/2} {cy}'
            out.append(f'<polygon points="{pts}" fill="#FFFFFF" stroke="{EDGE}" stroke-width="1.6"/>')
            for i, ln in enumerate(nd['text']):
                yy = cy - 4 + (i - len(nd['text']) / 2) * 25 + 12
                out.append(f'<text x="{cx}" y="{yy}" font-size="{nd["tf"]:.1f}" font-weight="700" '
                           f'fill="{INK}" text-anchor="middle">{esc(ln)}</text>')

    for l in LABELS:
        col = cmap(l['color'])
        if l.get('vertical'):
            out.append(f'<text x="{l["x"]}" y="{l["y"]}" font-size="{l["size"]}" font-weight="700" '
                       f'fill="{col}" text-anchor="middle" '
                       f'transform="rotate(-90 {l["x"]} {l["y"]})">{esc(l["text"])}</text>')
        else:
            tw = len(l['text']) * (l['size'] * 0.99 if any('\u4e00' <= c <= '\u9fff' for c in l['text']) else l['size'] * 0.55)
            # 标注底色用页面底色挖空线，而非白色圆角胶囊
            out.append(f'<rect x="{l["x"]-tw/2-6}" y="{l["y"]-l["size"]-2}" width="{tw+12}" '
                       f'height="{l["size"]+11}" fill="{BG}"/>')
            out.append(f'<text x="{l["x"]}" y="{l["y"]}" font-size="{l["size"]}" '
                       f'font-weight="{"700" if l["bold"] else "400"}" fill="{col}" '
                       f'text-anchor="middle">{esc(l["text"])}</text>')

    # ---- 支撑体系：上边线 + 分栏，不用卡片
    out.append(f'<line x1="{LEFT}" y1="{SUP_Y-46}" x2="{RIGHT}" y2="{SUP_Y-46}" stroke="{INK}" stroke-width="2"/>')
    out.append(f'<text x="{LEFT}" y="{SUP_Y-14}" font-size="24" font-weight="700" fill="{INK}">'
               f'贯穿全流程的支撑体系</text>')
    out.append(f'<text x="{LEFT+320}" y="{SUP_Y-15}" font-size="19" fill="{MUTED}">'
               f'内容安全 · 容错降级 · 数据合规 · 限流保护 · 身份鉴权</text>')
    for i, (t, ls) in enumerate(SUP):
        sx = LEFT + i * (SW_ + 40)
        out.append(f'<text x="{sx}" y="{SUP_Y+26}" font-size="21" font-weight="700" fill="{INK}">{esc(t)}</text>')
        out.append(f'<line x1="{sx}" y1="{SUP_Y+40}" x2="{sx+56}" y2="{SUP_Y+40}" stroke="{NAVY}" stroke-width="2.5"/>')
        for j, ln in enumerate(ls):
            out.append(f'<text x="{sx}" y="{SUP_Y+74+j*28}" font-size="18" fill="{MUTED}">{esc(ln)}</text>')
        if i < len(SUP) - 1:
            out.append(f'<line x1="{sx+SW_+20}" y1="{SUP_Y+8}" x2="{sx+SW_+20}" y2="{SUP_Y+124}" '
                       f'stroke="{BAND_BD}" stroke-width="1.2"/>')

    out.append('</svg>')
    with open(OUT_SVG, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out))
    return OUT_SVG


# =========================================================================
# PNG 渲染（Pillow，扁平风格，与 SVG 同版面）
# =========================================================================
def emit_png():
    from PIL import Image, ImageDraw, ImageFont

    def hx(c):
        c = c.lstrip('#')
        return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))

    def fnt(size, bold=False):
        return ImageFont.truetype(FONT_B if bold else FONT_R, size)

    img = Image.new('RGB', (W, H), hx(BG))
    d = ImageDraw.Draw(img)

    # ---- 页眉
    d.text((LEFT, 40), '面霸AI 核心业务流程图', font=fnt(42, True), fill=hx(INK))
    d.text((LEFT, 98), 'AI 实时对话式面试模拟微信小程序　|　从触发准入到数据回流，形成完整业务闭环',
           font=fnt(21), fill=hx(MUTED))
    for i, t in enumerate(['2026 微信小程序开发大赛作品', '主题：与 AI 共生',
                           '技术栈：uniapp · Node.js · MongoDB · Redis · DeepSeek/混元']):
        d.text((RIGHT, 36 + i * 30), t, font=fnt(19), fill=hx(MUTED), anchor='ra')
    d.line([LEFT, 146, RIGHT, 146], fill=hx(INK), width=2)

    # ---- 阶段带
    for n, y0, y1 in BANDS_Y:
        d.rectangle([LEFT - 28, y0, RIGHT + 28, y1], fill=hx(BAND_BG), outline=hx(BAND_BD), width=1)
        d.rectangle([LEFT - 28, y0, LEFT - 24, y1], fill=hx(NAVY))
        d.text((LEFT + 6, y0 + 22), str(n), font=fnt(22, True), fill=hx(NAVY))
        d.text((LEFT + 34, y0 + 20), BAND_TITLES[n], font=fnt(24, True), fill=hx(INK))

    # ---- 连线
    def dashed_line(dr, pts, color, width, dash=11, gap=7):
        for i in range(len(pts) - 1):
            x1, y1 = pts[i]
            x2, y2 = pts[i + 1]
            dx, dy = x2 - x1, y2 - y1
            dist = (dx * dx + dy * dy) ** 0.5
            if dist == 0:
                continue
            ux, uy = dx / dist, dy / dist
            pos, on = 0.0, True
            while pos < dist:
                step = dash if on else gap
                end = min(pos + step, dist)
                if on:
                    dr.line([x1 + ux * pos, y1 + uy * pos, x1 + ux * end, y1 + uy * end],
                            fill=color, width=width)
                pos, on = end, not on

    def arrow_head(dr, p_from, p_to, color, size=15):
        dx, dy = p_to[0] - p_from[0], p_to[1] - p_from[1]
        dist = (dx * dx + dy * dy) ** 0.5 or 1
        ux, uy = dx / dist, dy / dist
        px, py = -uy, ux
        tip = (p_to[0] + ux * 1.5, p_to[1] + uy * 1.5)
        b1 = (tip[0] - ux * size + px * size * 0.42, tip[1] - uy * size + py * size * 0.42)
        b2 = (tip[0] - ux * size - px * size * 0.42, tip[1] - uy * size - py * size * 0.42)
        dr.polygon([tip, b1, b2], fill=color)

    for e in EDGES:
        col = hx(cmap(e['color']))
        wdt = max(1, int(round(e['width'])))
        if e['dashed']:
            dashed_line(d, e['pts'], col, wdt)
        else:
            d.line([tuple(p) for p in e['pts']], fill=col, width=wdt)
        if e['head'] and len(e['pts']) >= 2:
            p1, p2 = e['pts'][-2], e['pts'][-1]
            if ((p2[0] - p1[0]) ** 2 + (p2[1] - p1[1]) ** 2) ** 0.5 > 1:
                arrow_head(d, p1, p2, col)

    # ---- 节点
    for nd in NODES:
        if nd['kind'] == 'proc':
            x0, y0 = nd['x'], nd['y']
            x1, y1 = x0 + nd['w'], y0 + nd['h']
            d.rectangle([x0, y0, x1, y1], fill=hx('#FFFFFF'), outline=hx(EDGE), width=2)
            d.line([x0, y0 + 34, x1, y0 + 34], fill=hx(BAND_BD), width=1)
            tc = hx(cmap(TAGC.get(nd['tag'], MUTED)))
            d.text((x0 + 14, y0 + 11), nd['tag'], font=fnt(15), fill=tc)
            d.text((x0 + nd['w'] / 2, y0 + 58), nd['title'], font=fnt(nd['tf'], True), fill=hx(INK), anchor='ma')
            for i, ln in enumerate(nd['lines']):
                d.text((x0 + nd['w'] / 2, y0 + 86 + i * 24), ln, font=fnt(nd['lf']), fill=hx(MUTED), anchor='ma')
        else:
            cx, cy, w, h = nd['cx'], nd['cy'], nd['w'], nd['h']
            pts = [(cx, cy - h / 2), (cx + w / 2, cy), (cx, cy + h / 2), (cx - w / 2, cy)]
            d.polygon(pts, fill=hx('#FFFFFF'))
            d.line(pts + [pts[0]], fill=hx(EDGE), width=2)
            for i, ln in enumerate(nd['text']):
                yy = cy - 4 + (i - len(nd['text']) / 2) * 25 + 12
                d.text((cx, yy), ln, font=fnt(nd['tf'], True), fill=hx(INK), anchor='mm')

    # ---- 标注
    for l in LABELS:
        col = hx(cmap(l['color']))
        f = fnt(l['size'], l['bold'])
        if l.get('vertical'):
            tmp = Image.new('RGBA', (int(d.textlength(l['text'], font=f)) + 8, l['size'] + 14), (0, 0, 0, 0))
            ImageDraw.Draw(tmp).text((4, 4), l['text'], font=f, fill=col)
            tmp = tmp.rotate(90, expand=True)
            img.paste(tmp, (int(l['x'] - tmp.width / 2), int(l['y'] - tmp.height / 2)), tmp)
        else:
            tw = d.textlength(l['text'], font=f)
            d.rectangle([l['x'] - tw / 2 - 6, l['y'] - l['size'] - 2,
                         l['x'] + tw / 2 + 6, l['y'] + 9], fill=hx(BG))
            d.text((l['x'], l['y'] - l['size'] / 2 - 1), l['text'], font=f, fill=col, anchor='mm')

    # ---- 支撑体系
    d.line([LEFT, SUP_Y - 46, RIGHT, SUP_Y - 46], fill=hx(INK), width=2)
    d.text((LEFT, SUP_Y - 36), '贯穿全流程的支撑体系', font=fnt(24, True), fill=hx(INK))
    d.text((LEFT + 320, SUP_Y - 30), '内容安全 · 容错降级 · 数据合规 · 限流保护 · 身份鉴权',
           font=fnt(19), fill=hx(MUTED))
    for i, (t, ls) in enumerate(SUP):
        sx = LEFT + i * (SW_ + 40)
        d.text((sx, SUP_Y + 6), t, font=fnt(21, True), fill=hx(INK))
        d.line([sx, SUP_Y + 40, sx + 56, SUP_Y + 40], fill=hx(NAVY), width=3)
        for j, ln in enumerate(ls):
            d.text((sx, SUP_Y + 56 + j * 28), ln, font=fnt(18), fill=hx(MUTED))
        if i < len(SUP) - 1:
            d.line([sx + SW_ + 20, SUP_Y + 8, sx + SW_ + 20, SUP_Y + 124], fill=hx(BAND_BD), width=1)

    tmp = OUT_PNG + '.tmp'
    img.save(tmp, 'PNG', optimize=True)
    os.replace(tmp, OUT_PNG)
    return OUT_PNG


if __name__ == '__main__':
    fit_nodes()
    print('SVG ->', emit_svg())
    print('PNG ->', emit_png())
    print('size', W, 'x', H)
