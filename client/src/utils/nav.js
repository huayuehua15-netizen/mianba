/**
 * 页面转场统一封装（v31 新增）
 * ============================================================================
 * 背景：本项目全站 47 处跳转（navigateTo / redirectTo / switchTab）此前
 * **零处**配置 animationType / animationDuration，全部走微信默认的 300ms
 * 线性横滑。问题不在"慢"，而在"没有情绪"——
 * 面试结束 → 报告页这种情绪高潮时刻，转场完全没参与叙事。
 *
 * 用法：
 *   import { go, replace, NAV } from '@/utils/nav'
 *   go('/pages/report/index?id=1', NAV.reveal)
 *   replace('/pages/interview/index', NAV.cover)
 *
 * 为什么时间比微信默认的 300ms 短一点（240~320）：
 * 小程序转场 API 不支持自定义贝塞尔曲线，只能调时长。
 * 300ms 线性偏"拖"，280ms 略利落；再短（<220ms）会显得生硬跳切，
 * 再长（>360ms）会被感知为"卡"。所以统一落在 240~320ms 区间。
 */

/** 转场语义预设：同一语义在全站必须用同一组值 */
export const NAV = {
  // 默认：横向推入。与微信原生一致，用户不会感到突兀（详情页、设置页等）
  push: { animationType: 'slide-in-right', animationDuration: 280 },

  // 进入面试：自下浮起，暗示"进入一段对话"（首页→配置页、配置页→面试页）
  enter: { animationType: 'slide-in-bottom', animationDuration: 300 },

  // 揭晓报告：淡入，配合报告页自身的 fadeUp 元素入场
  // 面试刚结束、用户情绪最高，此刻应该是"揭幕"而非"翻页"
  reveal: { animationType: 'fade-in', animationDuration: 320 },

  // 覆盖：底部抽屉式（配置页→面试页的沉浸感）
  cover: { animationType: 'slide-in-bottom', animationDuration: 300 },

  // 轻推：次级跳转（列表→详情），时长更短以保持"快进快出"的节奏
  quick: { animationType: 'slide-in-right', animationDuration: 240 }
}

const merge = (opt, extra) => ({
  animationType: (opt || NAV.push).animationType,
  animationDuration: (opt || NAV.push).animationDuration,
  ...extra
})

/** 打开新页面（保留当前页，返回键可用） */
export const go = (url, opt = NAV.push, extra = {}) =>
  uni.navigateTo(merge(opt, { url, ...extra }))

/** 替换当前页（不保留返回栈） */
export const replace = (url, opt = NAV.push, extra = {}) =>
  uni.redirectTo(merge(opt, { url, ...extra }))

/**
 * 切换 tabBar 页。
 * 注意：微信对 switchTab **不支持** animationType（会直接忽略），
 * 所以这里只是把调用收敛到一个入口，便于将来统一加 loading 提示，
 * 不要误以为这里设了转场就会生效。
 */
export const tab = (url, extra = {}) => uni.switchTab({ url, ...extra })

/** 关闭全部页面回到指定 tab（登录失效、清缓存后回首页） */
export const relaunch = (url) => uni.reLaunch({ url })