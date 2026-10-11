"""摘掉我（AI）给 inkverse 埋的隐患：compose 里多余的 443 映射。

背景（诚实的来龙去脉）：
  今晚我给 api.ddntqts.cn 装 Nginx 时只看了 `docker ps`，看到 inkverse 占 80，
  就"避开冲突"只监听 443。但没看 docker-compose.yml —— 那里 frontend 服务
  声明了 `- "443:443"`。
  虽然 inkverse 容器内**只 listen 80**（443 映射是多余的、没在用），
  但一旦有人执行 `docker-compose up`，Docker 会尝试绑定 443 → 与我的 Nginx 冲突
  → 那个项目会起不来。这是我留下的隐患。

本脚本只做一件事：删掉那行多余的 443 映射。
  · 不重建容器（inkverse 零中断，仍 Up）
  · 备份 + YAML 语法校验
  · 不影响 inkverse 的 80（它的实际服务端口）

用法：python scripts/fix_inkverse_443.py
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import connect

COMPOSE = "/home/admin/inkverse/docker-compose.yml"
BACKUP = COMPOSE + ".before-443-removal"


def main():
    print("\n==== 删除 inkverse compose 里多余的 443 映射 ====\n")
    ssh, run = connect()

    # 0. 前置确认：443 确实没被容器使用
    out, _ = run("docker exec inkverse-frontend sh -c 'grep -n listen /etc/nginx/conf.d/default.conf'", timeout=30)
    print("  容器内实际 listen：")
    for line in out.strip().split("\n"):
        if line.strip():
            print("     " + line.strip())
    if "listen 443" in out:
        print("\n  !! 容器内确实在监听 443 —— 不能删映射，中止。")
        ssh.close()
        return
    print("  → 容器内只监听 80，443 映射是多余的，可安全删除。\n")

    steps = []

    # 1. 备份
    out, err = run("cp %s %s && echo OK" % (COMPOSE, BACKUP), timeout=30)
    steps.append(("备份 compose", (out or err).strip()))

    # 2. 只删 frontend 服务块里的 "443:443" 行。
    #    用 awk 限定范围更稳：从 `  frontend:` 到下一个顶层服务定义之间。
    awk = (
        "awk '"
        "/^  [a-zA-Z]/ { inservice = ($0 ~ /^  frontend:/) } "
        "{ if (inservice && $0 ~ /^[[:space:]]*-[[:space:]]*\"443:443\"[[:space:]]*$/) next; print }"
        "' %s > %s.tmp && mv %s.tmp %s && echo OK"
    ) % (COMPOSE, COMPOSE, COMPOSE, COMPOSE)
    out, err = run(awk, timeout=40)
    steps.append(("删除 443 映射行", (out or err).strip()))

    # 3. 校验
    out, _ = run("grep -n '443' %s || echo NONE_LEFT" % COMPOSE, timeout=30)
    steps.append(("剩余 443 引用", out.strip().replace("\n", " | ")))

    out, _ = run("grep -n '80:80' %s" % COMPOSE, timeout=30)
    steps.append(("80 映射是否保留", out.strip()))

    # 4. YAML 语法校验（用容器里的 python3，宿主可能没有 pyyaml）
    pycheck = (
        "python3 -c \"import yaml;"
        "d=yaml.safe_load(open('%s'));"
        "print('YAML_OK');"
        "print('services=' + ','.join(d['services'].keys()));"
        "print('frontend_ports=' + str(d['services']['frontend']['ports']))\""
    ) % COMPOSE
    out, err = run(pycheck, timeout=40)
    steps.append(("YAML 语法校验", (out or err).strip().replace("\n", " | ")[:160]))

    for label, val in steps:
        print("  [%s] %s" % (label, val))

    # 5. 确认 inkverse 仍健康（本脚本没动容器）
    out, _ = run("docker ps --filter name=inkverse --format '{{.Names}}|{{.Status}}'", timeout=30)
    print("\n  inkverse 容器状态（应保持 Up，本次未重启）：")
    for line in out.strip().split("\n"):
        if line.strip():
            print("     " + line.strip())

    out, _ = run("curl -s -o /dev/null -w '%{http_code}' -m 8 http://127.0.0.1:80/ || echo FAIL", timeout=30)
    print("  80 端口响应码: %s" % out.strip())

    print("\n  回滚方式（如需）：cp %s %s\n" % (BACKUP, COMPOSE))
    ssh.close()


if __name__ == "__main__":
    main()
