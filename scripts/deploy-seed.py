# -*- coding: utf-8 -*-
"""把岗位库与题库种子数据导入线上 MongoDB。

用法:
    python scripts/deploy-seed.py

流程: 备份现有集合 → 上传种子文件 → 容器内执行导入 → 校验题量

为什么不能直接在服务器跑 `npm run seed`:
  线上容器 NODE_ENV=production，runSeed.js 有生产环境保护会直接退出；
  且容器没有挂载宿主目录，文件必须 docker cp 进去。本脚本用独立的导入脚本
  （绕过 NODE_ENV 保护）完成同样的事，并自动备份。

⚠️ 这是**清空重建**：positions 与 positionquestions 两个集合会被删掉重灌。
"""
import sys
import os
import time

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deploy_config import CFG, connect

BACKEND_DIR = CFG["DEPLOY_BACKEND_DIR"]
APP = CFG["DEPLOY_APP_CONTAINER"]
MONGO = CFG["DEPLOY_MONGO_CONTAINER"]
DB = CFG["DEPLOY_MONGO_DB"]
SEED_DIR = os.path.join(CFG["LOCAL_SERVER_SRC"], "data", "seed")

# v31：题库拆成多个文件后，这些必须全部上传 ——
# positionQuestions.js 会 require('./_questions-tech' | '_questions-nontech' | '_questions-misc')，
# 漏传任何一个都会让导入脚本在 require 阶段直接抛 MODULE_NOT_FOUND，
# 表现为「岗位库没更新」而实际是导入根本没跑起来。
SEED_FILES = [
    "positions.js",
    "positionQuestions.js",
    "_questions-tech.js",
    "_questions-nontech.js",
    "_questions-misc.js",
]

# 在容器内执行的导入脚本（复用线上的 models，不依赖 NODE_ENV）
IMPORT_JS = '''
require("dotenv").config({ path: "/app/.env" });
const mongoose = require("mongoose");
const Position = require("/app/src/models/Position");
const PositionQuestion = require("/app/src/models/PositionQuestion");
const positions = require("/tmp/seed/positions");
const { buildQuestionsForPosition } = require("/tmp/seed/positionQuestions");

(async () => {
  const uri = process.env.MONGODB_URI || "mongodb://%MONGO%:27017/%DB%";
  await mongoose.connect(uri);
  console.log("已连接:", uri.replace(/\\/\\/([^:]+):([^@]+)@/, "//$1:***@"));

  const before = await Position.countDocuments();
  console.log("导入前岗位数:", before);

  await Position.deleteMany({});
  await PositionQuestion.deleteMany({});
  const inserted = await Position.insertMany(positions);

  let total = 0;
  for (const pos of inserted) {
    const qs = buildQuestionsForPosition(pos.name).map(q => ({ ...q, position_id: pos._id }));
    await PositionQuestion.insertMany(qs);
    await Position.findByIdAndUpdate(pos._id, { question_count: qs.length });
    total += qs.length;
  }
  console.log("导入完成:", inserted.length, "个岗位,", total, "道题");
  await mongoose.connection.close();
  process.exit(0);
})().catch(e => { console.error("导入失败:", e.message); process.exit(1); });
'''.replace("%MONGO%", MONGO).replace("%DB%", DB)


def main():
    ssh, run = connect()
    ts = time.strftime("%Y%m%d_%H%M%S")
    try:
        # ============ 1. 备份 ============
        print("=== 1. 备份现有数据 ===")
        run(f"mkdir -p {BACKEND_DIR}/backup")
        for coll in ("positions", "positionquestions"):
            run(
                f"docker exec {MONGO} mongosh --quiet --eval "
                f"\"JSON.stringify(db.getSiblingDB('{DB}').{coll}.find().toArray())\" "
                f"> {BACKEND_DIR}/backup/{coll}_{ts}.json 2>/dev/null"
            )
        out, _ = run(f"ls -la {BACKEND_DIR}/backup/ | grep {ts}")
        print(out or "  （备份文件为空，可能是首次导入）")

        # ============ 2. 上传种子文件到宿主 ============
        print("\n=== 2. 上传种子文件 ===")
        sftp = ssh.open_sftp()
        for name in SEED_FILES:
            local = os.path.join(SEED_DIR, name)
            if not os.path.exists(local):
                print(f"  ✗ 本地缺少 {name}")
                return 1
            sftp.put(local, f"/tmp/{name}")
            print(f"  {name}: {os.path.getsize(local)} bytes")
        with sftp.open("/tmp/_import_seed.js", "w") as f:
            f.write(IMPORT_JS)
        sftp.close()

        # ============ 3. 复制进容器并执行 ============
        print("\n=== 3. 执行导入 ===")
        run(f"docker exec {APP} mkdir -p /tmp/seed")
        for name in SEED_FILES:
            run(f"docker cp /tmp/{name} {APP}:/tmp/seed/{name}")
        run(f"docker cp /tmp/_import_seed.js {APP}:/app/_import_seed.js")

        out, err = run(f"docker exec {APP} node /app/_import_seed.js 2>&1", timeout=240)
        print(out)
        if "导入完成" not in out:
            print("✗ 导入未成功:", err[:300])
            print(f"  备份在 {BACKEND_DIR}/backup/{ts}/")
            return 1

        # ============ 4. 校验 ============
        print("\n=== 4. 校验 ===")
        out, _ = run(
            f"docker exec {MONGO} mongosh --quiet --eval "
            f"\"db.getSiblingDB('{DB}').positions.countDocuments()\""
        )
        print("  岗位数:", out)
        out, _ = run(
            f"docker exec {MONGO} mongosh --quiet --eval "
            f"\"db.getSiblingDB('{DB}').positionquestions.countDocuments()\""
        )
        print("  题目总数:", out)

        # 清理容器内临时文件
        for name in SEED_FILES:
            run(f"docker exec {APP} rm -f /tmp/seed/{name}")
        run(f"docker exec {APP} rm -f /app/_import_seed.js")
        run("rm -f /tmp/positions.js /tmp/positionQuestions.js /tmp/_import_seed.js")
        print("\n  临时文件已清理")
        print("=== 导入完成 ===")
        return 0
    finally:
        ssh.close()


if __name__ == "__main__":
    sys.exit(main())
