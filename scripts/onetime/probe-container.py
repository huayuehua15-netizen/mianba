# -*- coding: utf-8 -*-
"""查看 mianba-app 容器内的部署细节：代码目录、是否有 node_modules、当前库岗位数。只读。"""
import paramiko, sys

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)

def run(cmd, timeout=60):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip(), i.channel.recv_exit_status()

print("=== /opt/mianba-ai 宿主目录 ===")
out,_,_ = run("ls -la /opt/mianba-ai")
print(out)

print("\n=== 容器内工作目录 ===")
out,_,_ = run("docker exec mianba-app sh -c 'pwd; ls -la'")
print(out)

print("\n=== 容器内是否有种子数据 ===")
out,_,_ = run("docker exec mianba-app sh -c 'ls -la server/src/data/seed/ 2>/dev/null || ls -la src/data/seed/ 2>/dev/null || echo NO_SEED_DIR'")
print(out)

print("\n=== 容器内 node + npm ===")
out,_,_ = run("docker exec mianba-app sh -c 'node -v; npm -v; ls node_modules >/dev/null 2>&1 && echo node_modules_OK || echo no_node_modules'")
print(out)

print("\n=== Mongo 当前岗位数（容器内）===")
out,err,_ = run("docker exec mianba-mongo mongosh --quiet --eval 'db.getSiblingDB(\"mianba_ai\").positions.countDocuments()' 2>&1")
print(out or err)

print("\n=== Mongo 当前岗位名 ===")
out,err,_ = run("docker exec mianba-mongo mongosh --quiet --eval 'db.getSiblingDB(\"mianba_ai\").positions.find({},{name:1,_id:0}).toArray().map(p=>p.name).join(\"、\")' 2>&1")
print(out or err)

ssh.close()
