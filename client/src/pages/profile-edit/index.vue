<template>
  <view class="page">
    <!-- 导航栏 -->
    <view class="nav" :style="navBarStyle">
      <view class="nav-side nav-left" hover-class="hover-press" @click="goBack">
        <image class="nav-back-icon" :src="ICONS['arrow-left']" mode="aspectFit" />
      </view>
      <view class="nav-center">
        <text class="nav-title">编辑资料</text>
      </view>
      <view class="nav-side nav-right"></view>
    </view>

    <view class="content">
      <!-- 头像：点击选图/拍照，压缩后转 base64 提交 -->
      <view class="avatar-section">
        <view class="avatar-wrap" hover-class="hover-press" @click="chooseAvatar">
          <view v-if="!effectiveAvatar" class="avatar-letter">{{ avatarLetter }}</view>
          <image v-else class="avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
          <view class="avatar-badge">
            <image class="avatar-badge-icon" :src="ICONS['camera-white']" mode="aspectFit" />
          </view>
        </view>
        <text class="avatar-tip">点击更换头像</text>
      </view>

      <!-- ===== 基本资料 ===== -->
      <view class="group-head">
        <view class="group-badge"><text class="group-badge-text">01</text></view>
        <text class="group-title">基本资料</text>
        <view class="group-line"></view>
      </view>
      <view class="card">
        <view class="field">
          <view class="field-head">
            <text class="field-label">昵称</text>
            <text class="field-count">{{ nickname.length }}/20</text>
          </view>
          <input
            v-model="nickname"
            class="field-input"
            placeholder="请输入昵称"
            maxlength="20"
            placeholder-class="field-ph"
            confirm-type="done"
            :show-confirm-bar="false"
            :adjust-position="true"
            :cursor-spacing="48"
            @confirm="handleSave"
          />
        </view>

        <view class="field field-last">
          <view class="field-head">
            <text class="field-label">个人简介</text>
            <text class="field-count">{{ bio.length }}/200</text>
          </view>
          <textarea
            v-model="bio"
            class="field-textarea"
            placeholder="技术栈、求职方向，或一句想对自己说的话"
            maxlength="200"
            auto-height
            :show-confirm-bar="false"
            :adjust-position="true"
            :cursor-spacing="32"
            placeholder-class="field-ph"
            @confirm="handleSave"
          />
          <text class="field-hint">这段文字也会作为你的个性签名，展示在「我的」页</text>
        </view>
      </view>

      <!-- ===== 求职意向 ===== -->
      <view class="group-head">
        <view class="group-badge"><text class="group-badge-text">02</text></view>
        <text class="group-title">求职意向</text>
        <view class="group-line"></view>
      </view>
      <view class="card card-filled">
        <view class="field">
          <view class="field-head">
            <view class="field-label-row">
              <image class="field-icon" :src="ICONS['graduation-cap']" mode="aspectFit" />
              <text class="field-label">教育阶段</text>
            </view>
          </view>
          <view class="chip-row">
            <view
              v-for="s in EDUCATION_STAGES"
              :key="s"
              class="chip"
              :class="{ active: educationStage === s }"
              hover-class="hover-press"
              @click="educationStage = s"
            >
              <image v-if="educationStage === s" class="chip-check" :src="ICONS['check-white']" mode="aspectFit" />
              <text class="chip-text">{{ s }}</text>
            </view>
          </view>
        </view>

        <view class="field field-last">
          <view class="field-head">
            <view class="field-label-row">
              <image class="field-icon" :src="ICONS['target']" mode="aspectFit" />
              <text class="field-label">目标岗位</text>
            </view>
            <text class="field-count">最多 {{ MAX_POSITIONS }} 个</text>
          </view>
          <view class="chip-row">
            <view
              v-for="p in selectedPositions"
              :key="p._id"
              class="chip chip-picked"
              :class="{ 'is-missing': p.missing }"
              hover-class="hover-press"
              @click="removePosition(p._id)"
            >
              <text class="chip-text">{{ p.name }}</text>
              <!-- v28：原为「复用一个 plus 旋转 45° 当 ×」的省事做法，已改为真正的 close 图标。
                   旧做法的问题：① 语义错位，代码里写的是 plus，维护时极易误改；
                   ② 加号四臂等长，转 45° 后的叉与真 ✕ 视觉重心不同（真叉的臂更长才够"锐"）。 -->
              <image class="chip-remove" :src="ICONS['close-ash']" mode="aspectFit" />
            </view>
            <view
              v-if="selectedIds.length < MAX_POSITIONS"
              class="chip chip-add"
              hover-class="hover-press"
              @click="openPositionSheet"
            >
              <image class="chip-plus" :src="ICONS['plus']" mode="aspectFit" />
              <text class="chip-text">{{ selectedIds.length ? '添加' : '选择岗位' }}</text>
            </view>
          </view>
          <text v-if="!selectedIds.length" class="field-hint">选好后，创建面试时可以一键带入</text>
        </view>
      </view>

      <text class="footnote">资料仅用于个人展示与面试配置，不会对外公开</text>
      <view class="safe-bottom"></view>
    </view>

    <!-- ===== 底部主行动条 =====
         保存是本页唯一的动作，原来只是导航栏一行弱文字，权重还不如一个 chip。
         提到整宽 sticky 黑键 + 完成度反馈，页面主行动才成立；脏检查驱动按钮态。

         v31 键盘避让：save-bar 是 position:fixed; bottom:0，实高约 139px，
         而 iOS 键盘 291px / Android 220px —— 键盘弹起时整条会被盖住，
         用户既看不到「已完善 x/y」也点不到保存，只能先收键盘。
         用 keyboardHeight 把整条抬到键盘上沿（wx.onKeyboardHeightChange，
         基础库 2.7.0+；不返回 transform，纯 bottom 位移，不触发重绘）。 -->
    <view class="save-bar" :style="saveBarStyle">
      <view class="save-meta">
        <text class="save-meta-text" :class="{ done: completion.done === completion.total }">
          {{ completion.done === completion.total ? '资料已完善' : `已完善 ${completion.done} / ${completion.total} 项` }}
        </text>
        <view class="save-progress">
          <view class="save-progress-fill" :style="{ width: completion.pct + '%' }"></view>
        </view>
      </view>
      <view
        class="save-btn"
        :class="{ disabled: !canSave }"
        :hover-class="canSave && !saving ? 'hover-press' : 'none'"
        @click="handleSave"
      >
        <text class="save-btn-text">{{ saveBtnLabel }}</text>
      </view>
    </view>

    <!-- ===== 岗位选择弹层 ===== -->
    <!-- 遮罩常驻 + class 切换（而非 v-if），这样出入场才有连续过渡；
         @touchmove.stop 阻止滚动穿透。 -->
    <view class="mask" :class="{ show: sheetVisible }" @touchmove.stop.prevent="noop" @click="closePositionSheet"></view>
    <!-- 注意：这里**不能**加 @touchmove.stop.prevent —— catchtouchmove 会连
         内部 scroll-view 的滚动一起拦掉，岗位列表就滚不动了。穿透由 mask 拦。 -->
    <view class="sheet" :class="{ show: sheetVisible }">
      <view class="sheet-head">
        <view class="sheet-head-main">
          <text class="sheet-title">选择目标岗位</text>
          <text class="sheet-sub">已选 {{ draftIds.length }} / {{ MAX_POSITIONS }}</text>
        </view>
        <view class="sheet-close" hover-class="hover-press" @click="closePositionSheet">
          <!-- v28：原为 plus 图标 + CSS rotate(45deg) 伪造成叉。改用真正的 close 图标，
               语义清晰、无需 rotate hack（旋转 hack 会让读代码的人误以为这是"加号"）。 -->
          <image class="sheet-close-icon" :src="ICONS['close-ash']" mode="aspectFit" />
        </view>
      </view>

      <scroll-view class="cat-scroll" scroll-x :show-scrollbar="false">
        <view class="cat-row">
          <view
            v-for="c in categories"
            :key="c"
            class="cat-chip"
            :class="{ active: sheetCategory === c }"
            hover-class="hover-press"
            @click="sheetCategory = c"
          >{{ c }}</view>
        </view>
      </scroll-view>

      <scroll-view class="pos-scroll" scroll-y>
        <view v-if="loadingPositions" class="pos-state">正在加载岗位…</view>

        <view v-else-if="loadError" class="pos-state">
          <text class="pos-state-text">岗位加载失败</text>
          <view class="pos-retry" hover-class="hover-press" @click="loadPositions">
            <image class="pos-retry-icon" :src="ICONS['rotate-ccw']" mode="aspectFit" />
            <text class="pos-retry-text">重试</text>
          </view>
        </view>

        <view v-else-if="!sheetPositions.length" class="pos-state">该分类下暂无岗位</view>

        <view v-else class="pos-list">
          <view
            v-for="p in sheetPositions"
            :key="p._id"
            class="pos-item"
            :class="{ active: draftIds.includes(p._id) }"
            hover-class="hover-press"
            @click="toggleDraft(p._id)"
          >
            <view class="pos-item-main">
              <text class="pos-item-name">{{ p.name }}</text>
              <text v-if="p.description" class="pos-item-desc">{{ p.description }}</text>
            </view>
            <view class="pos-item-check" :class="{ on: draftIds.includes(p._id) }">
              <image
                v-if="draftIds.includes(p._id)"
                class="pos-item-check-icon"
                :src="ICONS['check-white']"
                mode="aspectFit"
              />
            </view>
          </view>
        </view>
        <view class="pos-bottom-pad"></view>
      </scroll-view>

      <view class="sheet-foot">
        <view class="sheet-btn" hover-class="hover-press" @click="confirmPositions">确定</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onBackPress, onUnload } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/modules/user'
import { getPositions } from '@/api/position'
import { ensurePrivacyAuthorize } from '@/utils/privacy'
import { ICONS } from '@/utils/svg-icons'

const userStore = useUserStore()

/* 与后端 User.education_stage 的 enum 严格一致，改这里必须同步改 server/src/models/User.js */
const EDUCATION_STAGES = ['专科', '本科', '研究生', '在职']
const MAX_POSITIONS = 3

const nickname = ref(userStore.userInfo?.nickname || '')
const bio = ref(userStore.userInfo?.bio || '')
const avatarUrl = ref(userStore.userInfo?.avatar_url || '')
const educationStage = ref(userStore.userInfo?.education_stage || '本科')
/* 后端 target_positions 是 ObjectId 数组，序列化后即字符串数组 */
const selectedIds = ref(
  Array.isArray(userStore.userInfo?.target_positions) ? [...userStore.userInfo.target_positions] : []
)

const avatarError = ref(false)
/* 头像没变就不提交 —— avatar_url 是 base64 data URL，几百 KB，
   每存一次都重传是纯浪费（后端还有 750KB 上限）。 */
const avatarChanged = ref(false)
const saving = ref(false)

/* ===== v31 键盘避让 =====
 * 本页底部保存条是 fixed; bottom:0 且实高约 139px，iOS 键盘 291px /
 * Android 220px —— 键盘弹起时它整条落在键盘下方，用户既看不到
 * 「已完善 x/y」也点不到保存，只能先收键盘再点，是明显的防挫败断点。
 * 这里监听键盘高度，把保存条抬到键盘上沿。
 * 为什么用 bottom 而不是 transform：纯位移不触发布局/重绘，代价最小。
 * 为什么保留 @confirm="handleSave"：即使某些机型 onKeyboardHeightChange
 * 不回调，键盘「完成」键仍是一条可达的保存路径（昵称与简介两处都接了）。 */
const keyboardHeight = ref(0)
const saveBarStyle = computed(() =>
  keyboardHeight.value > 0 ? { bottom: keyboardHeight.value + 'px' } : {}
)

const avatarLetter = computed(() => {
  const n = nickname.value || ''
  return n ? n.trim().charAt(0).toUpperCase() : '我'
})

/* ===== v31 头像 base64 移出响应式 =====
 * 原来的做法：740KB 的 `data:image/jpeg;base64,...` 直接存进 `avatarUrl`（一个 ref），
 * 而 `avatarUrl` 被头像 <image :src> 与 `completion` 计算属性读着。
 * 后果有两个，都不是"性能可以忍"级别：
 *   ① 用户在下面改昵称/简介时，改动会触发依赖 avatarUrl 的重算，
 *      于是那张 base64 又被 setData 推一遍 —— 每次按键都可能重发几百 KB；
 *   ② base64 与普通字段混在同一棵响应式树里，devtools 与任何遍历
 *      （如 `$reset`、JSON 序列化）都会把它当普通值处理。
 *
 * 改成：**响应式里只放预览用的本地临时路径**（几十字节），
 * 真正的 base64 存进模块级普通变量 `avatarBase64Raw`（非响应式，不参与 setData）。
 * 保存时再拼接进 payload —— 那一刻才需要它，一次性使用。 */
let avatarBase64Raw = ''
/** 预览源：本地临时路径优先（选图后立刻可见），否则用已存的 base64 */
const avatarPreview = ref('')
const effectiveAvatar = computed(() => {
  if (avatarError.value) return ''
  return avatarPreview.value || avatarUrl.value || ''
})
/** 初始化：已有头像时，base64 直接进非响应式变量，预览留空走 avatarUrl */
if (avatarUrl.value && avatarUrl.value.startsWith('data:')) {
  avatarBase64Raw = avatarUrl.value
}

/* ===== 完成度：让表单「活」起来 =====
   5 项都是页面已有字段，不新增任何输入。填满时进度条到头、文案转正反馈。 */
const completion = computed(() => {
  const items = [
    // v31：读 effectiveAvatar（= 新预览 || 旧 base64）而非 avatarUrl —— 
    // 新选的图只写 avatarPreview / avatarBase64Raw，不再写 avatarUrl，
    // 若这里还读 avatarUrl，用户新选头像后完成度不会更新。
    !!effectiveAvatar.value,
    !!nickname.value.trim(),
    !!bio.value.trim(),
    !!educationStage.value,
    selectedIds.value.length > 0
  ]
  const done = items.filter(Boolean).length
  return { done, total: items.length, pct: Math.round((done / items.length) * 100) }
})

/* ===== 脏检查：进页面时的快照，决定按钮激活态 =====
   原来只看「昵称非空」，用户什么都没改也能点出一个无意义的保存请求；
   现在没改动时按钮直接灰显，主行动的反馈是明确的。 */
const snapshot = {
  nickname: nickname.value,
  bio: bio.value,
  educationStage: educationStage.value,
  ids: [...selectedIds.value].join(',')
}
const isDirty = computed(() => (
  nickname.value !== snapshot.nickname ||
  bio.value !== snapshot.bio ||
  educationStage.value !== snapshot.educationStage ||
  [...selectedIds.value].join(',') !== snapshot.ids ||
  avatarChanged.value
))
const canSave = computed(() => nickname.value.trim().length > 0 && isDirty.value && !saving.value)
const saveBtnLabel = computed(() => (saving.value ? '保存中…' : (isDirty.value ? '保存修改' : '保存')))

/* ===== 岗位 ===== */
const allPositions = ref([])
const categories = ref(['全部'])
const sheetCategory = ref('全部')
const loadingPositions = ref(false)
const loadError = ref(false)
const sheetVisible = ref(false)
const draftIds = ref([])

/* 分类兜底：接口失败时也至少有分类可点（与 interview-config 同一套）。
 * v31：补「设计」「职能」，与扩到 8 大类的岗位库保持一致。 */
const FALLBACK_CATEGORIES = ['全部', '技术', '产品', '设计', '运营', '市场', '职能', '专升本专业', '考研专业']

const sheetPositions = computed(() => {
  if (sheetCategory.value === '全部') return allPositions.value
  return allPositions.value.filter(p => p.category === sheetCategory.value)
})

/* 已选岗位 → 对象。岗位若已下架（不在返回列表里）仍保留，标记 missing，
   否则用户一进页面保存就会把这些岗位静默丢掉。 */
const selectedPositions = computed(() =>
  selectedIds.value.map((id) => {
    const p = allPositions.value.find(x => x._id === id)
    return p ? { _id: p._id, name: p.name } : { _id: id, name: '已下架岗位', missing: true }
  })
)

const loadPositions = async () => {
  loadingPositions.value = true
  try {
    const res = await getPositions({})
    allPositions.value = res || []
    const cats = Array.from(new Set((res || []).map(p => p.category).filter(Boolean)))
    categories.value = cats.length ? ['全部', ...cats] : FALLBACK_CATEGORIES
    loadError.value = false
  } catch (e) {
    categories.value = FALLBACK_CATEGORIES
    loadError.value = true
  } finally {
    loadingPositions.value = false
  }
}

const openPositionSheet = () => {
  draftIds.value = [...selectedIds.value]
  sheetCategory.value = '全部'
  sheetVisible.value = true
  if (!allPositions.value.length && !loadingPositions.value) loadPositions()
}

const closePositionSheet = () => { sheetVisible.value = false }

const toggleDraft = (id) => {
  const i = draftIds.value.indexOf(id)
  if (i >= 0) {
    draftIds.value.splice(i, 1)
    return
  }
  if (draftIds.value.length >= MAX_POSITIONS) {
    uni.showToast({ title: `最多选择 ${MAX_POSITIONS} 个岗位`, icon: 'none' })
    return
  }
  draftIds.value.push(id)
}

const confirmPositions = () => {
  selectedIds.value = [...draftIds.value]
  sheetVisible.value = false
}

const removePosition = (id) => {
  selectedIds.value = selectedIds.value.filter(x => x !== id)
}

const noop = () => {}

/* ===== 头像 ===== */
const onAvatarError = () => { avatarError.value = true }

const goBack = async () => {
  /* 有改动未保存时拦截：用户改了半页资料误点返回，不应该静默丢掉。
     导航栏的返回手势/返回键同样走这里（页面级 onBackPress 兜底见下）。 */
  if (isDirty.value && !saving.value) {
    const leave = await new Promise((resolve) => {
      uni.showModal({
        title: '未保存的修改',
        content: '你的资料有改动但还没保存，确定离开吗？',
        cancelText: '继续编辑',
        confirmText: '离开',
        confirmColor: '#1A1A1A',
        success: (r) => resolve(!!r.confirm),
        fail: () => resolve(false)
      })
    })
    if (!leave) return
  }
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

/* 系统返回（手势/物理键）也拦截，否则脏检查只挡得住页面内的返回按钮 */
onBackPress(() => (isDirty.value && !saving.value))

const chooseAvatar = async () => {
  // 注意：此处不能用动态 import —— mp-weixin 编译器会把 import() 编成
  // await "路径字符串"，运行时必抛错（2026-09-16 实锤，第 3 例同款缺陷）。
  // 改为顶部静态导入。
  const agreed = await ensurePrivacyAuthorize('avatar')
  if (!agreed) return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const tempPath = res.tempFilePaths[0]
      // #ifdef MP-WEIXIN
      // 尝试压缩后再读 base64（后端期望 base64）；压缩失败时直接读原图。
      // 两次 readFile 都失败则把 tempPath 直接给 image 渲染（选图体验不受影响）
      uni.compressImage({
        src: tempPath,
        quality: 60,
        success: (cRes) => readAsBase64(cRes.tempFilePath),
        fail: () => readAsBase64(tempPath)
      })
      // #endif
      // #ifndef MP-WEIXIN
      avatarPreview.value = tempPath
      avatarChanged.value = true
      // #endif
    },
    fail: (err) => {
      const msg = err?.errMsg || ''
      // 用户取消是正常操作：不打印不提示，保持控制台干净
      if (msg.includes('cancel')) return
      // fail 绝不能静默：__usePrivacyCheck__ 开启且《用户隐私保护指引》未配置时，
      // 微信会直接拦截 chooseImage，只有这里能暴露原因
      console.error('chooseImage fail:', err)
      if (msg.includes('privacy') || msg.includes('privacyPermission')) {
        uni.showModal({
          title: '需要隐私授权',
          content: '小程序后台尚未配置《用户隐私保护指引》，暂时无法选择图片。请在 mp.weixin.qq.com → 设置 → 服务内容声明 中完成配置。',
          showCancel: false
        })
      } else {
        uni.showToast({ title: '无法打开相册：' + msg, icon: 'none' })
      }
    }
  })
}

/* 把图片文件读成 data:image/jpeg;base64,... 存入**非响应式**的 avatarBase64Raw，
 * 同时用本地路径做预览。读失败时直接退到原路径（image 组件可直接渲染本地路径）。 */
const readAsBase64 = (filePath) => {
  uni.getFileSystemManager().readFile({
    filePath,
    encoding: 'base64',
    success: (fsRes) => {
      /* 阈值必须与后端**严格一致**（P1 修复，2026-10-08）：
         后端 userController.updateProfile 的判定是 `avatar.length > 750000` 直接 400
         （且随后 slice(0, 500000) 兜底截断）。而这里原来卡的是 1024*1024 = 1048576 字符，
         比后端宽 30 万字符 —— 于是 75 万~104 万之间的图会「本地通过、保存时才 400」，
         注释里承诺的「避免到保存时才报错让用户白选一次」根本没兑现。
         改为与后端同一个阈值（750000，含 `data:image/jpeg;base64,` 前缀），
         留一点余量取 740000，确保本地判过的图后端一定收得下。 */
      if (fsRes.data.length > 740000) {
        uni.showToast({ title: '图片过大，请换一张或裁剪后再试', icon: 'none' })
        return
      }
      avatarBase64Raw = `data:image/jpeg;base64,${fsRes.data}`
      // 预览改用本地临时路径（filePath 即压缩后/原图路径，几十字节），
      // 不把 740KB base64 推进 setData —— 用户随后改昵称时也不会重发它
      avatarPreview.value = filePath || ''
      avatarError.value = false
      avatarChanged.value = true
    },
    fail: () => {
      /* 读文件失败时绝不能把本地临时路径当 avatar_url（P1 修复，2026-10-08）：
         `wxfile://tmp_xxx` / `http://tmp/xxx` 这类路径只有本机当前会话能访问，
         提交给后端会被 magic bytes 校验拒掉（400：格式与内容不符），
         而且用户直到点保存才会看到失败 —— 选图动作白做一次。
         正确做法：提示失败 + 不标记 changed，让用户重选（宁可明确失败，不要假装成功）。 */
      uni.showToast({ title: '读取图片失败，请重新选择', icon: 'none' })
      avatarChanged.value = false
    }
  })
}

/* ===== 保存 ===== */
/* 页面销毁标记（v31）：saveProfile 是一次网络往返，且成功后有 600ms 延迟返回。
   用户完全可能在保存进行中点左上角返回 —— 那时续体仍会执行：
   弹 toast、setTimeout 再 navigateBack 一次，把用户从**他已经到达的页面**再退一层。
   所有 await 之后与延迟回调开头都要判它。 */
let destroyed = false
let backTimer = null

const handleSave = async () => {
  if (saving.value) return
  if (!canSave.value) {
    uni.showToast({ title: '昵称不能为空', icon: 'none' })
    return
  }
  saving.value = true
  try {
    // 字段名与后端 updateProfile 的白名单严格对应，多传的会被忽略
    const payload = {
      nickname: nickname.value.trim(),
      bio: bio.value.trim(),
      education_stage: educationStage.value,
      target_positions: [...selectedIds.value]
    }
    // base64 现在存于非响应式变量（见 avatarBase64Raw 的说明），保存时才取用
    if (avatarChanged.value && avatarBase64Raw) payload.avatar_url = avatarBase64Raw

    await userStore.saveProfile(payload)
    // 页面已关闭：数据已存好，不必再改状态 / 弹 toast / 触发返回
    if (destroyed) return
    // 保存成功后把新状态重为基线：按钮回到「保存」灰显态，用户清楚知道没有待提交的改动了
    snapshot.nickname = nickname.value
    snapshot.bio = bio.value
    snapshot.educationStage = educationStage.value
    snapshot.ids = [...selectedIds.value].join(',')
    avatarChanged.value = false
    // 保存成功后 store 里已是新的 base64，把本地预览切回走 avatarUrl，
    // 避免继续持有那个已失效的临时文件路径
    avatarUrl.value = avatarBase64Raw
    avatarPreview.value = ''
    uni.showToast({ title: '已保存', icon: 'success' })
    backTimer = setTimeout(() => { if (!destroyed) uni.navigateBack() }, 600)
  } catch (e) {
    if (!destroyed) uni.showToast({ title: e?.message || '保存失败', icon: 'none' })
  } finally {
    if (!destroyed) saving.value = false
  }
}

/* 自定义导航栏几何 */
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

onMounted(() => {
  // 进页面就把岗位拉好，点「选择岗位」时不用等
  loadPositions()

  /* v31 键盘高度监听：把底部保存条抬到键盘上沿。
     必须 onMounted 注册、onUnload 注销 —— 组件内直接调 wx.onKeyboardHeightChange
     在页面销毁后仍会回调，会把已离开的页面的 bottom 一直改。 */
  // #ifdef MP-WEIXIN
  if (typeof wx.onKeyboardHeightChange === 'function') {
    wx.onKeyboardHeightChange((res) => {
      keyboardHeight.value = res && res.height ? res.height : 0
    })
  }
  // #endif
})

/* v30：几何初始化提到模块级 —— 必须**首帧就是真值**。
   原先放在上面的 onMounted 里，导致首帧用兜底 44/96 渲染、挂载后才跳成真值，
   整页"跳一下"，并在转场时留下错位残影（首页那个 bug 的同族问题）。
   面试页的注释早写明这条规则，这里与它对齐。 */
initNavMetrics()

/* v31：注销键盘监听，避免页面销毁后回调继续改 bottom。
   同时置销毁标记并取消「保存成功 600ms 后返回」的定时器：
   否则用户手动返回后，那个定时器还会再退一层（把用户从他已经到达的页面退走）。 */
onUnload(() => {
  destroyed = true
  clearTimeout(backTimer)
  // #ifdef MP-WEIXIN
  if (typeof wx.offKeyboardHeightChange === 'function') wx.offKeyboardHeightChange()
  // #endif
})
</script>

<style lang="scss" scoped>
.page { min-height: 100vh; background: $bg-page; }

/* ===== 导航栏 ===== */
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: $sp-3;
  padding-bottom: $sp-2;
  background: $bg-page;
  box-sizing: border-box;
  position: relative;
}
.nav-side {
  /* v30：热区 64→88rpx（32pt→44pt，微信可点元素建议值）。
     只放大热区，.nav-back-icon 仍是 44rpx —— 视觉零变化，纯可用性修复。 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 $sp-3;
  box-sizing: border-box;
  height: 88rpx;
}
.nav-left { justify-content: flex-start; padding-left: 0; }
.nav-right { padding-right: 0; }
.nav-back-icon { width: 44rpx; height: 44rpx; display: block; }
.nav-center {
  position: absolute;
  left: 0; right: 0; top: 0; bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.nav-title {
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: $text-1;
  letter-spacing: -0.5rpx;
}

.content { padding: $sp-4 $page-padding 0; }

/* ===== 头像 ===== */
.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: $sp-3 0 $sp-7;
}
.avatar-wrap {
  position: relative;
  width: 184rpx;
  height: 184rpx;
  box-sizing: border-box;
  border-radius: 50%;
  /* 与「我的」页的 .avatar-ring 同一套语言：白底 + 近黑描边。
     overflow 必须 visible，否则右下角相机角标会被裁掉（图片自己带圆角）。 */
  background: $bg-card;
  border: 4rpx solid $ink;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  margin-bottom: $sp-3;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
/* v23：模板已挂 hover-class="hover-press"（scale 0.975），删这份 :active 避免双份叠加 */
/* 图片本身要裁进圆里，所以单独给 image 加圆角：
   父级用 overflow:hidden 会把右下角标一起裁掉。 */
.avatar-img { width: 100%; height: 100%; border-radius: 50%; }
.avatar-letter {
  color: $ink;
  font-size: 76rpx;
  font-weight: $weight-heavy;
  line-height: 1;
}
/* 相机角标用黑材质（与全 app 主行动同一套语言），替代原来的白底玻璃小圆 ——
   白底角标落在白底描边头像上几乎没有存在感，是「不惊艳」的细节元凶之一。 */
.avatar-badge {
  position: absolute;
  right: -6rpx;
  bottom: -6rpx;
  width: 60rpx;
  height: 60rpx;
  border-radius: 50%;
  background: linear-gradient(180deg, #333333 0%, #161616 100%);
  box-shadow:
    inset 0 0 0 1rpx rgba(255, 255, 255, 0.16),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.30),
    0 6rpx 16rpx rgba(26, 26, 26, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
}
.avatar-badge-icon { width: 30rpx; height: 30rpx; }
.avatar-tip { font-size: 24rpx; color: $text-3; }

/* ===== 分组标题：序号徽标 + 标题 + 延伸细线 =====
   原 24rpx 灰小字是「表格标签」，没有节奏；加序号后两组之间有了层级与递进。 */
.group-head {
  display: flex;
  align-items: center;
  gap: $sp-2;
  padding: 0 0 $sp-3;
}
.group-badge {
  width: 40rpx;
  height: 40rpx;
  border-radius: $radius-sm;
  background: $ink;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.group-badge-text {
  font-size: 22rpx;
  color: #FFFFFF;
  font-weight: $weight-bold;
  font-variant-numeric: tabular-nums;
}
.group-title {
  font-size: 28rpx;
  font-weight: $weight-bold;
  color: $text-1;
  letter-spacing: -0.3rpx;
}
.group-line {
  flex: 1;
  height: 1rpx;
  background: $border-glass;
}

/* ===== 卡片与字段 ===== */
.card {
  background: $bg-card;
  border: 1rpx solid $border-glass;
  border-radius: $radius-xl;
  padding: 0 $sp-4;
  margin-bottom: $sp-6;
}
/* 第二组用浅填充：与白卡形成实/虚对比，两组不再同质 */
.card-filled {
  background: $bg-muted;
  border-color: transparent;
}
.field {
  padding: $sp-4 0;
  border-bottom: 1rpx solid $border-glass;
}
.field-last { border-bottom: none; }

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: $sp-2;
}
.field-label-row { display: flex; align-items: center; gap: 10rpx; }
.field-icon { width: 32rpx; height: 32rpx; flex-shrink: 0; }
.field-label {
  font-size: 26rpx;
  color: $text-2;
  font-weight: $weight-medium;
}
.field-count {
  font-size: 22rpx;
  color: $text-4;
  font-variant-numeric: tabular-nums;
}
.field-input {
  width: 100%;
  font-size: 32rpx;
  color: $text-1;
  font-weight: $weight-medium;
  padding: 4rpx 0;
}
.field-textarea {
  width: 100%;
  font-size: 30rpx;
  color: $text-1;
  line-height: 1.6;
  padding: 4rpx 0;
  min-height: 120rpx;
}
.field-hint {
  display: block;
  margin-top: $sp-2;
  font-size: 22rpx;
  /* 辅助说明是"需要读"的文字，不能用到 $text-4(#C8C8C8 白底对比度约 1.9:1) */
  color: $text-3;
  line-height: 1.5;
}
/* placeholder 用 class 而非内联 style：内联 style 在小程序里对 textarea 不总生效 */
.field-ph { color: $text-4; }

/* ===== 芯片 ===== */
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: $sp-2;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  height: 68rpx;
  padding: 0 $sp-3;
  border-radius: $radius-pill;
  background: $bg-fill;
  transition: background-color $motion-fast $ease-out, color $motion-fast $ease-out;
}
.chip-text { font-size: 26rpx; color: $text-2; font-weight: $weight-medium; }
.chip.active {
  background: $ink;
}
.chip.active .chip-text { color: #FFFFFF; font-weight: $weight-semibold; }
.chip-check { width: 26rpx; height: 26rpx; flex-shrink: 0; }

/* 已选岗位：浅填充底（不用白底+描边 —— 白底 chip 落在白卡片上等于没有边界，
   渲染自检时一眼就看出「chip 形状看不出来」）。与「添加」的虚线框形成实/虚对比。 */
.chip-picked {
  background: $bg-fill;
}
.chip-picked .chip-text { color: $ink; font-weight: $weight-medium; }
.chip-picked.is-missing .chip-text { color: $text-3; }
.chip-remove {
  width: 22rpx;
  height: 22rpx;
  flex-shrink: 0;
  opacity: 0.55;
}
/* 虚线「添加」位：明确的空槽，不抢已选项的视觉 */
.chip-add {
  background: transparent;
  border: 1rpx dashed $border-strong;
}
.chip-add .chip-text { color: $text-3; }
.chip-plus { width: 22rpx; height: 22rpx; flex-shrink: 0; opacity: 0.7; }

.footnote {
  display: block;
  margin-top: $sp-2;
  font-size: 22rpx;
  color: $text-3;
  line-height: 1.6;
  padding: 0 4rpx;
}
/* ===== 底部主行动条 ===== */
.save-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  background: $bg-card;
  border-top: 1rpx solid $border-glass;
  padding: $sp-3 $page-padding calc(#{$sp-3} + env(safe-area-inset-bottom));
  box-sizing: border-box;
  z-index: 60;
}
.save-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: $sp-3;
}
.save-meta-text {
  font-size: 22rpx;
  color: $text-3;
  font-variant-numeric: tabular-nums;
  transition: color $motion-fast $ease-out;
}
.save-meta-text.done {
  color: $ink;
  font-weight: $weight-semibold;
}
.save-progress {
  width: 200rpx;
  height: 4rpx;
  border-radius: $radius-pill;
  background: $bg-fill-strong;
  overflow: hidden;
}
.save-progress-fill {
  height: 100%;
  border-radius: $radius-pill;
  background: $ink;
  transition: width $motion-base $ease-out;
}
/* 黑材质主按钮：与首页主按钮/段位卡同配方。高度对齐基座刻度（96→104）。 */
.save-btn {
  height: 104rpx;
  border-radius: $radius-btn;
  background-image: $ink-gradient;
  box-shadow: $ink-edge, 0 10rpx 24rpx rgba(26, 26, 26, 0.30);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out, box-shadow $motion-fast $ease-out;
}
.save-btn-text {
  font-size: 32rpx;
  font-weight: $weight-bold;
  color: #FFFFFF;
  letter-spacing: 0.5rpx;
}
/* 禁用态：黑按钮降透明会透出底部白底发脏，换全局"浅填充底+灰字"语言 */
.save-btn.disabled {
  background-image: none;
  background: $bg-fill-strong;
  box-shadow: none;
}
.save-btn.disabled .save-btn-text { color: $text-4; }

/* 底部要给 sticky 行动条留出高度：96 按钮 + 22 完成度行 + 上下 padding 48 + 安全区 */
.safe-bottom { height: calc(220rpx + env(safe-area-inset-bottom)); }

/* ===== 岗位选择弹层 ===== */
.mask {
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(0, 0, 0, 0.32);
  opacity: 0;
  visibility: hidden;
  transition: opacity $motion-base $ease-out, visibility $motion-base;
  z-index: 90;
}
.mask.show { opacity: 1; visibility: visible; }

.sheet {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  height: 76vh;
  background: $bg-card;
  border-radius: $radius-2xl $radius-2xl 0 0;
  box-shadow: $shadow-sheet;
  display: flex;
  flex-direction: column;
  transform: translateY(102%);
  transition: transform $motion-base $ease-out;
  z-index: 91;
}
.sheet.show { transform: translateY(0); }

.sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: $sp-5 $page-padding $sp-3;
}
.sheet-head-main { display: flex; flex-direction: column; gap: 6rpx; }
.sheet-title { font-size: 34rpx; font-weight: $weight-heavy; color: $text-1; letter-spacing: -0.5rpx; }
.sheet-sub { font-size: 22rpx; color: $text-3; font-variant-numeric: tabular-nums; }
.sheet-close {
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  background: $bg-fill;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  position: relative;
  transition: opacity $motion-fast $ease-out;
  /* v30：热区 56→88rpx(28pt→44pt)，**圆形按钮本身仍是 56rpx**。
     抽屉右上角的关闭键是"想走"与"想继续"之间的唯一开关，
     却是整页最小的可点目标。直接加大会让圆钮在抽屉头部显得过重，
     所以挂一层透明 ::after 把热区撑出去：伪元素属于本节点，
     点它等于点按钮，视觉尺寸一分不变。 */
  &::after {
    content: '';
    position: absolute;
    top: -16rpx;
    bottom: -16rpx;
    left: -16rpx;
    right: -16rpx;
  }
}
.sheet-close-icon { width: 26rpx; height: 26rpx; }

.cat-scroll { white-space: nowrap; padding: 0 $page-padding; }
.cat-row { display: inline-flex; gap: $sp-2; padding-bottom: $sp-3; }
.cat-chip {
  display: inline-flex;
  align-items: center;
  height: 60rpx;
  padding: 0 $sp-3;
  border-radius: $radius-pill;
  background: $bg-fill;
  font-size: 24rpx;
  color: $text-2;
  /* v29：补 opacity/transform —— 这批 chip 现在挂了 hover-press，
     而 transition 原本只含 background/color，按压会瞬切。 */
  transition: background-color $motion-fast $ease-out, color $motion-fast $ease-out,
              opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
.cat-chip.active { background: $ink; color: #FFFFFF; font-weight: $weight-semibold; }

.pos-scroll { flex: 1; height: 0; }
.pos-state {
  padding: $sp-8 0;
  text-align: center;
  font-size: 26rpx;
  color: $text-3;
}
.pos-state-text { display: block; }
.pos-retry {
  margin: $sp-3 auto 0;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  height: 68rpx;
  padding: 0 $sp-4;
  border-radius: $radius-pill;
  background: $bg-fill;
  transition: opacity $motion-fast $ease-out;
}
.pos-retry-icon { width: 28rpx; height: 28rpx; }
.pos-retry-text { font-size: 26rpx; color: $ink; font-weight: $weight-medium; }

.pos-list { padding: 0 $page-padding; }
.pos-item {
  display: flex;
  align-items: center;
  gap: $sp-3;
  padding: $sp-3 0;
  border-bottom: 1rpx solid $border-glass;
  transition: opacity $motion-fast $ease-out;
}
.pos-item:last-child { border-bottom: none; }
.pos-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.pos-item-name { font-size: 30rpx; color: $text-1; font-weight: $weight-medium; }
.pos-item.active .pos-item-name { font-weight: $weight-bold; }
.pos-item-desc { font-size: 22rpx; color: $text-3; line-height: 1.4; }
.pos-item-check {
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  border: 1rpx solid $border-strong;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color $motion-fast $ease-out, border-color $motion-fast $ease-out;
}
.pos-item-check.on { background: $ink; border-color: $ink; }
.pos-item-check-icon { width: 24rpx; height: 24rpx; }
.pos-bottom-pad { height: $sp-5; }

.sheet-foot {
  padding: $sp-3 $page-padding calc(#{$sp-4} + env(safe-area-inset-bottom));
  border-top: 1rpx solid $border-glass;
}
.sheet-btn {
  height: 96rpx;
  border-radius: $radius-btn;
  background: $ink;
  color: #FFFFFF;
  font-size: 32rpx;
  font-weight: $weight-bold;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity $motion-fast $ease-out, transform $motion-fast $ease-out;
}
</style>
