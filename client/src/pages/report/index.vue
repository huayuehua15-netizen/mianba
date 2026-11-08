<template>
  <view class="report-page" :class="{ 'poster-open': showPoster }">
    <!-- 加载态：与面试页「生成报告」遮罩同款，跳转过来视觉无断裂；
          轮询期间一直盖住页面，直到报告就绪或轮询耗尽才露出错误态 -->
    <loading-overlay
      v-if="showLoading"
      title="生成报告中"
      sub="AI 正在回顾你的全部作答"
      :stages="reportStages"
    />

    <!-- 错误态：报告生成失败/尚未生成完时，必须有可恢复的出口，
          否则用户会卡在白屏且无从重试（报告是异步生成的，首次进入常常还没好） -->
    <view v-else-if="!report" class="state-block">
      <image class="state-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
      <text class="state-title">报告还没准备好</text>
      <text class="state-tip">面试报告由 AI 异步生成，请稍等几秒后重试</text>
      <view class="state-btns">
        <view class="state-btn primary" hover-class="hover-press" @click="loadData">重新加载</view>
        <view class="state-btn" hover-class="hover-press" @click="goToHistory">返回历史</view>
      </view>
    </view>

    <template v-else>
      <!-- 总分 Hero：黑材质大卡，全页视觉锚点。
           data-ink 原则：总分是成果页的绝对主角，用最强对比（反色块）让它无法被忽略；
           与首页 Hero 同源（开始黑 → 结果黑），形成全站叙事闭环。
           材质三件套也与首页完全一致：胶片颗粒 + 扫描光 + 溢出同心圆，
           让「结果」也拥有「开始」那一刻的质感。 -->
      <view class="score-hero anim-in">
        <image class="hero-grain" src="/static/grain.png" mode="aspectFill" />
        <view class="hero-sheen"></view>
        <view class="hero-ring r1"></view>
        <view class="hero-ring r2"></view>
        <view class="hero-inner">
        <view class="hero-top">
          <text class="hero-label">本次模拟面试</text>
          <view class="hero-grade" v-if="gradeText" :class="{ landed: scoreLanded }">
            <text class="hero-grade-text">{{ gradeText }} 级</text>
          </view>
        </view>
        <view class="hero-score-row" :class="{ landed: scoreLanded }">
          <text class="hero-score">{{ totalAnim }}</text>
          <text class="hero-unit">分</text>
        </view>
        <view class="hero-divider"></view>
        <text class="hero-position">{{ interviewInfo?.position_name || '模拟面试' }}</text>
        <view class="hero-meta">
          <text>{{ interviewInfo?.interview_type || '面试' }}</text>
          <text class="meta-dot">·</text>
          <!-- P2 修复：ScoreReport schema 里**没有 total_rounds 字段**，原来的
               `report.total_rounds || interviewInfo?.completed_rounds || 0` 永远走后半段。
               而 interviewInfo 来自 getInterviewDetail(...).catch(() => null) ——
               详情请求失败时页面会显示「共 0 轮 · 用时 0 秒」，把一场真实面试说成 0。
               这里改成三段兜底，并在完全拿不到时给出诚实的「—」而不是 0。 -->
          <text>共 {{ roundCountText }} 轮</text>
          <text class="meta-dot">·</text>
          <text>用时 {{ durationText }}</text>
        </view>
        <text class="hero-tip" v-if="gradeTip">{{ gradeTip }}</text>
        <!-- 进步对比（v24）：给孤立分数一个历史参照，回答「我这次比上次好还是差」。
             数据来自本页 onLoad 已拉取的 stats.recent_trend，纯展示、不改口径。 -->
        <view class="hero-delta" v-if="trendDelta">
          <text class="hero-delta-text" :class="{ up: trendDelta.delta > 0 }">{{ trendDeltaText }}</text>
          <text class="hero-delta-badge" v-if="trendDelta.isRecord">历史最佳</text>
        </view>
        <!-- 降级说明：AI 全程不可用 → 一轮都没真正评上分。
             此时绝不能显示「0 分 D 级」——那是把我们的服务故障说成用户的能力问题 -->
        <view class="hero-degraded" v-if="scoringDegraded">
          <text class="hero-degraded-title">本次未能完成评分</text>
          <text class="hero-degraded-text">评分服务暂时不可用，你作答的 {{ report.unscored_rounds }} 轮未被评估。下方点评由 AI 依据对话生成，仅供参考；建议稍后重新练习一场。</text>
        </view>
        <!-- 部分轮次未评上分：分数仍然有效，但口径要让用户看得见 -->
        <text class="hero-partial" v-else-if="partialUnscored">其中 {{ report.unscored_rounds }} 轮未能评分，不计入本次成绩</text>
        </view>
      </view>

      <!-- 能力分析：去卡片，编辑式分组（小竖条标题），雷达图保留（已单色） -->
      <view class="sec anim-in d1">
        <view class="sec-head">
          <view class="sec-mark"></view>
          <text class="sec-label">能力分析</text>
        </view>
        <!-- v31 删除了原先的 `v-if="!showPoster"`，两条理由都已过期（不要再加回来）：
             ① 「echart 是 canvas 原生组件，同层渲染退化会穿透遮罩」——
                echart 早在 v27.8 就重写成 **SVG data-URL + <image>**（见 echart.vue 注释），
                是纯网页内容、不存在原生层级，遮罩压得住；
             ② 「会被海报截进去，多出一个雷达五边形」——
                share-poster 是**离屏自绘**：用自己的 canvas 画自己的分数环/五维条/文案，
                根本不截取页面 DOM（见 share-poster.vue 的 draw 逻辑全是 ctx.fillText/fillRect）。
             留着它的唯一效果是：每次开关海报都卸载并重挂雷达图，
             触发 echart 的「估算宽度出图 → 60ms 后按真实宽度重出」两段式渲染，白白重算一遍 SVG。
             （自绘海报里恰好也有一个带进度动画的分数环 —— 这正说明
               报告页 hero 那个「数字滚完就静止」才是真问题，已在 hero 上补了落定动效。） -->
        <!-- 雷达图**不做延迟揭晓**（2026-11-06 实测取舍）：
             它高达 280px、紧贴在首屏折叠线附近，若延迟到总分滚完（1.04s）才淡入，
             用户先看到的是一整块 280px 的空白 —— 那是"没加载出来"，不是"在揭晓"。
             揭晓感交给下面逐条推进的五维条（轨道常驻、条与读数依次到位），
             没有空洞，节奏也仍然成立。 -->
        <score-radar :scores="dimensionScores" />
        <view class="dim-list">
          <!-- 每个维度：名称 + 轨道 + 分数；下方跟一句 AI 对该维度的评语。
               comment 一直由后端生成（scoreService 把 dimension_comments 落进
               dimension_scores[dim].comment），此前前端只取了 score —— AI 白写的点评
               被丢掉，五维退化成「五个数字」，用户拿到 6.2 分也不知道为什么。
               有评语才叫「诊断」，没有就只是「评分」。 -->
          <view v-for="dim in dimRows" :key="dim.key" class="dim-item">
            <view class="dim-row">
              <text class="dim-name">{{ dim.name }}</text>
              <view class="dim-track">
                <!-- 出场时刻由「总分落定之后」起算（barDelay 来自 script）：
                     条与数字同一时刻起、同一节奏，读数与长度同时到位 -->
                <view
                  class="dim-fill"
                  :style="{ width: dim.width, animationDelay: dim.barDelay }"
                ></view>
              </view>
              <text class="dim-score" :style="{ animationDelay: dim.barDelay }">{{ dim.score }}</text>
            </view>
            <!-- 评语是揭晓的最后一层（回答「为什么是这个分」），
                 晚于自己那根条 240ms 淡入 -->
            <text
              class="dim-comment"
              v-if="dim.comment"
              :style="{ animationDelay: dim.commentDelay }"
            >{{ dim.comment }}</text>
          </view>
        </view>
      </view>

      <!-- 核心优点 -->
      <view class="sec anim-in d2">
        <view class="sec-head">
          <view class="sec-mark"></view>
          <text class="sec-label">核心优点</text>
        </view>
        <view v-if="!report.strengths || report.strengths.length === 0" class="sec-empty">
          <text class="sec-empty-text">暂无内容</text>
        </view>
        <view v-for="(item, idx) in report.strengths" :key="idx" class="point-item">
          <text class="point-no">{{ String(idx + 1).padStart(2, '0') }}</text>
          <text class="point-text">{{ item }}</text>
        </view>
      </view>

      <!-- 待改进：序号用描边空心数字做形态区分（不靠彩色区分），守住单色原则 -->
      <view class="sec anim-in d3">
        <view class="sec-head">
          <view class="sec-mark"></view>
          <text class="sec-label">待改进</text>
        </view>
        <view v-if="!report.weaknesses || report.weaknesses.length === 0" class="sec-empty">
          <text class="sec-empty-text">暂无内容</text>
        </view>
        <view v-for="(item, idx) in report.weaknesses" :key="idx" class="point-item">
          <text class="point-no hollow">{{ String(idx + 1).padStart(2, '0') }}</text>
          <text class="point-text">{{ item }}</text>
        </view>
      </view>

      <!-- Tab切换：逐题点评 / 改进建议 -->
      <view class="sec anim-in d4">
        <view class="tab-bar">
          <text
            class="tab-item"
            :class="{ active: activeTab === 'comments' }"
            hover-class="hover-press"
            @click="activeTab = 'comments'"
          >逐题点评</text>
          <text
            class="tab-item"
            :class="{ active: activeTab === 'suggestions' }"
            hover-class="hover-press"
            @click="activeTab = 'suggestions'"
          >改进建议</text>
        </view>

        <view v-if="activeTab === 'comments'" class="tab-content">
          <!-- AI 偶发不返回逐题点评时给出空态，而不是一片空白 -->
          <view v-if="roundComments.length === 0" class="sec-empty">
            <text class="sec-empty-text">暂无逐题点评，看看下面的改进建议吧</text>
          </view>
          <!-- 逐题点评：与详情页对话流同源语言（mono 序号 + 加粗问题 + 引述式点评正文） -->
          <view v-for="item in roundComments" :key="item.round_number" class="comment-item">
            <view class="comment-head">
              <text class="comment-no">{{ item.no }}</text>
              <text class="comment-question">{{ item.question }}</text>
            </view>
            <text class="comment-text">{{ item.comment }}</text>
          </view>
        </view>

        <view v-else class="tab-content">
          <view v-if="!report.suggestions || report.suggestions.length === 0" class="sec-empty">
            <text class="sec-empty-text">暂无建议</text>
          </view>
          <view v-for="(item, idx) in report.suggestions" :key="idx" class="suggestion-item">
            <text class="suggestion-text">{{ item }}</text>
          </view>
          <view class="next-recommendation" v-if="report.next_recommendation">
            <text class="rec-label">推荐练习</text>
            <text class="rec-text">{{ report.next_recommendation }}</text>
          </view>
        </view>
      </view>

      <!-- AI 免责声明：报告为 AI 生成内容，仅作学习参考 -->
      <view class="ai-disclaimer">
        <text>本报告由 AI 生成，仅供学习参考，不构成任何录用或评价依据</text>
      </view>

      <!-- 底部操作 -->
      <view class="footer">
        <view class="btn-secondary" hover-class="hover-press" @click="goToHistory">查看历史</view>
        <view class="btn-primary" hover-class="hover-press" @click="practiceAgain">再练一次</view>
        <!-- 分享海报：占满一整行 -->
        <view class="btn-secondary share-poster-btn" hover-class="hover-press" @click="showPoster = true">分享成绩海报</view>
      </view>

      <!-- 分享海报弹出层（仅微信小程序端可用，Canvas 2D 绘制） -->
      <!-- #ifdef MP-WEIXIN -->
      <!-- 关闭遮罩的写法注意：**不能用 @click.self**
           微信小程序端不支持 .self 修饰符。编译实测：本行生成的是裸
           `bindtap="{{T}}"`（无任何 self 守卫），且运行时 common/vendor.js 里
           `currentTarget` 出现 0 次 —— 而 .self 的语义必须靠
           `target === currentTarget` 才能实现。后果是点海报**本体**也会把它关掉。
           正确做法：遮罩用普通 @click 关闭，面板用 @click.stop（编译为 catchtap）
           阻止冒泡 —— 这也是全项目其余弹层（confirm-sheet / day-detail-sheet /
           medal-detail）一贯使用的模式。 -->
      <view
        class="poster-mask"
        v-if="showPoster"
        @click="showPoster = false"
        catchtouchmove="noop"
      >
        <view class="poster-panel" @click.stop>
          <view class="poster-head">
            <text class="poster-head-title">面试成绩海报</text>
            <!-- v28：原为文字字符 ×，换成 close 图标（与全站图标同源同描边）。
                 原字符 44rpx 但墨迹只占字号约 40%（≈17rpx），故图标给 26rpx。
                 保留原有的点击热区（padding），避免可点区域变小。 -->
            <view class="poster-head-close" hover-class="hover-press" @click="showPoster = false">
              <image class="poster-head-close-icon" :src="ICONS['close-ash']" mode="aspectFit" />
            </view>
          </view>
          <share-poster
            :score="scoringDegraded ? -1 : report.total_score"
            :grade="scoringDegraded ? '' : report.grade"
            :position-name="interviewInfo?.position_name || ''"
            :dimension-scores="dimensionScores"
          />
        </view>
      </view>
      <!-- #endif -->
    </template>

    <!-- 成就解锁仪式：面试刚结束是最该看到成就的时刻（「完成 N 场」「平均分」「五维均衡」
         这些勋章正是在这一刻达成）。队列来自全局 medal store，本页 onLoad 已补 fetchStats，
         数据一到就会自动弹 —— 不用等用户哪天点开「我的」。
         :visible 由页面传：组件里写 onShow 收不到分发（见宿主组件注释）。 -->
    <medal-ceremony-host :visible="pageVisible" />
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { onLoad, onShow, onHide, onUnload, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app'
import ScoreRadar from '@/components/score-radar/score-radar.vue'
import LoadingOverlay from '@/components/loading-overlay/loading-overlay.vue'
import MedalCeremonyHost from '@/components/medal-ceremony-host/medal-ceremony-host.vue'
// #ifdef MP-WEIXIN
import SharePoster from '@/components/share-poster/share-poster.vue'
import { go, tab, NAV } from '@/utils/nav'
// #endif
import { getReport } from '@/api/report'
import { getInterviewDetail } from '@/api/interview'
import { useUserStore } from '@/store/modules/user'
import { useCountUp } from '@/composables/useCountUp'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()
/* 本页是否在前台（成就仪式宿主用）。报告页是 navigateTo 进来的普通页，
   被新页面压住时会收到 onHide，所以同样需要这个标记。 */
const pageVisible = ref(false)

const loading = ref(true)
const report = ref(null)
// 轮询耗尽标记：只有轮询用尽仍没拿到报告时，才撤掉遮罩露出错误态让用户手动重试
const pollExhausted = ref(false)
// 与面试页「生成报告」遮罩同款同文案，跳转过来视觉无断裂
const reportStages = [
  [6000, '正在回顾你的作答'],
  [14000, '正在五维评分'],
  [25000, '马上就好，正在撰写报告']
]
// 遮罩条件：首次加载中，或报告未就绪且轮询仍在进行
const showLoading = computed(() => loading.value || (!report.value && !pollExhausted.value))
const interviewInfo = ref(null)
const activeTab = ref('comments')
const interviewId = ref('')
const showPoster = ref(false)
// 空函数：catchtouchmove 需要一个事件处理函数，阻止真机上弹层背后的页面跟随手指滚动
// （page-style 的 overflow:hidden 管鼠标滚轮/页面级滚动，触摸滚动穿透由它兜底）
const noop = () => {}

// 修复 P1-4：报告生成异步，进入页面时常未就绪。自动轮询兜底：
//   - 起始间隔 2s（AI 调用刚发出，1-2s 内不会好）
//   - 指数退避：4s → 6s → 8s，最长 8s
//   - 上限：最多 6 次（≈ 2+4+6+8+8+8 = 36s），超时后由用户点"重新加载"
// 这样把"等几秒自动出报告"的体验给到，同时限制极端情况下无限轮询
const POLL_INTERVALS_MS = [2000, 4000, 6000, 8000, 8000, 8000]
let pollTimer = null
let pollRound = 0

const dimensionLabels = {
  expression_logic: '表达逻辑',
  professional_depth: '专业深度',
  adaptability: '应变能力',
  fluency: '语言流畅度',
  structure_completeness: '结构完整性'
}

const dimensionScores = computed(() => {
  if (!report.value?.dimension_scores) return []
  return Object.entries(report.value.dimension_scores).map(([key, val]) => ({
    name: dimensionLabels[key] || key,
    score: Number(val?.score) || 0
  }))
})

/* 段位口径全站统一：S90/A80/B70/C60，与首页/统计页同源，保持产品口径一致。
 * 分数可能是 undefined / NaN，先夹取再显示，避免出现 NaN。 */
const safeScore = computed(() => {
  const s = Number(report.value?.total_score)
  return Number.isFinite(s) ? Math.round(s * 10) / 10 : null
})
/* 评分降级：AI 全程不可用导致无任何真实评分（scoreService 的 scoring_degraded）。
   此时 total_score 的 0 代表「无数据」而不是「能力差」，必须与真实 0 分区别展示 */
const scoringDegraded = computed(() => !!report.value?.scoring_degraded)
/* 部分轮次未评上分：分数仍由其余真实评分轮次算出，但要在页面上说明口径 */
const partialUnscored = computed(() =>
  !scoringDegraded.value && Number(report.value?.unscored_rounds) > 0
)

const totalDisplay = computed(() => {
  if (scoringDegraded.value) return '—'
  return safeScore.value === null ? '--' : safeScore.value
})
/* 分数揭晓（v24）：报告页是全流程的情绪最高点，原来 128rpx 巨分是「啪」地直接出现，
   缺少仪式感。改为 0 → 目标值缓动滚上去（与统计页平均分同一套 composable）。
   占位符（'—' / '--'）不是数字，useCountUp 会原样透传，降级口径不受影响。
   900ms 比统计页的 800ms 略长：它是全页主角，值得多停一拍。 */
const totalAnim = useCountUp(totalDisplay, { duration: 900, decimals: 1 })

/* ===== v32 揭晓编排：把「一整块数据同时出现」拆成有先后的一场戏 =====
 *
 * 改之前（真机观感）：
 *   · 巨分从 0 滚到目标值（900ms）—— 这一层是对的；
 *   · 但它旁边的雷达图、下面的五维条，**在页面挂载的第 0 毫秒就已经是终值**
 *     （五维条只有 0→1 的 scaleX，没有 delay 与总分的关系；维度数字直接是 toFixed 结果）。
 *   于是「分数还在滚，下面已经到了」—— 主角还没揭幕，配角已经全部就位，没有节奏可言。
 *
 * 改之后（时间轴，全部挂在同一个常量上，改一处即可整体挪动）：
 *   0.00s  巨分 0 → 目标值（900ms 缓出）+ 页面各区块 fadeUp
 *   0.98s  等级徽章与巨分「落定」（已有）
 *   1.04s  雷达图淡入（它是「分数从哪来」的总览，先于逐条）
 *   1.04s  第 1 根五维条开始长，之后每根 +90ms（五维依次推进）
 *   1.04s  对应维度数字从 0 滚到目标值（与自己的条同刻起）
 *   1.28s  该维度 AI 评语淡入（+240ms：先看到「多少分」，再读「为什么」）
 *
 * 错峰步长取 90ms 而非 60ms：五维共 5 项，90ms 才让「依次」被看见
 * （60ms 在 30fps 的小程序里几乎读成同时）。
 */
const REVEAL_BASE_S = 1.04   // = LAND_DELAY_MS 之后约一拍（秒）
const DIM_STEP_S = 0.09      // 五维错峰步长（秒）
/* 单根条 / 单个数字的时长 = 全站动效刻度上限 $motion-slow(0.36s)。
 * 不取更长：设计系统的三档是 0.16 / 0.24 / 0.36，数据生长的时长也必须落在刻度内，
 * 否则「禁止自造长时长」就形同虚设。0.36s 对一根条来说已经足够"长出来"，
 * 再长会让五根条叠成一片、错峰反而看不出来。 */
const DIM_GROW_S = 0.36
const revealDelay = (i) => (REVEAL_BASE_S + i * DIM_STEP_S).toFixed(2) + 's'
const commentDelay = (i) => (REVEAL_BASE_S + i * DIM_STEP_S + 0.24).toFixed(2) + 's'

/* ===== v31 分数「落定」瞬间 =====
 * 此前 128rpx 巨分虽然有 0→目标值的滚动，但滚完之后**什么都不发生**：
 * 数字停住、等级徽章一直在那儿、页面归于静止。
 * 而这是用户等了 10~30 秒后看到的唯一高潮 —— 该有一个明确的"结果已定"的收束。
 *
 * 做法：分数到达目标值的那一刻，让巨分做一次极克制的回弹（scale 1→1.04→1），
 * 等级徽章同步从半透明落定到全不透明。只动 transform/opacity，全在合成层。
 *
 * 为什么不用固定时长的 animation：报告数据是轮询拿到的（可能 2s 也可能 25s），
 * 固定时长会让动画在数字还在滚时就播完。必须**由数据驱动**。
 * 降级态（totalDisplay 为 '—'）不触发：没有分数就没有"落定"可言。
 *
 * v32：把 980 抽成常数 LAND_DELAY_MS，并明确它必须 ≥ 总分滚动时长（900ms）——
 * 落定必须发生在数字停稳之后，否则回弹会和还在跳动的数字叠在一起，
 * 读成"数字抽了一下"。徽章与雷达/五维的出场时刻也都从这一刻往后排（见 REVEAL_BASE_S）。 */
const LAND_DELAY_MS = 980
const scoreLanded = ref(false)
let landTimer = null
watch(() => totalDisplay.value, (v) => {
  // 目标值变化（首次拿到报告 / 重新加载）→ 复位，等新的分数落定
  scoreLanded.value = false
  if (landTimer) { clearTimeout(landTimer); landTimer = null }
  const n = Number(v)
  /* 非数字（'—' / '--'：评分降级或分数缺失）不排定落定时刻。
   * ⚠️ 但徽章基准态是 opacity:0（见样式区），若不置 true，
   * 一旦 safeScore 为 null 而 report.grade 仍存在（历史脏数据），
   * 徽章会**永久隐身** —— 这正是「为了修一个闪烁而引入一个消失」的典型踩法。
   * 这里直接给终态：没有数字可滚，也就没有"落定"这一刻，徽章应当一开始就在。 */
  if (!Number.isFinite(n)) {
    scoreLanded.value = true
    return
  }
  // 与 useCountUp 的 duration + 一点余量对齐：数字刚停稳的瞬间落定
  landTimer = setTimeout(() => { scoreLanded.value = true }, LAND_DELAY_MS)
})
onUnload(() => { if (landTimer) clearTimeout(landTimer) })
const gradeText = computed(() => {
  // 降级时不显示等级徽章：没有评分就不该有等级
  if (scoringDegraded.value) return ''
  const s = safeScore.value
  if (s === null) return report.value?.grade || ''
  if (s >= 90) return 'S'
  if (s >= 80) return 'A'
  if (s >= 70) return 'B'
  if (s >= 60) return 'C'
  return 'D'
})
const gradeTip = computed(() => {
  // 降级说明由 hero-degraded 区块承担，这里不能再输出「距 C 级还差 X 分」
  if (scoringDegraded.value) return ''
  const s = safeScore.value
  if (s === null) return ''
  if (s >= 90) return 'S 级 · 面霸水准，保持住'
  const lines = [
    { min: 80, next: 'S', at: 90 },
    { min: 70, next: 'A', at: 80 },
    { min: 60, next: 'B', at: 70 },
    { min: 0, next: 'C', at: 60 }
  ]
  const line = lines.find(l => s >= l.min)
  const need = Math.round((line.at - s) * 10) / 10
  return `距 ${line.next} 级还差 ${need} 分`
})

/* 维度条：宽度和序号都在 JS 里预算成字符串，模板只做绑定
 * （WXML 表达式能力有限，不能在模板里调 Math.min / padStart）。 */
const dimensionBars = computed(() => {
  if (!report.value?.dimension_scores) return []
  return Object.entries(report.value.dimension_scores).map(([key, val]) => {
    const raw = Math.min(10, Math.max(0, Number(val?.score) || 0))
    return {
      key,
      name: dimensionLabels[key] || key,
      score: raw,
      width: (raw * 10) + '%',
      // AI 对该维度的评语（后端 dimension_comments 落库，见 scoreService）。
      // 兼容两种历史形态：字符串 / { comment } 对象。
      comment: (typeof val?.comment === 'string' ? val.comment : (val?.comment?.comment || '')).trim()
    }
  })
})

/* ===== 五维数字滚动（v32）=====
 * 改之前：维度分是 `dim.score.toFixed(1)` —— 报告一到，五个数字**同时**跳到终值，
 * 而旁边那根条还在从 0 长出来。数字先到、条后到，读起来像两个部件没同步。
 * 现在每个维度一个 useCountUp，delay 与自己的条**逐字一致**（同一个 revealDelay），
 * 于是「长度到哪儿、读数就是多少」。
 *
 * 为什么用固定 5 个实例而不是 v-for 里动态建：hooks 必须在 setup 顶层调用
 * （useCountUp 内部用 watch + onUnmounted），不能在循环里按数据长度增删。
 * 后端五维口径固定 5 个 key，固定数组不会浪费。
 *
 * target 读取 dimensionBars[i].score：报告未到时为 0（数字停在 0 不闪），
 * 报告一到达就按错峰滚上去。fps 用默认 32（30fps）——本页还有总分在滚，
 * 两个一起跑也不至于把 setData 挤爆。 */
const dimCountups = [0, 1, 2, 3, 4].map((i) =>
  useCountUp(
    computed(() => dimensionBars.value[i]?.score ?? 0),
    {
      duration: Math.round(DIM_GROW_S * 1000),
      decimals: 1,
      delay: Math.round((REVEAL_BASE_S + i * DIM_STEP_S) * 1000)
    }
  )
)
/* 模板只遍历这一份：把「静态事实」（名字/宽度/评语）与「随动画变化的读数」
 * 合成同一个对象，模板里就是普通的 {{ dim.score }} —— 不用数组下标取值。
 * WXML 表达式能力有限，且全项目没有「模板里用变量下标」的先例，
 * 这里不为省一行计算去开一个新写法。 */
const dimRows = computed(() =>
  dimensionBars.value.map((d, i) => {
    const v = dimCountups[i]?.value
    return {
      ...d,
      // 数字滚到位之前不显示静态终值，否则会「先闪终值再跳回 0」
      score: typeof v === 'number' ? v.toFixed(1) : d.score.toFixed(1),
      barDelay: revealDelay(i),
      commentDelay: commentDelay(i)
    }
  })
)

/* 雷达图**不参与延迟揭晓**（见模板里 score-radar 处的注释）：
 * 它高 280px、紧贴首屏折叠线，延迟 1.04s 会让用户先看到一整块空白 ——
 * 那是"没加载出来"，不是"正在揭晓"。揭晓感交给逐条推进的五维条。 */

/* 逐题点评序号：mono 两位数（01/02…），与详情页轮次序号同源 */
const roundComments = computed(() => {
  const list = report.value?.round_comments || []
  return list.map((item, i) => ({ ...item, no: String(i + 1).padStart(2, '0') }))
})

/* 用时格式化：秒 → 「X 分」/「X 小时 X 分」，不足 1 分钟显示秒，保持轻量 */
const formatDuration = (seconds) => {
  const sec = Number(seconds) || 0
  if (sec < 60) return `${sec} 秒`
  const mins = Math.floor(sec / 60)
  if (mins < 60) return `${mins} 分钟`
  const h = Math.floor(mins / 60)
  return `${h} 小时 ${mins % 60} 分`
}

/* Hero 里的「轮次 / 用时」：数据源可能缺失（详情接口失败），必须诚实降级 */
const roundCountText = computed(() => {
  const n = Number(report.value?.total_rounds) ||
            Number(interviewInfo.value?.completed_rounds) ||
            Number(report.value?.round_comments?.length) ||
            0
  return n > 0 ? n : '—'
})
const durationText = computed(() => {
  const s = Number(interviewInfo.value?.duration_seconds)
  // 拿不到详情时不显示「0 秒」（那等于把一场真实面试说成没花时间）
  return Number.isFinite(s) && s > 0 ? formatDuration(s) : '—'
})

const loadData = async () => {
  // 缺少 interviewId 时不要发起无效请求，否则会命中 /interviews/undefined/report
  // 关键：必须同时置 pollExhausted，否则 showLoading = loading || (!report && !pollExhausted)
  // 恒为 true，「生成报告中」遮罩永久盖住错误态，用户无任何出口（外部 deep-link 缺 id 可复现）
  if (!interviewId.value) {
    loading.value = false
    report.value = null
    pollExhausted.value = true
    uni.showToast({ title: '链接缺少场次信息', icon: 'none' })
    return
  }
  loading.value = true
  try {
    // 报告与详情分开请求：报告可能尚未生成完（404/业务码非 0），
    // 不应因此连带丢掉面试详情，否则页面连岗位名都显示不出来
    const [reportData, interviewData] = await Promise.all([
      getReport(interviewId.value).catch(() => null),
      getInterviewDetail(interviewId.value).catch(() => null)
    ])
    report.value = reportData || null
    interviewInfo.value = interviewData || null
  } catch (e) {
    report.value = null
  } finally {
    loading.value = false
    // 报告未就绪：启动自动轮询（「重新加载」按钮也走这里，重置轮次继续等）
    if (!report.value) {
      pollRound = 0
      pollExhausted.value = false
      pollReport()
    }
  }
}

/**
 * 修复 P1-4：自动轮询报告直到就绪
 * 设计：起始 2s 后第一次轮询（AI 调用刚发出，通常 1-2s 内不会好），
 *      失败/未就绪后指数退避到 8s，最多 6 次（≈ 36s 总等待）。
 *      停止条件：拿到 report / 轮询次数耗尽 / 页面卸载。
 */
const pollReport = async () => {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
  if (report.value) return // 已就绪
  if (pollRound >= POLL_INTERVALS_MS.length) {
    // 轮询耗尽：撤掉遮罩露出错误态，由用户决定是否继续等
    pollExhausted.value = true
    return
  }

  const delay = POLL_INTERVALS_MS[pollRound]
  /* ⚠️ pollRound 必须在**请求真正发出之后**才自增（P1 修复，2026-10-11）。
     旧写法在这里就 `pollRound += 1`，而 onHide 会无条件清掉这个已排程的 timer ——
     于是「排程后、触发前切后台」这一拍会把配额白白烧掉、请求根本没发出去。
     用户切几次后台回来，6 档配额就消耗殆尽，pollExhausted 又因为
     `pollReport` 再没被调用过而始终为 false，于是：
        showLoading = !report && !pollExhausted → **恒真** → 遮罩永久盖住错误态与
        「重新加载」按钮 → 用户彻底没有出口（只能靠系统返回键）。
     现在改为在回调内自增：只有真的发出了请求才消耗一档退避。 */
  pollTimer = setTimeout(async () => {
    pollRound += 1
    try {
      const data = await getReport(interviewId.value).catch(() => null)
      if (data) {
        report.value = data
        return
      }
    } catch (e) { /* 继续轮询 */ }
    // 还没好，继续下一轮
    if (!report.value) pollReport()
  }, delay)
}

/* 再练一次（v24 修复）：原来是无参 redirectTo，用户刚看完报告、意愿最高的那一刻，
   落到的是一个「岗位为空、开始按钮 disabled」的全新空表单，必须把 4 项配置重选一遍。
   配置页 onLoad 早已支持这些 URL 参数（interview-config 的 hasUrlPosition 分支），
   这里把本场配置原样带过去即可，让「针对刚才的短板再来一场」一步到位。
   同时 redirectTo → navigateTo：保留返回路径，不再销毁刚看的报告。 */
const practiceAgain = () => {
  const info = interviewInfo.value || {}
  const q = []
  if (info.position_name) q.push(`position_name=${encodeURIComponent(info.position_name)}`)
  if (info.interview_type) q.push(`interview_type=${encodeURIComponent(info.interview_type)}`)
  if (info.difficulty) q.push(`difficulty=${encodeURIComponent(info.difficulty)}`)
  const rounds = Number(info.total_rounds) || 0
  if (rounds > 0) q.push(`total_rounds=${rounds}`)
  // v31 转场：报告页 → 配置页是"再练一次"，语义是"翻篇重来"，
  // 用更短的 quick（240ms），保持看完成绩后立刻开场的利落感
  go('/pages/interview-config/index' + (q.length ? '?' + q.join('&') : ''), NAV.quick)
}
const goToHistory = () => {
  tab('/pages/history/index')
}

/* 进步对比（v24 新增）：报告页是用户情绪最高的一屏，但此前只给一个孤立分数，
   没有任何历史参照——「我这次比上次好还是差」是用户最自然的疑问。
   数据早就在手：本页 onLoad 已调 fetchStats()（为勋章检测），userStore.stats
   里的 recent_trend 就是按日期升序的近 30 天分数序列（见 userController.getStats）。
   实现要点：
     ① 必须排除本场自己 —— trend 是按日期聚合的（同日多场取平均），本场也在其中，
        不排除的话「较上一场」永远是 0 分差；
     ② 用日期比对：本场报告的日期（generated_at / 落库时间）与 trend 的 date 对齐；
     ③ 只有「至少两场」且差值非 0 时才有意义，否则不显示这一行。
   严格只做展示，不改任何统计口径。 */
const trendDelta = computed(() => {
  if (scoringDegraded.value || safeScore.value === null) return null
  const trend = userStore.stats?.recent_trend
  if (!Array.isArray(trend) || trend.length < 2) return null
  /* 本场日期键。算法必须与后端 userController.toDateKey 逐字一致
     （+8h 位移后取 UTC 年月日），否则会与 trend 的 date 对不上、排除失败。
     后端 reportTime() 有「generated_at → ObjectId 时间戳」的兜底，
     这里同样按「generated_at → _id 内嵌时间」顺序取，保证老数据也能算。 */
  const stamp = report.value?.generated_at || report.value?._id
  let curKey = ''
  if (stamp) {
    const d = new Date(stamp)
    if (!Number.isNaN(d.getTime())) {
      const shifted = new Date(d.getTime() + 8 * 60 * 60 * 1000)
      curKey = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
    }
  }
  // 排除本场后取最后一条作为「上一场」
  const rest = curKey ? trend.filter(t => t.date !== curKey) : trend
  if (rest.length === 0) return null
  const prev = rest[rest.length - 1]
  const prevScore = Number(prev?.score)
  if (!Number.isFinite(prevScore)) return null
  const delta = Math.round((safeScore.value - prevScore) * 10) / 10
  // 差值 0 不值得占一行（「较上一场 +0 分」是噪音）
  if (!delta) return null
  const maxScore = Math.max(...trend.map(t => Number(t.score) || 0))
  return { delta, prev: prevScore, isRecord: safeScore.value >= maxScore }
})
const trendDeltaText = computed(() => {
  const d = trendDelta.value
  if (!d) return ''
  const sign = d.delta > 0 ? '+' : ''
  return `较上一场 ${sign}${d.delta} 分`
})

/* 分享文案（v24 修复两处）：
   ① 原文案「我在我的面试小屋的…」有重复措辞；
   ② 用 `?? '--'` 时 0 会被保留，于是评分降级（AI 故障、总分为 0）的用户
      转发出去的标题是「拿了 0 分」—— 把我们的服务故障说成用户的能力问题，
      与页内 totalDisplay 的诚实口径（降级显示「—」）自相矛盾。
      改用 totalDisplay：降级时它就是「—」，不会外泄 0 分。 */
/* ⚠️ 2026-10-12 品牌名统一（审核前自检发现）：
   分享文案原本自称「面霸AI」，而小程序正式名是「我的面试小屋」
   （manifest.json 的 name / pages.json 的 tab 页标题都是后者）。
   分享文案属于**对外传播物**，审核与用户都会看到 ——
   两个不同的产品名会构成「名称与内容不一致」的审核风险。
   现统一为正式名。将来若改名，必须同步：
   manifest.json → pages.json(tab 标题) → 这里 → server 的默认昵称。 */
const shareTitle = () => {
  const t = totalDisplay.value
  if (!t || t === '—' || t === '--') {
    return '来「我的面试小屋」练一场 AI 模拟面试，五维评分报告'
  }
  return `我在「我的面试小屋」的模拟面试拿了 ${t} 分，你也来试试`
}

onShareAppMessage(() => ({
  title: shareTitle(),
  path: '/pages/index/index'
}))

/* 朋友圈分享（v24 新增）：全项目此前零 onShareTimeline。
   注意朋友圈分享只能是单页模式，query 带 id 让点开的人看到同一场报告。 */
onShareTimeline(() => ({
  title: shareTitle(),
  query: interviewId.value ? `id=${interviewId.value}` : ''
}))

onLoad((options) => {
  interviewId.value = options.id
  // loadData 在报告未就绪时会自动启动轮询（见 loadData 的 finally），无需此处再调
  loadData()
  /* 顺手刷新 stats：本场面试的成就是「完成 N 场 / 平均分 / 五维均衡」这几类的达成时刻，
     而成就检测挂在 userStore.fetchStats 里 —— 不拉这一次，用户就得等回到首页或点开
     「我的」才看到解锁仪式（旧实现甚至只有「我的」页会弹）。
     失败静默：勋章不该影响报告本身。 */
  if (userStore.isLoggedIn) userStore.fetchStats().catch(() => {})
})

// 页面卸载清理：避免页面关掉后定时器还在跑（最坏情况是页面被缓存、timer 泄漏）
onUnload(() => {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
})

/* pageVisible：见变量声明处说明。 */
onShow(() => {
  pageVisible.value = true
  /* v31：回到前台且报告仍未就绪 → 继续轮询。
   * 与下面的 onHide 停轮询配对：原来只有 onUnload 会清 pollTimer，
   * 而 onUnload 只在页面**销毁**时触发 —— 用户中途切走（去别的 tab、接电话、
   * 进后台）页面只是被 hide 不卸载，于是它在后台继续每 8 秒打一次 /report：
   * 既费流量，又在用户回来时可能撞上一个早已过期的轮次。
   * pollRound 保留，退避档位不会从头再来。
   *
   * P1 兜底（2026-10-11）：退避档位已耗尽却仍无报告时，必须**立刻**置 pollExhausted。
   * 否则 showLoading（= !report && !pollExhausted）恒为真，遮罩会永久盖住错误态
   * 与「重新加载」按钮，用户在这个页面没有任何出口。这里是最后一道保险：
   * 无论 pollRound 因何走到尽头，都要保证错误态可见。 */
  if (!report.value && !pollExhausted.value) {
    if (pollRound >= POLL_INTERVALS_MS.length) {
      pollExhausted.value = true
    } else {
      pollReport()
    }
  }
})
onHide(() => {
  pageVisible.value = false
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
})
</script>

<style lang="scss" scoped>
/* 本页使用微信原生导航栏（pages.json 未设 navigationStyle: custom），
    不能再叠加 --status-bar-height，否则顶部会出现「导航栏 + 44px」的双重空白。
    只有 navigationStyle: custom 的页面才需要自己补状态栏高度。 */
.report-page {
  /* 底部留位 = fixed footer 实高 + 呼吸位。
     实高按 footer 的真实构成逐项加出来：
       padding-top 20 + 行1按钮 88 + gap 16 + 行2按钮 88 + padding-bottom 24 = 236rpx
     原本留 300rpx，多出 64rpx（≈33px）死白 —— 内容滚到底时会看到
     免责声明下面凭空一段空白，再下面才是底栏。这段注释原本就写着
     "≈240rpx"，只是数值没跟着改，属于注释与实现对不上。
     236 + 40 呼吸 = 276rpx：既不遮住最后一行（真机实锤必须留位），
     也不再留一截无意义的空白。 */
  padding: 24rpx 48rpx calc(276rpx + env(safe-area-inset-bottom));
  background: #FFFFFF;
  min-height: 100vh;
  box-sizing: border-box;
}
.report-page::before { display: none; }
/* 海报弹层打开时锁死本页滚动：.report-page 是页面唯一根容器，高度固定为视口高度后
    页面无溢出内容，page 级滚动自然消失；配合海报弹层的 catchtouchmove=noop 阻止
    真机触摸穿透。不设 position:fixed，避免关闭后丢失滚动位置。
    注：曾用 <page-meta page-style="overflow:hidden"> 实现同效果，但 page-meta 是
    框架特殊组件、无文件路径，无法在 usingComponents 中声明，与 lazyCodeLoading:
    requiredComponents 冲突会报 Component is not found "wx://not-found"，故移除 */
.report-page.poster-open {
  height: 100vh;
  overflow: hidden;
}
.loading { text-align: center; padding: 100rpx 0; color: $text-3; }

/* ===== 总分 Hero：黑材质大卡，与首页 Hero 同源 =====
 * 渐变 + inset 内亮边 + 落影，三件套与首页 Hero / 配置页开始按钮完全一致。
 * 质感升级：胶片颗粒（去塑料感）+ 扫描光（高级黑标志）+ 溢出同心圆（溢出几何），
 * 与首页 Hero 一比一对应，成果页不再只是「能看」，而是「值得截图」。 */
.score-hero {
  position: relative;
  overflow: hidden;
  padding: 40rpx 40rpx 36rpx;
  margin-bottom: 8rpx;
  border-radius: $radius-xl;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 16rpx 40rpx rgba(26, 26, 26, 0.28);
}
/* 胶片颗粒：白点透明图低透明度叠在黑卡上提亮成颗粒，不用 mix-blend-mode（小程序支持不稳） */
.hero-grain {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  pointer-events: none;
  z-index: 1;
}
/* 扫描光：斜向白色光带缓慢巡游，与首页 Hero 同节奏（8s） */
.hero-sheen {
  position: absolute;
  top: -60%;
  left: -30%;
  width: 180rpx;
  height: 220%;
  pointer-events: none;
  z-index: 2;
  background: linear-gradient(90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.08) 45%,
    rgba(255, 255, 255, 0.14) 50%,
    rgba(255, 255, 255, 0.08) 55%,
    rgba(255, 255, 255, 0) 100%);
  transform: rotate(20deg) translateX(-120rpx);
  animation: heroSheen 8s $ease-out infinite;
}
@keyframes heroSheen {
  0% { transform: rotate(20deg) translateX(-120rpx); }
  55%, 100% { transform: rotate(20deg) translateX(900rpx); }
}
/* 溢出同心圆：从右下角溢出被卡片裁掉一半 */
.hero-ring {
  position: absolute;
  border-radius: 50%;
  border: 1rpx solid rgba(255, 255, 255, 0.10);
  pointer-events: none;
  z-index: 1;
}
.hero-ring.r1 { width: 400rpx; height: 400rpx; right: -150rpx; bottom: -200rpx; }
.hero-ring.r2 { width: 620rpx; height: 620rpx; right: -280rpx; bottom: -330rpx; border-color: rgba(255, 255, 255, 0.05); }
/* 内容层置于颗粒与扫描光之上，避免文字被颗粒压暗 */
.hero-inner { position: relative; z-index: 3; }
.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20rpx;
}
.hero-label {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.55);
  letter-spacing: 2rpx;
  font-weight: 600;
}
/* 段位徽章：描边胶囊，白字。反色块上不填实色，靠细描边保持克制；
   双层描边（外透明 + 内亮线）是反色卡上唯一值得加的「精密细节」
   v32 修复「等级浮现」名不副实：
   改之前徽章**从第 0 毫秒就是全不透明**，980ms 时 gradeLand 从 opacity 0.55 起播 ——
   用户看到的是「已经在那儿了，然后突然暗一下再亮回来」，是一次闪烁，不是浮现。
   现在基准态 opacity 0，落定那一刻才真正淡入/弹出：
   分数先滚完 → 等级浮现 → 下面五维才开始长，时序才对得上。
   安全兜底：opacity 由 JS 的 scoreLanded 驱动（不是纯 CSS delay），
   减弱动效关掉 transition 时也在 980ms 直接置 1，不会永久隐身；
   降级态（gradeText 为空）徽章整个不渲染，不受影响。 */
.hero-grade {
  padding: 6rpx 20rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.35);
  border-radius: $radius-pill;
  box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, 0.25);
  background: rgba(255, 255, 255, 0.06);
  opacity: 0;
  transition: opacity $motion-base $ease-out;
  transform-origin: center;
}
.hero-grade.landed {
  opacity: 1;
  /* 0.36s = $motion-slow（全站动效刻度上限）。
   * 原来写 0.62s：那次「落定」是既有实现，但它落在刻度之外，
   * 与同页的 fadeUp / hover 反馈不在同一节奏上 —— 顺手归到刻度内。 */
  animation: gradeLand 0.36s cubic-bezier(0.34, 1.3, 0.64, 1) both;
}
@keyframes gradeLand {
  0%   { opacity: 0;    transform: scale(0.88); }
  55%  { opacity: 1;    transform: scale(1.06); }
  100% { opacity: 1;    transform: scale(1); }
}
.hero-grade-text {
  font-size: 22rpx;
  color: #FFFFFF;
  font-weight: 700;
  letter-spacing: 1rpx;
}
.hero-score-row {
  display: flex;
  align-items: baseline;
  gap: 10rpx;
  /* 落定回弹的承载者：只动 transform + opacity（合成层）。
     刻意不加到 .hero-score 本身 —— 那个节点的文本每帧被 useCountUp 改写，
     在它身上挂 transition 会与逐帧文本更新打架，读作"卡顿"而非"回弹"。
     放在外层 row 上，缩放的是整组「数字 + 分」，语义也更像"结果落定"。 */
  transform-origin: left bottom;
}
/* 落定：一次极克制的回弹。幅度 1.035 —— 再大就会读成"跳了一下"，
   在这个 128rpx 的体量上 3.5% 已经是清晰可见但不喧哗的一下。
   v32：0.62s → 0.36s（$motion-slow，全站动效刻度上限），与等级徽章同刻同长。 */
.hero-score-row.landed {
  animation: scoreLand 0.36s cubic-bezier(0.34, 1.3, 0.64, 1) both;
}
@keyframes scoreLand {
  0%   { transform: scale(1); }
  38%  { transform: scale(1.035); }
  100% { transform: scale(1); }
}
.hero-score {
  font-family: $font-display;
  font-size: 128rpx;
  font-weight: $weight-black;
  color: #FFFFFF;
  line-height: 1;
  letter-spacing: -4rpx;
  font-variant-numeric: tabular-nums;
}
.hero-unit {
  font-size: 30rpx;
  color: rgba(255, 255, 255, 0.6);
  font-weight: 600;
}
/* Hero 内分隔线：比直接罗列文字更有编辑式的「段落感」 */
.hero-divider {
  height: 1rpx;
  background: rgba(255, 255, 255, 0.14);
  margin: 28rpx 0 22rpx;
}
.hero-position {
  font-size: 34rpx;
  font-weight: $weight-bold;
  color: #FFFFFF;
  display: block;
  margin-bottom: 12rpx;
  letter-spacing: -0.5rpx;
}
.hero-meta {
  display: flex;
  align-items: center;
  gap: 10rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.55);
}
.hero-meta .meta-dot { color: rgba(255, 255, 255, 0.3); }
.hero-tip {
  display: block;
  margin-top: 20rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.75);
  font-weight: 600;
}
/* 进步对比（v24）：贴在「距 X 级还差 N 分」下方的一行小字。
   正向差值提亮（白），负向保持灰 —— 不引入彩色，符合单色纪律。 */
.hero-delta {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-top: 12rpx;
}
.hero-delta-text {
  font-size: 24rpx;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.62);
  font-variant-numeric: tabular-nums;
}
.hero-delta-text.up { color: #FFFFFF; }
.hero-delta-badge {
  font-size: 20rpx;
  font-weight: 700;
  color: $ink;
  background: #FFFFFF;
  padding: 2rpx 14rpx;
  border-radius: $radius-pill;
  letter-spacing: 1rpx;
}

/* 降级说明：黑卡内的一小块「毛玻璃告警」，用半透明白描边区分于正文 */
.hero-degraded {
  margin-top: 24rpx;
  padding: 22rpx 24rpx;
  border-radius: $radius-md;
  background: rgba(255, 255, 255, 0.08);
  border: 1rpx solid rgba(255, 255, 255, 0.18);
}
.hero-degraded-title {
  display: block;
  font-size: 26rpx;
  font-weight: 700;
  color: #FFFFFF;
  margin-bottom: 8rpx;
}
.hero-degraded-text {
  display: block;
  font-size: 22rpx;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.68);
}
/* 部分轮次未评分：只做一行轻提示，不抢总分的位置 */
.hero-partial {
  display: block;
  margin-top: 14rpx;
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.5);
}

/* ===== 编辑式分组：去掉等重玻璃盒，用小竖条标题 + 通栏细线分区 =====
 * 与配置页 / 详情页同语言：层次由留白与字重承担，不再一整页盒子套盒子。 */
.sec {
  padding: 34rpx 0 30rpx;
  border-top: 1rpx solid #EBEBEB;
}
.sec-head {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-bottom: 24rpx;
}
.sec-mark {
  width: 8rpx;
  height: 26rpx;
  border-radius: 4rpx;
  background: #1A1A1A;
  flex-shrink: 0;
}
/* v29：30rpx → 32rpx/weight-heavy。同一「栏目标题」角色在首页与统计页是
   32rpx/800/-0.5rpx，本页 30rpx 是第四种写法；从面试页切到报告页时
   标题会肉眼可见地缩一档。归到全站多数值。 */
.sec-label {
  font-size: 32rpx;
  font-weight: $weight-heavy;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
}
.sec-empty { padding: 32rpx 0; text-align: center; }
.sec-empty-text { font-size: 26rpx; color: $text-3; }

/* ===== 维度条：细线轨道 + 墨色渐变填充，mono 数字对齐 =====
 * 质感升级：填充由纯黑改为纵向明度渐变 + 顶部内亮边（受光面），
 * 与全站黑材质（Hero/按钮）同一套光的语言；轨道加刻度小点，仪表感。 */
.dim-list { margin-top: 8rpx; }
/* 每个维度一组：轨道行 + 下方评语（v24 新增评语） */
.dim-item { margin-bottom: 20rpx; }
.dim-item:last-child { margin-bottom: 0; }
.dim-row {
  display: flex;
  align-items: center;
}
/* AI 维度评语：缩进对齐轨道左端（144rpx 维度名宽 + 18rpx 间距），
   让「评语属于这一行」的归属一目了然，而不是一段漂浮的小字。
   v32：补入场 —— 它是揭晓的最后一层（回答「为什么是这个分」），
   晚于自己那根条 240ms 淡入，见模板的 commentDelay()。
   用 backwards 而非 both：结束帧不占用 transform/opacity，
   长评语在滚动/折行时不会被动画终态锁死。 */
.dim-comment {
  display: block;
  margin: 10rpx 0 0 162rpx;
  font-size: 22rpx;
  color: $text-3;
  line-height: 1.6;
  letter-spacing: 0.3rpx;
  animation: fadeUp $motion-base $ease-out backwards;
}
.dim-name { width: 144rpx; font-size: 24rpx; color: $text-2; flex-shrink: 0; }
.dim-track {
  position: relative;
  flex: 1;
  height: 8rpx;
  background: $track;
  border-radius: $radius-pill;
  margin: 0 18rpx;
  overflow: hidden;
}
.dim-fill {
  height: 100%;
  border-radius: $radius-pill;
  background: linear-gradient(180deg, #3A3A3A 0%, #1A1A1A 100%);
  box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
  /* 入场：从 0 增长到目标宽度，报告「长出来」而不是「一下子摆这」。
   * v32：时长对齐脚本常量 DIM_GROW_S(0.36s = $motion-slow，全站动效上限)，错峰由模板内联。
   * 数字滚动与条同步走完，才能读成「这根条 = 这个分」。
   * 出场时刻不再从挂载算起，而是从**总分落定之后**算起（REVEAL_BASE_S），
   * 于是「总分先滚 → 五维依次推进」这条时序才真正成立。
   * ⚠️ animation-delay 由内联 style 提供：这里是兜底 0，不要删内联绑定。 */
  transform-origin: left center;
  animation: dimGrow 0.36s $ease-out both;
}
@keyframes dimGrow {
  from { transform: scaleX(0); opacity: 0.4; }
  to   { transform: scaleX(1); opacity: 1; }
}
.dim-score {
  width: 56rpx;
  text-align: right;
  font-size: 24rpx;
  color: $text-1;
  font-weight: $weight-bold;
  font-family: $font-mono;
  font-variant-numeric: tabular-nums;
  /* v32：读数跟着自己的条一起现身（同一个 barDelay，内联传入）。
   * 改之前它是静态文字，报告到达瞬间就摆在终值位置 —— 条还在长、数字已经到，
   * 是「两个部件没同步」的典型观感。现在两者同刻起、同节奏，读数与长度互相印证。
   * 用 backwards：延迟期间保持 0% 帧（透明），动画结束回到基准态（完全不透明），
   * 不残留内联状态；减弱动效关掉 animation 时基准态就是可见的。 */
  animation: fadeUp $motion-base $ease-out backwards;
}

/* ===== 优点 / 待改进：mono 序号，形态区分而非彩色区分 ===== */
.point-item {
  display: flex;
  align-items: flex-start;
  margin-bottom: 20rpx;
}
.point-item:last-child { margin-bottom: 0; }
.point-no {
  width: 52rpx;
  flex-shrink: 0;
  font-family: $font-mono;
  font-size: 26rpx;
  font-weight: $weight-black;
  color: #1A1A1A;
  line-height: 1.5;
  letter-spacing: -1rpx;
}
/* 待改进：弱化灰色数字，与「优点」的纯黑拉开层级。
   只用灰阶明度区分，不引入彩色，也不依赖 -webkit-text-stroke（安卓 X5 内核支持不稳定，
   降级后仍是一个可读的灰色数字，稳）。 */
.point-no.hollow { color: #888888; }
.point-text {
  flex: 1;
  font-size: 27rpx;
  color: $text-1;
  line-height: 1.65;
  word-break: break-word;
}

/* ===== Tab：与配置页分段控件同款（浅填充底 + 选中实心黑） ===== */
.tab-bar {
  display: flex;
  gap: 14rpx;
  margin-bottom: 28rpx;
}
.tab-item {
  flex: 1;
  text-align: center;
  padding: 16rpx 0;
  font-size: 26rpx;
  color: $text-3;
  border-radius: $radius-pill;
  background: #F5F5F5;
  /* v29：补 transform/opacity —— 这两个 tab 现在挂了 hover-class="hover-press"，
     而本条 transition 原本只含 background/color，没有这两项的话按压会瞬切。 */
  transition: background-color $motion-base $ease-out, color $motion-base $ease-out,
              opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
.tab-item.active {
  background: #1A1A1A;
  color: #FFFFFF;
  font-weight: $weight-bold;
}
/* v32：切 tab 时内容不再「硬切」。
 * 原来点「改进建议」，下面一整块内容在同一帧换成另一块 ——
 * 除了 tab 胶囊变色，没有任何"新内容来了"的信号，读起来像页面抖了一下。
 * 加一层极短的 fadeUp（0.24s / 位移 12rpx）即够：它是切换反馈，不是入场表演。
 * 用 backwards 而非 both：结束帧不占 transform，长列表滚动时不吃合成层。 */
.tab-content {
  animation: fadeUp $motion-base $ease-out backwards;
}

/* ===== 逐题点评：与详情页对话流同源语言（mono 序号 + 加粗问题 + 引述式正文） =====
 * 质感升级：引文线由纯灰改为渐变墨线（上重下轻），与面试页 q-body 同一条线 */
.comment-item {
  padding: 26rpx 0 24rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.comment-item:last-child { border-bottom: none; padding-bottom: 4rpx; }
.comment-head {
  display: flex;
  align-items: baseline;
  gap: 16rpx;
  margin-bottom: 14rpx;
}
.comment-no {
  font-family: $font-mono;
  font-size: 30rpx;
  font-weight: $weight-black;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -1rpx;
  flex-shrink: 0;
}
.comment-question {
  font-size: 27rpx;
  color: #1A1A1A;
  font-weight: $weight-bold;
  line-height: 1.5;
}
.comment-text {
  display: block;
  position: relative;
  font-size: 26rpx;
  color: $text-2;
  line-height: 1.7;
  word-break: break-word;
  padding-left: 22rpx;
}
/* 渐变引文线：顶部 58% 不透明度向下淡到 20%，比纯灰实线更有「书写感」 */
.comment-text::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6rpx;
  bottom: 6rpx;
  width: 3rpx;
  border-radius: 3rpx;
  background: linear-gradient(180deg, rgba(26, 26, 26, 0.58) 0%, rgba(26, 26, 26, 0.20) 100%);
}

.suggestion-item { margin-bottom: 18rpx; }
.suggestion-item:last-of-type { margin-bottom: 0; }
.suggestion-text {
  display: block;
  font-size: 26rpx;
  color: $text-1;
  line-height: 1.7;
  word-break: break-word;
}
/* 推荐练习：浅填充小卡 + 发丝描边，次级存在 */
.next-recommendation {
  margin-top: 22rpx;
  padding: 22rpx 26rpx;
  background: #FAFAFA;
  border: 1rpx solid #EFEFEF;
  border-radius: $radius-md;
}
.rec-label {
  font-size: 22rpx;
  color: $text-3;
  font-weight: $weight-bold;
  letter-spacing: 1rpx;
  display: block;
  margin-bottom: 8rpx;
}
.rec-text { font-size: 26rpx; color: $text-1; line-height: 1.6; }

/* AI 免责声明：页脚上方灰字
 * v32 修正双重缩进：.report-page 本身已有 $page-padding(48rpx) 左右内边距，
 * 这一行又写了 48rpx —— 实际左右各 96rpx，比同屏所有正文（包括上面那些段落）
 * 都窄一截，读起来像被挤在中间的一列。
 * 免责声明是整页的"脚注"，应当与正文同宽、只是更小更淡，故只留纵向内边距。 */
.ai-disclaimer {
  padding: 24rpx 0 8rpx;
  text-align: center;
}
.ai-disclaimer text {
  /* v24：20rpx/$text-4 在白底上仅 1.67:1 —— 合规标识必须可读，见面试页同处注释 */
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

/* 底部操作：实色白托盘 + 顶 hairline（与全局 .glass 一致；0.78 毛玻璃会透出滚动正文，已废）
 * v32 左右内边距 32rpx → $page-padding(48rpx)：底栏按钮此前比正文左缘内缩 16rpx，
 * 与页面上下的所有内容（hero 卡、五维条、免责声明）都对不齐 ——
 * 一屏之内两套左右留白，是最容易被看出"没对齐"的地方。
 * 纵向仍为 20/24rpx：.report-page 底部预留的 276rpx 是按这个数值逐项加出来的，不要动。 */
.footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  padding: 20rpx $page-padding calc(24rpx + env(safe-area-inset-bottom));
  background: #FFFFFF;
  border-top: 1rpx solid $border-glass;
}

/* footer 三按钮：统一高度与圆角；按压交还全局 hover-press（不再自写 :active，
   避免 hover-class 与 :active 双份叠加的两段式闪变）。背景/阴影交给全局 .btn-primary。 */
.footer .btn-primary,
.footer .btn-secondary {
  flex: 1;
  height: 88rpx;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: $radius-btn;
  font-size: 28rpx;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 次级按钮：白底 + hairline（与全局 .btn-outline 同描边，不用更深的 border-strong） */
.footer .btn-secondary {
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  color: $ink;
  font-weight: $weight-medium;
}
/* 分享海报按钮占一整行，与上方两按钮用间距隔开 */
.footer .share-poster-btn { flex-basis: 100%; margin-top: 4rpx; }

/* 加载/错误态占位 */
.state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 48rpx;
  text-align: center;
}
.state-mascot { width: 200rpx; height: 200rpx; margin-bottom: 32rpx; }
.state-title { font-size: 32rpx; font-weight: $weight-bold; color: $text-1; }
.state-tip { font-size: 24rpx; color: $text-3; margin-top: 12rpx; line-height: 1.6; }
.state-btns { display: flex; gap: 16rpx; margin-top: 40rpx; flex-wrap: wrap; justify-content: center; }
/* 错误态按钮：并入全局按钮语言（方圆刻度 + hairline / 实黑），不再自造皮肤 */
.state-btn {
  height: 88rpx;
  min-width: 200rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  color: $text-1;
  font-weight: $weight-medium;
  background: #FFFFFF;
  border: 1rpx solid $border-glass;
  border-radius: $radius-btn;
  padding: 0 32rpx;
  box-sizing: border-box;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
.state-btn.primary {
  background: $ink;
  border-color: transparent;
  color: #fff;
  font-weight: $weight-bold;
}

/* 分享海报弹出层 */
.poster-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  /* 不透明：半透明遮罩会透出背景报告页的雷达图与五维条，与海报自己的五维条
      叠在一起，视觉上像「条目重复 / 标签错位」（用户实锤）。遮罩的职责就是
      隔离背景，不透明才干净 */
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;
  /* ⚠️ 2026-10-12 闪烁修复：这里**不能有 opacity 动画**。
     本遮罩内挂着 share-poster 的 <canvas>（**原生组件**），而微信原生组件
     **不完全跟随父容器的 opacity 动画** —— 遮罩淡入（0→1）期间，原生 canvas
     会以全不透明度闪现一下，动画结束再"归位"，用户看到的就是点分享海报后
     一瞬间的闪。遮罩本身是不透明纯黑，瞬开没有任何观感损失，反而更干脆。 */
  animation: none;
  /* v24 修复：375×667（微信开发者工具默认机型）下面板实高 ≈675px > 可用 603px，
     原来 align-items:center 会把溢出部分「上下等比」裁掉，而「保存到相册」恰是
     面板最后一个元素 —— 按钮整体落在屏外，遮罩又不可滚动，用户点完「分享成绩海报」
     看到的就是「按钮不见了」且无任何出口。改为可滚动容器 + 面板 margin:auto。 */
  overflow-y: auto;
  box-sizing: border-box;
  padding: 32rpx 0;
}
.poster-panel {
  /* 宽度与海报画布精确对齐：660rpx(330px) - 左右内边距 30rpx(15px)×2 = 300px = 画布 W，
      画布既不溢出也不留缝 */
  width: 660rpx;
  background: #FFFFFF;
  border-radius: $radius-lg;
  padding: 30rpx;
  box-sizing: border-box;
  /* 与 flex 居中配合：矮于视口时仍居中，高于视口时从顶部开始排，
     不会像纯 align-items:center 那样把顶部内容也一起裁掉 */
  margin: auto;
  flex-shrink: 0;
}
.poster-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
  padding: 0 8rpx;
}
.poster-head-title { font-size: 30rpx; font-weight: $weight-bold; color: $text-1; }
/* v28：文字字符 × 已换成 close 图标。容器保留原 padding 作为点击热区，
   图标 26rpx 是按"字符墨迹等高"标定（原 44rpx 字符墨迹约 17rpx）。 */
.poster-head-close {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4rpx 12rpx;
  transition: opacity $motion-fast $ease-out;
}
.poster-head-close-icon { width: 26rpx; height: 26rpx; }
</style>
