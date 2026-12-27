# -*- coding: utf-8 -*-
"""用真实凭据值反查全历史：每个真实密钥出现在哪些 commit / 文件里。

用法：python scripts/secret-scan.py

为什么不能只用通用正则：正则匹配不到 `HOST, USER, PWD = "…", "root", "…"` 这种
Python 元组赋值，会漏报。只有拿 .env 里的真实值做精确串匹配才可靠。

⚠️ 两个必须记住的坑：
1. `git grep` 传区间语法（如 `origin/main..main`）会**静默几乎不搜**，
   必须显式展开成 commit 列表，否则得到假阴性。
2. 判定「有没有泄漏」要用真实值反查，不能靠猜正则形状。
"""
import os
import subprocess
import sys

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_FILES = [
    os.path.join(ROOT, "server", ".env"),
    os.path.join(ROOT, "scripts", ".deploy.env"),
]

# 这些值本身是公开信息（或仓库里本来就写着的本地默认值），不算机密
# AI_BACKUP_MODEL：值是模型名（如 GLM-5.2 / deepseek-chat），与 AI_MODEL 同类，
# 本就公开写在 README / .env.example 里。不加进来会报 116 处假阳性，
# 把「历史干净」这个关键结论淹在噪音里（2026-12-27 开源审计时踩到）。
PUBLIC = {
    "WX_APPID", "NODE_ENV", "PORT", "AI_MODEL", "AI_BASE_URL", "AI_BACKUP_BASE_URL",
    "AI_BACKUP_MODEL",
    "DEPLOY_HOST", "DEPLOY_API_BASE", "DEPLOY_USER", "DEPLOY_BACKEND_DIR",
    "DEPLOY_APP_CONTAINER", "DEPLOY_MONGO_CONTAINER", "DEPLOY_MONGO_DB",
    "LOG_LEVEL", "CORS_ORIGIN", "TTS_VOICE", "TTS_MODEL", "ASR_MODEL",
    "MONGODB_URI", "REDIS_URL",
}


def git(*args):
    """git 输出按 utf-8 解码；Windows 默认 gbk 会在中文 commit message 上崩"""
    return subprocess.run(
        ["git"] + list(args), cwd=ROOT, capture_output=True, text=True,
        encoding="utf-8", errors="replace",
    )


def load_secrets():
    secrets = {}
    for path in ENV_FILES:
        if not os.path.exists(path):
            continue
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k, v = k.strip(), v.strip().strip('"').strip("'")
                if len(v) < 10:          # 太短的值做串匹配会误报
                    continue
                if k in PUBLIC:
                    continue
                secrets[k] = v
    return secrets


def main():
    secrets = load_secrets()
    print(f"从 {len(ENV_FILES)} 个 env 文件提取到 {len(secrets)} 个待查机密值\n")

    all_commits = git("rev-list", "--all").stdout.split()
    print(f"全历史 commit 数: {len(all_commits)}\n")
    print("=" * 78)

    leaked = {}
    for name, val in sorted(secrets.items()):
        # 必须显式展开 commit 列表，见文件头坑 1
        r = git("grep", "-I", "-l", "-F", "-e", val, *all_commits)
        hits = [h for h in r.stdout.splitlines() if h.strip()]
        files = sorted({h.split(":", 1)[1] for h in hits})
        commits = sorted({h.split(":", 1)[0] for h in hits})
        if hits:
            leaked[name] = (files, commits, len(hits))
            print(f"🔴 {name}  ({len(val)} 字符)  命中 {len(hits)} 个 (commit:file) 版本")
            print(f"   文件 {len(files)} 个:")
            for f in files:
                print(f"     - {f}")
            print(f"   commit {len(commits)} 个")
        else:
            print(f"✅ {name}  ({len(val)} 字符)  全历史零命中")

    print("=" * 78)
    print(f"\n结论: {len(leaked)}/{len(secrets)} 个机密值出现在历史中")

    if leaked:
        print("\n--- 逐个 commit 判定是否已推送 ---")
        for name, (files, commits, n) in leaked.items():
            print(f"\n{name}:")
            for c in commits:
                pushed = subprocess.run(
                    ["git", "merge-base", "--is-ancestor", c, "origin/main"], cwd=ROOT
                ).returncode == 0
                info = git("log", "-1", "--format=%h|%ad|%s", "--date=short", c).stdout.strip()
                h, d, s = info.split("|", 2)
                flag = "🔴已推送" if pushed else "🟡仅本地"
                print(f"  {h}  {d}  {flag}  {s[:56]}")

    return 1 if leaked else 0


if __name__ == "__main__":
    sys.exit(main())
