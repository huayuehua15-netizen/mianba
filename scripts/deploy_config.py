# -*- coding: utf-8 -*-
"""部署凭据与目标环境配置的统一加载入口。

优先级：环境变量 > scripts/.deploy.env > 内置默认值
（.deploy.env 已被 .gitignore 忽略，凭据不进版本库）

所有部署脚本都应 `from deploy_config import CFG, connect` 而不是硬编码密码。
"""
import os
import sys
import time

_HERE = os.path.dirname(os.path.abspath(__file__))
_ENV_FILE = os.path.join(_HERE, ".deploy.env")

_DEFAULTS = {
    "DEPLOY_HOST": "",
    "DEPLOY_USER": "root",
    "DEPLOY_PASS": "",
    "DEPLOY_BACKEND_DIR": "/opt/mianba-ai",
    "DEPLOY_APP_CONTAINER": "mianba-app",
    "DEPLOY_MONGO_CONTAINER": "mianba-mongo",
    "DEPLOY_MONGO_DB": "mianba_ai",
    "DEPLOY_API_BASE": "",
    # 本地项目根目录（server/ 与 client/ 的父目录）
    "LOCAL_PROJECT_ROOT": os.path.dirname(_HERE),
}


def _load_env_file(path):
    """极简 .env 解析：不依赖 python-dotenv（服务器/本机未必装）"""
    data = {}
    if not os.path.exists(path):
        return data
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            data[k.strip()] = v.strip().strip('"').strip("'")
    return data


_file_cfg = _load_env_file(_ENV_FILE)

CFG = {}
for key, default in _DEFAULTS.items():
    CFG[key] = os.environ.get(key) or _file_cfg.get(key) or default

# 本地路径（供脚本定位要上传的文件）
CFG["LOCAL_SERVER_SRC"] = os.path.join(CFG["LOCAL_PROJECT_ROOT"], "server", "src")


def require_credentials():
    """凭据缺失时给出清晰指引后退出，而不是抛一个难懂的连接异常"""
    missing = [k for k in ("DEPLOY_HOST", "DEPLOY_USER", "DEPLOY_PASS") if not CFG.get(k)]
    if missing:
        print("✗ 缺少部署凭据:", ", ".join(missing))
        print(f"  请复制 {_ENV_FILE}.example 为 {_ENV_FILE} 并填入真实值，")
        print("  或设置同名环境变量。")
        sys.exit(1)


def connect(retries=5, timeout=45):
    """建立 SSH 连接（带重试，返回 (ssh, run) 二元组）。

    run(cmd, timeout=120) → (stdout, stderr)
    """
    require_credentials()
    try:
        import paramiko
    except ImportError:
        print("✗ 缺少依赖 paramiko，请先执行: pip install paramiko")
        sys.exit(1)

    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    last_err = None
    for attempt in range(retries):
        try:
            ssh.connect(
                CFG["DEPLOY_HOST"],
                username=CFG["DEPLOY_USER"],
                password=CFG["DEPLOY_PASS"],
                timeout=timeout,
                banner_timeout=timeout,
            )
            break
        except Exception as e:
            last_err = e
            print(f"  连接失败（第 {attempt + 1}/{retries} 次）: {e}")
            if attempt == retries - 1:
                print("✗ 无法连接服务器，请检查网络与凭据")
                raise
            time.sleep(8)

    def run(cmd, timeout=120, check=False):
        stdin, stdout, stderr = ssh.exec_command(cmd, timeout=timeout)
        out = stdout.read().decode("utf-8", "replace").strip()
        err = stderr.read().decode("utf-8", "replace").strip()
        code = stdin.channel.recv_exit_status()
        if check and code != 0:
            raise RuntimeError(f"远程命令失败（exit {code}）: {cmd}\n{err or out}")
        return out, err

    return ssh, run


def api_get(path="/positions", timeout=15):
    """请求线上接口（用于部署后健康检查）"""
    import json
    import urllib.request
    base = CFG["DEPLOY_API_BASE"].rstrip("/")
    if not base:
        return None
    try:
        with urllib.request.urlopen(base + path, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return None
