# status.ps1 — Show Devin Gateway status and recent logs
pm2 status devin-gateway
Write-Host ""
Write-Host "-- Last 30 log lines --"
pm2 logs devin-gateway --lines 30 --nostream
