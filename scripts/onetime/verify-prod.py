# -*- coding: utf-8 -*-
"""验证线上库与接口：题库集合、题量、岗位接口返回。只读。"""
import json, os, sys, urllib.request

sys.stdout.reconfigure(encoding="utf-8")

# 凭据统一从 scripts/.deploy.env 读取（该文件已被 .gitignore 忽略，不进版本库）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from deploy_config import CFG, connect  # noqa: E402

ssh, _remote = connect()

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
    _api = CFG["DEPLOY_API_BASE"].rstrip("/") or "http://%s:3100/api/v1" % CFG["DEPLOY_HOST"]
    with urllib.request.urlopen(_api + "/positions", timeout=15) as r:
        data = json.loads(r.read().decode())
    names = [p["name"] for p in data.get("data", [])]
    print("接口岗位数:", len(names))
    print("岗位:", "、".join(names))
except Exception as ex:
    print("接口异常:", ex)
