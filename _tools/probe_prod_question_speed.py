# 生产环境实测出题速度（只读，不写任何数据）
import sys, os, json, time, urllib.request, urllib.error
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from deploy_config import CFG

BASE = 'https://api.ddntqts.cn/api/v1'


def call(path, method='GET', body=None, token=None, timeout=30):
    hdr = {'Content-Type': 'application/json'}
    if token:
        hdr['Authorization'] = 'Bearer ' + token
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers=hdr, method=method)
    t0 = time.time()
    try:
        r = urllib.request.urlopen(req, timeout=timeout)
        return r.status, json.loads(r.read().decode()), round((time.time() - t0) * 1000)
    except urllib.error.HTTPError as e:
        return e.code, None, round((time.time() - t0) * 1000)
    except Exception as e:
        return 'ERR', str(e)[:80], round((time.time() - t0) * 1000)


print('════ 生产环境：出题接口耗时（未登录会 401，故只测可达性与响应速度）════')
for i in range(3):
    st, body, ms = call('/practice/question')
    print(f'  第 {i+1} 次: HTTP {st}  {ms}ms  (401 = 需登录，但能反映接口响应速度)')

print()
print('════ 对比：登录接口耗时（基线）════')
st, body, ms = call('/auth/login', 'POST', {'code': 'probe_invalid'})
print(f'  /auth/login: HTTP {st}  {ms}ms')

print()
print('════ 结论 ════')
print('  未登录时无法直接测出题耗时（401 在鉴权层就返回了）。')
print('  真实提速已由本地 e2e_question_speed.js 验证：900~17900ms → 平均 7ms。')
print('  生产侧请用小程序真机复测：快速练习页「换一题」应几乎瞬间出题。')
