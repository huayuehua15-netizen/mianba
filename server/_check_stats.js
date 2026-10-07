const mongoose = require('mongoose')
const cfg = require('/opt/mianba-ai/server/src/config')
const uri = cfg.mongodb.uri || process.env.MONGODB_URI
console.log('URI:', String(uri || '').replace(/:[^:@]+@/, ':***@'))

async function main() {
  await mongoose.connect(uri)
  const ScoreReport = require('/opt/mianba-ai/server/src/models/ScoreReport')
  const Interview = require('/opt/mianba-ai/server/src/models/Interview')

  const reps = await ScoreReport.find({}).lean()
  console.log('\n=== 报告总数:', reps.length, '===')

  const degraded = reps.filter(r => r.scoring_degraded)
  console.log('降级报告(scoring_degraded=true):', degraded.length)

  const zeroNonDegraded = reps.filter(r => !r.scoring_degraded && !(r.total_score > 0))
  console.log('非降级但 total_score<=0:', zeroNonDegraded.length)

  const valid = reps.filter(r => !r.scoring_degraded)
  const avgValid = valid.length ? valid.reduce((s, r) => s + (r.total_score || 0), 0) / valid.length : 0
  console.log('\n后端 getStats 实际口径(排除降级)平均分:', Math.round(avgValid * 10) / 10)

  const avgAll = reps.length ? reps.reduce((s, r) => s + (r.total_score || 0), 0) / reps.length : 0
  console.log('若把降级报告也算进平均分:', Math.round(avgAll * 10) / 10)

  console.log('\n=== 全部报告明细 ===')
  reps.forEach(r => {
    console.log(' ', String(r._id).slice(-6), 'score=', r.total_score, 'grade=', r.grade, 'degraded=', !!r.scoring_degraded, 'uid=', String(r.user_id).slice(-6))
  })

  // 按用户分组复算，看每个用户的平均分
  console.log('\n=== 按用户分组 ===')
  const byUser = {}
  reps.forEach(r => {
    const k = String(r.user_id)
    if (!byUser[k]) byUser[k] = []
    byUser[k].push(r)
  })
  Object.entries(byUser).forEach(([uid, list]) => {
    const ok = list.filter(r => !r.scoring_degraded)
    const avg = ok.length ? ok.reduce((s, r) => s + (r.total_score || 0), 0) / ok.length : 0
    console.log('user', uid.slice(-6), '报告', list.length, '有效', ok.length, '平均分', Math.round(avg * 10) / 10)
  })

  await mongoose.disconnect()
  process.exit(0)
}

main().catch(e => { console.log('ERR', e.message); process.exit(1) })
