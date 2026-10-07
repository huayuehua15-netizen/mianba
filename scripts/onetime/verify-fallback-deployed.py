# -*- coding: utf-8 -*-
"""确认兜底分防污染链路已部署到线上容器。只读。"""
import paramiko, sys

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)

def run(c, timeout=60):
    i, o, e = ssh.exec_command(c, timeout=timeout)
    return o.read().decode("utf-8", "replace").strip()

print("== 文件存在性 ==")
for f in ["prompts/rescoreRounds.js", "prompts/difficultyMeta.js"]:
    print(f"  {f}:", run(f'docker exec mianba-app test -f /app/src/{f} && echo 存在 || echo 缺失'))

print("\n== 关键代码 ==")
print("  score_fallback 落库:", run('docker exec mianba-app grep -c "score_fallback: !!aiResult.fallback" /app/src/services/interviewService.js'))
print("  rescoreRounds 调用:", run('docker exec mianba-app grep -c "aiService.rescoreRounds" /app/src/services/scoreService.js'))
print("  剔除兜底轮:", run('docker exec mianba-app grep -c "!r.score_fallback" /app/src/services/scoreService.js'))
print("  降级标记:", run('docker exec mianba-app grep -c "scoring_degraded: scoringDegraded" /app/src/services/scoreService.js'))
print("  模型字段:", run('docker exec mianba-app grep -c "score_fallback" /app/src/models/InterviewRound.js'))
print("  aiSkill 枚举校验:", run('docker exec mianba-app grep -c "INTERVIEW_TYPES.includes" /app/src/controllers/aiSkillController.js'))

print("\n== 容器内实测：补评函数行为 ==")
js = '''
const ai = require("/app/src/services/aiService.js");
console.log("rescoreRounds 已导出:", typeof ai.rescoreRounds === "function");
(async () => {
  // 空轮次列表应立即返回 null（不发请求）
  const r = await ai.rescoreRounds({ position_name: "Java开发", difficulty: "hard", rounds: [] });
  console.log("空轮次返回:", r);
  // 无 API key 环境下也应安全返回 null 而非抛错
  const r2 = await ai.rescoreRounds({ position_name: "Java开发", difficulty: "hard", rounds: [{ round_number: 2, question: "q", answer: "a" }] });
  console.log("有轮次时返回类型:", r2 === null ? "null(安全)" : typeof r2);
})();
'''
sftp = ssh.open_sftp()
with sftp.open("/tmp/verify_fb.js", "w") as f:
    f.write(js)
sftp.close()
run("docker cp /tmp/verify_fb.js mianba-app:/tmp/verify_fb.js")
print(run("docker exec mianba-app node /tmp/verify_fb.js 2>&1"))
run("rm -f /tmp/verify_fb.js; docker exec mianba-app rm -f /tmp/verify_fb.js")

ssh.close()
