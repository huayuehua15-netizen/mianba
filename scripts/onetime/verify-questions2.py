# -*- coding: utf-8 -*-
"""用 mapReduce 方式查每岗位题量（避开 $lookup 的 shell 转义问题）。只读。"""
import paramiko, sys

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)

def run(cmd, timeout=90):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip()

# 用 position_id 分组，再人肉映射名称
js = '''
db.getSiblingDB('mianba_ai').positionquestions.aggregate([
  { $group: { _id: '$position_id', n: { $sum: 1 } } },
  { $sort: { n: -1 } }
]).toArray()
'''
out, _ = run(f"docker exec mianba-mongo mongosh --quiet --eval \"{js.replace(chr(10), ' ')}\"")
print("position_id 分组题量:", out[:200])

# 直接用一个脚本文件避免转义
script = '''
const db = db.getSiblingDB('mianba_ai');
const positions = db.positions.find({}, {name:1}).toArray();
const nameMap = {};
positions.forEach(p => nameMap[p._id.toString()] = p.name);
const counts = db.positionquestions.aggregate([
  { $group: { _id: '$position_id', n: { $sum: 1 } } }
]).toArray();
counts.forEach(c => print(nameMap[c._id.toString()] + ' = ' + c.n));
print('TOTAL = ' + db.positionquestions.countDocuments());
'''
sftp = ssh.open_sftp()
with sftp.open("/tmp/count_questions.js", "w") as f:
    f.write(script)
sftp.close()

run("docker cp /tmp/count_questions.js mianba-mongo:/tmp/count_questions.js")
out, err = run("docker exec mianba-mongo mongosh --quiet /tmp/count_questions.js")
print("每岗位题量:")
print(out)
if err: print("stderr:", err[:300])

run("rm -f /tmp/count_questions.js; docker exec mianba-mongo rm -f /tmp/count_questions.js")
ssh.close()
