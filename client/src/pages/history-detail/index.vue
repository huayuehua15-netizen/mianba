<template>
  <!-- 弹层期间锁掉页面滚动（v25 滚动穿透修复 · 与 medal-detail 同源实测）。
       ⚠️ page-meta 必须是页面内第一个节点、不能被 wx:if/wx:for 动态增删，
       故写在页面里，用 style 绑定切换。 -->
  <page-meta :page-style="sheetLockStyle" />

  <view class="page">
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
        <view class="status-tag">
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
          <view class="score-row">
            <text class="score-num">{{ detail.total_score }}</text>
            <text class="score-unit">分</text>
            <view class="score-grade" :class="'g-' + (detail.grade || 'D')" v-if="detail.grade">
              <text class="score-grade-text">{{ detail.grade }}</text>
            </view>
          </view>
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
            <text class="answer">{{ round.user_answer }}</text>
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
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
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

/* 轮次文案按状态措辞（v25）：进行中的面试还没结束，写「完成 N 轮」不准确
   （那是对已结束场次的说法）。两者都用 completed_rounds，不改口径、只改措辞。 */
const progressText = computed(() => {
  const n = Number(detail.value?.completed_rounds) || 0
  return detail.value?.status === 'completed' ? `完成 ${n} 轮` : `已进行 ${n} 轮`
})

const goResume = () => {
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

const onDeleteConfirm = async () => {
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
  }
}

onLoad((options = {}) => {
  interviewId.value = options.id || ''
  loadData()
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
.status-tag {
  flex-shrink: 0;
  margin-top: 12rpx;
  padding: 6rpx 16rpx;
  background: #1A1A1A;
  border-radius: $radius-pill;
}
.status-text { font-size: 22rpx; color: #FFFFFF; font-weight: 600; }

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
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: #FFFFFF;
  flex-shrink: 0;
  animation: pulseDotLight 1.8s $ease-out infinite;
}
@keyframes pulseDotLight {
  0% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.40); }
  70% { box-shadow: 0 0 0 14rpx rgba(255, 255, 255, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 255, 255, 0); }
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
  padding: 36rpx 0 34rpx;
  border-bottom: 1rpx solid #EBEBEB;
}
.round:last-child { border-bottom: none; }
.round-head { display: flex; align-items: center; gap: 16rpx; margin-bottom: 20rpx; }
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
