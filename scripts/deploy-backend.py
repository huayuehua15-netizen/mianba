# -*- coding: utf-8 -*-
"""把后端代码部署到线上：上传改动文件 → 语法检查 → 同步进容器 → 重启 → 健康检查。

用法:
    python scripts/deploy-backend.py                 # 部署 FILES 列表里的全部文件
    python scripts/deploy-backend.py services/scoreService.js   # 只部署指定文件（相对 server/src）

凭据来自 scripts/.deploy.env（见 deploy_config.py）。

原理与注意:
  宿主 /opt/mianba-ai/src 是代码来源，容器内 /app/src 是一次性 COPY 进去的，
  **容器没有挂载宿主目录** —— 所以必须 docker cp，改宿主文件不会自动生效。
  本脚本会自动完成「宿主 → 容器」的同步，不要只改宿主就以为部署完了。
"""
import sys
import os
import time

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect, api_get

# 默认部署清单：项目后端源码（相对 server/src）
# ⚠️ 新增文件必须加进这里，否则 `python scripts/deploy-backend.py`（无参数）会漏掉它，
#    表现为「本地测通了、线上没生效」且不报错。v31 补入了 dailyQuota / overload /
#    routes / asrService / Position 等本批新增与改动的文件。
DEFAULT_FILES = [
    "app.js",
    "prompts/difficultyMeta.js",
    "prompts/rescoreRounds.js",
    "prompts/systemPrompt.js",
    "prompts/firstQuestion.js",
    "prompts/answerHandler.js",
    "prompts/scoreReport.js",
    "services/interviewService.js",
    "services/aiService.js",
    "services/scoreService.js",
    "services/ttsService.js",
    # v31 新增：ASR 过载降级（此前 asrService 不在清单里，改动不会上线）
    "services/asrService.js",
    "controllers/aiSkillController.js",
    "controllers/interviewController.js",
    "controllers/positionController.js",
    "models/InterviewRound.js",
    "models/ScoreReport.js",
    # v31 新增：岗位分类 enum 补 '设计'/'职能'（缺它会让 seed 整批失败）
    "models/Position.js",
    # v31 新增：每日额度 + 上游过载判定
    "utils/dailyQuota.js",
    "utils/overload.js",
    # v31 新增：路由层（/quota 新端点、tts/asr 的 503 降级分支）
    "routes/interview.js",
    "routes/tts.js",
    "routes/asr.js",
    # v31 新增：题库种子（岗位库扩到 78 个后，题库拆成 4 个文件）
    "data/seed/positions.js",
    "data/seed/positionQuestions.js",
    "data/seed/_questions-tech.js",
    "data/seed/_questions-nontech.js",
    "data/seed/_questions-misc.js",

    # ===== 2026-10-11 补漏：以下文件此前**不在清单里**，等于改不上线 =====
    #
    # 这是怎么发现的：`_tools/check_deploy_manifest.js` 把 server/src 全量文件
    # 与 DEFAULT_FILES 做差集，扫出 30 个运行时代码文件不在清单里。
    #
    # 为什么危险（且难以察觉）：
    #   `docker cp` 只推送**清单里列出的文件**，容器没有挂载宿主目录（见本文件开头说明）。
    #   于是「本地改了、语法检查过了、部署脚本也显示成功」—— 但那个文件根本没被推上去。
    #   线上继续跑旧代码，且不报任何错。practiceController.js 就踩了这个坑：
    #   它在上一个 P1 修复提交（986084f）里被改过，却从未进清单 ——
    #   也就是说那次修复**很可能根本没生效**（本轮已在它上面补了 AI 输出内容安全，必须一起上）。
    #
    # 维护要求：新增 server/src 下任何 .js 都要同步加进本清单，
    #          并在提交前跑 `node _tools/check_deploy_manifest.js`（EXIT=0 才算完整）。
    "controllers/authController.js",
    "controllers/practiceController.js",
    "controllers/reportController.js",
    "controllers/userController.js",
    "config/database.js",
    "config/index.js",
    "config/redis.js",
    "middleware/auth.js",
    "middleware/errorHandler.js",
    "models/CustomQuestion.js",
    "models/Interview.js",
    "models/PositionQuestion.js",
    "models/User.js",
    "routes/aiSkill.js",
    "routes/auth.js",
    "routes/index.js",
    "routes/position.js",
    "routes/practice.js",
    "routes/report.js",
    "routes/user.js",
    # ===== 2026-12-05 App 端发行：设备登录 + 应用内举报 =====
    # 三个新文件，漏加进清单的后果见上面 2026-10-11 那段说明（改不上线且不报错）
    "utils/deviceIdentity.js",
    "models/ContentFlag.js",
    "controllers/flagController.js",
    "utils/contentSecurity.js",
    "utils/distributedLock.js",
    "utils/errors.js",
    "utils/fieldCrypto.js",
    "utils/logger.js",
    "utils/reportScoring.js",
    "utils/response.js",
    "utils/retry.js",
    "utils/sseRateLimiter.js",
    "utils/wxAiSignature.js",
]

BACKEND_DIR = CFG["DEPLOY_BACKEND_DIR"]
CONTAINER = CFG["DEPLOY_APP_CONTAINER"]
LOCAL_SRC = CFG["LOCAL_SERVER_SRC"]

# 命令行给了文件就只部署这些，否则部署默认清单
FILES = sys.argv[1:] if len(sys.argv) > 1 else DEFAULT_FILES

# 只部署本地真实存在的文件（清单里可能有尚未创建的新文件）
FILES = [f for f in FILES if os.path.exists(os.path.join(LOCAL_SRC, f.replace("/", os.sep)))]
if not FILES:
    print("✗ 没有可部署的文件")
    sys.exit(1)

ssh, run = connect()
ts = time.strftime("%Y%m%d_%H%M%S")

try:
    # ============ 1. 备份线上现有文件（回滚用） ============
    print("=== 1. 备份线上现有文件 ===")
    run(f"mkdir -p {BACKEND_DIR}/backup/{ts}")
    for f in FILES:
        sub = os.path.dirname(f)
        if sub:
            run(f"mkdir -p {BACKEND_DIR}/backup/{ts}/{sub}")
        # 线上可能还没有这个文件（新增文件），cp 失败忽略即可
        run(f"test -f {BACKEND_DIR}/src/{f} && cp {BACKEND_DIR}/src/{f} {BACKEND_DIR}/backup/{ts}/{f} || true")
    print(f"  已备份到 {BACKEND_DIR}/backup/{ts}/")

    # ============ 2. 上传 ============
    print("\n=== 2. 上传新文件 ===")
    sftp = ssh.open_sftp()
    for f in FILES:
        local = os.path.join(LOCAL_SRC, f.replace("/", os.sep))
        remote_dir = os.path.dirname(f"{BACKEND_DIR}/src/{f}")
        try:
            sftp.stat(remote_dir)
        except IOError:
            run(f"mkdir -p {remote_dir}")
        sftp.put(local, f"{BACKEND_DIR}/src/{f}")
        print(f"  {f}: {os.path.getsize(local)} bytes")
    sftp.close()

    # ============ 3. 容器内语法检查（防传错文件把服务搞挂） ============
    print("\n=== 3. 容器内语法检查 ===")
    all_ok = True
    for f in FILES:
        base = os.path.basename(f)
        run(f"docker cp {BACKEND_DIR}/src/{f} {CONTAINER}:/tmp/_chk_{base}")
        out, err = run(f"docker exec {CONTAINER} node --check /tmp/_chk_{base}")
        ok = "SyntaxError" not in err and "Error" not in err
        all_ok = all_ok and ok
        print(f"  {f}: {'OK' if ok else 'FAIL ' + err[:120]}")
        run(f"docker exec {CONTAINER} rm -f /tmp/_chk_{base}")

    if not all_ok:
        print(f"\n✗ 存在语法错误，已中止。线上仍是旧版本，未被污染。")
        print(f"  如需回滚: cp {BACKEND_DIR}/backup/{ts}/<file> {BACKEND_DIR}/src/<file>")
        sys.exit(1)

    # ============ 4. 同步进容器 ============
    print("\n=== 4. 同步进容器 ===")
    for f in FILES:
        sub = os.path.dirname(f)
        if sub:
            run(f"docker exec {CONTAINER} mkdir -p /app/src/{sub}")
        run(f"docker cp {BACKEND_DIR}/src/{f} {CONTAINER}:/app/src/{f}")
    print(f"  已同步 {len(FILES)} 个文件")

    # ============ 5. 一致性校验（防止「部署了但没生效」） ============
    # 为什么需要这一步（2026-11-04 事故）：
    #   2026-10-23 容器从 9-30 的旧镜像重建，/app/src 被镜像内旧代码覆盖，
    #   而宿主机 /opt/mianba-ai/src 一直是 10-12 的新代码 —— 两者不一致，
    #   但接口照样返回 200，日志也不报错，问题潜伏了 12 天。
    #   本步逐文件比对「宿主机 src」与「容器 /app/src」的 md5，任一不一致即中止。
    print("\n=== 5. 一致性校验（宿主机 vs 容器） ===")
    mismatch = []
    for f in FILES:
        out_h, _ = run(f"md5sum {BACKEND_DIR}/src/{f} 2>/dev/null | awk '{{print $1}}'")
        out_c, _ = run(f"docker exec {CONTAINER} md5sum /app/src/{f} 2>/dev/null | awk '{{print $1}}'")
        h, c = (out_h or "").strip(), (out_c or "").strip()
        if h != c:
            mismatch.append((f, h, c))
            print(f"  ✗ {f}: 宿主机={h[:8] or '(空)'} 容器={c[:8] or '(空)'}")
        else:
            print(f"  ✓ {f}")

    # 额外检查：容器内代码是否整体与宿主机同源（抓「清单漏文件」的老毛病）
    out_cnt, _ = run(f"docker exec {CONTAINER} sh -c 'find /app/src -name \"*.js\" | wc -l'")
    out_hst, _ = run(f"find {BACKEND_DIR}/src -name '*.js' | wc -l")
    n_cnt, n_hst = (out_cnt or "0").strip(), (out_hst or "0").strip()
    print(f"  文件总数: 宿主机 {n_hst} 个 / 容器 {n_cnt} 个")
    if n_cnt != n_hst:
        print(f"  ⚠ 数量不一致 —— 容器可能缺文件（清单漏项），或有多余旧文件")

    if mismatch:
        print(f"\n✗ 校验失败：{len(mismatch)} 个文件不一致，线上未生效！")
        print(f"  这通常意味着 docker cp 没有真正写入容器，或容器在部署期间被重建。")
        print(f"  排查: docker exec {CONTAINER} stat -c '%y' /app/src/app.js")
        print(f"  重试: docker cp {BACKEND_DIR}/src/. {CONTAINER}:/app/src/ && docker restart {CONTAINER}")
        print(f"  回滚: cp {BACKEND_DIR}/backup/{ts}/<file> {BACKEND_DIR}/src/<file> && docker restart {CONTAINER}")
        sys.exit(1)

    # ============ 6. 重启 ============
    print("\n=== 6. 重启后端 ===")
    run(f"docker restart {CONTAINER}", timeout=90)
    time.sleep(8)
    out, _ = run(f"docker logs --tail 12 {CONTAINER} 2>&1")
    print(out)

    # ============ 7. 健康检查 ============
    print("\n=== 7. 健康检查 ===")
    ok = False
    for i in range(6):
        data = api_get("/positions")
        if data and data.get("code") == 0:
            print(f"  ✓ 接口正常，返回 {len(data.get('data', []))} 个岗位")
            ok = True
            break
        print("  等待服务就绪...")
        time.sleep(5)
    if not ok:
        print(f"  ⚠ 接口未就绪，请查日志: docker logs --tail 50 {CONTAINER}")
        print(f"  回滚: cp {BACKEND_DIR}/backup/{ts}/<file> {BACKEND_DIR}/src/<file> && docker restart {CONTAINER}")

    # ============ 8. 重启后复验（确认新代码真的被加载） ============
    print("\n=== 8. 重启后代码版本复验 ===")
    out_ts, _ = run(f"docker exec {CONTAINER} stat -c '%y' /app/src/app.js 2>/dev/null")
    print(f"  容器内 app.js 时间: {(out_ts or '').strip()}")
    out_tp, _ = run(f"docker logs --tail 30 {CONTAINER} 2>&1 | grep -c 'ERR_ERL_UNEXPECTED_X_FORWARDED_FOR'")
    if (out_tp or "0").strip() != "0":
        print(f"  ⚠ 仍有 trust proxy 告警 —— 说明部署的 app.js 未生效")
    else:
        print(f"  ✓ 无 trust proxy 告警")

    print("\n=== 部署完成 ===")
finally:
    ssh.close()
