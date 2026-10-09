# -*- coding: utf-8 -*-
"""查看线上后端部署结构：Dockerfile、docker-compose、代码来源。只读。"""
import os, sys

sys.stdout.reconfigure(encoding="utf-8")

# 凭据统一从 scripts/.deploy.env 读取（该文件已被 .gitignore 忽略，不进版本库）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from deploy_config import connect  # noqa: E402

ssh, _remote = connect()

def run(cmd, timeout=60):
    i, o, e = ssh.exec_command(cmd, timeout=timeout)
    return o.read().decode("utf-8","replace").strip(), e.read().decode("utf-8","replace").strip()

print("=== Dockerfile ===")
out, _ = run("cat /opt/mianba-ai/Dockerfile")
print(out)

print("\n=== docker-compose 文件位置 ===")
out, _ = run("find / -maxdepth 4 -name 'docker-compose*' -path '*mianba*' 2>/dev/null; find / -maxdepth 3 -name 'docker-compose*' 2>/dev/null | head -5")
print(out)

print("\n=== 宿主 src 结构 ===")
out, _ = run("ls -la /opt/mianba-ai/src/")
print(out)

print("\n=== 宿主是否是 git 仓库 ===")
out, _ = run("cd /opt/mianba-ai && git remote -v 2>/dev/null && git log --oneline -3 2>/dev/null || echo '(非git)'")
print(out)

print("\n=== 容器内 src 结构 ===")
out, _ = run("docker exec mianba-app ls -la /app/src/")
print(out)

print("\n=== 容器启动命令 ===")
out, _ = run("docker inspect mianba-app --format '{{json .Config.Cmd}}'")
print(out)

ssh.close()
