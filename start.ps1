# ============================================================
#  brøk — Script di avvio completo
#  Eseguire dalla root del progetto: .\start.ps1
# ============================================================

param(
    [switch]$NoStripe,   # Salta Stripe CLI (es. se non stai testando pagamenti)
    [switch]$NoFrontend  # Salta il frontend (solo backend)
)

$Host.UI.RawUI.WindowTitle = "brok dev"
$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

function Write-Step($msg) {
    Write-Host "`n>> $msg" -ForegroundColor Green
}

function Write-Warn($msg) {
    Write-Host "   [WARN] $msg" -ForegroundColor Yellow
}

# ------------------------------------------------------------
# 1. DOCKER — PostgreSQL
# ------------------------------------------------------------
Write-Step "Avvio Docker (PostgreSQL)..."

$dockerRunning = $false
try {
    docker info 2>&1 | Out-Null
    $dockerRunning = $true
} catch {}

if (-not $dockerRunning) {
    Write-Warn "Docker Desktop non sembra in esecuzione. Provo ad avviarlo..."
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe" -ErrorAction SilentlyContinue
    Write-Host "   Attendo 15 secondi che Docker si avvii..." -ForegroundColor Gray
    Start-Sleep -Seconds 15
}

# Controlla se il container postgres è già up
$pgStatus = docker ps --filter "name=brok-postgres" --format "{{.Status}}" 2>&1
if ($pgStatus -match "Up") {
    Write-Host "   PostgreSQL già in esecuzione." -ForegroundColor Cyan
} else {
    Write-Host "   Avvio container PostgreSQL..." -ForegroundColor Gray
    Set-Location "$rootDir"
    docker-compose up -d postgres 2>&1
    Start-Sleep -Seconds 3
    Write-Host "   PostgreSQL avviato." -ForegroundColor Cyan
}

# ------------------------------------------------------------
# 2. BACKEND — FastAPI (Python 3.11 venv)
# ------------------------------------------------------------
Write-Step "Avvio Backend FastAPI..."

$backendDir = "$rootDir\backend"
$venvActivate = "$backendDir\venv\Scripts\Activate.ps1"

if (-not (Test-Path $venvActivate)) {
    Write-Warn "Venv non trovato in $backendDir\venv"
    Write-Warn "Creo il venv con Python 3.11..."
    py -3.11 -m venv "$backendDir\venv"
    & $venvActivate
    pip install -r "$backendDir\requirements.txt" --break-system-packages
}

# Avvia il backend in una nuova finestra PowerShell
$backendCmd = "& '$venvActivate'; Set-Location '$backendDir'; uvicorn app.main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd -WindowStyle Normal
Write-Host "   Backend in avvio su http://localhost:8000" -ForegroundColor Cyan
Start-Sleep -Seconds 2

# ------------------------------------------------------------
# 3. FRONTEND — Vite React
# ------------------------------------------------------------
if (-not $NoFrontend) {
    Write-Step "Avvio Frontend Vite..."

    $frontendDir = "$rootDir\frontend"
    if (-not (Test-Path "$frontendDir\node_modules")) {
        Write-Warn "node_modules mancante. Eseguo npm install..."
        Set-Location $frontendDir
        npm install
    }

    $frontendCmd = "Set-Location '$frontendDir'; npm run dev"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd -WindowStyle Normal
    Write-Host "   Frontend in avvio su http://localhost:5173" -ForegroundColor Cyan
    Start-Sleep -Seconds 2
}

# ------------------------------------------------------------
# 4. STRIPE CLI — Webhook forwarding
# ------------------------------------------------------------
if (-not $NoStripe) {
    Write-Step "Avvio Stripe CLI (webhook forwarding)..."

    # Cerca stripe in posizioni comuni
    $stripePaths = @(
        "stripe",
        "$env:LOCALAPPDATA\stripe\stripe.exe",
        "$env:ProgramFiles\Stripe\stripe.exe"
    )

    $stripeExe = $null
    foreach ($p in $stripePaths) {
        try {
            & $p version 2>&1 | Out-Null
            $stripeExe = $p
            break
        } catch {}
    }

    if ($stripeExe) {
        $stripeCmd = "& '$stripeExe' listen --forward-to localhost:8000/webhooks/stripe"
        Start-Process powershell -ArgumentList "-NoExit", "-Command", $stripeCmd -WindowStyle Normal
        Write-Host "   Stripe CLI avviato → forwarding a /webhooks/stripe" -ForegroundColor Cyan
    } else {
        Write-Warn "Stripe CLI non trovato. Salta webhook forwarding."
        Write-Warn "Installalo con: winget install Stripe.StripeCLI"
    }
}

# ------------------------------------------------------------
# RIEPILOGO
# ------------------------------------------------------------
Write-Host "`n" -NoNewline
Write-Host "============================================" -ForegroundColor DarkGreen
Write-Host "  brok dev environment avviato!" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor DarkGreen
Write-Host "  Backend:   http://localhost:8000/docs" -ForegroundColor White
Write-Host "  Frontend:  http://localhost:5173" -ForegroundColor White
Write-Host "  DB:        PostgreSQL su porta 5432" -ForegroundColor White
if (-not $NoStripe) {
    Write-Host "  Stripe:    webhook → localhost:8000/webhooks/stripe" -ForegroundColor White
}
Write-Host "============================================" -ForegroundColor DarkGreen
Write-Host ""
Write-Host "  Opzioni:" -ForegroundColor Gray
Write-Host "    .\start.ps1 -NoStripe    # senza Stripe CLI" -ForegroundColor Gray
Write-Host "    .\start.ps1 -NoFrontend  # solo backend" -ForegroundColor Gray
Write-Host ""
