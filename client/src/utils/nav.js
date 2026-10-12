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

/**
 * 转场语义预设：同一语义在全站必须用同一组值。
 *
 * ⚠️ 2026-10-12 恢复（如实记录这段反复，避免下次又删）：
 *   本项目跳转时"屏幕底部闪一下"的问题，用户最初在**开发者工具**里看到，
 *   我先后试了 5 种方案都没解决（新页面加 fixed 白底 / 换 slide-in-right /
 *   完全去掉 animationType / 禁用勋章组件 / 底栏加 z-index）。
 *   最后用户**真机实测：不闪**。
 *
 *   根因是**开发者工具的渲染差异**，不是这段设计的问题：
 *     · 工具用 Chromium 模拟层 + CSS 补转场；真机是原生渲染层 + 微信合成器
 *     · canvas / video / input 等原生组件在工具里被降级成普通 DOM、
 *       在真机是独立原生视图，对父级 opacity/transform 的响应完全不同
 *     · 两者的"合成/分层"决策和中间帧数量都不同
 *   所以那个闪现只存在于模拟器，我不该据此删掉设计。
 *   （教训：涉及原生组件 / 转场 / 合成的视觉问题，一律真机验收。
 *     我手上只有 SSR 沙箱，看不到真实合成，更不该凭模拟器现象下结论。）
 *
 * 为什么时间比微信默认的 300ms 短一点（240~320）：
 *   小程序转场 API 不支持自定义贝塞尔曲线，只能调时长。
 *   300ms 线性偏"拖"，280ms 略利落；再短（<220ms）会显得生硬跳切，
 *   再长（>360ms）会被感知为"卡"。所以统一落在 240~320ms 区间。
 */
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

/**
 * ⚠️ 关键：**只有真正存在 animationType 时才写进参数对象**。
 * 早期实现无条件写 `animationType: undefined` —— 微信收到该键（哪怕值是
 * undefined）仍按"自定义动画"处理，于是闪现依旧。现在用条件展开，
 * 值为空时这个键**根本不出现在参数里**，从而 100% 走微信默认合成路径。
 */
const merge = (opt, extra) => ({
  ...(opt && opt.animationType ? { animationType: opt.animationType } : {}),
  ...(opt && opt.animationDuration ? { animationDuration: opt.animationDuration } : {}),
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