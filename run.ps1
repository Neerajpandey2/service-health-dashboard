<#
.SYNOPSIS
  One-command local run for PulseOps (FastAPI + Vite).

.DESCRIPTION
  - Checks Python and Node.js are installed
  - Creates backend/.venv if missing and installs backend requirements
  - Installs frontend dependencies if node_modules is missing
  - Starts the API (port 8000) and the Vite dev server (port 5173)
  - Stops both when you press Ctrl+C

.EXAMPLE
  .\run.ps1
  .\run.ps1 -ApiPort 8001 -WebPort 5174
#>
[CmdletBinding()]
param(
    [int]$ApiPort = 8000,
    [int]$WebPort = 5173
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

function Find-Python {
    foreach ($candidate in @('python', 'py', 'python3')) {
        $cmd = Get-Command $candidate -ErrorAction SilentlyContinue
        if ($cmd) {
            $version = & $cmd.Source --version 2>&1
            if ($LASTEXITCODE -eq 0 -and "$version" -match 'Python 3\.(\d+)' -and [int]$Matches[1] -ge 10) {
                return $cmd.Source
            }
        }
    }
    return $null
}

# --- Prerequisites ----------------------------------------------------------
Write-Step 'Checking prerequisites'
$Python = Find-Python
if (-not $Python) { throw 'Python 3.10+ is required. Install it from https://www.python.org/downloads/ and re-run.' }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 20.19+ is required. Install it from https://nodejs.org/ and re-run.' }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm was not found. Reinstall Node.js.' }
Write-Host "    Python: $(& $Python --version 2>&1)   Node: $(node --version)"

if (-not (Test-Path (Join-Path $Root 'service-usage.json')) -and -not $env:PULSEOPS_DATA_PATH) {
    Write-Warning 'service-usage.json was not found in the project root. The dashboard will show a "dataset missing" message.'
}

# --- Backend setup ----------------------------------------------------------
$VenvPython = Join-Path $Backend '.venv\Scripts\python.exe'
if (-not (Test-Path $VenvPython)) {
    Write-Step 'Creating backend virtual environment'
    & $Python -m venv (Join-Path $Backend '.venv')
    if ($LASTEXITCODE -ne 0) { throw 'Failed to create the virtual environment.' }
}
Write-Step 'Installing backend requirements'
& $VenvPython -m pip install --disable-pip-version-check -q -r (Join-Path $Backend 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'pip install failed.' }

# --- Frontend setup ---------------------------------------------------------
if (-not (Test-Path (Join-Path $Frontend 'node_modules'))) {
    Write-Step 'Installing frontend dependencies (first run only)'
    Push-Location $Frontend
    try {
        npm install --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
    } finally { Pop-Location }
}

# --- Start servers ----------------------------------------------------------
$env:PULSEOPS_ALLOWED_ORIGINS = "http://localhost:$WebPort,http://127.0.0.1:$WebPort"
$env:VITE_DEV_API_PROXY = "http://127.0.0.1:$ApiPort"
$env:VITE_PORT = "$WebPort"

Write-Step 'Starting API and web servers'
$api = Start-Process -FilePath $VenvPython -WorkingDirectory $Backend -NoNewWindow -PassThru `
    -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$ApiPort")
$npmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npmCmd) { $npmCmd = (Get-Command npm).Source }
$web = Start-Process -FilePath $npmCmd -WorkingDirectory $Frontend -NoNewWindow -PassThru `
    -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1')

function Stop-Tree([System.Diagnostics.Process]$proc) {
    if ($proc -and -not $proc.HasExited) {
        # taskkill /T also stops child processes (node spawned by npm, uvicorn workers).
        & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
    }
}

try {
    Start-Sleep -Seconds 3
    Write-Host ''
    Write-Host '  PulseOps is running' -ForegroundColor Green
    Write-Host "  Dashboard : http://127.0.0.1:$WebPort"
    Write-Host "  API       : http://127.0.0.1:$ApiPort/api/health"
    Write-Host "  API docs  : http://127.0.0.1:$ApiPort/docs"
    Write-Host '  Press Ctrl+C to stop both servers.' -ForegroundColor DarkGray
    Write-Host ''
    while (-not $api.HasExited -and -not $web.HasExited) { Start-Sleep -Milliseconds 500 }
    if ($api.HasExited) { Write-Warning "API server exited (code $($api.ExitCode))." }
    if ($web.HasExited) { Write-Warning "Web server exited (code $($web.ExitCode))." }
}
finally {
    Write-Step 'Stopping servers'
    Stop-Tree $api
    Stop-Tree $web
}
