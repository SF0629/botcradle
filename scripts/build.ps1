#Requires -Version 7.2
param([switch]$Offline)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    $npmArgs = @('ci', '--ignore-scripts', '--no-audit', '--no-fund')
    $cargoArgs = @('build', '--locked', '--release', '-j', '5')
    if ($Offline) {
        $npmArgs += '--offline'
        $cargoArgs += '--offline'
    }
    & npm @npmArgs
    if ($LASTEXITCODE) { throw 'npm ci failed' }
    & npm run build
    if ($LASTEXITCODE) { throw 'Frontend build failed' }
    & cargo @cargoArgs
    if ($LASTEXITCODE) { throw 'Cargo build failed' }
    Get-FileHash -Algorithm SHA256 -LiteralPath 'target\release\botcradle.exe'
} finally {
    Pop-Location
}
