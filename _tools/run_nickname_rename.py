# 在生产容器里执行「默认昵称更名」脚本（先 dry-run 确认，再实际执行）
# 脚本本身只改 nickname 恰好等于旧默认值的用户，不碰用户自定义昵称。
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from deploy_config import connect, CFG

ssh, run = connect()
C = CFG['DEPLOY_APP_CONTAINER']
BACKEND = CFG['DEPLOY_BACKEND_DIR']
LOCAL = os.path.join(CFG['LOCAL_PROJECT_ROOT'], 'server', 'scripts', 'renameDefaultNickname.js')

MODE = sys.argv[1] if len(sys.argv) > 1 else 'dry'

print('════ 1. 上传脚本到容器 /app/scripts/ ════')
run(f'docker exec {C} mkdir -p /app/scripts')
# 先传到宿主机，再 docker cp 进容器（与 deploy-backend.py 同路径策略）
sftp = ssh.open_sftp()
sftp.put(LOCAL, f'{BACKEND}/renameDefaultNickname.js')
sftp.close()
run(f'docker cp {BACKEND}/renameDefaultNickname.js {C}:/app/scripts/renameDefaultNickname.js')
print('  ok')

print('\n════ 2. 语法检查 ════')
out, err = run(f'docker exec {C} node --check /app/scripts/renameDefaultNickname.js')
print('  node --check:', (out or err or 'ok').strip()[:120] or 'ok')

if MODE == 'dry':
    print('\n════ 3. DRY-RUN（只统计，不写入）════')
    out, err = run(f'docker exec {C} sh -c "cd /app && node scripts/renameDefaultNickname.js --dry-run"')
    print(out)
    if err:
        print('stderr:', err[:400])
else:
    print('\n════ 3. 实际执行 ════')
    out, err = run(f'docker exec {C} sh -c "cd /app && node scripts/renameDefaultNickname.js"')
    print(out)
    if err:
        print('stderr:', err[:400])

    print('\n════ 4. 复核生产库 ════')
    MONGO = CFG['DEPLOY_MONGO_CONTAINER']
    DB = CFG['DEPLOY_MONGO_DB']
    out, err = run(f"docker exec {MONGO} mongosh {DB} --quiet --eval 'db.users.find({{}}, {{nickname:1, openid:1}}).toArray()'")
    print(out)
    out, err = run(f"docker exec {MONGO} mongosh {DB} --quiet --eval 'db.users.countDocuments({{nickname: /面霸/}})'")
    print('  仍含「面霸」的昵称数:', (out or '').strip(), '（期望 0）')

ssh.close()
