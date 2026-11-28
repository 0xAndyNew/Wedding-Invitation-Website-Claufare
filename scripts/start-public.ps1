[CmdletBinding()]
param(
  [int]$Port = 3000,
  [switch]$SkipBuild,
  [switch]$StopExisting
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

function Get-ListeningPids {
  param([int]$TargetPort)
  $conns = Get-NetTCPConnection -LocalPort $TargetPort -State Listen -ErrorAction SilentlyContinue
  if (-not $conns) { return @() }
  return @($conns | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 })
}

function Stop-ProjectProcessTree {
  param([int]$ListeningPid)

  $currentPid = $ListeningPid
  $rootToStop = $ListeningPid
  for ($i = 0; $i -lt 5; $i++) {
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$currentPid" -ErrorAction SilentlyContinue
    if (-not $proc -or -not $proc.ParentProcessId) { break }
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($proc.ParentProcessId)" -ErrorAction SilentlyContinue
    if (-not $parent) { break }
    $cmd = [string]$parent.CommandLine
    if ($parent.Name -eq "node.exe" -and ($cmd -like "*$ProjectRoot*" -or $cmd -like "*next*" -or $cmd -like "*npm-cli.js*")) {
      $rootToStop = [int]$parent.ProcessId
      $currentPid = $rootToStop
    } else {
      break
    }
  }

  & taskkill.exe /PID $rootToStop /T /F | Out-Null
}

Write-Host "=== Wedding 3D - Production & Cloudflare Tunnel Check ===" -ForegroundColor Cyan

# 1. Check Cloudflared Windows service and readiness
$cfService = Get-Service -Name "Cloudflared" -ErrorAction SilentlyContinue
if (-not $cfService) {
  Write-Warning "Khong tim thay Windows Service 'Cloudflared'. Hay cai/bat tunnel truoc khi public."
} elseif ($cfService.Status -ne "Running") {
  Write-Warning "Windows Service 'Cloudflared' dang o trang thai '$($cfService.Status)'. Hay bat service trong Services hoac PowerShell Admin: Start-Service Cloudflared"
} else {
  Write-Host "[OK] Windows Service 'Cloudflared' dang chay." -ForegroundColor Green
  try {
    $ready = Invoke-RestMethod -Uri "http://127.0.0.1:20241/ready" -TimeoutSec 3
    Write-Host "[OK] Cloudflare Edge readyConnections=$($ready.readyConnections), connectorId=$($ready.connectorId)" -ForegroundColor Green
    if ([int]$ready.readyConnections -lt 1) {
      Write-Warning "Tunnel chua co ket noi nao len Cloudflare Edge (readyConnections=0)."
    }
  } catch {
    Write-Warning "Khong doc duoc trang thai http://127.0.0.1:20241/ready: $($_.Exception.Message)"
  }
}

# 2. Check port availability
$existingPids = Get-ListeningPids -TargetPort $Port
if ($existingPids.Count -gt 0) {
  if ($StopExisting) {
    Write-Host "Dang dung process cu giu port $Port (PID: $($existingPids -join ', '))..." -ForegroundColor Yellow
    foreach ($pidItem in $existingPids) {
      Stop-ProjectProcessTree -ListeningPid $pidItem
    }
    for ($wait = 0; $wait -lt 20; $wait++) {
      Start-Sleep -Milliseconds 250
      if ((Get-ListeningPids -TargetPort $Port).Count -eq 0) { break }
    }
    if ((Get-ListeningPids -TargetPort $Port).Count -gt 0) {
      throw "Port $Port van dang bi chiem sau khi thu tat process cu."
    }
  } else {
    foreach ($pidItem in $existingPids) {
      $p = Get-CimInstance Win32_Process -Filter "ProcessId=$pidItem" -ErrorAction SilentlyContinue
      Write-Host "Port $Port dang ban - PID $pidItem : $($p.CommandLine)" -ForegroundColor Red
    }
    throw "Hay tat server cu truoc hoac chay lai voi co -StopExisting."
  }
}

# 3. Build production bundle if needed
$buildIdPath = Join-Path $ProjectRoot ".next\BUILD_ID"
if ($SkipBuild -and (Test-Path $buildIdPath)) {
  Write-Host "[SKIP] Bo qua next build vi da co .next\BUILD_ID." -ForegroundColor Yellow
} else {
  Write-Host "Dang build ban Production (npm run build)..." -ForegroundColor Cyan
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}

# 4. Run Next.js production server in foreground
$nextBin = Join-Path $ProjectRoot "node_modules\next\dist\bin\next"
if (-not (Test-Path $nextBin)) {
  throw "Khong tim thay $nextBin. Hay chay 'npm install' truoc."
}

Write-Host ""
Write-Host "Khoi chay Next.js Production tai http://127.0.0.1:$Port" -ForegroundColor Green
Write-Host "Public URL (Cloudflare Tunnel): https://wedding.hieupro.io.vn" -ForegroundColor Cyan
Write-Host "Nhan Ctrl+C de dung server." -ForegroundColor DarkGray
Write-Host ""

& node.exe $nextBin start -H 0.0.0.0 -p $Port
exit $LASTEXITCODE
