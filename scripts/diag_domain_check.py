"""诊断：微信配置服务器域名时，为什么校验不通过。

微信在保存「request 合法域名」时会做校验。常见校验路径：
  · HTTPS 443 可达 + 证书有效（我们已确认 OK）
  · 部分流程会走 80 端口做归属确认

本脚本只做只读探测，不改任何配置。

用法：python scripts/diag_domain_check.py
"""
import sys
import os
import socket
import ssl
import http.client

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

DOMAIN = "api.ddntqts.cn"
EXPECT_IP = "47.102.152.63"


def probe_443():
    print("  [443 HTTPS]")
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((DOMAIN, 443), timeout=15) as sock:
            with ctx.wrap_socket(sock, server_hostname=DOMAIN) as ss:
                cert = ss.getpeercert()
                proto = ss.version()
                print("     协议: %s" % proto)
                cn = dict(x[0] for x in cert["subject"]).get("commonName")
                print("     证书 CN: %s  %s" % (cn, "OK" if cn == DOMAIN else "!! 与域名不一致"))
                print("     有效期至: %s" % cert["notAfter"])
        conn = http.client.HTTPSConnection(DOMAIN, 443, timeout=15)
        conn.request("GET", "/health")
        r = conn.getresponse()
        body = r.read(160).decode("utf-8", "replace")
        print("     GET /health -> %d  %s" % (r.status, body[:90]))
        conn.close()
        return True
    except Exception as e:
        print("     !! 失败: %s" % e)
        return False


def probe_80():
    print("  [80 HTTP]  <- 微信可能用它做归属校验")
    try:
        conn = http.client.HTTPConnection(DOMAIN, 80, timeout=15)
        conn.request("GET", "/", headers={"Host": DOMAIN})
        r = conn.getresponse()
        body = r.read(300).decode("utf-8", "replace")
        server = r.getheader("Server") or "(无)"
        print("     HTTP %d  Server: %s" % (r.status, server))
        head = body.strip().split("\n")[0][:80]
        print("     首行: %s" % head)
        # 判断这是不是我们的后端
        is_ours = "mianba" in body.lower() or '"code":0' in body or "面试" in body
        print("     是否本项目的服务: %s" % ("是" if is_ours else "**不是** <- 可能是别的站点"))
        conn.close()
        return is_ours
    except Exception as e:
        print("     !! 失败: %s" % e)
        return False


def probe_dns():
    print("  [DNS]")
    try:
        ips = sorted({ai[4][0] for ai in socket.getaddrinfo(DOMAIN, None)})
        print("     解析: %s" % ", ".join(ips))
        print("     与预期服务器一致: %s" % ("是" if EXPECT_IP in ips else "**否**"))
        return EXPECT_IP in ips
    except Exception as e:
        print("     !! 失败: %s" % e)
        return False


def main():
    print("\n==== 域名校验诊断：%s ====\n" % DOMAIN)
    dns_ok = probe_dns()
    print("")
    tls_ok = probe_443()
    print("")
    p80_ours = probe_80()

    print("\n==== 结论 ====")
    print("  DNS 正确      : %s" % ("是" if dns_ok else "否"))
    print("  HTTPS 可用    : %s" % ("是" if tls_ok else "否"))
    print("  80 端口是本项目: %s" % ("是" if p80_ours else "否（微信若走 80 校验会失败）"))
    print("")
    if dns_ok and tls_ok and not p80_ours:
        print("  !! 80 端口返回的不是本项目内容 —— 这很可能是微信校验不通过的原因。")
        print("     需要让 Nginx 也监听 80，并按 server_name 把 api.ddntqts.cn 分流到后端。")
    elif dns_ok and tls_ok and p80_ours:
        print("  服务端三项全通过。若微信仍不让配置，多半是「备案未满 24 小时」的限制，等满即可。")
    print("")


if __name__ == "__main__":
    main()
