<template>
  <!-- 弹层期间锁掉页面滚动（v25 滚动穿透修复 · 真机实锤）。
       实测：勋章详情抽屉展开后，手指在抽屉上滑动会带动背后的「我的」页一起滚。
       根因与 day-detail-sheet 同源：抽屉是遮罩的**子节点**，手指落在内容上时
       touchmove 冒泡到遮罩被 catchtouchmove 吞掉，但页面滚动**已被启动**，
       事件拦截拦不住「已经开始的滚动」。
       与 day-detail-sheet 同一解法：catchtouchmove 拦事件，
       page-meta 在页面层把滚动彻底锁死（兜住惯性续滚）。
       ⚠️ page-meta 必须是页面内第一个节点、且不能被 wx:if/wx:for 动态增删，
       故只能写在页面里（不能塞进 medal-detail 组件），
       用 style 绑定切换而非 v-if，挂载位置始终不变。 -->
  <page-meta :page-style="sheetLockStyle" />

  <view class="page">

    <!-- 状态栏 -->
    <view class="status-bar" :style="{ height: statusBar + 'px' }"></view>

    <!-- ===== Hero：内嵌深色「会员卡」（只放身份） =====
         与首页 / 统计页的黑材质 Hero 同语言：四角圆角的内嵌卡片，而不是满底通栏。
         上一版做成满底还把段位数据全塞进来，顶部黑块占了近半屏，和白色页身割裂，
         就是「一大坨」的违和感来源。现在只留身份信息，尺寸收紧，让头部轻下来。
         环绕光带 + 溢出同心圆保留，这是卡片的「活气」。 -->
    <view class="hero anim-in d1" hover-class="hover-press-strong" @click="onHeroTap">
      <!-- 溢出卡片边缘的同心圆，被 overflow 裁切，是空间感的来源 -->
      <view class="hero-ring r1"></view>
      <view class="hero-ring r2"></view>

      <view class="hero-top" :style="heroTopStyle">
        <text class="hero-eyebrow">个人中心</text>
      </view>

      <view class="hero-id">
        <view class="avatar-wrap">
          <!-- 环绕光带：一道单色光束沿头像圆环缓慢巡游。
               遮罩原理：avatar-inner（白圆）盖住中心，只有 5rpx 环露出光束，
               所以看起来是「光绕着头像转」，而不是一整个圆盘在闪。 -->
          <view class="avatar-beam"></view>
          <view class="avatar-inner">
            <text v-if="!effectiveAvatar" class="avatar-letter">{{ userStore.isLoggedIn ? avatarLetter : '?' }}</text>
            <image v-else class="avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
          </view>
        </view>

        <view class="hero-id-text">
          <text class="hero-name">{{ userStore.isLoggedIn ? (userStore.userInfo?.nickname || '微信用户') : '点击头像登录' }}</text>
          <text class="hero-sub" v-if="userStore.isLoggedIn">{{ heroSubline }}</text>
        </view>

        <!-- 编辑入口：放在身份区右端（v29 位置调整）。
             上一版在「个人中心」行右侧，而那一行必须给微信胶囊让出 paddingRight，
             按钮被从卡片右边缘推进行中间 —— 既不在边上、也不挨着任何内容，悬空发怪。
             移到身份区后：① 与头像/昵称同排，「编辑这份身份」的归属一目了然；
             ② 该行在胶囊下方，不受胶囊避让挤压，可贴着卡片右内边距对齐（与卡片几何一致）；
             ③ 垂直居中于两行文字，视觉重心稳。 -->
        <view
          class="hero-edit"
          hover-class="hero-edit-press"
          @click.stop="onEditTap"
          v-if="userStore.isLoggedIn"
        >
          <image class="hero-edit-icon" :src="ICONS['edit-pen-white']" mode="aspectFit" />
        </view>
      </view>
    </view>

    <!-- ===== 个性签名：藏书票（v28 全方位重构）=====
         bio 只在这一处展示（Hero 副标题已改为身份信息，不再重复 bio）。
         上一版堆了「左竖线 + 150rpx 巨大引号 + 凹陷槽 + 颗粒」四样互不相干的处理，
         哪样都没真正撑起来，反而显乱；正文 38rpx 也太喧哗。
         现在改成单一完整的隐喻——藏书票（ex-libris）：
         墨线框住、硬质偏移投影、贴在页面上的纸卡。它是全页唯一用「实线墨边 +
         硬投影」的卡：别的卡都是发丝描边轻浮着，唯独它像被实实在在印上去、
         按下来，因为它托着全页最私人的那句话。
         排版走 Ivory Ledger 那一路：mono 眉标 + 短句读线 + 极大留白，
         正文从 38rpx 收到 30rpx——私人话语不靠大声说话。 -->
    <view
      class="signature-block anim-in d2"
      :class="{ 'is-empty': !hasSignature }"
      v-if="userStore.isLoggedIn"
    >
      <view class="sig-paper"></view>
      <view class="sig-head">
        <view class="sig-labels">
          <text class="sig-label">个性签名</text>
          <text class="sig-label-en">MOTTO</text>
        </view>
        <!-- 只有这个按钮可点：整张卡不再带点击事件，滑动/误触不会跳走 -->
        <view class="sig-edit" hover-class="hover-press" @click.stop="onEditSignature">
          <image class="sig-edit-icon" :src="ICONS['edit-pen']" mode="aspectFit" />
          <text class="sig-edit-text">{{ hasSignature ? '编辑' : '去写一句' }}</text>
        </view>
      </view>
      <!-- 短句读线：编辑系统里 36px 短规则是「标点符号」，比整条横线克制得多 -->
      <view class="sig-rule"></view>
      <view class="sig-body">
        <text class="sig-text">{{ hasSignature ? signatureText : '写下你的目标与心声，让每次练习都有方向' }}</text>
        <view class="sig-foot" v-if="hasSignature">
          <text class="sig-foot-dash">—</text>
          <text class="sig-foot-name">{{ userStore.userInfo?.nickname || '我' }}</text>
        </view>
      </view>
    </view>

    <!-- ===== 数据卡：段位 + 平均分 + 练习轨迹 =====
         从 Hero 里挪出来，落到页面中段——头部不撑大，中段有分量，整页才均衡。
         用浅色卡而非黑卡：深色锚点上面 Hero 已经当了，这里换成白底 + 发丝描边，
         与勋章卡 / 列表卡同语言；黑色段位徽章是全卡唯一的深色点睛。 -->
    <view class="data-card anim-in d3" v-if="userStore.isLoggedIn">
      <view class="data-head">
        <text class="data-eyebrow">当前段位</text>
        <text class="data-line">{{ gradeLine }}</text>
      </view>
      <view class="data-main">
        <view class="grade-badge">
          <text class="grade-badge-text">{{ gradeText }}</text>
        </view>
        <view class="grade-meta">
          <text class="grade-meta-num">{{ avgScoreAnim }}<text class="grade-meta-unit">分</text></text>
          <!-- 进度条 = 当前分位，stats 回来后滚到位，给一个「数据加载完成」的反馈 -->
          <view class="grade-bar">
            <view class="grade-bar-fill" :style="{ width: barPct + '%' }"></view>
          </view>
        </view>
      </view>

      <view class="data-stats">
        <view class="stat-item">
          <text class="stat-num">{{ statsLoadFailed ? '—' : interviewCountAnim }}</text>
          <text class="stat-label">场面试</text>
        </view>
        <view class="stat-divider"></view>
        <view class="stat-item">
          <text class="stat-num">{{ statsLoadFailed ? '—' : practiceNumAnim }}</text>
          <text class="stat-label">{{ statsLoadFailed ? '未加载' : practiceDuration.label }}</text>
        </view>
        <view class="stat-divider"></view>
        <view class="stat-item">
          <text class="stat-num">{{ statsLoadFailed ? '—' : streakCountAnim }}</text>
          <text class="stat-label">连续天数</text>
        </view>
      </view>
    </view>

    <!-- ===== 成就勋章：横滑展柜 =====
         不再用 3×2 网格——网格把每枚勋章压得很小，且一屏看完没有探索欲。
         横滑展柜让勋章放大到能看清材质，右侧永远露出半枚，是「还能滑」的最强暗示。
         已解锁：黑材质底座 + 白色图标 + 扫光，与解锁仪式里的徽章同款，强调「已赚到」。
         v32：未解锁由「浅灰底座 + 弱化图标」改为「虚线空位 + 可见进度轨」——
         靠描边虚实与填充有无区分，完全不引入第二种颜色（见卡片内注释）。 -->
    <view class="section anim-in d4" v-if="userStore.isLoggedIn">
      <view class="section-head">
        <view class="section-title-wrap">
          <view class="section-title-mark"></view>
          <text class="section-title">成就勋章</text>
        </view>
        <text class="section-more">{{ unlockedCount }} / {{ allMedals.length }} 解锁</text>
      </view>
      <text class="medal-hint" v-if="nextMedalHint">{{ nextMedalHint }}</text>

      <scroll-view scroll-x class="medal-scroll" :show-scrollbar="false">
        <view class="medal-track">
          <view
            class="medal-card"
            v-for="m in displayedMedals"
            :key="m.id"
            hover-class="hover-press"
            :class="{ 'medal-locked': !m.unlocked }"
            @click="onMedalTap(m)"
          >
            <!-- v32：锁定态由「浅灰底盘 + 灰图标」升级为「虚线轨道环 + 可见进度条」。
                 改之前的两个问题：
                   ① 未解锁底盘 $track(#F0F0F0) 与卡片底 #FAFAFA 只差 6 个色阶，
                      真机上几乎融成一整块，看不出"这里本该有个徽章"；
                   ② 已知进度只有一行 20rpx 的百分比小字，读完仍不知道离达成还有多远。
                 现在：盘底换成 1rpx 虚线描边 —— 单色体系里唯一可靠的「未完成」语言，
                 与已解锁的实心黑形成明确的「空 / 实」对照；进度另外用一条 4rpx 墨轨
                 摆在卡底（纯 view，无 conic-gradient —— 小程序对它的支持不稳）。
                 已解锁维持原样（黑材质半球 + 扫光），两侧对比反而更强。 -->
            <view class="medal-disc" :class="{ 'medal-disc-on': m.unlocked }">
              <view class="medal-shine" v-if="m.unlocked"></view>
              <image class="medal-img" :src="ICONS[m.unlocked ? `${m.icon}-white` : m.icon]" mode="aspectFit" />
            </view>
            <text class="medal-name">{{ m.name }}</text>
            <!-- 锁定态不再只写「未解锁」：有进度的显示百分比，是看得见的目标 -->
            <text class="medal-desc" v-if="m.unlocked">{{ m.desc }}</text>
            <template v-else>
              <text class="medal-desc medal-desc-progress" v-if="m.progress > 0">{{ m.progressPct }}%</text>
              <text class="medal-desc" v-else>未解锁</text>
              <!-- 进度轨：宽度已由 JS 预算成字符串（displayedMedals 里算好），
                   模板不做任何运算 —— WXML 表达式能力有限，与全项目做法一致。 -->
              <view class="medal-progress" v-if="m.progress > 0">
                <view class="medal-progress-fill" :style="{ width: m.progressPct + '%' }"></view>
              </view>
            </template>
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- ===== 主按钮 ===== -->
    <view class="main-action anim-in d5">
      <view class="main-btn" hover-class="hover-press-strong" @click="onMainAction">
        <text class="main-btn-text">{{ userStore.isLoggedIn ? '开始今日练习' : '登录' }}</text>
      </view>
      <!-- ⚠️ 2026-10-12 审核合规补：登录按钮下方必须有协议同意提示。
           微信审核对「收集用户信息」的核心要求是**用户知情且主动同意**。
           此前协议只藏在设置页里，登录入口完全没有提示 —— 这是最常见的驳回点之一
           （"未向用户明示收集使用规则即获取用户信息"）。

           ⚠️⚠️ 条件必须是「未登录 OR 显示中」，不能只写 !isLoggedIn：
             本页 onLaunch 会**静默自动登录**（App.vue），绝大多数情况下进来时
             isLoggedIn 已经是 true —— 若用 v-if="!isLoggedIn"，这段提示
             **在正常流程下永远不会渲染**，等于白加（第一版就是这么错的）。
             协议提示是"长期可见的告知"，只要还没开始展示就应当给用户看到；
             已登录用户点进本页同样有权知道规则，所以常显。
           （协议名做成可点链接，能真正打开阅读，非装饰文字。） -->
      <view class="login-agree">
        <text class="login-agree-text">{{ userStore.isLoggedIn ? '使用本产品即代表你已阅读并同意' : '登录即代表你已阅读并同意' }}</text>
        <text class="login-agree-link" @click.stop="goAgreementPage">《用户协议》</text>
        <text class="login-agree-text">与</text>
        <text class="login-agree-link" @click.stop="goPrivacyPage">《隐私政策》</text>
      </view>
    </view>

    <!-- ===== 列表：原来散落的「快捷入口」图标块与设置列表合并成一张卡 =====
         分开放时底部又碎又空：两个图标块 + 三行列表 = 五个零散入口。
         合并后是一张有分量的分组卡，视觉上撑起下半屏，信息层级也更清晰。 -->
    <view class="list anim-in d6">
      <view class="list-row" hover-class="hover-press" @click="goPositions">
        <view class="list-icon">
          <image class="list-icon-img" :src="ICONS['briefcase']" mode="aspectFit" />
        </view>
        <text class="list-text">岗位库</text>
        <image class="list-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
      </view>
      <view class="list-row" hover-class="hover-press" @click="goCustomQuestions">
        <view class="list-icon">
          <image class="list-icon-img" :src="ICONS['square-pen']" mode="aspectFit" />
        </view>
        <text class="list-text">自定义题目</text>
        <image class="list-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
      </view>
      <view class="list-row" hover-class="hover-press" @click="goSettings">
        <view class="list-icon">
          <image class="list-icon-img" :src="ICONS['setting']" mode="aspectFit" />
        </view>
        <text class="list-text">设置</text>
        <image class="list-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
      </view>
      <view class="list-row" hover-class="hover-press" @click="goHelp">
        <view class="list-icon">
          <image class="list-icon-img" :src="ICONS['help-circle']" mode="aspectFit" />
        </view>
        <text class="list-text">帮助与反馈</text>
        <image class="list-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
      </view>
      <view class="list-row" hover-class="hover-press" @click="goAbout">
        <view class="list-icon">
          <image class="list-icon-img" :src="ICONS['info-circle']" mode="aspectFit" />
        </view>
        <text class="list-text">关于我的面试小屋</text>
        <image class="list-arrow" :src="ICONS['chevron-right-ash']" mode="aspectFit" />
      </view>
    </view>

    <!-- 退出登录：卡片式 -->
    <view class="logout-card anim-in d7" hover-class="hover-press" @click="onLogout" v-if="userStore.isLoggedIn">
      <image class="logout-icon" :src="ICONS['log-out']" mode="aspectFit" />
      <text class="logout-text">退出登录</text>
    </view>

    <!-- 品牌收尾：让页面底部有一个安静的落点，而不是突然断在退出按钮上 -->
    <view class="footer anim-in d8">
      <text class="footer-text">我的面试小屋</text>
    </view>

    <view class="spacer-bottom"></view>

    <!-- 成就解锁仪式：改由全局宿主驱动（检测挂在 userStore.fetchStats 里，
         任何页面拉到 stats 都会抛仪式）。这里只传「本页是否前台」——
         子组件里写 onShow 收不到分发，必须由页面显式传。 -->
    <medal-ceremony-host ref="ceremonyRef" :visible="pageVisible" />

    <!-- 勋章详情抽屉：点击展柜卡片升起，z-index 低于仪式（150 < 200），
         解锁动画进行中点不了卡片，详情不会盖住仪式。 -->
    <medal-detail :visible="medalDetailVisible" :medal="medalDetailData" @close="onMedalDetailClose" />

    <!-- 退出登录确认：light 变体，黑色确认键（退出不删数据，非破坏性） -->
    <confirm-sheet
      v-model:visible="logoutSheetVisible"
      variant="light"
      title="退出登录？"
      desc="本机会话将结束，云端的面试记录与评分报告不会删除。"
      confirm-text="退出"
      cancel-text="取消"
      @confirm="onLogoutConfirm"
    />

    <!-- 登录弹窗（全站统一，含协议勾选）。
         本页原有的「登录即代表你已阅读并同意」是长期告知；
         弹窗里的勾选则是建档前的主动确认 —— 两者不冲突，也符合审核要求。 -->
    <login-modal
      v-model:visible="loginVisible"
      :loading="loginLoading"
      :wx-fingerprint="wxFingerprint"
      @confirm="onLoginConfirm"
    />
  </view>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { onShow, onHide, onBackPress } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import { useCountUp } from '@/composables/useCountUp'
import ConfirmSheet from '@/components/confirm-sheet/confirm-sheet.vue'
import { ICONS } from '@/utils/svg-icons'
import { MEDAL_DEFS, buildMedals } from '@/utils/medals'
import LoginModal from '@/components/login-modal/login-modal.vue'
import MedalCeremonyHost from '@/components/medal-ceremony-host/medal-ceremony-host.vue'
import MedalDetail from '@/components/medal-detail/medal-detail.vue'

const userStore = useUserStore()
const avatarError = ref(false)
/* 统计数据是否没拉到（v24）：失败时数据卡显示「—」而不是 0 —— 详见 onShow 注释。
 * 弱网下把「没加载出来」说成「0 场面试」会让用户以为历史数据被清空。 */
const statsLoadFailed = ref(false)
/* 本页是否前台：tabBar 页切走后仍挂在内存里，仪式宿主靠它避免后台偷偷播完。 */
const pageVisible = ref(false)
const ceremonyRef = ref(null)

/* ===== 个性签名 =====
 * 就是用户资料里的 bio（后端 User.bio，maxlength 200），与「编辑资料」页的
 * 「个人简介」是同一个字段。
 * 上一版这里是个独立的本地 ref + showModal：只改内存、退出小程序即丢，
 * 而且与编辑页写的 bio 互不相干 —— 用户在编辑页写的东西，回「我的」页根本看不到。
 */
const signatureText = computed(() => userStore.userInfo?.bio || '')
const hasSignature = computed(() => !!signatureText.value.trim())

/* Hero 副标题：只放身份事实（教育阶段 · 目标岗位）。
   * bio 故意不在这里出现 —— 它由下方签名区独占展示。原来 Hero 和签名区
   * 各显示一遍 bio，签名区就显得多余，而且单行截断把长句子切得没头没尾。 */
const heroSubline = computed(() => {
  const u = userStore.userInfo || {}
  const stage = u.education_stage || ''
  const n = Array.isArray(u.target_positions) ? u.target_positions.length : 0
  const parts = [stage, n ? `已选 ${n} 个目标岗位` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : '完善资料，解锁专属练习计划'
})

/* ===== 成就勋章（v28 扩充：6 → 11 枚）=====
 * 解锁条件 / 达成日期 / 进度全部来自后端 /user/stats 的 medal_meta。
 * 上一版是写死的 unlocked: true/false，所以每个人看到的勋章状态一模一样，完全是装饰。
 *
 * 扩充思路（见设计分析）：
 * 1) 补早期阶梯（1/3/10 场）：原来第一枚之后直奔 7 天连击 / 均分 85，
 *    新人在空档期没有够得着的下一枚，留存就在这段流失；
 * 2) 砍掉「高分突破 90+」：它与「表达大师 85+」是包含关系（90 必然 ≥85），
 *    两枚并排像注水。换成「五维均衡」——奖励全面发展而非靠单维拉分；
 * 3) 用上后端已有但勋章从未使用的 dimension_scores 与 total_practice_minutes。
 *
 * 定义已抽到 utils/medals.js（单点）：解锁仪式要在多页播，各页面各写一份必然阈值漂移
 * （原注释就警告过「改勋章时前后端两处必须同步」）。这里只做一次合并渲染。
 * ⚠️ 阈值必须与 server/src/controllers/userController.js 的 MEDAL_DEFS 同步。
 */
const allMedals = computed(() => buildMedals(userStore.stats))

const statusBar = ref(44)
/* 胶囊避让（真机 bug 修复，2026-10-08）：
   status-bar 只让出了状态栏高度，**没有让出微信胶囊的区域** ——
   而 hero 卡片紧贴状态栏下方，其右上角的「编辑资料」圆钮正好落在胶囊覆盖范围内，
   真机上被官方胶囊盖住、点不到（用户实锤：「和那两个官方自带的东西重合」）。
   项目其他自定义导航页（首页/统计/历史/面试页）都已用 getMenuButtonBoundingClientRect
   算出 capsuleGap 并 paddingRight 避让，只有本页漏了 —— 这里补上同一套逻辑。
   垂直方向：胶囊底边可能低于状态栏底边，hero 顶行需要再让出这段差值，
   否则标题与按钮仍会被胶囊纵向覆盖。 */
const capsuleGap = ref(96)
const capsuleExtraTop = ref(0)
try {
  const win = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
  statusBar.value = win.statusBarHeight || 44
  const rect = typeof uni.getMenuButtonBoundingClientRect === 'function'
    ? uni.getMenuButtonBoundingClientRect()
    : null
  if (rect && rect.width > 0 && win.windowWidth) {
    // 胶囊左侧留白 + 14px 呼吸（与首页/面试页同一公式，保证全站观感一致）
    capsuleGap.value = win.windowWidth - rect.left + 14
    /* 垂直：胶囊底边相对状态栏底边多出的部分。
       卡片自身还有 padding-top（30rpx ≈ 15px），所以只需补足超出卡片上内边距的那部分，
       避免把卡片撑得过高。 */
    const cardPadTopPx = 15
    const extra = (rect.bottom || 0) - statusBar.value - cardPadTopPx
    if (extra > 0) capsuleExtraTop.value = Math.ceil(extra)
  }
} catch (e) { /* 取不到时用安全默认值 */ }

// hero 顶部标题行：右侧避开胶囊水平区，顶部补足胶囊纵向超出量
const heroTopStyle = computed(() => ({
  paddingRight: capsuleGap.value + 'px',
  paddingTop: capsuleExtraTop.value + 'px'
}))

const effectiveAvatar = computed(() => {
  if (avatarError.value) return ''
  return userStore.userInfo?.avatar_url || ''
})
const avatarLetter = computed(() => {
  const n = userStore.userInfo?.nickname || ''
  return n ? n.trim().charAt(0).toUpperCase() : '面'
})
/* 练习时长：不足 1 小时显示分钟。
 * 上一版是 Math.round(minutes / 60)，练了 20 分钟会显示"0 小时"，像功能坏了。 */
const practiceDuration = computed(() => {
  const m = Math.round(userStore.stats?.total_practice_minutes || 0)
  if (m < 60) return { num: String(m), label: '分钟' }
  const h = m / 60
  return { num: h < 10 ? (Math.round(h * 10) / 10).toString() : String(Math.round(h)), label: '小时' }
})

/* 平均分的数值形态：仅供进度条与「距下一档」计算使用。
 *
 * 2026-10-08 口径调整：**未作答的场次按 0 分计入平均**（用户决策），
 * 于是「真的考了 0 分」与「一场都没考」的 average_score 都是 0。
 * 判据改用 `scored_interview_count`（参与统计的场次）区分两者：
 *   · 没参与过 → 显示「—」（不能说用户没做过的事）
 *   · 参与过但 0 分 → 如实显示 0 分，文案给下一步动作而不是责备
 * （旧判据 `s > 0` 会把「做了 11 场但都没答」的用户说成「开始你的第一次」，与统计页矛盾。） */
const avgNum = computed(() => {
  const s = userStore.stats?.average_score
  if (typeof s !== 'number') return null
  const counted = Number(userStore.stats?.scored_interview_count) || 0
  return counted > 0 ? s : null
})
const avgScore = computed(() => (avgNum.value === null ? '—' : avgNum.value))
const gradeText = computed(() => {
  if (avgNum.value === null) return '—'
  const s = avgNum.value
  if (s >= 90) return 'S'
  if (s >= 80) return 'A'
  if (s >= 70) return 'B'
  if (s >= 60) return 'C'
  return 'D'
})
const gradeDesc = computed(() => {
  if (avgNum.value === null) return '开始你的第一次'
  const s = avgNum.value
  if (s >= 90) return '面霸级别，再接再厉'
  if (s >= 80) return '表现出色'
  if (s >= 70) return '稳步提升中'
  if (s <= 0) return '完整作答一题即可获得评分'
  return '继续努力'
})
/* 段位副行：有分时给「距 X 级还差 Y 分」的目标感（口径与统计页一致）；
 * 无分 / 已封顶时退回定性文案。一个死数字就此变成有方向的目标。 */
const gradeLine = computed(() => {
  const s = avgNum.value
  if (s === null) return gradeDesc.value
  if (s >= 90) return gradeDesc.value
  const at = s >= 80 ? 90 : s >= 70 ? 80 : s >= 60 ? 70 : 60
  const need = Math.round((at - s) * 10) / 10
  const letter = at >= 90 ? 'S' : at >= 80 ? 'A' : at >= 70 ? 'B' : 'C'
  return `距 ${letter} 级还差 ${need} 分`
})
/* 进度条从 0 滚到当前分位，给一个「数据加载完成」的反馈。
 * 初始 0，等 stats 回来后再设真值，过渡才有起点。 */
const barPct = ref(0)
let barTimer = null
watch(avgNum, (v) => {
  // 清旧定时器：快速来回切 tab 时 stats 会连续变化，不清会留下多个待执行的写入
  if (barTimer) { clearTimeout(barTimer); barTimer = null }
  barTimer = setTimeout(() => {
    barPct.value = v === null ? 0 : Math.min(100, Math.max(2, Math.round(v)))
    barTimer = null
  }, 240)
}, { immediate: true })

/* ===== 数字滚动（v32）=====
 * 改之前本页是三种数字形态并存：
 *   · 平均分 46rpx 直接是静态值 —— 一进来就"拍"在那里；
 *   · 三格统计（场次/时长/连续天数）同样是静态值；
 *   · 而进度条却从 0 滚到位 —— 同一张卡里，条在动、数字不动，像是没配合上。
 * 现在统一走 useCountUp，与统计页同一套刻度：时长 900ms / 30fps / 逐项错开 90ms。
 *
 * 为什么 fps=32：useCountUp 的注释里记着实测 —— 小程序每次 ref 写入都是一次 setData，
 * 本页一次挂 4 个数字，60fps 会到 300+ 次/秒，低端安卓上卡片会肉眼可见地抽搐。
 *
 * 降级口径不变：statsLoadFailed 时模板直接显示「—」，不经过这两个 ref，
 * 不会出现「— 在跳」的怪象；平均分为 null（无有效评分）时 target 传 '—'，
 * useCountUp 对非数字原样透传。
 */
const avgScoreAnim = useCountUp(
  computed(() => (avgNum.value === null ? '—' : avgNum.value)),
  { duration: 900, decimals: 1, fps: 32, delay: 0 }
)
const interviewCountAnim = useCountUp(
  computed(() => userStore.stats?.total_interviews || 0),
  { duration: 900, fps: 32, delay: 90 }
)
const streakCountAnim = useCountUp(
  computed(() => userStore.stats?.streak_days || 0),
  { duration: 900, fps: 32, delay: 180 }
)
/* 练习时长：单位会在分钟/小时之间切，小数位跟着单位走（decimals 传函数）。
 * 接在最后错开，本页 4 个数字共铺开 270ms。 */
const practiceNumAnim = useCountUp(
  computed(() => Number(practiceDuration.value.num) || 0),
  {
    duration: 900,
    decimals: () => (practiceDuration.value.label === '小时' && String(practiceDuration.value.num).includes('.') ? 1 : 0),
    fps: 32,
    delay: 270
  }
)

const unlockedCount = computed(() => allMedals.value.filter(m => m.unlocked).length)
// v28 勋章扩到 11 枚，横滑展柜不截断——右侧永远露出半枚是「还能滑」的暗示。
/* v32：额外预算 progressPct（0-100 整数）。
 * 为什么不在模板里写 Math.round(m.progress * 100)：
 *   ① WXML 表达式能力有限，且全项目模板的既定做法是「只取值、不运算」
 *      （序号/宽度/日期一律在 JS 里算好，见 report 的 dimensionBars）；
 *   ② 同一个值要在两处出现（百分比文字 + 进度轨宽度），
 *      算一次分发两处，才不会出现「写 62% 却画 63% 宽」的漂移。 */
const displayedMedals = computed(() =>
  allMedals.value.map((m) => ({
    ...m,
    progressPct: Math.round((Number(m.progress) || 0) * 100)
  }))
)
/* 下一枚目标：取第一枚未解锁的，给用户一个「再努力一下就到手」的抓手；
 * 全部解锁时换成祝贺文案，勋章墙不留死气。 */
const nextMedalHint = computed(() => {
  const next = allMedals.value.find(m => !m.unlocked)
  if (!next) return '已解锁全部勋章，你已是面霸'
  return `下一枚 · ${next.name} — ${next.desc}`
})

/* ===== 解锁仪式（2026-10-08 全局化后本页只剩展示职责）=====
 * 检测与队列已抽到 store/modules/medal.js + components/medal-ceremony-host：
 *   检测挂在 userStore.fetchStats 内部 —— 任何页面（首页/统计/我的/报告…）
 *   拉到最新 stats 都会自动检测并抛出仪式，不再依赖「用户主动打开我的页」。
 *   旧实现把检测写在本页 onShow，导致用户做完面试在报告页看不到任何反馈。
 * 本页此前自带的 SEEN_KEY / loadSeenIds / saveSeenIds / detectNewUnlocks /
 * checkAndPlayCeremony / onCeremonyFinish / ceremonyQueue 全部删除（单一实现）。
 * 保留 onBackPress：仪式进行中按系统返回键应推进队列而不是退页 ——
 * 这是【页面级】生命周期，写在子组件里不生效。 */

/* 勋章详情：点击展柜卡片升起底部抽屉。
   展示中的卡片可能是解锁也可能锁定，两副面孔由组件内部按状态切换。 */
const medalDetailVisible = ref(false)
const medalDetailData = ref({})

const onMedalTap = (m) => {
  medalDetailData.value = m
  medalDetailVisible.value = true
}
const onMedalDetailClose = () => { medalDetailVisible.value = false }
onBackPress(() => {
  if (ceremonyRef.value && ceremonyRef.value.isActive()) {
    ceremonyRef.value.onTap()
    return true
  }
  return false
})

const onAvatarError = () => { avatarError.value = true }

/* 登录：走全站统一的 <login-modal>（含协议勾选）。
   本页有两个入口（点 hero、点主按钮），共用同一个弹窗。 */
const loginVisible = ref(false)
const loginLoading = ref(false)
/* 上次微信签发的 openid 指纹，用于弹窗展示"真实微信登录"凭证 */
const wxFingerprint = ref('')
try { wxFingerprint.value = uni.getStorageSync('wx_identity_fp') || '' } catch (e) {}

const onLoginConfirm = async () => {
  if (loginLoading.value) return
  loginLoading.value = true
  try {
    const res = await userStore.wxLogin(true)
    if (!res || !userStore.isLoggedIn) {
      uni.showToast({ title: '登录未完成，请重试', icon: 'none' })
      return
    }
    loginVisible.value = false
    await userStore.fetchStats().catch(() => {})
  } catch (e) {
    const msg = e?.message || e?.errMsg || ''
    uni.showToast({ title: msg && msg.length < 24 ? msg : '登录失败，请检查网络后重试', icon: 'none' })
  } finally {
    loginLoading.value = false
  }
}

const onHeroTap = () => {
  if (userStore.isLoggedIn) return uni.navigateTo({ url: '/pages/profile-edit/index' })
  loginVisible.value = true
}

// 主按钮：文案随登录态切换（「登录」/「开始今日练习」），点击行为也必须跟着切换。
// 旧实现无论登录与否都跳快速练习页，退出后点「登录」直接跳走，登录流程根本没触发。
const onMainAction = () => {
  if (userStore.isLoggedIn) return uni.navigateTo({ url: '/pages/quick-practice/index' })
  loginVisible.value = true
}
const onEditTap = () => uni.navigateTo({ url: '/pages/profile-edit/index' })
// 签名卡是入口而非编辑器：点击直接跳「编辑资料」页。
// 上一版整块可点弹 showModal 编辑——块面积大，滑动/误触经常把签名带走，
// 而且弹窗里改完还要再同步一次，不如直接去编辑资料页改个痛快。
const onEditSignature = () => uni.navigateTo({ url: '/pages/profile-edit/index' })

const goCustomQuestions = () => uni.navigateTo({ url: '/pages/custom-questions/index' })
const goQuickPractice = () => uni.navigateTo({ url: '/pages/quick-practice/index' })
const goPositions = () => uni.navigateTo({ url: '/pages/positions/index' })
const goSettings = () => uni.navigateTo({ url: '/pages/settings/index' })
const goHelp = () => uni.navigateTo({ url: '/pages/help/index' })
const goAbout = () => uni.navigateTo({ url: '/pages/about/index' })
/* 登录按钮下方的协议链接（审核合规，见模板 .login-agree 注释）。
   用 navigateTo 而非 switchTab —— 二者都是普通页面，可正常返回。 */
const goAgreementPage = () => uni.navigateTo({ url: '/pages/agreement/index' })
const goPrivacyPage = () => uni.navigateTo({ url: '/pages/privacy/index' })

// 退出登录 → 自研确认弹层（light 变体 + 黑色确认键）。
// v25：原生 showModal → confirm-sheet。
// 为什么是 light + 黑色键而非 danger 红色键：退出登录**不删数据**，只是结束本机会话
// （云端记录仍在，下次进入重新登录即可看到）。红色确认键会让「可逆的登录态切换」
// 读起来像「不可逆的删数据」，反而制造错误紧张感。黑色 = 中性但仍属确认动作。
const logoutSheetVisible = ref(false)

/* 弹层期间的页面级滚动锁（见模板顶部 page-meta 处的说明）。
   覆盖本页两个弹层：勋章详情抽屉 + 退出登录确认。
   定义在两个 ref 之后，避免前向引用影响阅读。 */
const sheetLockStyle = computed(() =>
  (medalDetailVisible.value || logoutSheetVisible.value) ? 'overflow:hidden;' : ''
)

const onLogout = () => { logoutSheetVisible.value = true }

const onLogoutConfirm = () => {
  try {
    userStore.logout()
    uni.removeStorageSync('wxUserInfo')
    logoutSheetVisible.value = false
    uni.reLaunch({ url: '/pages/index/index' })
  } catch (e) {
    uni.showToast({ title: '操作失败', icon: 'none' })
  }
}

onMounted(() => {})
/* 只需拉最新 stats：成就检测已挂在 userStore.fetchStats 内部（全局化），
   仪式由本页的 <medal-ceremony-host :visible="pageVisible"> 播。
   pageVisible 让后台页不抢播（详见宿主组件注释）。
   v24：fetchStats 失败返回 null（契约），原来 `.catch(() => {})` 把它咽掉，
   于是弱网冷启动时页面会如实渲染成「0 场面试 / 0 分钟 / 0 连续天数」——
   本页没有任何 loadError 态，用户看到的是「我练了十几场，全没了？」，
   这是最伤信任的一类误报。现在记下失败标记，让数据卡显示「未加载」而不是 0。 */
onShow(() => {
  pageVisible.value = true
  if (!userStore.isLoggedIn) return
  userStore.fetchStats()
    .then((res) => { statsLoadFailed.value = !res })
    .catch(() => { statsLoadFailed.value = true })
})
onHide(() => { pageVisible.value = false })
</script>

<style lang="scss" scoped>
/* ===== v26：内嵌会员卡 + 重量下移 =====
   v25 的问题：满底黑头 + 段位数据全塞进去，顶部黑块占近半屏，与白页割裂，头重脚轻。
   v26：Hero 改回内嵌卡片（与首页/统计页的黑材质 Hero 同语言），只放身份、尺寸收紧；
        段位与数据下移到浅色卡，黑徽章作点睛；重量从头部分散到中段，整页均衡。
*/

.page {
  min-height: 100vh;
  background: $bg-page;
  padding: 0 $page-padding;
  box-sizing: border-box;
  position: relative;
  z-index: 1;
}

page::before { display: none !important; }

.status-bar { width: 100%; }

/* 入场延迟扩展（全局动效只定义到 d6，这里补两档用于退出与品牌收尾） */
.anim-in.d7 { animation-delay: 0.21s; }
.anim-in.d8 { animation-delay: 0.24s; }

/* ===== Hero：内嵌深色会员卡 =====
 * 四角圆角的浮卡，不是满底通栏——与首页/统计页 Hero 同源，四周留白把它「托」起来，
 * 不会像满底黑块那样和页身割裂。只放身份信息，高度收到 ~240rpx，头部轻下来。 */
.hero {
  position: relative;
  overflow: hidden;
  margin: 0 0 44rpx;
  /* v29：按压交给 hover-press-strong（App.vue 全局类）。这是一张占近半屏的大卡，
     用行级的 0.72/0.975 会读成「界面顿了一下」，与首页 hero 的手感才对齐。 */
  transition: opacity $motion-base $ease-out, transform $motion-base $ease-out;
  padding: 30rpx 36rpx 32rpx;
  border-radius: $radius-xl;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 16rpx 40rpx rgba(26, 26, 26, 0.26);
}

/* 溢出卡片边缘的同心圆，被 overflow 裁切，是空间感的来源 */
.hero-ring {
  position: absolute;
  border-radius: 50%;
  border: 1rpx solid rgba(255, 255, 255, 0.10);
  pointer-events: none;
}
.hero-ring.r1 { width: 360rpx; height: 360rpx; right: -140rpx; top: -160rpx; }
.hero-ring.r2 { width: 540rpx; height: 540rpx; right: -240rpx; top: -250rpx; border-color: rgba(255, 255, 255, 0.05); }

.hero-top {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24rpx;
}
.hero-eyebrow {
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: rgba(255, 255, 255, 0.50);
  letter-spacing: 4rpx;
}
/* 编辑按钮：深底上的玻璃态圆钮（填充 + 内描边），与白底页的实心灰钮区分开。
   v29 位置调整：从「个人中心」行右侧移到身份区右端。
   尺寸取 72rpx——与首页 header-settings 圆钮同一基准，也是本页可点圆钮的
   触控下限（48rpx 折真机仅 24px，低于 44pt 最小触控标准，手指容易点不中）。
   该行位于胶囊下方，不需要胶囊避让，因此可以真正贴住卡片右内边距。 */
.hero-edit {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.10);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.hero-edit-press {
  background: rgba(255, 255, 255, 0.20);
  transform: scale(0.94);
}
/* 图标约占钮的一半——与首页设置钮(72/36)、面试页模式钮(64/34)、发送键(76/36) 同一比例 */
.hero-edit-icon { width: 34rpx; height: 34rpx; }

.hero-id {
  position: relative;
  display: flex;
  align-items: center;
  gap: 24rpx;
}

/* 头像：外圈是 5rpx 的「光环轨道」，中心被白圆盖住，只剩轨道露出光束 */
.avatar-wrap {
  position: relative;
  width: 116rpx;
  height: 116rpx;
  border-radius: 50%;
  padding: 5rpx;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}
/* 光束：一道纵向亮带，绕中心匀速巡游。比 avatar-wrap 大一圈（-60% 内缩）
   保证任何角度亮带都能横跨轨道。用线性渐变而非 conic-gradient——
   小程序对 conic 支持不稳，线性渐变旋转的方案在双端都可靠。 */
.avatar-beam {
  position: absolute;
  top: -60%; left: -60%; right: -60%; bottom: -60%;
  border-radius: 50%;
  background: linear-gradient(90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.85) 46%,
    rgba(255, 255, 255, 0.95) 54%,
    rgba(255, 255, 255, 0) 100%);
  animation: beamSpin 7s linear infinite;
}
@keyframes beamSpin {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}
.avatar-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.avatar-letter {
  font-size: 52rpx;
  font-weight: $weight-black;
  color: #1A1A1A;
  line-height: 1;
}
.avatar-img { width: 100%; height: 100%; }

.hero-id-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
/* 昵称：展示级字阶——大字号 + 负字距（字号越大收得越紧，这是精致感的来源） */
.hero-name {
  font-size: 42rpx;
  font-weight: $weight-heavy;
  color: #FFFFFF;
  line-height: 1.15;
  letter-spacing: -1rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hero-sub {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.55);
  font-weight: $weight-medium;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===== 个性签名：藏书票（v28）=====
   单一隐喻：墨线框 + 硬质偏移投影 + 纸面颗粒。它是全页唯一用这套语言的卡——
   别的卡是发丝描边轻轻浮着，只有它像被实实在在印上去、按下来，
   因为它托着全页最私人的那句话。
   硬投影（实心偏移、不模糊）取自 Capsule 编辑系统的深度语言：
   在纯黑体系里，它比任何模糊阴影都干净、都「有重量」，且一眼可辨。 */
.signature-block {
  position: relative;
  margin: 0 0 46rpx;
  padding: 26rpx 36rpx 24rpx;
  /* 实线墨边：比别处的发丝描边重一档，是「印版」的边界 */
  border: 2rpx solid rgba(26, 26, 26, 0.85);
  border-radius: $radius-lg;
  background-color: #FFFFFF;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  /* 硬质偏移投影：实心、右下、不模糊——卡片被按在纸面上的重量感。
     v23：透明度 0.10→0.06、偏移 12→8rpx，减轻白底上的"贴纸脏感"，藏书票隐喻保留 */
  box-shadow: 8rpx 8rpx 0 rgba(26, 26, 26, 0.06);
}
/* 噪点层：独立 view 而非 background-image 叠加，是为了 opacity 精确可控，
   且不干扰卡片的背景过渡。pointer-events 保证点击穿透到编辑按钮。
   用 PNG 而非 CSS 伪噪点：CSS 渐变仿的噪点是条纹/圆点，不是真颗粒。 */
.sig-paper {
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  background-image: url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAD6UlEQVR42hWS2yt7AQDHT/nROWfn7Nx2zsEIK0TuhqQ88CAUksLaHqS5jGlibjF30sRyDwlJyyWUB2NitEIoXjC5lh0y8uASRb/OP/D9fD99v0BERARrNpuhmJgYIi8vjy0rK2M1Gg2zvb0N3dzcwGKxWPj9/S2Mj48nOI6DwsLCiLS0NNLLy4s+OzvDgZycHDw9PR06Pj4WVlZWEsPDw+Dj4yPt6emJl5SUEAMDA0I3Nze4qqqKsdvt7PT0tCghIUEok8mQyclJARAeHo6/vb0xS0tLaGNjI9Pa2krn5uYSFxcXYGdnp2BjY0OwsrIiCg0NRdfX1+HX11emvr4eNhgMpEqlgoH+/n44Ly+PmJqaghITE0lfX198cXGR/fz8pLOyskCHw4EXFhaCc3Nz1PT0ND02NgZyHMeIxWK0rKwMAqxWK26xWIirqyvq7e0NMRqNpFQqFdbU1IBbW1s8HUpOTibn5+fZvb09vjZPBq+urrCIiAgaUCgU1P39PTkxMUEXFBTAs7OzsM1m4+m0Tqej1Go1Hh0dTXIch52cnKCurq5se3s7c35+LjKZTCggl8sxgiKI6OhoIQAAhFarFcrlcnRoaIiora0FAQCg/f39yaSkJEYikWBGo5EYHR3FPj8/eWUIGBwcxPR6vTA9PR1vaWlh9Xo9enh4SO7v74sqKyuZnZ0dkKIolGVZQWBgIKPVaom6ujrSZDKJvr+/RUBXVxek0+mQ7OxsamZmBjw6OgIzMjKQ9/d32mKx0E5OTkK+8svLC/P394darVb44uKCRFEU3tzchIHy8nIkNjaWstlsZFZWFllRUYF5eHiQ1dXVyMfHB3Z7e4uq1WomJycHUyqVqFQqBSMjI7Hl5WWkr68PBs7OzuCoqCjEYDCwBEGgBoOB+vn5Qf79+wc3NDQQEAShPj4+LMdxgqKiIiwkJERwcnIi8vPzQ1pbWxFApVKJent7RXxqbm6usKenh58MHRsb452x399fZnd3VxAXF0cGBAQgtbW1FARBgoCAANDFxYUBZDIZkZmZiRQXF+Pd3d0Ci8VCdXR04M7OzmBwcLCora0NTk1NZYOCghCbzSbivUdGRvhzoe3t7SzAcRy5trYmWl1dJby8vBCz2Ux9fX1R7u7upN1uR6+vr6mUlBSotLQUkUgkUEtLC15TUyO4u7sTHhwcsEBzczOo0WgEDoeDfXp64uejh4eHCaVSSTU3NwucnZ3pv78/xmw2o3a7HT89PcWen5/hpqYmQqFQQACfSpIkk5KSgoyPj0Nzc3O4t7c3e3l5iRuNRpo/1MLCAvPw8EDl5+eDMzMzfCiVmZmJdXZ2Uv8B/eCYwg9KKboAAAAASUVORK5CYII=");
  background-repeat: repeat;
  opacity: 0.38;
  pointer-events: none;
  z-index: 0;
}
/* 内容压在颗粒之上 */
.sig-head, .sig-rule, .sig-body { position: relative; z-index: 2; }
/* 内容压在颗粒与凹边之上 */
.sig-head, .sig-body { position: relative; z-index: 2; }
.sig-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
/* 眉标行：中文标签 + mono 英文小标，是编辑出版物的目录式起手 */
.sig-labels {
  display: flex;
  align-items: baseline;
  gap: 14rpx;
}
.sig-label {
  font-size: 22rpx;
  font-weight: $weight-semibold;
  color: $text-3;
  /* 小标签加字距是「刻意的克制」，廉价排版不做这一步 */
  letter-spacing: 2rpx;
}
/* mono 英文小标：加宽字距，是这一卡「被排过版」的证据 */
.sig-label-en {
  font-family: $font-mono;
  font-size: 18rpx;
  font-weight: $weight-bold;
  color: $text-4;
  letter-spacing: 2rpx;
}
/* 编辑入口：唯一可点的区域。圆角小胶囊 + 足够的触摸热区，
   让它「看起来像按钮、点起来也像按钮」，而不是一段碰巧可点的文字 */
.sig-edit {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 16rpx;
  margin: -10rpx -16rpx -10rpx 0; /* 负外边距补回 padding 占位，不破坏 sig-head 布局 */
  border-radius: $radius-pill;
  transition: opacity $motion-fast $ease-out, background-color $motion-fast $ease-out;
}
.sig-edit-icon {
  width: 24rpx;
  height: 24rpx;
  opacity: 0.55;
}
.sig-edit-text {
  font-size: 24rpx;
  color: $text-2;
  font-weight: $weight-semibold;
}
/* 短句读线：48rpx 的短规则是编辑系统的「标点符号」——
   出现在该出现的地方、点到为止，比整条横线克制十倍 */
.sig-rule {
  width: 48rpx;
  height: 2rpx;
  background: rgba(26, 26, 26, 0.75);
  margin-top: 20rpx;
  flex-shrink: 0;
}
/* 正文区：flex 撑高，落款沉底——藏书票的版式重心在上，姓名锚在下。
   min-height 只保「印版」的最低比例，不把卡撑成告示牌——
   它该是口袋里的名片，不是墙上的海报 */
.sig-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  margin-top: 18rpx;
  min-height: 88rpx;
}
/* 正文字体效果（v28.2）：
   项目硬约束禁用衬线体（Android 无 Songti，uni.scss 明确「勿改回」），
   mono 体对中文回退也不可控。在纯 sans 体系里让签名「换个声音」，
   靠的是字距与字重，而不是换字体族：
   - 字重从中粗退到常规（regular）：不再「陈述」，而是「低语」；
   - 字距从 0.2rpx 放到 2rpx：排得松的文字读起来像被认真 compose 过的句子，
     而不是塞进来的 UI 字段。这是 sans 里唯一可靠的「优雅」手段；
   - 字号 30 → 26rpx，行高同步放到 1.9，给它呼吸。 */
.sig-text {
  display: block;
  font-size: 26rpx;
  color: #333333;
  font-weight: $weight-regular;
  line-height: 1.9;
  letter-spacing: 2rpx;
}
/* 落款：签名该有的收尾。破折号 + 姓名，像藏书票底行的 ex-libris */
.sig-foot {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  margin-top: 14rpx;
}
.sig-foot-dash {
  font-size: 22rpx;
  color: $text-4;
  margin-right: 10rpx;
}
.sig-foot-name {
  font-size: 24rpx;
  color: $text-3;
  font-weight: $weight-semibold;
}
/* 空状态：占位退淡、读线也跟着退淡（还没落下笔，墨线不该是实的），
   CTA「去写一句」提到近黑，引导补全 */
.signature-block.is-empty .sig-text {
  color: $text-4;
  font-weight: $weight-regular;
}
.signature-block.is-empty .sig-rule { background: rgba(26, 26, 26, 0.22); }
.signature-block.is-empty .sig-edit-text { color: $ink; }

/* ===== 数据卡（段位 / 平均分 / 练习轨迹） =====
   白底 + 发丝描边，与勋章卡、列表卡同语言；黑色段位徽章是全卡唯一的深色点睛。
   统计行的负 margin 顶到卡边，分隔线通栏，内部 padding 再对齐内容。 */
.data-card {
  position: relative;
  margin: 0 0 44rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 32rpx 36rpx 0;
}
.data-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16rpx;
}
.data-eyebrow {
  font-size: 22rpx;
  color: $text-3;
  font-weight: $weight-semibold;
  letter-spacing: 2rpx;
  flex-shrink: 0;
}
.data-line {
  font-size: 21rpx;
  color: $text-3;
  font-weight: $weight-medium;
  text-align: right;
}
.data-main {
  display: flex;
  align-items: center;
  gap: 26rpx;
  margin-top: 20rpx;
}
/* 段位徽章：黑色方块 + 白色字母，全卡唯一的深色实体，视觉锚点 */
.grade-badge {
  width: 92rpx;
  height: 92rpx;
  border-radius: 28rpx;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.13),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.28),
    0 8rpx 18rpx rgba(26, 26, 26, 0.20);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.grade-badge-text {
  font-size: 54rpx;
  font-weight: $weight-black;
  color: #FFFFFF;
  line-height: 1;
}
.grade-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.grade-meta-num {
  font-size: 46rpx;
  font-weight: $weight-heavy;
  color: $ink;
  line-height: 1;
  letter-spacing: -1rpx;
  font-variant-numeric: tabular-nums;
}
.grade-meta-unit {
  font-size: 22rpx;
  color: $text-3;
  font-weight: $weight-medium;
  margin-left: 6rpx;
}
/* 进度条：当前分位在 0-100 的位置，数据回来后滚到位。
 * v32 去掉 90deg 的灰→黑渐变，改实心墨色：
 *   ① 与统计页 hero-meter-fill 对齐（那边早已明确「数据条转实色，
 *      单色体系里渐变只留给黑材质卡，数据可视化不在豁免列」）；
 *   ② 灰起点的渐变会让低分段的条看起来"没填满/发虚"，而它表达的正是真实分位，
 *      视觉上不该自带一层衰减。
 *   时长 0.9s 与 barPct 的 240ms 延迟配合：延迟是等页面入场完再动，不是白等。 */
.grade-bar {
  height: 6rpx;
  border-radius: $radius-pill;
  background: $hint;
  overflow: hidden;
}
.grade-bar-fill {
  height: 100%;
  border-radius: $radius-pill;
  background: $ink;
  /* v32：0.9s → $motion-slow(0.36s)。与统计页刻度尺、报告页五维条同一条时长 ——
     "数据生长"是全站同一类动效，不该每页各有一套速度。 */
  transition: width $motion-slow $ease-smooth;
}
.data-stats {
  display: flex;
  align-items: center;
  margin: 28rpx -36rpx 0;
  padding: 26rpx 36rpx 30rpx;
  border-top: 1rpx solid $border-glass;
}
.stat-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
}
.stat-num {
  font-size: 38rpx;
  font-weight: $weight-heavy;
  color: $ink;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.stat-label {
  font-size: 22rpx;
  color: $text-3;
}
.stat-divider {
  width: 1rpx;
  height: 44rpx;
  background: $hint;
}

/* ===== 区块标题（成就勋章） ===== */
.section {
  margin-bottom: 44rpx;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4rpx;
}
.section-title-wrap {
  display: flex;
  align-items: center;
  gap: 14rpx;
}
/* 标题左侧小竖条：编辑式眉标，是「刊物栏目」的质感来源（与首页同语言） */
.section-title-mark {
  width: 8rpx;
  height: 28rpx;
  border-radius: 4rpx;
  background: #1A1A1A;
  flex-shrink: 0;
}
.section-title {
  font-size: 32rpx;
  font-weight: $weight-heavy;
  color: #1A1A1A;
  letter-spacing: -0.5rpx;
}
.section-more {
  font-size: 22rpx;
  color: #888888;
  font-weight: $weight-medium;
}
.medal-hint {
  display: block;
  margin-top: 16rpx;
  padding: 0 4rpx;
  font-size: 22rpx;
  color: #888888;
  font-weight: $weight-medium;
}

/* ===== 勋章横滑展柜 ===== */
.medal-scroll { width: 100%; }
.medal-track { display: flex; gap: 16rpx; padding: 20rpx 4rpx 8rpx; }
.medal-card {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  flex-shrink: 0;
  width: 208rpx;
  padding: 30rpx 16rpx 24rpx;
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14rpx;
}
/* v23：模板已挂 hover-class="hover-press"，删掉这份 :active 避免双份按压叠加过压 */
.medal-locked { background: #FAFAFA; }
/* 徽章盘：未解锁是「虚线空位」（白底 + 虚线描边），已解锁是黑材质半球（实心）。
 * v32：未解锁底盘由 $track 纯填充改为「白底 + 1rpx 虚线描边」。
 * 理由见模板注释：$track(#F0F0F0) 压在 #FAFAFA 卡面上只差 6 个色阶，
 * 真机看不出边界 —— 那不是"克制"，是"没有"。
 * 这里选白底而不是更浅的灰：锁定卡本身是 #FAFAFA，白盘嵌进去读作「一个空位」，
 * 与已解锁的实心黑形成最干净的「空 / 实」对照，且仍是零彩色。 */
.medal-disc {
  position: relative;
  width: 112rpx;
  height: 112rpx;
  border-radius: 50%;
  background: $bg-card;
  border: 1rpx dashed $ash;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
}
.medal-disc-on {
  background-image: $ink-gradient;
  border: none;      /* 已解锁是实心实体，不该还留着"空位"的虚线圈 */
  box-shadow: $ink-edge, 0 10rpx 22rpx rgba(26, 26, 26, 0.24);
}
.medal-img { width: 52rpx; height: 52rpx; }
.medal-locked .medal-img { opacity: 0.32; }
/* 顶光：一道斜向高光压在黑面上，是「金属质感」的来源（与解锁仪式徽章同款）。
   用径向渐变做边缘柔化，不用 filter:blur（小程序支持不稳）。
   呼吸式明暗变化让已解锁的勋章「活着」，幅度极小不抢戏。 */
.medal-shine {
  position: absolute;
  left: 18rpx; top: 14rpx;
  width: 56rpx; height: 30rpx;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.30) 0%, rgba(255, 255, 255, 0.10) 55%, rgba(255, 255, 255, 0) 100%);
  transform: rotate(-28deg);
  pointer-events: none;
  animation: shinePulse 3.6s $ease-smooth infinite;
}
@keyframes shinePulse {
  0%, 100% { opacity: 0.35; }
  50%      { opacity: 1; }
}
.medal-name {
  font-size: 24rpx;
  color: #1A1A1A;
  font-weight: $weight-bold;
}
.medal-locked .medal-name { color: $text-muted; }
.medal-desc {
  font-size: 20rpx;
  color: #888888;
  font-weight: $weight-medium;
  text-align: center;
  line-height: 1.4;
}
/* v29：锁定态描述原为 $text-4(#C8C8C8)，白底上仅 1.67:1、20rpx≈10px ——
   等于完全不可读，而"未解锁"的原因恰恰是用户最需要读到的那句话。
   提到 $text-3(3.54:1)：仍读得出"次要"，但不再是装饰。
   v32：带进度的百分比进一步提到 22rpx / $text-2 —— 它是"目标还差多少"的
   唯一读数，与旁边那句"未解锁"不是同一个信息等级，不该同一号字同一种灰。 */
.medal-locked .medal-desc { color: $text-3; }
.medal-desc-progress {
  font-size: 22rpx;
  font-weight: $weight-bold;
  color: $text-2;
  font-variant-numeric: tabular-nums;
}
/* 进度轨：卡底一条 4rpx 墨轨，把「快到了」变成看得见的长度。
 * 纯 view 实现（不用 conic-gradient / canvas / SVG）：
 * 小程序端对 conic 支持不稳，而圆环方案的降级态会很难看；
 * 一条横轨道在任何机型上都渲染一致，且与统计页的刻度尺同语言。 */
.medal-progress {
  width: 100%;
  height: 4rpx;
  margin-top: 2rpx;
  border-radius: $radius-pill;
  background: $track;
  overflow: hidden;
}
.medal-progress-fill {
  height: 100%;
  border-radius: $radius-pill;
  background: $ink;
  /* 入场：从 0 长到真实进度（0.36s = $motion-slow，全站动效刻度上限，不自造长时长） */
  transform-origin: left center;
  animation: medalGrow 0.36s $ease-out both;
}
@keyframes medalGrow {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}

/* ===== 主按钮 =====
 * 纯黑实底 + 顶部内亮边（受光面）+ 大落影，比一块扁平黑色多出「切削感」。 */
.main-action {
  margin-bottom: 44rpx;
}
/* ===== 登录同意提示（2026-10-12 审核合规）=====
 * 字号 22rpx（与全站脚注同阶）、$text-3 灰 —— 可见但不喧宾夺主。
 * 链接用 $text-1 深色 + 无下划线（小程序对 text-decoration 支持不稳，
 * 用颜色对比区分可点性，这也与全站"深色即可点"的语义一致）。
 * 行高 1.6 + flex-wrap：窄屏上文本会折行而不是溢出。 */
.login-agree {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  margin-top: 20rpx;
  padding: 0 8rpx;
}
.login-agree-text {
  font-size: 22rpx;
  line-height: 1.6;
  color: $text-3;
}
.login-agree-link {
  font-size: 22rpx;
  line-height: 1.6;
  color: $text-1;
  font-weight: $weight-medium;
  /* 点击热区：文字本身只有 22rpx 高，补上下内边距到可点尺寸 */
  padding: 8rpx 2rpx;
}
.main-btn {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, box-shadow $motion-fast $ease-out;
  height: 112rpx;
  border-radius: $radius-btn;
  background: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow:
    inset 0 1rpx 0 rgba(255, 255, 255, 0.16),
    0 12rpx 28rpx rgba(26, 26, 26, 0.22);
}
  /* v31：删掉 .main-btn:active —— 小程序 WXSS 不支持 :active 伪类，
   此前真机永不匹配（主 CTA 零按压反馈）。已改挂 hover-class="hover-press-strong"。 */
.main-btn-text {
  font-size: 34rpx;
  font-weight: $weight-bold;
  color: #FFFFFF;
  letter-spacing: 0;
}

/* ===== 列表（合并快捷入口后的一张分组卡） ===== */
.list {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 0 28rpx;
}
.list-row {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  display: flex;
  align-items: center;
  padding: 30rpx 0;
  border-bottom: 1rpx solid #EBEBEB;
}
.list-row:last-child { border-bottom: none; }
.list-icon {
  width: 40rpx;
  height: 40rpx;
  margin-right: 20rpx;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.list-icon-img {
  width: 36rpx;
  height: 36rpx;
}
.list-text {
  flex: 1;
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: $weight-medium;
}
.list-arrow {
  width: 13rpx;
  height: 13rpx;
  flex-shrink: 0;
}

/* ===== 退出 ===== */
.logout-card {
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, background-color $motion-fast $ease-out;
  margin-top: 32rpx;
  height: 96rpx;
  border-radius: $radius-xl;
  background: $bg-card;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  border: 1rpx solid $border-glass;
}
/* v31：删掉 .logout-card:active —— 同上，小程序不支持 :active；
   已改挂 hover-class="hover-press"。 */
.logout-icon {
  width: 36rpx;
  height: 36rpx;
}
.logout-text {
  font-size: 28rpx;
  color: #1A1A1A;
  font-weight: $weight-medium;
}

/* 品牌收尾：极淡的落款，让页面在一个安静的地方结束 */
.footer {
  margin-top: 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.footer-text {
  font-size: 20rpx;
  color: #C8C8C8;
  font-weight: $weight-medium;
  letter-spacing: 2rpx;
}

/* 底部留白 + 安全区：全面屏底部不被 tabBar 压住。
 * v32：40rpx → $safe-bottom-gap(112rpx)。
 * 「我的」是 tabBar 页里内容最靠下的一页（品牌落款之后紧接着就是空白），
 * 40rpx 收尾在 iPhone 上会与 Home 条几乎贴住；改用基座刚收敛的统一刻度，
 * 与 settings/help/about 等页的底部留白对齐，不再各页一套数字。 */
.spacer-bottom { height: calc(#{$safe-bottom-gap} + env(safe-area-inset-bottom)); }
</style>
