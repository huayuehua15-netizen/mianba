"""只读探测：服务器上为 HTTPS 上线准备了什么（不修改任何东西）。

connect() 返回 (ssh, run) 二元组，run(cmd) -> (stdout, stderr)。

用法：python scripts/probe_server_tls.py
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect

CMDS = [
    ("系统版本", "cat /etc/os-release | head -2"),
    ("Nginx", "command -v nginx >/dev/null 2>&1 && nginx -v 2>&1 || echo NOT_INSTALLED"),
    ("Nginx 运行中", "systemctl is-active nginx 2>/dev/null || echo NOT_RUNNING"),
    ("certbot", "command -v certbot >/dev/null 2>&1 && certbot --version 2>&1 || echo NOT_INSTALLED"),
    ("80 端口", "ss -lntp 2>/dev/null | grep ':80 ' || echo FREE"),
    ("443 端口", "ss -lntp 2>/dev/null | grep ':443 ' || echo FREE"),
    ("3100 端口", "ss -lntp 2>/dev/null | grep ':3100 ' || echo NOT_LISTENING"),
    ("已签证书", "ls -1 /etc/letsencrypt/live/ 2>/dev/null || echo NO_CERTS"),
    ("docker 容器", "docker ps --format '{{.Names}} | {{.Ports}}' 2>/dev/null || echo NO_DOCKER"),
    ("后端 .env", "ls -la /opt/mianba-ai/.env 2>/dev/null || echo NOT_FOUND"),
    ("后端目录", "ls -1 /opt/mianba-ai/ 2>/dev/null"),
    ("防火墙", "ufw status 2>/dev/null | head -6 || firewall-cmd --list-ports 2>/dev/null || echo NO_FW"),
]


def main():
    print("\n==== 探测服务器 %s（只读，不改动）====\n" % CFG["DEPLOY_HOST"])
    ssh, run = connect()
    for label, cmd in CMDS:
        try:
            out, err = run(cmd, timeout=25)
            text = (out or "").strip() or (err or "").strip() or "(空)"
            lines = [l for l in text.split("\n") if l.strip()]
            print("  [%s]" % label)
            for line in lines[:6]:
                print("     " + line[:110])
        except Exception as e:
            print("  [%s] 查询失败: %s" % (label, e))
        print("")
    try:
        ssh.close()
    except Exception:
        pass
    print("==== 探测结束 ====\n")


if __name__ == "__main__":
    main()
