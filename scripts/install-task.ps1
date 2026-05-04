# install-task.ps1 — Register PM2 resurrection as a Task Scheduler task at logon.
# This ensures the gateway auto-starts every time you log in.
# Does NOT require admin privileges (RunLevel Limited = standard user).

$taskName  = "DevinGateway"
$taskPath  = "\DevinPersonal\"

# pm2 resurrect reloads the saved process list (which includes devin-gateway)
$action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-NonInteractive -WindowStyle Hidden -Command `"pm2 resurrect`""

$trigger  = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Hours 0)

Register-ScheduledTask `
    -TaskName $taskName `
    -TaskPath $taskPath `
    -Action   $action `
    -Trigger  $trigger `
    -Settings $settings `
    -RunLevel Limited `
    -Force

Write-Host ""
Write-Host "[Gateway] Task registered: $taskPath$taskName"
Write-Host "[Gateway] PM2 will resurrect devin-gateway automatically at next logon."
Write-Host ""
Write-Host "To start immediately:  pm2 resurrect"
Write-Host "To remove the task:    Unregister-ScheduledTask -TaskName '$taskName' -Confirm:`$false"
