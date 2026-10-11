"""给后端容器加上 TRUST_PROXY=1（Nginx 前置后必须）。

为什么必须：
  后端 app.js 的全局限流按 req.ip 计数。现在前面多了 Nginx，
  所有请求的来源 IP 都变成 127.0.0.1 —— 不设 TRUST_PROXY，
  全站用户会**共用同一个 IP 的配额**（300/分钟），几个人同时用就会 429。
  开了之后 express 才信任 X-Forwarded-For，取到真实客户端 IP。

  同时 express-rate-limit 会因检测到 XFF 头而打
  ERR_ERL_UNEXPECTED_X_FORWARDED_FOR 警告（不设的话）。

怎么改：
  后端是 docker 容器（mianba-app），.env 在容器里。
  这里采用**最安全的方式**：只追加/替换 TRUST_PROXY 一行，
  其余内容原样保留，并先备份。

用法：python scripts/set_trust_proxy.py [--dry]
"""
import sys
import os
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect

ENV_PATH = "/opt/mianba-ai/.env"
CONTAINER = CFG.get("DEPLOY_APP_CONTAINER", "mianba-app")
DRY = "--dry" in sys.argv


def main():
    print("\n==== 设置后端 TRUST_PROXY=1 ====\n")
    ssh, run = connect()

    print("  1) 容器内 .env 是否已存在 TRUST_PROXY：")
    out, _ = run("docker exec %s sh -c 'grep -n TRUST_PROXY /app/.env || echo NOT_SET'" % CONTAINER, timeout=30)
    print("     %s" % out.strip())

    print("\n  2) 容器内 .env 的 TRUST_PROXY 当前取值（后端实际读到的）：")
    out, _ = run("docker exec %s sh -c 'grep -E \"^(TRUST_PROXY|NODE_ENV|PORT)=\" /app/.env'" % CONTAINER, timeout=30)
    print("     %s" % out.strip().replace("\n", "\n     "))

    print("\n  3) 备份并写入：")
    out, _ = run("docker exec %s sh -c 'cp /app/.env /app/.env.bak.$(date +%%Y%%m%%d_%%H%%M%%S) && ls /app/.env.bak.* | tail -2'" % CONTAINER, timeout=30)
    print("     备份: %s" % out.strip().replace("\n", " | "))

    # 用 sed 原地改：有则替换，无则追加。避免整文件重写（防编码/换行损坏）
    sed_cmd = (
        "docker exec %s sh -c '"
        "if grep -q \"^TRUST_PROXY=\" /app/.env; then "
        "  sed -i \"s|^TRUST_PROXY=.*|TRUST_PROXY=1|\" /app/.env; "
        "else "
        "  printf \"\\n# Nginx 反代在 127.0.0.1（见 scripts/setup_nginx_tls.py）\\nTRUST_PROXY=1\\n\" >> /app/.env; "
        "fi && grep -n TRUST_PROXY /app/.env'"
    ) % CONTAINER

    if DRY:
        print("\n  [dry-run] 将执行：\n     %s\n" % sed_cmd)
    else:
        out, err = run(sed_cmd, timeout=40)
        print("     结果: %s" % (out.strip() or err.strip()))

    if not DRY:
        print("\n  4) 重启容器使配置生效：")
        out, err = run("docker restart %s && echo RESTARTED" % CONTAINER, timeout=180)
        print("     %s" % (out.strip() or err.strip()))
        time.sleep(6)

    print("\n  5) 验证（重启后）：")
    out, _ = run("docker exec %s sh -c 'grep -n TRUST_PROXY /app/.env'" % CONTAINER, timeout=30)
    print("     容器 .env: %s" % out.strip())
    out, _ = run("docker logs --tail 12 %s 2>&1" % CONTAINER, timeout=30)
    interesting = [l for l in out.strip().split("\n") if any(k in l for k in ("trust proxy", "启动成功", "error", "Error", "TRUST"))]
    for l in interesting[-6:]:
        print("     日志: %s" % l[:130])

    try:
        ssh.close()
    except Exception:
        pass
    print("\n==== 完成 ====\n")


if __name__ == "__main__":
    main()
