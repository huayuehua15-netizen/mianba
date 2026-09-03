<template>
  <view class="page">
    <!-- 顶部导航 -->
    <view class="nav">
      <view class="nav-left" hover-class="hover-press" @click="goBack">
        <text class="nav-back">‹</text>
      </view>
      <text class="nav-title">编辑资料</text>
      <view class="nav-right">
        <text class="nav-save" :class="{ disabled: !canSave || saving }" @click="handleSave">{{ saving ? '保存中' : '保存' }}</text>
      </view>
    </view>

    <view class="content">
      <!-- 头像：点击选图/拍照，上传为 base64 入库 -->
      <view class="avatar-section">
        <view class="avatar-wrap" hover-class="hover-press" @click="chooseAvatar">
          <view v-if="!effectiveAvatar" class="avatar-letter">{{ avatarLetter }}</view>
          <image v-else class="avatar-img" :src="effectiveAvatar" mode="aspectFill" @error="onAvatarError" />
        </view>
        <text class="avatar-tip">点击更换头像</text>
      </view>

      <!-- 昵称 -->
      <view class="field">
        <text class="field-label">昵称</text>
        <input
          v-model="nickname"
          class="field-input"
          placeholder="请输入昵称"
          maxlength="20"
          placeholder-style="color: #999"
        />
      </view>

      <!-- 个人简-->
      <view class="field">
        <text class="field-label">个人简介</text>
        <textarea
          v-model="bio"
          class="field-textarea"
          placeholder="介绍一下自己（技术栈、求职方向等）"
          maxlength="200"
          auto-height
          placeholder-style="color: #999"
        />
        <text class="field-count">{{ bio.length }}/200</text>
      </view>

      <text class="readonly-hint">教育阶段与目标岗位暂不在此编辑，后续可在配置面试时调整。</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useUserStore } from '@/store/modules/user'

const userStore = useUserStore()

const nickname = ref(userStore.userInfo?.nickname || '')
const bio = ref(userStore.userInfo?.bio || '')
const avatarUrl = ref(userStore.userInfo?.avatar_url || '')
const avatarError = ref(false)
const saving = ref(false)

const avatarLetter = computed(() => {
  const n = nickname.value || ''
  return n ? n.trim().charAt(0).toUpperCase() : '我'
})
const effectiveAvatar = computed(() => (avatarError.value || !avatarUrl.value) ? '' : avatarUrl.value)
const canSave = computed(() => nickname.value.trim().length > 0)

const onAvatarError = () => { avatarError.value = true }

// 无上一页时 navigateBack 会静默失败，兜底回「我的」tab
const goBack = () => {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/profile/index' })
}

// 选择头像：uni.chooseImage 访问相册/相机属于隐私接口，必须先获得授权
const chooseAvatar = async () => {
  // 隐私合规门禁：未授权时弹授权框，用户拒绝则中止（不会调用 chooseImage）
  const { ensurePrivacyAuthorize } = await import('@/utils/privacy')
  const agreed = await ensurePrivacyAuthorize()
  if (!agreed) return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const tempPath = res.tempFilePaths[0]
      // #ifdef MP-WEIXIN
      // 头像 base64 会整体放进 JSON body：压缩到 60% 质量，
      // 否则大图读 base64 后超过后端 express.json 的 1mb 限制直接 413
      uni.compressImage({
        src: tempPath,
        quality: 60,
        success: (cRes) => {
          uni.getFileSystemManager().readFile({
            filePath: cRes.tempFilePath,
            encoding: 'base64',
            success: (fsRes) => {
              avatarUrl.value = `data:image/jpeg;base64,${fsRes.data}`
              avatarError.value = false
            },
            fail: () => uni.showToast({ title: '读取图片失败', icon: 'none' })
          })
        },
        fail: () => {
          // 压缩失败（如异常格式）时退回原图，由后端体积校验兜底
          uni.getFileSystemManager().readFile({
            filePath: tempPath,
            encoding: 'base64',
            success: (fsRes) => {
              avatarUrl.value = `data:image/jpeg;base64,${fsRes.data}`
              avatarError.value = false
            },
            fail: () => uni.showToast({ title: '读取图片失败', icon: 'none' })
          })
        }
      })
      // #endif
      // #ifndef MP-WEIXIN
      avatarUrl.value = tempPath
      // #endif
    },
    fail: () => { /* 用户取消选择时不报错 */ }
  })
}

const handleSave = async () => {
  if (!canSave.value) {
    uni.showToast({ title: '昵称不能为空', icon: 'none' })
    return
  }
  saving.value = true
  try {
    await userStore.saveProfile({
      nickname: nickname.value.trim(),
      bio: bio.value.trim(),
      avatar_url: avatarUrl.value
    })
    uni.showToast({ title: '已保存', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 600)
  } catch (e) {
    uni.showToast({ title: e?.message || '保存失败', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.page {
  min-height: 100vh;
  background: $bg-page;
}

/* 顶部导航 */
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(var(--status-bar-height) + 16rpx) 24rpx 16rpx;
  background: $bg-page;
}
.nav-left {
  width: 56rpx;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
}
.nav-back {
  font-size: 56rpx;
  font-weight: 300;
  color: $ink;
  line-height: 1;
}
.nav-title {
  font-size: 34rpx;
  font-weight: $weight-bold;
  color: $ink;
}
.nav-right {
  width: 96rpx;
  text-align: right;
  flex-shrink: 0;
}
.nav-save {
  font-size: 30rpx;
  color: $accent;
  font-weight: $weight-semibold;
}
.nav-save.disabled {
  color: $text-3;
}

.content {
  padding: 48rpx 48rpx 0;
}

/* 头像 */
.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 56rpx;
}
.avatar-wrap {
  width: 168rpx;
  height: 168rpx;
  border-radius: 50%;
  background: $accent;
  box-shadow: $shadow-pop;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin-bottom: 20rpx;
}
.avatar-letter {
  color: #fff;
  font-family: $font-serif;
  font-size: 84rpx;
  font-weight: $weight-heavy;
  line-height: 1;
}
.avatar-img {
  width: 100%;
  height: 100%;
}
.avatar-tip {
  font-size: 24rpx;
  color: $text-3;
}

/* 字段 */
.field {
  margin-bottom: 40rpx;
}
.field-label {
  display: block;
  font-size: 26rpx;
  color: $text-2;
  margin-bottom: 12rpx;
  font-weight: $weight-medium;
}
.field-input {
  width: 100%;
  font-size: 32rpx;
  color: $ink;
  padding: 16rpx 0;
  border-bottom: 1rpx solid $border-glass;
}
.field-textarea {
  width: 100%;
  font-size: 30rpx;
  color: $ink;
  line-height: 1.6;
  padding: 16rpx 0;
  min-height: 140rpx;
  border-bottom: 1rpx solid $border-glass;
}
.field-count {
  display: block;
  text-align: right;
  font-size: 22rpx;
  color: $text-3;
  margin-top: 8rpx;
}

.readonly-hint {
  display: block;
  margin-top: 48rpx;
  font-size: 22rpx;
  color: $text-4;
  line-height: 1.6;
}

.hover-press {
  opacity: 0.7;
}
</style>