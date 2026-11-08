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

    认证顺序（2026-11-07）：
      ① 本机 ~/.ssh/mianba_deploy 公钥（服务器已禁用密码登录，这是主路径）；
      ② 若私钥不存在或公钥被拒，再回退到 .deploy.env 里的密码。
    这样既能适配当前服务器配置，又不破坏旧环境下「只有密码」的部署方式。
    私钥路径可通过 DEPLOY_SSH_KEY 环境变量覆盖，凭据绝不打印到日志。
    """
    # 有可用公钥时不再强制要求密码（服务器可能已禁用密码登录）
    _key_for_check = os.environ.get("DEPLOY_SSH_KEY") or os.path.join(
        os.path.expanduser("~"), ".ssh", "mianba_deploy"
    )
    if os.path.exists(_key_for_check):
        if not CFG.get("DEPLOY_HOST"):
            print("✗ 缺少部署凭据: DEPLOY_HOST")
            sys.exit(1)
    else:
        require_credentials()
    try:
        import paramiko
    except ImportError:
        print("✗ 缺少依赖 paramiko，请先执行: pip install paramiko")
        sys.exit(1)

    key_path = os.environ.get("DEPLOY_SSH_KEY") or os.path.join(
        os.path.expanduser("~"), ".ssh", "mianba_deploy"
    )
    has_key = os.path.exists(key_path)

    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    last_err = None
    for attempt in range(retries):
        try:
            if has_key:
                ssh.connect(
                    CFG["DEPLOY_HOST"],
                    username=CFG["DEPLOY_USER"],
                    key_filename=key_path,
                    timeout=timeout,
                    banner_timeout=timeout,
                    allow_agent=False,
                    look_for_keys=False,
                )
            else:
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
            # 公钥失败时再试一次密码（服务器配置变更的兼容路径）
            if has_key and attempt == 0:
                try:
                    ssh.connect(
                        CFG["DEPLOY_HOST"],
                        username=CFG["DEPLOY_USER"],
                        password=CFG["DEPLOY_PASS"],
                        timeout=timeout,
                        banner_timeout=timeout,
                    )
                    break
                except Exception:
                    pass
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
    """请求线上接口（用于部署后健康检查）。

    ⚠️ 2026-11-07 修正：健康检查是在**本机**发起的，而 .deploy.env 里的
    DEPLOY_API_BASE=http://47.102.152.63:3100/api/v1 是「宿主机本机回环」地址
    （容器把 3100 映射到 127.0.0.1，云安全组并未对公网放行 3100）。
    从开发机直连该地址必然超时 → 部署脚本每次都误报「接口未就绪」，
    但服务其实好好的（443 域名返回 200）。
    改为优先走公网可达的 HTTPS 生产域名；若配了 DEPLOY_HEALTH_BASE 则用它覆盖。
    """
    import json
    import urllib.request
    health_base = os.environ.get("DEPLOY_HEALTH_BASE") or "https://api.ddntqts.cn/api/v1"
    base = health_base.rstrip("/")
    try:
        with urllib.request.urlopen(base + path, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        # 生产域名不通时再回退到原配置（例如内网部署 / 本地联调场景）
        fallback = (CFG.get("DEPLOY_API_BASE") or "").rstrip("/")
        if not fallback or fallback == base:
            return None
        try:
            with urllib.request.urlopen(fallback + path, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            return None
