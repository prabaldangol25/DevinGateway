# start.ps1 — Start the Devin Gateway via PM2
# PM2 runs as its own daemon: survives shell exits, auto-restarts on crash.
# No admin privileges required.

$gatewayDir = Split-Path $PSScriptRoot -Parent

Write-Host "[Gateway] Starting via PM2..."
Set-Location $gatewayDir
pm2 start ecosystem.config.cjs

Write-Host ""
Write-Host "[Gateway] Status:"
pm2 status devin-gateway
Write-Host ""
Write-Host "Useful commands:"
Write-Host "  pm2 logs devin-gateway   — live log tail"
Write-Host "  pm2 status               — process table"
Write-Host "  pm2 stop devin-gateway   — stop"
Write-Host "  pm2 restart devin-gateway — restart"
