# -*- coding: utf-8 -*-
"""连上服务器，摸清面霸AI后端的部署方式：目录、容器、Mongo库地址。只读，不改任何东西。"""
import os, sys

sys.stdout.reconfigure(encoding="utf-8")

# 凭据统一从 scripts/.deploy.env 读取（该文件已被 .gitignore 忽略，不进版本库）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from deploy_config import connect  # noqa: E402

# connect() 自带 5 次重试（间隔 8s），无需在此重复实现
ssh, _remote = connect()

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
