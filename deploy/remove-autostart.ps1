$ErrorActionPreference = "Stop"
$taskName = "HPDQ Quiz"
$firewallRuleName = "HPDQ Quiz Web"

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principalCheck = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principalCheck.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Hãy mở PowerShell bằng Run as administrator rồi chạy lại script."
}

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Đã gỡ tác vụ '$taskName'."
} else {
    Write-Host "Không tìm thấy tác vụ '$taskName'."
}
Get-NetFirewallRule -DisplayName $firewallRuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host "Đã gỡ quy tắc tường lửa '$firewallRuleName' nếu có."
