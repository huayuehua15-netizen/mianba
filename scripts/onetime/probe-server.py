# -*- coding: utf-8 -*-
"""连上服务器，摸清面霸AI后端的部署方式：目录、容器、Mongo库地址。只读，不改任何东西。"""
import paramiko, sys

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
for attempt in range(5):
    try:
        ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)
        break
    except Exception as e:
        print(f"connect {attempt+1} fail: {e}")
        if attempt == 4: sys.exit(1)

def run(cmd, timeout=60):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip(), i.channel.recv_exit_status()

print("=== 找面霸相关目录 ===")
out,_,_ = run("find / -maxdepth 4 -type d -iname '*mianba*' 2>/dev/null; ls /home/admin 2>/dev/null; ls /root 2>/dev/null")
print(out or "(未找到)")

print("\n=== 找面霸后端进程 ===")
out,_,_ = run("ps aux | grep -iE 'mianba|3100' | grep -v grep")
print(out or "(无进程)")

print("\n=== docker 容器 ===")
out,_,_ = run("docker ps --format '{{.Names}} | {{.Image}} | {{.Ports}}'")
print(out or "(无docker或无容器)")

print("\n=== 3100 端口 ===")
out,_,_ = run("ss -tlnp | grep 3100")
print(out or "(未监听3100)")

print("\n=== pm2 进程 ===")
out,_,_ = run("pm2 list 2>/dev/null || echo '(无pm2)'")
print(out)

ssh.close()
