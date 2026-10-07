/**
 * 难度元信息 - 统一四个 prompt 里对难度的表述。
 *
 * 背景：原先 prompt 里直接塞英文枚举（`难度等级：hard`），模型能懂，
 * 但"难"到底难在哪没有定义——是问得更深、追问更狠、还是压力面？
 * 这里把三个等级各自的**具体行为差异**写清楚，让难度选择真正影响出题：
 *   easy   —— 只问基础概念和常见场景，答不上来给提示、以鼓励为主
 *   medium —— 兼顾基础与深度，在候选人提到的点上追一层
 *   hard   —— 直指底层原理与权衡取舍，连续追问到知识边界，可含压力面
 */

const LABELS = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
}

const DESCS = {
  easy: '问题以基础概念、常见用法和日常场景为主，不深挖底层原理；候选人回答不上来时给予提示并适当引导，整体以建立信心为主。',
  medium: '问题兼顾基础与深度，会在候选人自己提到的技术点或经历上追问一层，考察其是否真正做过、是否理解背后的取舍。',
  hard: '问题直指底层原理、边界条件与方案权衡；追问要有压迫感，可就同一技术点连续深挖直到触及候选人的知识边界；允许包含压力面元素（质疑其方案的合理性、追问失败细节）。'
}

/** 中文标签，如 easy → '简单' */
const difficultyLabel = (d) => LABELS[d] || LABELS.medium

/** 完整行为描述，用于 system prompt */
const difficultyDesc = (d) => DESCS[d] || DESCS.medium

/** 一行式简述，用于轮次 prompt 里的短约束 */
const difficultyBrief = (d) => `${difficultyLabel(d)}（${d}）：${DESCS[d] || DESCS.medium}`

module.exports = { difficultyLabel, difficultyDesc, difficultyBrief, LABELS, DESCS }
