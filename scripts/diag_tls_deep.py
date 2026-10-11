"""深度诊断：微信「服务器域名」保存失败的可能原因（只读）。

诊断项（都是微信明确要求、或能客观验证的）：
  1. 证书信任链是否完整（微信要求"信任链完整"）
  2. Nginx 是否发送了中间证书
  3. 是否只支持 TLS1.2+（微信要求）
  4. 是否存在 HTTP/2、SNI、ALPN 等兼容问题
  5. 证书 SAN 是否包含该域名
  6. 443 是否对所有 IP 可达（不只本机）

用法：python scripts/diag_tls_deep.py
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import connect

DOMAIN = "api.ddntqts.cn"

CHECKS = [
    ("证书链（s_client 看到的证书张数）",
     "echo | openssl s_client -connect %s:443 -servername %s 2>/dev/null | grep -c 'BEGIN CERTIFICATE'" % (DOMAIN, DOMAIN)),

    ("Verify 结果（0 = 链完整且可信）",
     "echo | openssl s_client -connect %s:443 -servername %s 2>/dev/null | grep 'Verify return code'" % (DOMAIN, DOMAIN)),

    ("证书链层级",
     "echo | openssl s_client -connect %s:443 -servername %s -showcerts 2>/dev/null | grep -E '^ *[0-9]+ s:' | head -5" % (DOMAIN, DOMAIN)),

    ("证书 SAN（必须含该域名）",
     "echo | openssl s_client -connect %s:443 -servername %s 2>/dev/null | openssl x509 -noout -ext subjectAltName 2>/dev/null | tail -2" % (DOMAIN, DOMAIN)),

    ("支持的 TLS 版本",
     "echo | openssl s_client -connect %s:443 -servername %s 2>/dev/null | grep -E 'Protocol|Cipher' | head -2" % (DOMAIN, DOMAIN)),

    ("ALPN / HTTP2 协商",
     "echo | openssl s_client -connect %s:443 -servername %s -alpn h2,http/1.1 2>/dev/null | grep -i 'ALPN' | head -2" % (DOMAIN, DOMAIN)),

    ("Nginx 是否配置了完整链文件",
     "grep -n 'ssl_certificate' /etc/nginx/sites-enabled/*.conf"),

    ("fullchain.pem 含几张证书",
     "grep -c 'BEGIN CERTIFICATE' /etc/letsencrypt/live/%s/fullchain.pem" % DOMAIN),

    ("chain.pem 含几张证书",
     "grep -c 'BEGIN CERTIFICATE' /etc/letsencrypt/live/%s/chain.pem" % DOMAIN),

    ("Nginx 错误日志尾部",
     "tail -5 /var/log/nginx/error.log 2>/dev/null || echo EMPTY"),

    ("443 是否有防火墙限制",
     "iptables -L INPUT -n 2>/dev/null | grep -E '443|DROP|REJECT' | head -5 || echo NO_IPTABLES"),
]


def main():
    print("\n==== TLS 深度诊断：%s ====\n" % DOMAIN)
    ssh, run = connect()
    for label, cmd in CHECKS:
        print("  [%s]" % label)
        try:
            out, err = run(cmd, timeout=40)
            text = (out or "").strip() or (err or "").strip() or "(空)"
            for line in text.split("\n")[:6]:
                print("     " + line.strip()[:130])
        except Exception as e:
            print("     查询失败: %s" % e)
        print("")
    try:
        ssh.close()
    except Exception:
        pass
    print("==== 诊断结束 ====\n")


if __name__ == "__main__":
    main()
