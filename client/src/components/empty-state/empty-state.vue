<template>
  <view class="empty-state">
    <view class="empty-frame">
      <image class="empty-mascot" src="/static/ip_mianba_smile.png" mode="aspectFit" />
    </view>
    <text class="empty-text">{{ text }}</text>
    <view class="empty-slot"><slot></slot></view>
  </view>
</template>

<script setup>
defineProps({ icon: { type: String, default: '' }, text: { type: String, default: '暂无数据' } })
</script>

<style lang="scss" scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 96rpx 40rpx;

  .empty-frame {
    width: 220rpx;
    height: 220rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 32rpx;
  }

  .empty-mascot {
    width: 200rpx;
    height: 200rpx;
  }

  .empty-text {
    font-size: 28rpx;
    font-weight: $weight-medium;
    color: $text-2;
    text-align: center;
    line-height: 1.7;
    letter-spacing: 0.5rpx;
  }

  .empty-slot {
    margin-top: 36rpx;
  }
}
</style>