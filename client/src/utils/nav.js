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
 * 转场语义预设。
 *
 * ⚠️⚠️ 2026-10-12 全部清空为「不指定动画」——回到微信纯默认转场。
 *
 * 事实链（用户三次实锤 + 排查）：
 *   1. v31 之前：全站**零处**配置 animationType / animationDuration，
 *      走微信默认转场 —— 用户从未报告过跳转闪现。
 *   2. v31 起：为了"转场有情绪"，给全站加了自定义 animationType
 *      （slide-in-bottom 浮起 / slide-in-right 推入 / fade-in 淡入）。
 *   3. 用户随即报告：点「立即开始」跳转时**屏幕底部闪一下**（穿透）。
 *   4. 我第一次误判为"新页面没盖住旧页面" → 在两个目标页加 fixed 白底 → **无效**。
 *      真相是首页本身**没有任何 fixed 元素**（已验证：index.vue 0 处 fixed、
 *      也没有底部 CTA 条）—— 屏幕底部唯一的东西是**原生 tabBar**。
 *      自定义 animationType 会改变微信对 tabBar 的合成时序，
 *      于是 tabBar 那条在转场中闪现。这是窗口级合成行为，页面内加什么都盖不住。
 *   5. 我又试了"改成 slide-in-right 而不是浮起" → 仍然闪，因为只要**指定了**
 *      animationType，就仍在自定义合成路径上。
 *
 * 结论：唯一可靠的修法是**不指定 animationType**，完全回到微信默认合成路径
 * （也就是 v31 之前那个从未出问题的状态）。代价是失去"转场情绪"，
 * 但正确性优先于情绪 —— 尤其本项目即将上线。
 *
 * 保留 NAV 对象的键名，是为了让 47 处调用点**不用改**（语义键仍在，
 * 只是值现在都是"不指定"）。将来若要在非 tab 页之间恢复动效，
 * 只允许对**两端都不是 tab 页**的跳转指定 animationType。 */
export const NAV = {
  push: {},
  enter: {},
  reveal: {},
  cover: {},
  quick: {}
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