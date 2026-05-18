$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Root "frontend"

Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
Set-Location $Frontend
npm.cmd install

Write-Host ""
Write-Host "Setup complete." -ForegroundColor Green
Write-Host "Run frontend: .\scripts\run-frontend.ps1"
