$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"
$envFile = Join-Path $backendDir ".env"
$taskName = "HPDQ Quiz"
$firewallRuleName = "HPDQ Quiz Web"

if (-not (Test-Path -LiteralPath (Join-Path $backendDir "server.js"))) {
    throw "Không tìm thấy backend\server.js trong thư mục dự án."
}
if (-not (Test-Path -LiteralPath $envFile)) {
    throw "Không tìm thấy backend\.env. Hãy tạo file này và đặt ADMIN_PASSWORD trước."
}

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principalCheck = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principalCheck.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Hãy mở PowerShell bằng Run as administrator rồi chạy lại script."
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw "Không tìm thấy node.exe. Hãy cài Node.js 20+ và mở lại PowerShell." }
$nodePath = $nodeCommand.Source
$versionText = (& $nodePath --version).Trim().TrimStart("v")
$version = [version]$versionText
if ($version -lt [version]"20.6") { throw "Cần Node.js 20.6 trở lên; hiện tại là $versionText." }
$portLine = Get-Content $envFile | Where-Object { $_ -match '^\s*PORT=' } | Select-Object -First 1
$port = if ($portLine) { ($portLine -replace '^\s*PORT=', '').Trim() } else { "3000" }
if ($port -notmatch '^\d+$' -or [int]$port -lt 1 -or [int]$port -gt 65535) { throw "PORT trong backend\.env không hợp lệ." }

$action = New-ScheduledTaskAction -Execute $nodePath -Argument '--env-file=".env" "server.js"' -WorkingDirectory $backendDir
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description "Khởi chạy HPDQ Quiz backend và frontend khi Windows khởi động." -Force | Out-Null
Get-NetFirewallRule -DisplayName $firewallRuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $firewallRuleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $port -Profile Domain,Private | Out-Null
Start-ScheduledTask -TaskName $taskName
Start-Sleep -Seconds 2
$task = Get-ScheduledTask -TaskName $taskName
Write-Host "Đã cài tác vụ tự chạy '$taskName'. Trạng thái: $($task.State)"
Write-Host "Kiểm tra trên server: http://localhost:$port"
Write-Host "Máy khác truy cập: http://<IP-server>:$port"
