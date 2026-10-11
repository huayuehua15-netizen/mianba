"""装 Nginx + 配置 443 HTTPS 反代到后端（api.ddntqts.cn）。

设计要点（每条都有原因，不要随意改）：
  1. **只监听 443，绝不开 80** —— 服务器 80 端口被另一个项目
     inkverse-frontend 的容器占用，抢 80 会让那个项目下线。
  2. **proxy_buffering off** —— 面试回答走 SSE 流式；开启缓冲会导致
     AI 的逐字输出被攒到最后一并吐出（打字机效果消失、且可能超时）。
  3. **不能覆盖 default_server** —— 只按 server_name 匹配 api.ddntqts.cn，
     其他域名的流量（如 inkverse）不受影响。
  4. 保留 X-Forwarded-For/Proto —— 后端 TRUST_PROXY=1 时靠它取真实 IP，
     否则限流会把所有用户算成 127.0.0.1 一个人。

用法：python scripts/setup_nginx_tls.py
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect

DOMAIN = "api.ddntqts.cn"
SITE = "/etc/nginx/sites-available/%s.conf" % DOMAIN
ENABLED = "/etc/nginx/sites-enabled/%s.conf" % DOMAIN

NGINX_CONF = """# 面霸AI — %(domain)s 反向代理（HTTPS -> 本机 3100）
#
# 生成自 scripts/setup_nginx_tls.py，改动请同步脚本。
#
# 只监听 443：本机 80 端口由 inkverse-frontend 容器占用，
# 占 80 会让那个项目下线。HTTPS 不需要 80 也能正常工作
# （证书已用 DNS-01 签发，不依赖 HTTP 验证）。
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name %(domain)s;

    # 证书（Let's Encrypt，certbot 自动续期）
    ssl_certificate     /etc/letsencrypt/live/%(domain)s/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/%(domain)s/privkey.pem;

    # 微信要求 TLS 1.2+；同时兼容只支持 1.2 的旧安卓机型
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers off;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;

    # 安全响应头
    add_header X-Content-Type-Options nosniff;
    add_header X-Frame-Options DENY;

    # 请求体上限：ASR 语音上传 base64 可达 ~1.3MB，留足余量
    client_max_body_size 6m;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;

        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # SSE 流式回答必需：不缓冲、不缓存、长超时
        # 否则 AI 的逐字输出会被攒着一次性吐出，打字机效果失效
        proxy_buffering      off;
        proxy_cache          off;
        proxy_request_buffering off;
        proxy_read_timeout   300s;
        proxy_send_timeout   300s;

        # SSE 需要保持长连接
        proxy_set_header Connection "";
    }

    # 健康检查不记日志（避免刷满 access.log）
    location = /health {
        proxy_pass http://127.0.0.1:3100/health;
        proxy_set_header Host $host;
        access_log off;
    }
}
"""


def main():
    print("\n==== 安装 Nginx 并配置 %s（HTTPS -> 3100）====\n" % DOMAIN)
    ssh, run = connect()

    steps = [
        ("更新 apt 索引", "apt-get update -qq", 180),
        ("安装 nginx", "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx", 300),
        ("固定 nginx 版本", "nginx -v 2>&1", 30),
    ]
    for label, cmd, t in steps:
        print("  [%s] ..." % label, end=" ", flush=True)
        out, err = run(cmd, timeout=t)
        txt = (out or err).strip().split("\n")[-1][:90] if (out or err).strip() else "OK"
        print(txt)

    # 写入站点配置
    print("\n  写入站点配置 ...", end=" ", flush=True)
    sftp = ssh.open_sftp()
    with sftp.open(SITE, "w") as f:
        f.write(NGINX_CONF % {"domain": DOMAIN})
    sftp.close()
    print("OK")

    # ⚠️ 关键：必须先禁用 Nginx 自带的 default 站点。
    # 它默认是 `listen 80 default_server`，而 80 已被 inkverse-frontend 容器占用。
    # 不禁用的话 nginx 启动会因 "Address already in use" 直接失败 ——
    # 而失败信息只在日志里，表现为"装了 nginx 但 443 还是不通"，很难查。
    print("  禁用自带 default 站点（它要占 80，已被 inkverse 占用）...", end=" ", flush=True)
    out, err = run(
        "rm -f /etc/nginx/sites-enabled/default; "
        "ls -1 /etc/nginx/sites-enabled/ 2>/dev/null | tr '\\n' ' '",
        timeout=30
    )
    print("sites-enabled: %s" % (out.strip() or "(空)"))

    # 顺带确认没有别的配置在抢 443
    print("  检查是否有其他 443 配置 ...", end=" ", flush=True)
    out, _ = run("grep -rl 'listen.*443' /etc/nginx/ 2>/dev/null | tr '\\n' ' ' || echo NONE", timeout=30)
    print(out.strip()[:120] or "(无)")

    # 启用站点
    print("  启用站点 ...", end=" ", flush=True)
    out, err = run("ln -sf %s %s && echo OK" % (SITE, ENABLED), timeout=20)
    print(out.strip() or err.strip())

    # 检测配置语法（nginx -t 在 80 被占时也可能报错，先看结果）
    print("  测试配置语法 ...", end=" ", flush=True)
    out, err = run("nginx -t 2>&1", timeout=30)
    combined = (out or "") + (err or "")
    print(combined.strip().split("\n")[-1][:110] if combined.strip() else "OK")

    if "successful" not in combined:
        print("\n  ⚠️ nginx -t 未通过，完整输出：\n")
        print(combined)
        print("\n  ⚠️ 未启动 nginx，避免影响现有服务。")
        try:
            ssh.close()
        except Exception:
            pass
        return

    # 启动/重载
    print("  启动 Nginx ...", end=" ", flush=True)
    out, err = run("systemctl enable nginx >/dev/null 2>&1; systemctl restart nginx 2>&1; sleep 2; systemctl is-active nginx", timeout=60)
    print(out.strip() or err.strip())

    print("\n  监听状态：")
    out, _ = run("ss -lntp 2>/dev/null | grep -E ':(80|443) '", timeout=20)
    for line in out.strip().split("\n"):
        print("     " + line[:105])

    try:
        ssh.close()
    except Exception:
        pass
    print("\n==== Nginx 配置完成 ====\n")


if __name__ == "__main__":
    main()
