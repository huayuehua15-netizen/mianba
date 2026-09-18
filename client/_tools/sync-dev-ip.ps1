# 同步本机局域网 IP 到 client/src/api/request.js，用于真机调试
#
# 用法（在 client 目录下）：
#   npm run dev:ip              只改地址，不重新构建
#   npm run dev:ip -- -Rebuild  改地址并重新构建小程序
#
# 什么时候要跑：换 Wi-Fi、重连路由器、改用手机热点之后。
# 症状：真机调试报 request:fail fail:time out / 网络错误，但模拟器正常。

param(
  [switch]$Rebuild,
  [switch]$Force
)

$ErrorActionPreference = 'Stop'

# 2026-09-17 起后端已部署到阿里云服务器（47.102.152.63:3100），request.js 默认指向云端，
# 换 Wi-Fi 不再需要同步本机 IP。误跑本脚本会把云端地址覆盖成局域网 IP 导致线上联调中断，
# 因此默认直接退出；确需切回局域网联调时加 -Force 运行。
$targetFile = (Resolve-Path (Join-Path $PSScriptRoot '..\src\api\request.js')).Path
if (-not $Force -and (Get-Content $targetFile -Raw) -match '47\.102\.152\.63') {
  Write-Host "[sync-dev-ip] request.js 当前指向云服务器 47.102.152.63:3100，无需同步局域网 IP。" -ForegroundColor Yellow
  Write-Host "[sync-dev-ip] 如确需临时切回本机局域网联调，请加 -Force：npm run dev:ip -- -Force" -ForegroundColor Yellow
  exit 0
}

# 取「有默认路由」的那块网卡 IP —— 也就是真正能上网的物理网卡，
# 自动跳过 WSL / Hyper-V / VMware 等虚拟网卡（它们通常没有默认路由）。
$ip = $null
$ifaceName = $null
$routes = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
          Sort-Object RouteMetric
foreach ($r in $routes) {
  $addr = Get-NetIPAddress -InterfaceIndex $r.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
  if ($addr) {
    $candidate = $addr | Select-Object -First 1
    $ip = $candidate.IPAddress
    $ifaceName = $candidate.InterfaceAlias
    break
  }
}

if (-not $ip) {
  Write-Host "[sync-dev-ip] 未找到可用的局域网 IP，请确认已连接 Wi-Fi 或网线" -ForegroundColor Red
  exit 1
}

Write-Host "[sync-dev-ip] 检测到本机 IP: $ip  (网卡: $ifaceName)" -ForegroundColor Cyan

# 检查后端是否在 3100 监听
$port = 3100
$listening = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listening) {
  Write-Host "[sync-dev-ip] 后端已在 $port 端口监听 OK" -ForegroundColor Green
} else {
  Write-Host "[sync-dev-ip] 警告：后端未在 $port 端口监听，请先启动 server（npm run dev）" -ForegroundColor Yellow
}

# 替换 request.js 里的 BASE_URL
$file = Join-Path $PSScriptRoot '..\src\api\request.js'
$file = (Resolve-Path $file).Path
$content = Get-Content $file -Raw -Encoding UTF8

$newUrl = "http://${ip}:${port}/api/v1"
$pattern = "http://[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+:${port}/api/v1"
# 注意：不能用 $matches 作变量名，那是 PowerShell 的自动变量
$found = [regex]::Matches($content, $pattern)

if ($found.Count -eq 0) {
  Write-Host "[sync-dev-ip] 未在 request.js 中找到形如 http://IP:$port/api/v1 的地址，请手动检查" -ForegroundColor Red
  exit 1
}

# @() 强制成数组：Select-Object -Unique 只剩一个结果时返回标量，
# 此时 $oldUrls[0] 取到的是字符串首字符而非整个 URL，会让「是否变化」判断永远为真
$oldUrls = @($found | ForEach-Object { $_.Value } | Select-Object -Unique)
$updated = [regex]::Replace($content, $pattern, $newUrl)

# 顺手更新注释里的「当前 IP」说明行，保持文档与代码一致
$today = Get-Date -Format 'yyyy-MM-dd'
$updated = [regex]::Replace(
  $updated,
  '(?m)^// 当前为本地开发联调用：.*$',
  "// 当前为本地开发联调用：本机局域网 IP ${ip}:${port}（$today 由 npm run dev:ip 自动同步）"
)

if ($updated -ne $content) {
  # UTF8 无 BOM 写回，避免 Vite 解析出问题
  [System.IO.File]::WriteAllText($file, $updated, (New-Object System.Text.UTF8Encoding($false)))
}

# 注释行会随日期变化，所以「是否改了地址」要单独判断，不能只看整体 diff
$ipChanged = -not ($oldUrls.Count -eq 1 -and $oldUrls[0] -eq $newUrl)
if ($ipChanged) {
  Write-Host "[sync-dev-ip] 已更新 request.js:" -ForegroundColor Green
  foreach ($u in $oldUrls) { Write-Host "    $u  ->  $newUrl" }
} else {
  Write-Host "[sync-dev-ip] 地址已是最新（$newUrl），无需修改" -ForegroundColor Green
}

if ($Rebuild) {
  Write-Host "[sync-dev-ip] 正在重新构建小程序..." -ForegroundColor Cyan
  Push-Location (Join-Path $PSScriptRoot '..')
  try { npm run build:mp-weixin } finally { Pop-Location }
} else {
  Write-Host ""
  Write-Host "[sync-dev-ip] 下一步：执行 npm run build:mp-weixin，然后在微信开发者工具里重新编译" -ForegroundColor Yellow
  Write-Host "[sync-dev-ip] （或直接 npm run dev:ip -- -Rebuild 一步到位）" -ForegroundColor Yellow
}
