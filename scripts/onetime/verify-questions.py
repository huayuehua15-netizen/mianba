# -*- coding: utf-8 -*-
"""验证线上题库题量（集合名 positionquestions）。只读。"""
import os, sys

sys.stdout.reconfigure(encoding="utf-8")

# 凭据统一从 scripts/.deploy.env 读取（该文件已被 .gitignore 忽略，不进版本库）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from deploy_config import connect  # noqa: E402

ssh, _remote = connect()

def run(cmd, timeout=60):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip()

out, _ = run('docker exec mianba-mongo mongosh --quiet --eval "db.getSiblingDB(\'mianba_ai\').positionquestions.countDocuments()"')
print("题库总数:", out)

out, _ = run('''docker exec mianba-mongo mongosh --quiet --eval "db.getSiblingDB('mianba_ai').positionquestions.aggregate([{$lookup:{from:'positions',localField:'position_id',foreignField:'_id',as:'p'}},{$unwind:'$p'},{$group:{_id:'$p.name',n:{$sum:1}}},{$sort:{'_id':1}}]).toArray().map(x=>x._id+'='+x.n).join(' | ')"''')
print("每岗位题量:")
print(out)

# 抽查一道新岗位的题
out, _ = run('''docker exec mianba-mongo mongosh --quiet --eval "db.getSiblingDB('mianba_ai').positionquestions.aggregate([{$lookup:{from:'positions',localField:'position_id',foreignField:'_id',as:'p'}},{$unwind:'$p'},{$match:{'p.name':'AI Agent开发'}}]).limit(2).toArray().map(x=>x.question).join(' || ')"''')
print("\nAI Agent开发 抽样题:")
print(out)

ssh.close()
