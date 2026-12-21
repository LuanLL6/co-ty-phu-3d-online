$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cloudflared = "D:\Custom\SmartControl\Tool\cloudflared.exe"

if (-not (Test-Path $cloudflared)) {
  Write-Host "Chua thay cloudflared.exe, dang tai ve $cloudflared ..." -ForegroundColor Yellow
  New-Item -ItemType Directory -Force -Path (Split-Path $cloudflared) | Out-Null
  $ProgressPreference = "SilentlyContinue"
  Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflared
}

Write-Host "`n1) Dang khoi dong server Co Ty Phu 3D (port 3456)..." -ForegroundColor Cyan
$serverProc = Start-Process -FilePath "node" -ArgumentList "server/index.js" -WorkingDirectory $scriptDir -PassThru -NoNewWindow

try {
  Start-Sleep -Seconds 2
  Write-Host "2) Dang mo duong ham HTTPS/WSS Cloudflare Tunnel..." -ForegroundColor Green
  Write-Host "   (Copy link https://*.trycloudflare.com ben duoi gui cho ban be! Nhan Ctrl+C de tat.)`n" -ForegroundColor Yellow
  & $cloudflared tunnel --url http://localhost:3456
} finally {
  if ($serverProc -and -not $serverProc.HasExited) {
    Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue
  }
}
