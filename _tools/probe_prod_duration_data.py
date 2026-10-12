# 直接查生产库：InterviewRound 里的 answer_duration_seconds 到底有没有值
# 只读查询，不写任何数据
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from deploy_config import connect, CFG

ssh, run = connect()
MONGO = CFG['DEPLOY_MONGO_CONTAINER']
DB = CFG['DEPLOY_MONGO_DB']

def sh(cmd):
    out, err = run(cmd)
    return (out or '').strip()

def mongo(js):
    # 用 --quiet 去掉连接横幅，只留结果
    cmd = f'docker exec {MONGO} mongosh {DB} --quiet --eval \'{js}\''
    return sh(cmd)

print('=== 1. 集合规模 ===')
print('  interviews      :', mongo('db.interviews.countDocuments({})'))
print('  interviewrounds :', mongo('db.interviewrounds.countDocuments({})'))

print()
print('=== 2. answer_duration_seconds 的分布（关键！）===')
print('  总轮次          :', mongo('db.interviewrounds.countDocuments({})'))
print('  该字段 > 0 的轮次:', mongo('db.interviewrounds.countDocuments({answer_duration_seconds: {$gt: 0}})'))
print('  该字段 = 0 的轮次:', mongo('db.interviewrounds.countDocuments({answer_duration_seconds: 0})'))
print('  该字段不存在的轮次:', mongo('db.interviewrounds.countDocuments({answer_duration_seconds: {$exists: false}})'))

print()
print('=== 3. Interview.duration_seconds（旧口径）合计 ===')
print(mongo('''
db.interviews.aggregate([
  {$match:{status:"completed"}},
  {$group:{_id:null, 场次:{$sum:1}, 总秒:{$sum:"$duration_seconds"}, 平均秒:{$avg:"$duration_seconds"}}}
]).toArray()
'''))

print()
print('=== 4. 每场面试的「轮次作答秒数之和」vs「duration_seconds」对照（前 12 场）===')
print(mongo('''
db.interviews.aggregate([
  {$match:{status:"completed"}},
  {$lookup:{from:"interviewrounds", localField:"_id", foreignField:"interview_id", as:"rounds"}},
  {$project:{
    _id:0,
    pos:"$position_name",
    旧时长_秒:"$duration_seconds",
    旧时长_分:{$round:[{$divide:["$duration_seconds",60]},0]},
    轮次数:{$size:"$rounds"},
    作答秒:{$sum:"$rounds.answer_duration_seconds"},
    作答分:{$round:[{$divide:[{$sum:"$rounds.answer_duration_seconds"},60]},1]}
  }},
  {$sort:{旧时长_秒:-1}},
  {$limit:12}
]).toArray()
'''))

ssh.close()
