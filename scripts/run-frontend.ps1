$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Root "frontend"

Set-Location $Frontend
if (-not (Test-Path "node_modules")) {
  npm.cmd install
}

Write-Host "Starting ClipForge web app at http://127.0.0.1:3000" -ForegroundColor Cyan
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
