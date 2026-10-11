/**
 * TRUST_PROXY 默认值验证（v30）
 *
 * 改动的目的：生产部署形态是「Nginx(443) → 容器(3100)」，
 * 而 env 在建容器时烧死、事后无法追加，所以让「未配置」在生产下默认信任一层反代。
 *
 * 必须验证四种组合，尤其是**不能误伤开发环境**——
 * 开发下若默认信任 XFF，本地无代理时客户端可伪造 IP 绕限流。
 *
 * 用法：cd server && node ../_tools/audit_trust_proxy.cjs
 */
const path = require('node:path')
const SERVER = path.join(__dirname, '..', 'server')

const results = []
const t = (name, ok, detail = '') => results.push({ name, ok, detail })

/* 每种组合在独立子进程里跑：config 是 module.exports 单例，require 缓存会串味 */
const { execFileSync } = require('node:child_process')

function readTrustProxy(env) {
  const script = `
    const c = require(${JSON.stringify(path.join(SERVER, 'src', 'config'))});
    process.stdout.write(String(c.trustProxy));
  `
  const child = execFileSync(process.execPath, ['-e', script], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  })
  return child.trim()
}

const cases = [
  // [env, 期望值, 说明]
  [{ NODE_ENV: 'production', TRUST_PROXY: '1' }, '1', '生产 + 显式 1 -> 保持 1'],
  [{ NODE_ENV: 'production', TRUST_PROXY: 'false' }, 'false', '生产 + 显式 false -> 透传（express 视为关闭）'],
  [{ NODE_ENV: 'production', TRUST_PROXY: '0' }, '0', '生产 + 显式 0 -> 透传（express 视为关闭）'],
  /* ⚠️ 空串归到「未配置」而不是「显式关闭」——
     因为 .env.example 里就是 `TRUST_PROXY=` 且注释写「无代理时保持留空」，
     若把空串当"显式关闭"，那条注释就与实现冲突。
     要明确关闭请写 false/0（语义无歧义）。 */
  [{ NODE_ENV: 'production', TRUST_PROXY: '' }, '1', '生产 + 空串 -> 等同未配置，默认 1'],
  [{ NODE_ENV: 'production' }, '1', '生产 + 整行缺失 -> 默认 1（本次改动核心）'],
  [{ NODE_ENV: 'development' }, '', '开发 + 缺失 -> 保持关闭（不误伤本地）'],
  [{ NODE_ENV: 'development', TRUST_PROXY: '' }, '', '开发 + 空串 -> 保持关闭'],
  [{ NODE_ENV: 'development', TRUST_PROXY: '1' }, '1', '开发 + 显式 1 -> 开发者主动开'],
  [{ NODE_ENV: 'production', TRUST_PROXY: 'loopback' }, 'loopback', '生产 + 原生写法 -> 透传'],
  [{ NODE_ENV: 'production', TRUST_PROXY: '  2  ' }, '2', '生产 + 带空格数字 -> 去空格透传'],
]

console.log('\n======== TRUST_PROXY 默认值验证 ========\n')

for (const [env, expect, label] of cases) {
  let got
  try {
    got = readTrustProxy(env)
  } catch (e) {
    got = `<异常: ${e.message}>`
  }
  const ok = got === expect
  t(label, ok, ok ? '' : `期望 "${expect}"，实际 "${got}"`)
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(40)} => "${got}"`)
}

const pass = results.filter((r) => r.ok).length
console.log(`\n[audit-trust-proxy] ${pass} / ${results.length} 通过\n`)
process.exit(pass === results.length ? 0 : 1)
