# -*- coding: utf-8 -*-
"""确认容器内运行的代码已包含难度修复。只读。"""
import os, sys

sys.stdout.reconfigure(encoding="utf-8")

# 凭据统一从 scripts/.deploy.env 读取（该文件已被 .gitignore 忽略，不进版本库）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from deploy_config import connect  # noqa: E402

ssh, _remote = connect()

def run(c, timeout=60):
    i, o, e = ssh.exec_command(c, timeout=timeout)
    return o.read().decode("utf-8", "replace").strip()

print("难度过滤代码行数:", run('docker exec mianba-app grep -c "q.difficulty === difficulty" /app/src/services/interviewService.js'))
print("difficultyMeta 模块:", run('docker exec mianba-app test -f /app/src/prompts/difficultyMeta.js && echo 存在 || echo 缺失'))
print("systemPrompt 引用标签:", run('docker exec mianba-app grep -c difficultyLabel /app/src/prompts/systemPrompt.js'))
print("两个调用点传难度:", run('docker exec mianba-app grep -c "interview.difficulty" /app/src/services/interviewService.js'))

# 直接在容器里跑难度模块，验证输出
js = 'const m=require("/app/src/prompts/difficultyMeta.js");console.log(m.difficultyLabel("easy"),"/",m.difficultyLabel("medium"),"/",m.difficultyLabel("hard"));const s=require("/app/src/prompts/systemPrompt.js");const out=s({interview_type:"技术",position_name:"Java开发",total_rounds:5,current_round:1,difficulty:"hard"});console.log("含压力面:",out.includes("压力面"),"| 含英文枚举:",out.includes("难度等级：hard"));'
sftp = ssh.open_sftp()
with sftp.open("/tmp/verify_diff.js", "w") as f:
    f.write(js)
sftp.close()
run("docker cp /tmp/verify_diff.js mianba-app:/tmp/verify_diff.js")
print("\n容器内实测:")
print(run('docker exec mianba-app node /tmp/verify_diff.js'))
run("rm -f /tmp/verify_diff.js; docker exec mianba-app rm -f /tmp/verify_diff.js")

ssh.close()
