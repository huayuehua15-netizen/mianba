// 查看 PID 21116 的命令行，判断是什么进程
const { exec } = require('child_process')
exec('wmic process where processid=21116 get commandline /format:list', { windowsHide: true }, (err, stdout) => {
  console.log('=== PID 21116 CommandLine ===')
  console.log(stdout || '(无输出)')
  err && console.log('err:', err.message)
})