"""上传 DNS 验证 hook 并启动 certbot（非交互，后台运行）。

流程：
  1. 上传 certbot_dns_hook.sh 到服务器
  2. 后台启动 certbot（用 --manual-auth-hook），它会调用 hook 并等待
  3. 我们从服务器读出需要添加的 TXT 值，打印给用户
  4. 用户去阿里云加 TXT 记录
  5. 用户确认后，跑 certbot_dns_step3.py 创建放行标记，certbot 继续完成验证

用法：python scripts/certbot_dns_step2.py
"""
import sys
import os
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect

DOMAIN = "api.ddntqts.cn"
HOOK_REMOTE = "/opt/mianba-ai/certbot_dns_hook.sh"
VALUE_FILE = "/tmp/mianba-acme-txt-value"
LOG_FILE = "/tmp/mianba-acme-hook.log"
CERTBOT_LOG = "/tmp/mianba-certbot.log"

EMAIL = os.environ.get("CERTBOT_EMAIL", "admin@ddntqts.cn")


def main():
    print("\n==== 启动 certbot（DNS-01，后台）====\n")
    ssh, run = connect()
    sftp = ssh.open_sftp()

    # 1. 上传 hook
    local_hook = os.path.join(os.path.dirname(os.path.abspath(__file__)), "certbot_dns_hook.sh")
    sftp.put(local_hook, HOOK_REMOTE)
    run("chmod +x %s" % HOOK_REMOTE, timeout=20)
    out, _ = run("ls -la %s" % HOOK_REMOTE, timeout=20)
    print("  已上传 hook: %s" % out.strip().split("\n")[0])

    # 2. 清理上一轮残留
    run("rm -f %s %s %s /tmp/mianba-acme-txt-ready" % (VALUE_FILE, LOG_FILE, CERTBOT_LOG), timeout=20)

    # 3. 后台启动 certbot
    #    --manual --preferred-challenges dns 配合 --manual-auth-hook
    #    --manual-public-ip-logging-ok 已废弃，不需要
    certbot_cmd = (
        "nohup certbot certonly --manual --preferred-challenges dns "
        "--manual-auth-hook %s "
        "-d %s "
        "--agree-tos -m %s --no-eff-email "
        "--non-interactive "
        "> %s 2>&1 & echo STARTED_PID=$!"
    ) % (HOOK_REMOTE, DOMAIN, EMAIL, CERTBOT_LOG)

    out, err = run(certbot_cmd, timeout=30)
    print("  启动结果: %s" % (out or err).strip()[:120])

    # 4. 等 hook 写出 TXT 值
    print("\n  等待 certbot 生成 TXT 值", end="", flush=True)
    value = ""
    for _ in range(24):   # 最多等 2 分钟
        time.sleep(5)
        print(".", end="", flush=True)
        out, _ = run("cat %s 2>/dev/null || echo __NOT_YET__" % VALUE_FILE, timeout=15)
        v = out.strip()
        if v and v != "__NOT_YET__":
            value = v
            break
    print("")

    if value:
        print("\n" + "=" * 66)
        print("  ✅ 请到阿里云 DNS 添加下面这条 TXT 记录")
        print("=" * 66)
        print("")
        print("     记录类型 : TXT")
        print("     主机记录 : _acme-challenge.api")
        print("     记录值   : %s" % value)
        print("     TTL      : 10 分钟（或最短）")
        print("")
        print("=" * 66)
        print("")
        print("  ⚠️ 注意：主机记录填 `_acme-challenge.api`")
        print("     （阿里云会自动补全成 _acme-challenge.api.ddntqts.cn）")
        print("")
        print("  加完后回我「TXT 加好了」，我会验证并让 certbot 继续。")
        print("")
    else:
        print("\n  ⚠️ 未能读到 TXT 值，certbot 日志如下：\n")
        out, _ = run("tail -30 %s" % CERTBOT_LOG, timeout=20)
        print(out)
        out, _ = run("cat %s 2>/dev/null" % LOG_FILE, timeout=15)
        print("  --- hook 日志 ---\n%s" % out)

    sftp.close()
    try:
        ssh.close()
    except Exception:
        pass


if __name__ == "__main__":
    main()
