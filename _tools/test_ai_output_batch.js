/**
 * checkAIOutputBatch 行为测试 + 调用次数验证
 * 做法：劫持 global.fetch 统计真实网络调用次数，直接驱动 contentSecurity。
 * 这样能验证「正常路径只打 1 次上游」这个性能目标是否真的达成。
 */
const path = require('path')
const ROOT = path.join(__dirname, '..')
require(path.join(ROOT, 'server', 'node_modules', 'dotenv')).config({ path: path.join(ROOT, 'server', '.env') })

// 确保走云端分支（本地 env 可能未配 key，这里强制用真实配置对象）
const config = require(path.join(ROOT, 'server', 'src', 'config'))
config.wx.appid = 'wxtest'
config.wx.secret = 'secrettest'
config.wx.msgSecCheckEnabled = true

let fetchCount = 0
let nextErrcode = 0
global.fetch = async (url) => {
  fetchCount++
  if (String(url).includes('/cgi-bin/token')) {
    return { json: async () => ({ access_token: 'tok_' + fetchCount, expires_in: 7200 }) }
  }
  return { json: async () => ({ errcode: nextErrcode }) }
}

const cs = require(path.join(ROOT, 'server', 'src', 'utils', 'contentSecurity'))

let fail = 0
const t = (name, cond, detail = '') => {
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? '\n        └─ ' + detail : ''}`)
  if (!cond) fail++
}

;(async () => {
  console.log('\n[1] 全部安全：批量检测应只花 1 次 msg_sec_check 调用')
  {
    cs.getAccessToken && (await cs.getAccessToken()) // 预热 token 缓存，排除 token 请求干扰
    fetchCount = 0
    nextErrcode = 0
    const items = ['优势一', '优势二', '不足一', '建议一', '建议二', '推荐语', '维度一', '维度二', '维度三', '维度四', '维度五']
    const flags = await cs.checkAIOutputBatch(items)
    t('返回长度与入参一致', flags.length === items.length, `实际 ${flags.length}`)
    t('全部判定为安全', flags.every(Boolean), JSON.stringify(flags))
    t('只发起 1 次上游检测（性能目标）', fetchCount === 1, `实际 ${fetchCount} 次`)
  }

  console.log('\n[2] 命中风险：应逐条定位，且精确定位到那一条')
  {
    fetchCount = 0
    // 让所有调用都返回"违规"，此时应触发慢路径逐条检测
    nextErrcode = 87014
    const items = ['正常A', '违规B', '正常C']
    const flags = await cs.checkAIOutputBatch(items)
    t('返回长度一致', flags.length === 3, `实际 ${flags.length}`)
    t('全部被判不安全（上游对所有内容都报违规）', flags.every((f) => f === false), JSON.stringify(flags))
    t('慢路径发起了逐条检测（>= 1 + 3 次）', fetchCount >= 4, `实际 ${fetchCount} 次`)
    nextErrcode = 0
  }

  console.log('\n[3] 空/脏入参：不能崩、不能误判')
  {
    fetchCount = 0
    nextErrcode = 0
    const flags = await cs.checkAIOutputBatch([])
    t('空数组返回空数组', Array.isArray(flags) && flags.length === 0)
    t('空数组不发任何请求', fetchCount === 0, `实际 ${fetchCount} 次`)

    const flags2 = await cs.checkAIOutputBatch(['', '   ', null, undefined])
    t('全空/非字符串返回等长全 true', flags2.length === 4 && flags2.every(Boolean), JSON.stringify(flags2))
    t('全空时不发请求（本地短路）', fetchCount === 0, `实际 ${fetchCount} 次`)

    const flags3 = await cs.checkAIOutputBatch('not-an-array')
    t('非数组入参返回空数组（不抛错）', Array.isArray(flags3) && flags3.length === 0)

    // 混合：只有有效字符串才送检
    fetchCount = 0
    await cs.checkAIOutputBatch(['有效文本', null, '', 123])
    t('混合入参只对有效字符串计数（1 次合并请求）', fetchCount === 1, `实际 ${fetchCount} 次`)
  }

  console.log('\n[4] 本地敏感词必须先于云端拦截（省一次网络往返）')
  {
    fetchCount = 0
    nextErrcode = 0
    const flags = await cs.checkAIOutputBatch(['赌博平台推荐', '这是一段正常文案'])
    t('命中本地敏感词的项判定为不安全', flags[0] === false, JSON.stringify(flags))
    t('正常项判定为安全', flags[1] === true)
  }

  console.log(`\n${fail === 0 ? '全部通过' : fail + ' 项失败'}\n`)
  process.exit(fail === 0 ? 0 : 1)
})()
