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
/* 只保留 text：原先还有一个 `icon` prop，但模板里图片路径是硬编码的
   （/static/ip_mianba_smile.png，面霸君 IP 是全站固定的空态形象），
   icon 从未被任何一行代码读取 —— 一个「声明了却永远无效」的 prop 会骗人：
   调用方传了以为生效、review 时以为该能力已支持。P2 清理，直接删掉。
   （现网 4 个调用点都没传 icon，删除无兼容影响。） */
defineProps({ text: { type: String, default: '暂无数据' } })
</script>

<style lang="scss" scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 96rpx 40rpx;
  /* 空态出现不再硬切，与全站入场语言一致 */
  animation: fadeUp $motion-base $ease-out both;

  .empty-frame {
    width: 200rpx;
    height: 200rpx;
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
    /* v22：中文加正字距显松散，删 0.5rpx 字距 */
  }

  .empty-slot {
    margin-top: 36rpx;
  }
}
</style>