<template>
  <!-- 弹层期间锁掉页面滚动（v25 滚动穿透修复 · 与 medal-detail 同源实测）。
       ⚠️ page-meta 必须是页面内第一个节点、不能被 wx:if/wx:for 动态增删，
       故写在页面里，用 style 绑定切换。 -->
  <page-meta :page-style="sheetLockStyle" />

  <view class="page">
    <!-- ===== 自定义导航栏（v31 · 转场"串页"根治）=====
     *
     * 症状（用户实锤截图）：点「最近面试」记录进本页 / 在本页点「继续这场面试」，
     * 转场瞬间屏幕顶部那一条会露出**首页的内容**（当时滚到的「平均分 / D / 场次」），
     * 只持续一瞬间。
     *
     * 根因（结构性，不是几何/时序问题）：本页此前是全项目**唯一**几个用
     * **原生导航栏**的页面（pages.json 里只给了 navigationBarTitleText）。
     * 原生导航页的 webview **不覆盖「状态栏 + 导航栏」那一条** —— 那一条由原生层绘制。
     * 转场期间原生层那一笔还没画上去，那一条就露出了**它下面那层 webview**，
     * 也就是页面栈里本页下面那个页面。首页是自定义导航页（webview 一直铺到 y=0）
     * 且当时处于滚动状态，于是露出的正好是首页滚到那个位置的「平均分 / D / 场次」。
     *
     * 为什么从历史页进来就不明显：历史页滚到那个位置是白底记录卡，与页面底色同色；
     * 首页那里是深色文字/黑卡，所以一眼就看见。两者机制相同，只是可见度不同 ——
     * 这也解释了为什么之前按"首页几何算错了"去修（改 statusBar 初始化时机、
     * 改 100vh、改 redirectTo）全都无效：露出的内容本来就不属于本页的布局。
     *
     * 修法：本页改用**自定义导航栏**（与全站其余 10 个页面同一套做法）。
     * 本页 webview 从此覆盖 y=0 起，顶部那一条由**本页自己**画成不透明白底 +
     * 标题 + 返回键 —— 原生层不再有"窗口"，也就没有东西可以漏出来。
     * 顺带补齐：加载中/加载失败时也必须有返回键（原生栏时这两个态一样能返回，
     * 换成自定义栏必须自己给，否则出错态会把用户困在页面里）。
     *
     * ⚠️ 几何必须在**首帧就是真值**：初始化在模块级同步执行，不能丢进 onMounted。
     *    （本项目反复踩过的坑，见面试页/设置页/关于页同处注释。） -->
    <view class="nav" :style="navBarStyle">
      <!-- 导航栏入场分层（v31.4）：转场时导航栏是"突然出现"的，和整页滑动
           不同步，观感上像被"啪"地拍上来。拆成两层错开时机：
           ① 白色底（含状态栏那条）整条从上往下**擦出**，与转场同步；
           ② 标题/返回键内容**上移淡入**，比底晚一点，跟得上整页节奏。
           两者都用全局 fadeUp / motion 曲线，与全站入场动效同源。 -->
      <view class="nav-bg"></view>
      <view class="nav-side nav-left anim-in nav-in-back" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <view class="nav-center">
        <text class="nav-title anim-in nav-in-title">面试详情</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <template v-if="detail">
      <!-- 页头：岗位大标题 + meta 一行 + 继续按钮 -->
      <view class="page-head">
        <view class="page-head-main">
          <text class="page-head-title">{{ detail.position_name }}</text>
          <view class="page-head-meta">
            <text>{{ detail.interview_type }}</text>
            <text class="dot">·</text>
            <text>{{ progressText }}</text>
            <!-- 用时只在有时长时才显示：进行中的面试 duration_seconds 为 0，
                 原来会渲染成「用时 0 秒」——不是错，但读起来像数据没加载出来。
                 已完成且确实 0 秒的极端情况也不至于误导（信息只是省略，未被改写）。 -->
            <template v-if="detail.duration_seconds > 0">
              <text class="dot">·</text>
              <text>用时 {{ formatDuration(detail.duration_seconds) }}</text>
            </template>
          </view>
        </view>
        <view class="status-tag" :class="detail.status">
          <text class="status-text">{{ statusText(detail.status) }}</text>
        </view>
      </view>

      <!-- 进行中的面试：黑材质卡 + 脉冲点，与首页同源语言 -->
      <view v-if="detail.status === 'in_progress'" class="resume-card" hover-class="hover-press" @click="goResume">
        <view class="resume-left">
          <view class="resume-dot"></view>
          <text class="resume-text">继续这场面试</text>
        </view>
        <!-- v28：原为文字字符 →，换成与全站同源的 chevron-right 图标。
             卡片是黑材质渐变（#333→#161616），故用白色变体（原字符为白 70%）。
             尺寸按"字符墨迹等高"标定（34rpx 字号 → 墨迹约 12rpx，图标给 15rpx）。 -->
        <image class="resume-arrow" :src="ICONS['chevron-right-white']" mode="aspectFit" />
      </view>

      <!-- 成绩卡 + 报告入口（v24 新增）：这是本页此前最大的缺口。
           历史详情页原本只有「逐题回放」（题目/我的回答/AI 单轮点评/追问），
           而 total_score、grade、strengths、weaknesses、suggestions、五维数据
           在这页里 0 次出现 —— 报告页（pages/report/index）在全项目的入口只有
           面试页的 4 处 redirectTo。结果：用户当场看完报告→退出→从历史点进来，
           那份五维报告就再也找不回来了（只能重打一场）。
           这里补一张成绩卡主操作，把「已完成」的场次接回报告页。
           报告是异步生成的，detail.report 为空时不显示入口（避免点进去是错误态）。 -->
      <view class="score-card" v-if="detail.status === 'completed' && detail.total_score != null">
        <view class="score-main">
          <text class="score-label">本场总分</text>
          <!-- P1 修复（2026-10-11）：评分降级时必须与报告页同口径。
               降级 = AI 全程不可用导致**没有任何真实评分**，此时 total_score 的 0
               代表「无数据」，不是「能力差」。此前这里无条件渲染数字与等级，
               于是同一场面试：报告页显示「— + 本次未能完成评分」，
               历史详情页却显示「0 分 · D 级」—— 把服务故障说成了用户能力问题。
               降级判据取自报告本体（detail.report.scoring_degraded），
               报告尚未生成（detail.report 为空）时保持原样显示数字。 -->
          <view class="score-row" v-if="isScoringDegraded">
            <text class="score-num">—</text>
          </view>
          <view class="score-row" v-else>
            <text class="score-num">{{ detail.total_score }}</text>
            <text class="score-unit">分</text>
            <view class="score-grade" :class="'g-' + (detail.grade || 'D')" v-if="detail.grade">
              <text class="score-grade-text">{{ detail.grade }}</text>
            </view>
          </view>
          <!-- 「—」必须自带解释，否则会被读成「页面坏了」而不是「这次没评上分」 -->
          <text class="score-degraded-note" v-if="isScoringDegraded">本次未能完成评分</text>
        </view>
        <view
          class="score-go"
          :class="{ 'is-off': !detail.report }"
          hover-class="hover-press"
          @click="goReport"
        >
          <text class="score-go-text">{{ detail.report ? '查看完整报告' : '报告未生成' }}</text>
          <image class="score-go-arrow" v-if="detail.report" :src="ICONS['chevron-right-white']" mode="aspectFit" />
        </view>
      </view>

      <!-- 轮次列表：编辑式对话流，去盒子、细线分隔。
           层级：问题（主角）> AI 点评（黑材质反色块，故事重点）> 我的回答（引述式弱化）> 追问 -->
      <view class="rounds">
        <view class="round" v-for="round in rounds" :key="round.round_number">
          <view class="round-head">
            <text class="round-no">{{ round.no }}</text>
            <text class="round-type">{{ round.question_type }}</text>
          </view>
          <text class="question">{{ round.question }}</text>

          <view v-if="round.user_answer" class="answer-block">
            <text class="block-label">我的回答</text>
            <!-- v32 长文本折叠：真实作答常有 300~800 字，直接铺开会把本轮题面与
                 AI 点评推到几屏之外 —— 回顾本该"一眼扫完一场"，长墙让它变成翻页苦役。
                 折叠阈值取 200 字（约 12 行）：低于它铺开更好读（折叠反而多一次点击），
                 高于它才收。展开是纯展示状态，不请求、不改数据。 -->
            <text class="answer" :class="{ collapsed: isLong(round.user_answer) && !isOpen('a' + round.round_number) }">{{ round.user_answer }}</text>
            <view
              v-if="isLong(round.user_answer)"
              class="expand-toggle"
              hover-class="hover-press"
              @click="toggleOpen('a' + round.round_number)"
            >
              <text class="expand-text">{{ isOpen('a' + round.round_number) ? '收起' : `展开全部（${round.user_answer.length} 字）` }}</text>
              <image
                class="expand-arrow"
                :class="{ up: isOpen('a' + round.round_number) }"
                :src="ICONS['chevron-down-gray']"
                mode="aspectFit"
              />
            </view>
          </view>

          <view v-if="round.ai_feedback" class="feedback-block">
            <text class="feedback-label">AI 点评</text>
            <text class="feedback">{{ round.ai_feedback }}</text>
          </view>

          <view v-if="round.follow_ups?.length" class="follow-ups">
            <view class="follow-up" v-for="(fu, fidx) in round.follow_ups" :key="fidx">
              <text class="fu-q">追问{{ fidx + 1 }}：{{ fu.question }}</text>
              <text class="fu-a" v-if="fu.user_answer">{{ fu.user_answer }}</text>
            </view>
          </view>
        </view>
      </view>

      <view v-if="rounds.length === 0" class="empty-tip">这场面试暂无轮次记录</view>

      <!-- AI 生成内容声明（v30 补）。
           本页会原样回放每一轮的 AI 点评（.feedback-block 的 ai_feedback），
           属于「展示 AI 生成内容」；但此前**整页没有任何标识** ——
           而面试页、报告页、快速练习页三处展示 AI 内容的地方都有。
           按微信对生成式内容标识的要求与本站既有口径补齐，文案与报告页同源。
           位置：危险操作之前，避免与页尾删除入口挤在一起。 -->
      <view class="ai-disclaimer">
        <text>本页 AI 点评由大模型生成，仅供学习参考，不构成任何录用或评价依据</text>
      </view>

      <!-- 页尾危险操作（v25 重做 · 定稿）。
           ① 图标归位：本页原先自己手搓了一个 data-URI 垃圾桶（简化形、描边 1.8、红色），
              而注册表里早有 settings 页在用的 Lucide Trash2（描边 2.0）——手搓那个
              形制不是同一套、描边更细，放进页面就是「看着不是一家的」。
              现按项目规范新增 trash-danger 变体（#B4453F，与 man-delete 同档），
              由 gen-icons.mjs 统一烘焙，页面只做引用。
           ② 形态：不做按钮、不做卡片。破坏性低频操作在页尾只该是「一行安静的入口」——
              满宽描边框会被读成主按钮（与「继续这场面试」那张黑卡抢注意力）；
              整块浅灰卡又把它抬成独立区块（更像 B 端后台的危险操作面板）。
           ③ 不写「将一并清除」这类后果说明：真正的后果已由二次确认弹窗承担
              （onDelete 的 confirmColor 已是 #B4453F），页尾再重复像在求用户别删。 -->
      <view class="danger-zone">
        <view class="danger-row" hover-class="danger-row-press" @click="onDelete">
          <image class="del-icon" :src="ICONS['trash-danger']" mode="aspectFit" />
          <text class="delete-text">删除这条记录</text>
        </view>
      </view>
    </template>

    <view v-else-if="loadError" class="state-block">
      <text class="state-title">加载失败</text>
      <text class="state-tip">请检查网络后重试</text>
      <view class="btn-retry" hover-class="hover-press" @click="loadData">重新加载</view>
    </view>
    <view v-else class="loading">加载中...</view>

    <!-- 转场期间盖住底部 tabBar 高度带（见 script 里 VEIL_TOP_OFFSET 的根因说明） -->
    <view v-if="enterVeil" class="enter-veil" :style="veilStyle"></view>

    <!-- 删除确认：light 变体 + 红色确认键（破坏性语义） -->
    <confirm-sheet
      v-model:visible="delSheetVisible"
      variant="light"
      danger-tone
      title="删除这场面试？"
      desc="这场面试的作答、AI 点评与评分报告将无法找回。"
      confirm-text="删除"
      cancel-text="保留"
      @confirm="onDeleteConfirm"
    />
  </view>
</template>

<script setup>
import { ref, computed, reactive } from 'vue'
import { onLoad, onReady } from '@dcloudio/uni-app'
import { getInterviewDetail, deleteInterview } from '@/api/interview'
import { getInterviewProgress, clearInterviewProgress } from '@/utils/interview'
import { formatDuration } from '@/utils/format'
import { ICONS } from '@/utils/svg-icons'
import ConfirmSheet from '@/components/confirm-sheet/confirm-sheet.vue'

const detail = ref(null)
const rounds = ref([])
const interviewId = ref('')
const loadError = ref(false)

const loadData = async () => {
  if (!interviewId.value) { loadError.value = true; return }
  loadError.value = false
  try {
    const res = await getInterviewDetail(interviewId.value)
    detail.value = res || null
    // 序号在 JS 里格式化好（WXML 不支持 String().padStart()），用编辑式 01/02 呈现
    rounds.value = (res?.rounds || []).map((r, i) => ({ ...r, no: String(i + 1).padStart(2, '0') }))
    if (!res) loadError.value = true
  } catch (e) {
    detail.value = null
    loadError.value = true
  }
  // 若从统计页弹窗进入：请求在点击行时已预取发出（见 api/interview.js），
  // 这里 await 的多半是已完成的 Promise，首屏直接渲染内容，不再出现加载态
}

const statusText = (s) => ({ completed: '已完成', in_progress: '进行中', interrupted: '已中断' }[s] || s)

/* ===== 长文本折叠（v32，纯展示层）=====
 * 为什么做：本页是「回顾」，目标是让用户快速扫完一场面试。而真实作答常在
 * 300~800 字（面试练习本来就是长篇输出），铺开后单轮就占两三屏，
 * 题面与 AI 点评被推到很远 —— 用户要点十几次才能看完，回顾价值大打折扣。
 *
 * 阈值 200 字：约 12 行（27rpx/1.75）。低于它铺开更好读（折叠反而多一次点击），
 * 高于它才收。折叠用 -webkit-line-clamp（小程序支持的截断方案，不靠 JS 算行数，
 * 免去测量与重排）。
 *
 * ⚠️ 状态只活在本次页面的内存里：不落盘、不同步、不影响任何接口。
 *    用 object 而非 Set：小程序对 Set 的响应式代理支持不稳（真机曾经不触发重渲染）。 */
const LONG_TEXT = 200
const openMap = reactive({})
const isLong = (t) => !!t && t.length > LONG_TEXT
const isOpen = (key) => !!openMap[key]
const toggleOpen = (key) => { openMap[key] = !openMap[key] }

/* 轮次文案按状态措辞（v25）：进行中的面试还没结束，写「完成 N 轮」不准确
   （那是对已结束场次的说法）。两者都用 completed_rounds，不改口径、只改措辞。 */
const progressText = computed(() => {
  const n = Number(detail.value?.completed_rounds) || 0
  return detail.value?.status === 'completed' ? `完成 ${n} 轮` : `已进行 ${n} 轮`
})

/* 评分降级（P1 修复，2026-10-11）：与报告页同口径。
   降级 = AI 全程不可用、没有任何真实评分。此时 total_score 的 0 是「无数据」，
   必须显示「—」而不是「0 分 D 级」—— 后者会把我们的服务故障说成用户能力差。
   判据：报告本体上的 scoring_degraded（后端 scoreService 落的库字段）。
   报告还没生成时 detail.report 为空，保持原样显示，不做推测。 */
const isScoringDegraded = computed(() => !!detail.value?.report?.scoring_degraded)

const goResume = () => {
  /* v31 更新：转场串页的真正根因已找到（本页原用原生导航栏，见模板顶部说明），
     与跳转方式无关。这里保留 navigateTo —— 它只有一步 push，
     比 redirectTo 的"先弹栈再推入"少一次露出底层的窗口，仍然是更稳的选择。 */
  uni.navigateTo({ url: `/pages/interview/index?id=${interviewId.value}` })
}

/* 查看完整报告（v24 新增）：报告页入参是面试 id，与本页同一个 id。
   报告未生成时（detail.report 为空）不做跳转，避免用户点进去只看到错误态。 */
const goReport = () => {
  if (!detail.value?.report) {
    uni.showToast({ title: '这场报告尚未生成', icon: 'none' })
    return
  }
  uni.navigateTo({ url: `/pages/report/index?id=${interviewId.value}` })
}

// 删除这条记录：服务端删除（接口自带归属校验）+ 本地进度属于该场时一并清掉，
// 防止首页残留「继续」幽灵卡。
// v25：原生 showModal → 自研 confirm-sheet 的 light 变体。
// 为什么用 light 而非默认的 danger 重模式：删的是「这一场记录」，不是账号/全部数据，
// 后果明确但不至于用「勾选 + 清单」那种强门槛（那是注销/清空数据才需要的重量）。
// 原生弹窗的红色确认键与 app 黑白语言脱节，且一段小字不可扫读；light 变体
// 在保留「视觉统一 + 红色破坏语义」的同时去掉了多余的确认摩擦。
const delSheetVisible = ref(false)

/* 弹层期间的页面级滚动锁（见模板顶部 page-meta 处说明） */
const sheetLockStyle = computed(() => (delSheetVisible.value ? 'overflow:hidden;' : ''))

const onDelete = () => { delSheetVisible.value = true }

/* v31 加提交锁：删除是破坏性操作，此前无任何守卫。
   双击「确认删除」会连发两次 DELETE —— 第一次成功，第二次因记录已不存在
   而报错，用户会同时看到「已删除」和「删除失败」，**报错与事实相反**。
   settings 页的清空数据/注销账号已有同款锁（deletingAccount/loggingOut），
   这里补齐，两处行为一致。 */
const deleting = ref(false)
const onDeleteConfirm = async () => {
  if (deleting.value) return
  deleting.value = true
  try {
    uni.showLoading({ title: '删除中...', mask: true })
    await deleteInterview(interviewId.value)
    const saved = getInterviewProgress()
    if (saved?.interview?.interview_id === interviewId.value) clearInterviewProgress()
    uni.hideLoading()
    delSheetVisible.value = false
    uni.showToast({ title: '已删除', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 500)
  } catch (e) {
    uni.hideLoading()
    uni.showToast({ title: e?.message || '删除失败，请重试', icon: 'none' })
  } finally {
    deleting.value = false
  }
}

onLoad((options = {}) => {
  interviewId.value = options.id || ''
  loadData()
})

/* ===== 自定义导航栏（v31 · 见模板顶部根因说明）=====
 * 返回键：本页既可能从首页/历史页/统计页 navigateTo 进来，也可能是被分享/扫码
 * 直接打开的第一个页面。栈里还有页面就回退，否则回首页 —— 换成自定义导航栏后
 * 原生返回键没了，这条兜底必须自己写，否则用户会被困在详情页。
 * （与设置页/关于页的 goBack 同源。） */
const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/index/index' })
}

/* 几何：状态栏高度 + 胶囊避让宽度。 */
const navMetrics = ref({ statusBar: 44, capsuleGap: 96 })
const initNavMetrics = () => {
  try {
    const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    const statusBar = win.statusBarHeight || 44
    let capsuleGap = 96
    // #ifdef MP-WEIXIN
    try {
      const rect = uni.getMenuButtonBoundingClientRect()
      if (rect && rect.width > 0) capsuleGap = win.windowWidth - rect.left + 14
    } catch (e) {}
    // #endif
    navMetrics.value = { statusBar, capsuleGap }
  } catch (e) {}
}
const navBarStyle = computed(() => ({
  paddingTop: navMetrics.value.statusBar + 'px',
  paddingRight: navMetrics.value.capsuleGap + 'px'
}))

/* ⚠️ 必须**模块级同步执行**，不能放进 onMounted：
 * 首帧就要用真值渲染，否则挂载后整页"跳一下"，转场时会留下错位残影。
 * 这正是本次要修的转场串页问题的同族坑（见模板顶部说明）。 */
initNavMetrics()

/* ===== 转场"底部露底"遮挡（v31.2 · 与顶部同一根因的另一半）=====
 *
 * 症状：从 **tabBar 页**（首页/历史/统计）点一条记录进本页，转场瞬间
 * 屏幕最下方那一条会露出**本页自己的底部内容**（截图里是黑底 AI 点评块 + 「追问1」卡）。
 *
 * 根因：源页是 tabBar 页，它的 webview 高度 = 窗口高 − tabBar 高，
 * **不覆盖最下面那一条**；本页不是 tabBar 页，webview 是满高的，且转场前就已渲染好。
 * 转场期间原生 tabBar 收起 → 那一条就露出本页的内容，而屏幕其余部分还是源页，
 * 读起来就是"穿帮"。
 *
 * 为什么只有本页需要遮挡：从本页进面试页时，源页是**本页**（非 tabBar 页，webview 满高），
 * 那一条显示的就是源页自己 —— 属于正常。所以"源页是 tabBar 页"是本问题的充要条件，
 * 而本页正是所有 tabBar 页跳转的目标页。
 *
 * 修法：本页进入时用一条不透明白底把那一条盖住，转场结束后淡出。
 * 白色是唯一"存在感为零"的填充：它正常状态下的邻居就是白色 tabBar / 白色页面底。
 *
 * ⚠️ v31 首版实测**未生效**（用户复测），原因是**高度不够**：
 *   首版写 `height: calc(100rpx + env(safe-area-inset-bottom))` ——
 *   100rpx 只有 **50px**，而那条带是「tabBar 50px + 底部安全区 34px」≈ **84px**，
 *   于是只盖住下半截，**上半截的黑块继续露出来**（用户看到的就是"还在"）。
 *   另外 `env()` 一旦不被支持，整条 calc 会失效、height 退回 auto（空 view = 0 高）。
 *   → 现在用**纯 px**，并留足余量：覆盖 120px > 84px。
 *
 * 定位：只用 `top`，不用 `bottom`。
 *   本项目已验证：`position: fixed` 的包含块是**视口**（webview），
 *   且**不跟随转场动画平移**（见面试页 `.interview-page` 的注释）。
 *   本页是自定义导航页，webview 铺满整屏 → 视口高 = 窗口高。
 *   所以 `top = windowHeight − 120` 就是"从屏幕底边往上 120px 处"，
 *   正好压在那一条上；高度给 400px 让它向下溢出屏幕（多出部分看不见），
 *   因此不依赖容器实际高度。
 *   CSS 里另留 `bottom:0 + height:160px` 兜底：万一量不到窗口高，
 *   仍能靠视口锚定盖住那一条（而不是像首版那样整层消失）。
 *
 * 时长：`onReady` 后 **420ms 直接撤除，不做淡出**。
 *
 *   关键认知：遮挡层**只在转场期间有意义**。
 *   转场结束后，本页（非 tabBar 页，webview 满高）已覆盖整屏，
 *   最下面那一条显示的就是本页**自己的**内容 —— 那是正确的；
 *   此时遮挡层反而变成缺陷：它用白色盖住 120px 真实内容。
 *
 *   ⚠️ 为什么是 420ms（这个数是量出来的，不是猜的）：
 *   `onReady`（首屏渲染完成）**早于**转场动画开始，不是同步。
 *   实测反推：`onReady` 大约落在动画开始前 100ms 量级，
 *   所以撤除时间必须 = **转场时长 + onReady→动画开始的提前量**，
 *   而不是"转场时长本身"。
 *   - 250ms：比转场结束早约 150ms → 撤得太早，**转场收尾段露出下层内容**
 *     （用户截图：黑底 AI 点评块 + 「追问1」卡又在底部露出来了）← v31.3 失败
 *   - 420ms：转场(300ms) + 提前量(≈120ms) → 撤除点正落在转场结束后不久
 *
 *   ⚠️ v31.3 曾因一个**错误的推理**踩坑，这里记下来以免再犯：
 *   我当时写"早撤不可怕，因为滑动收尾时那一条显示的正是本页自己的内容"。
 *   **这是错的** —— 恰恰相反：转场越接近结束，本页越还没铺满屏幕，
 *   底部那一条露出的越是**下层/源页**内容，穿帮最刺眼。
 *   → **宁可晚，不可早**。
 *
 *   ⚠️ v31.3 时序返工（用户复测反馈）：
 *   v31.2 是"`onReady` + 500ms 后开始 240ms 淡出"，即最长 **740ms** 都在盖内容，
 *   而且是**当着用户的面慢慢淡掉**。用户反馈：进页之后白条还赖着，
 *   然后能看见它消失的动画，像闪了一下。
 *   这一版保留 ① 时长（420ms，覆盖到转场结束），
 *   只改 ② **删掉 opacity 过渡** —— 有过渡就一定有"看得见的消失动画"，
 *   而这一层的正确归宿是"使命结束即无声消失"。
 *   不做淡出还有一层理由：撤除瞬间露出的本来就是该露出的正确内容，
 *   不需要用淡出去掩饰任何东西，淡出反而把注意力引到底部。 */
const VEIL_TOP_OFFSET = 120
const VEIL_H = 400

const veilTop = ref(null)
try {
  const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
  // 视口高 = windowHeight（包含块就是视口）；量不到再退回 screenHeight
  const vh = win.windowHeight || win.screenHeight || 0
  if (vh > VEIL_TOP_OFFSET) veilTop.value = vh - VEIL_TOP_OFFSET
} catch (e) {}

const enterVeil = ref(true)
const veilStyle = computed(() => {
  const s = {}
  // 量不到屏幕高就**不覆盖 top**：交给 CSS 的 bottom:0 + height:160px 兜底，
  // 而不是整层隐藏（首版那样做等于完全没遮挡）。
  if (veilTop.value != null) {
    s.top = veilTop.value + 'px'
    s.height = VEIL_H + 'px'
  }
  return s
})

onReady(() => {
  // 420ms = 转场 300ms + onReady→动画开始的提前量(≈120ms)。
  // 撤太早(250ms)会在转场收尾段露馅(用户截图复现)，撤太晚会看到白条赖着不走。
  // 无过渡：使命结束即无声消失，避免"看得见的消失动画"。
  setTimeout(() => { enterVeil.value = false }, 420)
})
</script>

<style lang="scss" scoped>
.page {
  padding: 24rpx 48rpx calc(48rpx + env(safe-area-inset-bottom));
  min-height: 100vh;
  background: #FFFFFF;
  box-sizing: border-box;
}
.page::before { display: none; }

/* 转场底部遮挡：盖住屏幕最下方那一条（tabBar 高度带）。
   ⚠️ 高度必须 ≥ 那条带：tabBar 50px + 底部安全区 34px ≈ 84px。
   这里给 160px 兜底 —— v31 首版只给了 50px（100rpx + env 解析为 0），
   结果只盖住下半截、上半截继续露黑块（用户复测"还在"）。宁可多盖。
   `bottom: 0` 是兜底锚点：本项目已验证 position:fixed 的包含块是**视口**且
   不跟随转场动画平移（见面试页注释），所以 bottom:0 就是屏幕底边。
   量到屏幕高时由 veilStyle 用 top/height 精确覆盖（此时 bottom 被 top 覆盖不影响）。
   pointer-events: none —— 纯遮挡层，绝不能吃到「删除这条记录」的点击。
   z-index 99 < confirm-sheet 的 1000，不会压住删除确认弹窗。
   ⚠️ **不要加 transition**：v31.2 加了 240ms 淡出，用户看到"白条当着面慢慢消失"
   （见 script 里 v31.3 时序说明）。使命只有转场那 300ms，之后瞬间撤除。 */
.enter-veil {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: 160px;
  background: #FFFFFF;
  pointer-events: none;
  z-index: 99;
}

/* ===== 自定义导航栏（v31 · 转场串页根治）=====
   这一层就是替代原生导航栏的那一层，**必须是不透明白底**：
   转场期间它就是"盖住下面那层 webview"的东西（原生导航栏不再存在，
   也就没有"原生层还没画上去"的窗口）。
   负边距把导航栏从 .page 的内边距里拉出来做满宽 —— 状态栏那一条也由本页绘制，
   而不是靠原生层。padding-top 由 navBarStyle 动态给（状态栏高度）。 */
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: -24rpx -48rpx 8rpx;
  padding: 0 48rpx 16rpx;
  /* 背景交给 .nav-bg（要做擦出动画）—— 若这里也写 background:#FFFFFF，
     整条就是常白的，擦出动画就看不见了。 */
  background: transparent;
  box-sizing: border-box;
  position: relative;
}

/* ===== v31.4 导航栏入场 =====
 * 原来导航栏没有任何入场动效：转场滑动中它就那么"突然出现"，
 * 和整页的横向滑动不同步 → 观感是"被拍上来"，很生硬。
 *
 * 拆两层、错开时机，各司其职：
 * ① **.nav-bg 白色底擦出**（scaleY 0→1，transform-origin: top）：
 *    转场期间原生导航栏已经不在了，本层同时承担"盖住下层 webview"的职责，
 *    所以它必须**从第一帧就完全不透明**，不能有淡入，否则又把穿透放回来。
 *    → 用 scaleY 擦出（不改变不透明度），既能看出擦的过程，又始终不透明。
 * ② **标题/返回键内容淡入上移**：这部分不参与遮挡，可以老老实实淡入，
 *    用全站 fadeUp 语言 + 小延迟，跟上整页节奏。
 *
 * 时长/曲线全部取全局 token（$motion-fast / $ease-out），与全站入场一致。 */
.nav-bg {
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  background: #FFFFFF;
  transform-origin: top center;
  animation: navWipe $motion-fast $ease-out both;
}
@keyframes navWipe {
  from { transform: scaleY(0); }
  to   { transform: scaleY(1); }
}
/* 内容层：比白色底晚一点点，制造"底先落位、内容再浮现"的层次 */
.nav-in-title   { animation: fadeUp $motion-base $ease-out 0.06s both; }
.nav-in-back    { animation: fadeUp $motion-base $ease-out 0.09s both; }
.nav-side {
  /* 热区 88rpx（44pt，微信可点元素建议值），与全站自定义导航栏同刻度 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  height: 88rpx;
  position: relative;
  z-index: 1;
}
.nav-left { justify-content: flex-start; padding-left: 0; }
.nav-right { width: 56rpx; flex-shrink: 0; }
.nav-back-icon { width: 44rpx; height: 44rpx; display: block; }
.nav-center {
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 1;
}
.nav-title {
  font-size: 34rpx;
  font-weight: 800;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
}

/* 页头 */
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24rpx;
  margin-bottom: 32rpx;
}
.page-head-main { flex: 1; min-width: 0; }
.page-head-title {
  font-size: 56rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1.1;
  letter-spacing: -2rpx;
  display: block;
}
.page-head-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8rpx;
  margin-top: 16rpx;
  font-size: 24rpx;
  color: #888888;
}
.page-head-meta .dot { color: #C8C8C8; }

/* ===== 状态标识（v31 重做）=====
 * 原来三态共用一颗纯黑实底胶囊（padding 6rpx 16rpx，扁而局促）。两个问题：
 *   ① 白页上「黑胶囊 + 大黑字标题 + 下方整张黑材质 resume-card」三块黑叠在一起，
 *      右下角那颗胶囊像贴在页头的一块重物，且与下方的黑卡抢重量；
 *   ② 已完成/进行中/已中断长得一模一样，颜色不承担任何语义。
 * 现在：
 *   · 进行中 —— 浅填充胶囊 + 墨色呼吸点（唯一带「活」感的状态，且不与下方黑卡抢）
 *   · 已完成 —— 墨色小字，克制的"归档"感
 *   · 已中断 —— 灰字，最轻，明确表示这场没走完
 * 呼吸点只动 transform + opacity（合成层），不引入重绘。 */
.status-tag {
  flex-shrink: 0;
  margin-top: 14rpx;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  padding: 8rpx 20rpx;
  border-radius: $radius-pill;
  background: $bg-fill;
}
.status-text {
  font-size: 22rpx;
  color: $text-2;
  font-weight: $weight-semibold;
  line-height: 1;
}
/* 进行中：墨点 + 浅填充底。点用伪元素做呼吸，不占 DOM */
.status-tag.in_progress { background: $bg-fill; }
.status-tag.in_progress::before {
  content: '';
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: $ink;
  flex-shrink: 0;
  animation: statusBreath 1.6s $ease-smooth infinite;
}
.status-tag.in_progress .status-text { color: $ink; }
@keyframes statusBreath {
  0%, 100% { transform: scale(1);    opacity: 1; }
  50%      { transform: scale(0.72); opacity: 0.45; }
}
/* 已完成：墨字无底，归档感；不留胶囊底避免与"进行中"混淆 */
.status-tag.completed { background: transparent; padding-left: 0; padding-right: 0; }
.status-tag.completed .status-text { color: $ink; }
/* 已中断：最轻，灰字 */
.status-tag.interrupted { background: transparent; padding-left: 0; padding-right: 0; }
.status-tag.interrupted .status-text { color: $text-3; font-weight: $weight-medium; }

/* 进行中：黑材质卡 + 脉冲点，与首页 Hero / resume 同源语言 */
.resume-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 30rpx 32rpx;
  margin-bottom: 36rpx;
  border-radius: $radius-xl;
  /* 黑材质唯一配方收口（原 180deg 竖向渐变与全站 155deg 斜向不一致）；
     落影从 0.28 收到 0.20：白页上单张卡不需要那么重的悬空感，
     与首页 Hero / 报告页 Hero 的克制量级对齐 */
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 12rpx 32rpx rgba(26, 26, 26, 0.20);
}
.resume-left { display: flex; align-items: center; gap: 18rpx; }
.resume-dot {
  position: relative;
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: #FFFFFF;
  flex-shrink: 0;
}
/* v31：白点波纹同样移到伪元素（见 interview-card / 首页 / 历史列表的同源修正）。
   这是黑材质底上的白色波纹，只能用 transform 扩散 —— box-shadow 在深色底上
   额外多一层合成开销，且 spread 变化会触发重绘。 */
.resume-dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.40);
  animation: pulseDotLight 1.8s $ease-out infinite;
}
@keyframes pulseDotLight {
  0%   { transform: scale(1);   opacity: 0.7; }
  70%  { transform: scale(2.4); opacity: 0; }
  100% { transform: scale(2.4); opacity: 0; }
}
.resume-text { font-size: 30rpx; font-weight: 700; color: #FFFFFF; }
/* v28：文字字符 → 已换成 chevron 图标，尺寸由 width/height 决定（不再是 font-size） */
.resume-arrow { width: 15rpx; height: 15rpx; flex-shrink: 0; }

/* ===== 成绩卡（v24）=====
   用黑材质（与首页 Hero / 报告页 Hero 同源），因为「查看完整报告」是本页最重要的
   主操作——用户从历史进来，最想要的往往不是逐题回放，而是那份五维报告。
   卡片同时给出总分与段位，让「有分数但详情页不提分数」的断层消失。 */
.score-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
  padding: 28rpx 32rpx;
  margin-bottom: 36rpx;
  border-radius: $radius-xl;
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 16rpx 40rpx rgba(26, 26, 26, 0.26);
  overflow: hidden;
}
.score-main { display: flex; flex-direction: column; min-width: 0; }
.score-label {
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: rgba(255, 255, 255, 0.62);
  letter-spacing: 2rpx;
}
.score-row { display: flex; align-items: baseline; gap: 10rpx; margin-top: 12rpx; }
.score-num {
  font-family: $font-display;
  font-size: 72rpx;
  font-weight: $weight-black;
  color: #FFFFFF;
  line-height: 1;
  letter-spacing: -2rpx;
  font-variant-numeric: tabular-nums;
}
.score-unit { font-size: 22rpx; color: rgba(255, 255, 255, 0.55); font-weight: $weight-medium; }
/* 降级说明：黑卡上的弱化文字。用白 62% 与 .score-label 同档，
   保证在黑材质卡上对比度充足（白 62% 压 #161616 约 7:1）。
   字号 22rpx 与 .score-label / .score-unit 同档，不引入新字阶。 */
.score-degraded-note {
  margin-top: 10rpx;
  font-size: 22rpx;
  font-weight: $weight-medium;
  color: rgba(255, 255, 255, 0.62);
}
/* 段位方块：黑卡上的反白徽章（与列表页的实心徽章区分开——这里是深底） */
.score-grade {
  width: 40rpx;
  height: 40rpx;
  border-radius: 12rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: #FFFFFF;
  margin-left: 6rpx;
}
.score-grade-text {
  font-family: $font-display;
  font-size: 24rpx;
  font-weight: 900;
  color: $ink;
  line-height: 1;
}
/* 主操作：白胶囊（黑卡上的唯一高对比实体，与首页 Hero CTA 同语言） */
.score-go {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 18rpx 24rpx;
  border-radius: $radius-pill;
  background: #FFFFFF;
  flex-shrink: 0;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* 报告未生成：降为描边态，不给「可以点」的错觉 */
.score-go.is-off {
  background: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.18);
}
.score-go-text { font-size: 28rpx; font-weight: $weight-bold; color: $ink; }
.score-go.is-off .score-go-text { color: rgba(255, 255, 255, 0.62); }
.score-go-arrow { width: 13rpx; height: 13rpx; flex-shrink: 0; }

/* ===== 轮次列表 ===== */
.rounds { display: flex; flex-direction: column; }
.round {
  position: relative;
  padding: 36rpx 0 34rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.round:last-child { border-bottom: none; }
/* ===== 时间线脊（v32）=====
 * 回顾页最缺的是「这是第几轮」的空间感：此前每轮只有一串编号 01/02/03
 * 与一条通栏细线，视觉上像三段互不相干的段落堆在一起。
 * 这里补一条 2rpx 竖脊 + 编号圆点，把整页读成一条**面试进程**：
 *   脊线从第一轮贯穿到最后一轮，每轮在脊上钉一个点。
 *
 * 定位约定（改前必读）：
 *   · 竖脊挂 .round::before —— 相对**整轮**定位，才能跨过轮与轮之间的空隙
 *     （若挂在 .round-head 上，脊线会在每轮结尾断开，读作"虚线"）。
 *   · 圆点挂 .round-head::after —— 相对 .round-head 定位，与编号**同一条基线**，
 *     编号字号调档时点仍咬合（若也挂 .round 就得硬算 padding-top，容易错位）。
 *
 * 单色纪律：脊用 $track(#F0F0F0)，点用 $ink —— 只有锚点是黑的，
 * 与全站「凹槽 + 墨点」语法（progress-bar / status-mark）同源。 */
.round::before {
  content: '';
  position: absolute;
  left: 6rpx;
  top: 44rpx;
  bottom: 0;
  width: 2rpx;
  background: $track;
}
/* 最后一轮：脊线收在半程，表示"到此为止"（不做无限延伸的假象） */
.round:last-child::before { bottom: 50%; }
.round-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 20rpx;
  /* 44rpx = 脊线(6) + 点(14) + 间距(24)，让编号与题面文字左对齐 */
  padding-left: 44rpx;
}
/* 编号前的墨点：钉在脊线上，是本轮的"时间戳" */
.round-head::after {
  content: '';
  position: absolute;
  left: -7rpx;
  /* 与 34rpx 编号的视觉中线对齐：编号行高 1 → 17rpx 中心，点 14rpx → 上移 7rpx */
  top: 10rpx;
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: $ink;
}
/* 最后一轮的点落灰：进程到此结束 */
.round:last-child .round-head::after { background: $ash; }
.round-no {
  font-family: $font-mono;
  font-size: 34rpx;
  font-weight: 900;
  color: #1A1A1A;
  line-height: 1;
  letter-spacing: -1rpx;
}
.round-type {
  font-size: 20rpx;
  color: #888888;
  background: $bg-fill;
  padding: 5rpx 16rpx;
  border-radius: $radius-pill;
  font-weight: 500;
  letter-spacing: 1rpx;
}
/* 题面：本页主角，但不再用 700 字重压成长段黑墙。
   面试题在真机上常有 4-6 行，700 字重 + 31rpx 会糊成一块；
   降到 600 并把行高放开到 1.68，仍是全页最重的一档（与回答 27rpx 拉开层级），
   但读起来是「一段话」而不是「一条标题」。 */
.question {
  font-size: 30rpx;
  font-weight: $weight-semibold;
  color: $text-1;
  line-height: 1.68;
  letter-spacing: 0.2rpx;
  display: block;
  margin-bottom: 24rpx;
  word-break: break-word;
}

/* 我的回答：引述式弱化（左侧细线，不抢戏） */
.answer-block { margin-bottom: 20rpx; }
.block-label {
  font-size: 20rpx;
  color: #888888;
  font-weight: 600;
  letter-spacing: 2rpx;
  display: block;
  margin-bottom: 10rpx;
}
.answer {
  display: block;
  font-size: 27rpx;
  color: #3D3D3D;
  line-height: 1.75;
  word-break: break-word;
  border-left: 2rpx solid #DCDCDC;
  padding-left: 20rpx;
}
/* ===== 折叠态（v32）=====
 * 用 -webkit-line-clamp 截断：小程序（Skyline 与 WebView 两种渲染器）都支持，
 * 不必用 JS 量行数。末行会被优雅省略，配合下方「展开全部」给出明确出口。
 * 折叠上限 6 行（≈160rpx）：再多就等同于没折。
 *
 * ⚠️ 展开/收起不用 height 过渡：
 *    height 从 auto 无法过渡到具体值，而 JS 量高再动画会引入一帧抖动；
 *    clamp 的切换本身是瞬时的布局变化，但它发生在**用户点了按钮之后** ——
 *    那是主动操作，瞬时响应反而比 300ms 的动画更"跟手"。
 *    这里只给展开提示行一个 opacity 过渡，作为"操作被受理"的反馈。 */
.answer.collapsed {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
  overflow: hidden;
}
.expand-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  /* 热区：文字本身只有 24rpx 高，靠 padding 撑到 ~56rpx（28pt），
     并在左侧对齐正文缩进，点起来不偏离阅读动线 */
  margin-top: 12rpx;
  margin-left: 20rpx;
  padding: 14rpx 0;
  min-height: 56rpx;
  box-sizing: border-box;
  transition: opacity $motion-fast $ease-out;
}
.expand-text {
  font-size: 24rpx;
  color: $text-2;
  font-weight: $weight-semibold;
  letter-spacing: 0.5rpx;
  line-height: 1;
}
.expand-arrow {
  width: 22rpx;
  height: 22rpx;
  display: block;
  transition: transform $motion-base $ease-out;
}
/* 展开后箭头翻转：状态与文案同步，一眼知道再点会收回 */
.expand-arrow.up { transform: rotate(180deg); }

/* AI 点评：整页的故事重点 → 黑材质反色块。
 * data-ink 原则：重要的内容用最强的对比，让反馈「无法被忽略」。 */
.feedback-block {
  margin-bottom: 20rpx;
  padding: 26rpx 28rpx;
  border-radius: $radius-lg;
  background-image: $ink-gradient;
  box-shadow: $ink-edge;
}
.feedback-label {
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.50);
  font-weight: 600;
  letter-spacing: 2rpx;
  display: block;
  margin-bottom: 12rpx;
}
.feedback {
  display: block;
  font-size: 27rpx;
  color: #FFFFFF;
  line-height: 1.75;
  word-break: break-word;
}

/* 追问：浅填充小卡，次要存在 */
.follow-ups { display: flex; flex-direction: column; gap: 12rpx; }
.follow-up {
  padding: 20rpx 24rpx;
  background: #FAFAFA;
  border-radius: $radius-md;
}
.fu-q {
  font-size: 26rpx;
  color: #1A1A1A;
  font-weight: 700;
  display: block;
  line-height: 1.6;
  margin-bottom: 6rpx;
}
.fu-a {
  font-size: 24rpx;
  color: #888888;
  display: block;
  line-height: 1.65;
  word-break: break-word;
}

.empty-tip { text-align: center; padding: 80rpx 0; font-size: 26rpx; color: #888888; }

.state-block { display: flex; flex-direction: column; align-items: center; padding: 160rpx 0; }
.state-title { font-size: 32rpx; color: #1A1A1A; font-weight: 700; }
.state-tip { font-size: 24rpx; color: #888888; margin-top: 10rpx; }
/* 重试按钮改用全局 .btn-retry（见 App.vue）；原按钮自带的 32rpx 上间距移到这里 */
.state-block .btn-retry { margin-top: 32rpx; }

.loading { text-align: center; padding: 160rpx 0; color: $text-3; font-size: 24rpx; }

/* ===== AI 生成内容声明（v30 补）=====
   与面试页/报告页/快速练习页同为一处合规标识：24rpx + $text-3(3.54:1)。
   ⚠️ 不要照抄 v24 之前的 20rpx/$text-4(#C8C8C8) —— 白底上仅 1.67:1，
   属于"做了标识但读不出来"，等于形式合规、实质规避（该修法见面试页同处注释）。 */
.ai-disclaimer {
  padding: 40rpx 0 0;
  text-align: center;
}
.ai-disclaimer text {
  font-size: 24rpx;
  color: $text-3;
  line-height: 1.5;
  letter-spacing: 0.5rpx;
}

/* ===== 页尾危险操作（v25 定稿）=====
   形态：一行安静的入口，上方一条发丝线与内容分隔。
   尺寸按项目图标库的光学等重刻度给（注册表统一 24 网格 / 描边 2 / round cap）。
   图标 32rpx 与字号 30rpx 视觉等重。 */
.danger-zone {
  margin-top: 64rpx;
  padding-top: 8rpx;
  border-top: 1rpx solid $border-glass;
}
.danger-row {
  display: flex;
  align-items: center;
  /* 100rpx = 50px 触控高度：删除不可撤销，点小了就出事 */
  min-height: 100rpx;
  transition: opacity $motion-fast $ease-out;
}
.danger-row-press { opacity: $press-opacity; }
/* 图标放大到 36rpx：32rpx 下 Lucide trash-2 的桶身竖槽在真机上糊成一团，
   认不出是删除。颜色与文字统一为 $danger —— 图标墨色 + 文字红色是两套色系，
   放同一行像贴了两个不相干的东西；统一后是一个完整的「删除」语义单元。
   （不用 CSS filter 反红：小程序 filter 支持不稳，易整块变黑） */
.del-icon { width: 36rpx; height: 36rpx; flex-shrink: 0; margin-right: 18rpx; }
.delete-text {
  flex: 1;
  min-width: 0;
  font-size: 30rpx;
  color: $danger;
  font-weight: $weight-semibold;
  letter-spacing: 0.5rpx;
}
</style>
