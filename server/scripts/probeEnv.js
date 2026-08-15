// 环境探测：Docker 是否可用、Redis 6379 是否监听、3000 是否被占用
const net = require('net')
const { exec } = require('child_process')

const checkPort = (port, timeout = 2500) =>
  new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port, timeout })
    s.once('connect', () => { s.destroy(); resolve(`127.0.0.1:${port} -> OPEN`) })
    s.once('error', (e) => { s.destroy(); resolve(`127.0.0.1:${port} -> closed (${e.code})`) })
    s.once('timeout', () => { s.destroy(); resolve(`127.0.0.1:${port} -> timeout`) })
  })

const run = (cmd, timeout = 15000) =>
  new Promise((resolve) => {
    exec(cmd, { timeout, windowsHide: true }, (err, stdout, stderr) => {
      if (err) resolve(`FAIL: ${(stderr || stdout || err.message).toString().slice(0, 300)}`)
      else resolve(`OK: ${(stdout || '').toString().slice(0, 300).trim()}`)
    })
  })

;(async () => {
  const results = {}
  results.ports = []
  for (const p of [6379, 27017, 3000]) results.ports.push(await checkPort(p))
  results.dockerVer = await run('docker --version')
  results.dockerCompose = await run('docker compose version')
  console.log(JSON.stringify(results, null, 2))
})().catch((e) => console.error(e))