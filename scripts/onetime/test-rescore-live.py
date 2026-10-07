# -*- coding: utf-8 -*-
"""在线上容器内用真实 AI 跑一次补评，验证 prompt 产出的格式能被正确解析。只读（不写库）。"""
import paramiko, sys, json

sys.stdout.reconfigure(encoding="utf-8")
HOST, USER, PWD = "47.102.152.63", "root", "***REMOVED***"

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=45, banner_timeout=45)

def run(c, timeout=150):
    i, o, e = ssh.exec_command(c, timeout=timeout)
    return o.read().decode("utf-8", "replace").strip()

js = '''
const ai = require("/app/src/services/aiService.js");
(async () => {
  const r = await ai.rescoreRounds({
    position_name: "Java开发",
    difficulty: "hard",
    rounds: [
      { round_number: 2, question: "请说明 HashMap 的底层实现，JDK 8 相比 JDK 7 做了哪些优化？",
        answer: "HashMap 底层是数组加链表，JDK8 引入了红黑树，当链表长度超过 8 时转成红黑树，扩容时是 2 倍扩容。哈希冲突用链地址法解决。" },
      { round_number: 3, question: "讲讲 JVM 的内存结构。",
        answer: "不知道。" }
    ]
  });
  if (r === null) { console.log("RESULT_NULL"); process.exit(0); }
  console.log("RESULT_JSON:" + JSON.stringify(r));
})().catch(e => { console.log("ERROR:" + e.message); process.exit(1); });
'''
sftp = ssh.open_sftp()
with sftp.open("/tmp/test_rescore.js", "w") as f:
    f.write(js)
sftp.close()
run("docker cp /tmp/test_rescore.js mianba-app:/tmp/test_rescore.js")
out = run("docker exec mianba-app node /tmp/test_rescore.js 2>&1", timeout=180)
run("rm -f /tmp/test_rescore.js; docker exec mianba-app rm -f /tmp/test_rescore.js")
ssh.close()

if out.startswith("RESULT_JSON:"):
    data = json.loads(out[len("RESULT_JSON:"):])
    print("✓ 补评调用成功，返回解析后的结构：")
    for rn, scores in sorted(data.items(), key=lambda x: int(x[0])):
        print(f"  第{rn}轮: {scores}")
    dims = ['expression_logic','professional_depth','adaptability','fluency','structure_completeness']
    ok = True
    for rn, s in data.items():
        for d in dims:
            v = s.get(d)
            if not isinstance(v, int) or not (1 <= v <= 10):
                ok = False
                print(f"  ✗ 第{rn}轮 {d} 非法: {v}")
    print("  五维齐全且在 1-10 内:", "OK" if ok else "FAIL")
    # 关键质量断言：答「不知道」的那轮分数应明显低于认真作答的那轮
    if len(data) >= 2:
        keys = sorted(data.keys(), key=lambda x: int(x))
        a = sum(data[keys[0]].values()) / 5
        b = sum(data[keys[1]].values()) / 5
        print(f"  认真作答轮均分 {a:.1f} vs 答「不知道」轮均分 {b:.1f}")
        print("  区分度:", "OK（低分轮确实更低）" if b < a else "⚠ 未拉开差距")
elif out == "RESULT_NULL":
    print("补评返回 null（AI 未产出可解析结果）——需检查 prompt 或模型配置")
else:
    print("执行输出：", out[:800])
