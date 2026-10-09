# -*- coding: utf-8 -*-
"""统计线上题库的难度分布，量化「难度选择是否真的影响出题」。只读。"""
import os, sys

sys.stdout.reconfigure(encoding="utf-8")

# 凭据统一从 scripts/.deploy.env 读取（该文件已被 .gitignore 忽略，不进版本库）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from deploy_config import connect  # noqa: E402

ssh, _remote = connect()

def run(cmd, timeout=90):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip()

script = '''
const db = db.getSiblingDB('mianba_ai');
const positions = db.positions.find({}, {name:1}).toArray();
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

print('岗位 | easy | medium | hard | 合计 | hard占比');
Object.keys(byPos).sort().forEach(name => {
  const v = byPos[name];
  const total = v.easy + v.medium + v.hard;
  const pct = total ? Math.round(v.hard / total * 100) : 0;
  print(name + ' | ' + v.easy + ' | ' + v.medium + ' | ' + v.hard + ' | ' + total + ' | ' + pct + '%');
});

// 全库汇总
const all = db.positionquestions.aggregate([
  { $group: { _id: '$difficulty', n: { $sum: 1 } } }
]).toArray();
print('');
print('=== 全库难度分布 ===');
all.forEach(r => print(r._id + ': ' + r.n));
'''

sftp = ssh.open_sftp()
with sftp.open("/tmp/diff_stat.js", "w") as f:
    f.write(script)
sftp.close()

run("docker cp /tmp/diff_stat.js mianba-mongo:/tmp/diff_stat.js")
out, err = run("docker exec mianba-mongo mongosh --quiet /tmp/diff_stat.js")
print(out)
if err: print("stderr:", err[:400])

run("rm -f /tmp/diff_stat.js; docker exec mianba-mongo rm -f /tmp/diff_stat.js")
ssh.close()
