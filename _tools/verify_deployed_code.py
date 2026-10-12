# 验证生产容器里跑的 userController.js 是否真的是新版（时长口径修复）
import sys, os, hashlib
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from deploy_config import connect, CFG

ssh, run = connect()
C = CFG['DEPLOY_APP_CONTAINER']

def sh(cmd):
    """run() 返回 (stdout, stderr)"""
    out, err = run(cmd)
    return (out or '').strip()

print('=== 1. 容器内关键代码计数（0 = 没部署上）===')
for kw in ['practiceSecondsOf', 'answer_duration_seconds', 'InterviewRound.aggregate', 'interview_id: { $in']:
    n = sh(f'docker exec {C} grep -c "{kw}" /app/src/controllers/userController.js')
    print(f'  {kw:28s}: {n}')

print()
print('=== 2. md5 对照（本地 vs 容器）===')
local = os.path.join(CFG['LOCAL_SERVER_SRC'], 'controllers', 'userController.js')
local_md5 = hashlib.md5(open(local, 'rb').read()).hexdigest()
remote_md5 = sh(f'docker exec {C} md5sum /app/src/controllers/userController.js').split()[0] if sh(f'docker exec {C} md5sum /app/src/controllers/userController.js') else '?'
print(f'  本地 : {local_md5}')
print(f'  容器 : {remote_md5}')
print(f'  一致 : {local_md5 == remote_md5}')

print()
print('=== 3. 容器内文件时间 + 容器启动状态 ===')
print('  file :', sh(f'docker exec {C} ls -l --time-style=+%Y-%m-%d_%H:%M /app/src/controllers/userController.js').split()[-2:])
print('  ctr  :', sh(f'docker ps --filter name={C} --format "{{{{.Status}}}}"'))

ssh.close()
