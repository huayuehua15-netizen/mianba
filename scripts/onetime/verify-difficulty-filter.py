# -*- coding: utf-8 -*-
"""验证难度筛选效果：统计各岗位在三个难度下可抽到的题量。只读。"""
import paramiko, sys

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)

def run(cmd, timeout=90):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip()

script = '''
const db = db.getSiblingDB('mianba_ai');
const positions = db.positions.find({}, {name:1}).sort({sort_order:1}).toArray();
const nameMap = {};
positions.forEach(p => nameMap[p._id.toString()] = p.name);

const agg = db.positionquestions.aggregate([
  { $group: { _id: { pid: '$position_id', d: '$difficulty' }, n: { $sum: 1 } } }
]).toArray();

const byPos = {};
agg.forEach(r => {
  const name = nameMap[r._id.pid.toString()] || '?';
  byPos[name] = byPos[name] || { easy: 0, medium: 0, hard: 0 };
  byPos[name][r._id.d] = r.n;
});

// 模拟：选某难度时，抽到「难度匹配」题目的概率（新逻辑下应为 100%，除非该难度无题）
print('岗位 | 选简单可抽 | 选中等可抽 | 选困难可抽 | 困难档是否够用');
let noHard = [];
Object.keys(byPos).sort().forEach(name => {
  const v = byPos[name];
  const okHard = v.hard >= 3;
  if (v.hard === 0) noHard.push(name);
  print(name + ' | ' + v.easy + ' | ' + v.medium + ' | ' + v.hard + ' | ' + (okHard ? '够' : (v.hard === 0 ? '无难题(回落)' : '偏少')));
});
print('');
print('hard 题为 0 的岗位（选「困难」时会回落到不筛难度并记日志）:');
print(noHard.length ? noHard.join('、') : '无');
'''

sftp = ssh.open_sftp()
with sftp.open("/tmp/diff_filter.js", "w") as f:
    f.write(script)
sftp.close()
run("docker cp /tmp/diff_filter.js mianba-mongo:/tmp/diff_filter.js")
out, err = run("docker exec mianba-mongo mongosh --quiet /tmp/diff_filter.js")
print(out)
if err: print("stderr:", err[:400])
run("rm -f /tmp/diff_filter.js; docker exec mianba-mongo rm -f /tmp/diff_filter.js")
ssh.close()
