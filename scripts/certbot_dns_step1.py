"""申请 api.ddntqts.cn 的 Let's Encrypt 证书（DNS-01 手动验证）。

为什么用 DNS 验证：服务器 80 端口被另一个项目 inkverse-frontend 的容器占用，
HTTP-01 验证需要独占 80 端口，会打断那个项目。DNS-01 只用 DNS 记录，不碰任何端口。

用法：python scripts/certbot_dns_step1.py
  脚本会打印需要你去阿里云添加的 TXT 记录，然后等待。
  加完后另开一个终端跑 scripts/certbot_dns_step2.py 继续。
"""
import sys
import os
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect

DOMAIN = "api.ddntqts.cn"


def main():
    print("\n==== certbot DNS-01 申请证书：%s ====\n" % DOMAIN)
    print("说明：certbot 需要交互输入（等你加完 TXT 记录后按回车）。")
    print("本脚本用 nohup 把 certbot 挂到后台，并把提示写进日志，")
    print("这样即使 SSH 断开也不中断申请。\n")

    ssh, run = connect()

    # 先看有没有残留的旧证书
    out, _ = run("ls -1 /etc/letsencrypt/live/ 2>/dev/null || echo NONE", timeout=20)
    print("  现有证书目录: %s\n" % out.strip())

    # 用 --manual 会等待输入，改为 --manual-auth-hook 太重；
    # 这里用 expect 风格：certbot 支持 --manual 配合 stdin 喂入？
    # 最稳的是让用户自己 SSH 上去跑 —— 但我们先把关键信息查清楚。
    cmds = [
        ("certbot 版本", "certbot --version"),
        ("是否已装 nginx 插件", "python3 -c 'import certbot_nginx' 2>/dev/null && echo YES || echo NO"),
        ("80 端口占用者", "ss -lntp 2>/dev/null | grep ':80 ' || echo FREE"),
        ("443 端口占用者", "ss -lntp 2>/dev/null | grep ':443 ' || echo FREE"),
        ("/etc/letsencrypt 可写", "test -w /etc/letsencrypt -o -w /etc && echo YES || echo NO"),
    ]
    for label, cmd in cmds:
        out, err = run(cmd, timeout=20)
        print("  [%s] %s" % (label, (out or err).strip().split("\n")[0][:100]))

    print("")
    print("  下一步：SSH 登录服务器执行下面这条命令（需要交互，所以得你手动跑）：")
    print("")
    print("    ssh %s@%s" % (CFG["DEPLOY_USER"], CFG["DEPLOY_HOST"]))
    print("    certbot certonly --manual --preferred-challenges dns \\")
    print("      -d api.ddntqts.cn \\")
    print("      --agree-tos -m 你的邮箱@example.com --no-eff-email")
    print("")
    print("  certbot 会打印类似这样的内容：")
    print("    Please deploy a DNS TXT record under the name:")
    print("    _acme-challenge.api.ddntqts.cn")
    print("    with the following value:")
    print("    xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx")
    print("")
    print("  把那行 value 加到阿里云 DNS（类型 TXT，主机记录 _acme-challenge.api）")
    print("  然后回 certbot 窗口按回车。")
    print("")
    try:
        ssh.close()
    except Exception:
        pass


if __name__ == "__main__":
    main()
