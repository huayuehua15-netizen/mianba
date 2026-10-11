"""查清 Nginx 为什么尝试绑 80（只读）。

背景：/var/log/nginx/error.log 里有
  [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)
  [emerg] still could not bind()
说明某个配置文件里还有 `listen 80`。80 被 inkverse 的 docker-proxy 占着。
Nginx 目前 443 能用，但处于"部分启动失败"状态 —— 这可能在微信校验时表现为异常。

用法：python scripts/diag_nginx_80.py
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import connect

CHECKS = [
    ("所有含 listen 80 的配置文件",
     "grep -rn 'listen.*80' /etc/nginx/nginx.conf /etc/nginx/sites-enabled/ /etc/nginx/sites-available/ /etc/nginx/conf.d/ 2>/dev/null || echo NONE"),

    ("sites-available/default 是否存在",
     "ls -la /etc/nginx/sites-available/ 2>/dev/null"),

    ("nginx.conf 里的 include 指令",
     "grep -n 'include' /etc/nginx/nginx.conf | head -10"),

    ("nginx.conf 头部的 http 块内容",
     "sed -n '/^http/,/^}/p' /etc/nginx/nginx.conf | grep -nE 'listen|server_name|include' | head -20"),

    ("nginx 主进程与工作进程",
     "ps aux | grep '[n]ginx' | head -5"),

    ("nginx master 的配置文件",
     "nginx -t 2>&1"),

    ("443 当前是否正常服务",
     "curl -s -o /dev/null -w '%{http_code}' -m 8 https://api.ddntqts.cn/health"),

    ("错误日志最近 20 行（含时间）",
     "tail -20 /var/log/nginx/error.log 2>/dev/null || echo EMPTY"),
]


def main():
    print("\n==== 排查 Nginx 的 80 端口冲突 ====\n")
    ssh, run = connect()
    for label, cmd in CHECKS:
        print("  [%s]" % label)
        try:
            out, err = run(cmd, timeout=40)
            text = (out or "").strip() or (err or "").strip() or "(空)"
            for line in text.split("\n")[:12]:
                print("     " + line.strip()[:135])
        except Exception as e:
            print("     失败: %s" % e)
        print("")
    try:
        ssh.close()
    except Exception:
        pass
    print("==== 结束 ====\n")


if __name__ == "__main__":
    main()
