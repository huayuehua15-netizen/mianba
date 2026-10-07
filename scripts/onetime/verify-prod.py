# -*- coding: utf-8 -*-
"""验证线上库与接口：题库集合、题量、岗位接口返回。只读。"""
import paramiko, sys, json, urllib.request

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)

def run(cmd, timeout=60):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip()

# 列出所有集合
out, _ = run('docker exec mianba-mongo mongosh --quiet --eval "db.getSiblingDB(\'mianba_ai\').getCollectionNames().join(\', \')"')
print("库集合:", out)

# position_question 集合题量
out, _ = run('docker exec mianba-mongo mongosh --quiet --eval "db.getSiblingDB(\'mianba_ai\').position_question.countDocuments()"')
print("position_question 题量:", out)

# 每岗位题量（抽样新岗位）
out, _ = run('''docker exec mianba-mongo mongosh --quiet --eval "db.getSiblingDB('mianba_ai').position_question.aggregate([{$group:{_id:'$position_name',n:{$sum:1}}},{$sort:{_id:1}}]).toArray().map(x=>x._id+'='+x.n).join(' | ')"''')
print("每岗位题量:", out)

ssh.close()

# 打线上接口
print("\n=== 线上接口 /positions ===")
try:
    with urllib.request.urlopen("http://47.102.152.63:3100/api/v1/positions", timeout=15) as r:
        data = json.loads(r.read().decode())
    names = [p["name"] for p in data.get("data", [])]
    print("接口岗位数:", len(names))
    print("岗位:", "、".join(names))
except Exception as ex:
    print("接口异常:", ex)
