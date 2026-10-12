# 部署后：验证生产库在**新口径**下的实际数值（只读）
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
    return sh(f'docker exec {MONGO} mongosh {DB} --quiet --eval \'{js}\'')

print('=== 新口径下每个用户的总时长（上游统计函数将返回的数）===')
print(mongo('''
db.interviews.aggregate([
  {$match:{status:"completed"}},
  {$lookup:{from:"interviewrounds",localField:"_id",foreignField:"interview_id",as:"rounds"}},
  {$project:{
    uid:"$user_id",
    answerSec:{$sum:"$rounds.answer_duration_seconds"},
    wallSec:"$duration_seconds"
  }},
  {$group:{
    _id:"$uid",
    场次:{$sum:1},
    新口径_秒:{$sum:"$answerSec"},
    新口径_分钟:{$round:[{$divide:[{$sum:"$answerSec"},60]},0]},
    旧口径_分钟:{$round:[{$divide:[{$sum:"$wallSec"},60]},0]}
  }}
]).toArray()
'''))

print()
print('=== 是否还有「作答秒数为 0 但墙钟很大」的脏场（新口径会把它们算 0）===')
print(mongo('''
db.interviews.aggregate([
  {$match:{status:"completed"}},
  {$lookup:{from:"interviewrounds",localField:"_id",foreignField:"interview_id",as:"rounds"}},
  {$project:{pos:"$position_name",answerSec:{$sum:"$rounds.answer_duration_seconds"},wallMin:{$round:[{$divide:["$duration_seconds",60]},0]}}},
  {$match:{answerSec:0, wallMin:{$gt:60}}},
  {$sort:{wallMin:-1}},{$limit:5}
]).toArray()
'''))

print()
print('=== 轮次作答秒数分布（新会话是否开始有值）===')
print('  >0 的轮次:', mongo('db.interviewrounds.countDocuments({answer_duration_seconds:{$gt:0}})'))
print('  =0 的轮次:', mongo('db.interviewrounds.countDocuments({answer_duration_seconds:0})'))

ssh.close()
