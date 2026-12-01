$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$serviceRoot = Join-Path $projectRoot 'TTSService'
$seedVcRoot = Join-Path $serviceRoot 'Seed-VC'
$basePython = Join-Path $serviceRoot '.venv\Scripts\python.exe'
$vcVenv = Join-Path $serviceRoot '.vc-venv'
$vcPython = Join-Path $vcVenv 'Scripts\python.exe'

if (-not (Test-Path -LiteralPath $basePython)) {
    throw "Nie znaleziono interpretera bazowego: $basePython"
}

if (-not (Test-Path -LiteralPath (Join-Path $seedVcRoot 'inference.py'))) {
    if (Test-Path -LiteralPath $seedVcRoot) {
        throw "Folder istnieje, ale nie wygląda na repozytorium Seed-VC: $seedVcRoot"
    }
    git clone https://github.com/Plachtaa/seed-vc.git $seedVcRoot
    if ($LASTEXITCODE -ne 0) { throw 'Klonowanie Seed-VC nie powiodło się.' }
}

if (-not (Test-Path -LiteralPath $vcPython)) {
    & $basePython -m venv $vcVenv
    if ($LASTEXITCODE -ne 0) { throw 'Tworzenie środowiska .vc-venv nie powiodło się.' }
}

& $vcPython -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw 'Aktualizacja pip nie powiodła się.' }

# Keep the voice-conversion runtime isolated from the existing VoxCPM environment.
& $vcPython -m pip install torch==2.4.0 torchvision==0.19.0 torchaudio==2.4.0 --index-url https://download.pytorch.org/whl/cu124
if ($LASTEXITCODE -ne 0) { throw 'Instalacja PyTorch CUDA dla Seed-VC nie powiodła się.' }

& $vcPython -m pip install -r (Join-Path $PSScriptRoot 'requirements-seedvc.txt')
if ($LASTEXITCODE -ne 0) { throw 'Instalacja zależności Seed-VC nie powiodła się.' }

Write-Host "Seed-VC skonfigurowano. Interpreter: $vcPython"
Write-Host 'Modele Seed-VC zostaną pobrane automatycznie przy pierwszej konwersji.'
