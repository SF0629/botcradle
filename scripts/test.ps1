#Requires -Version 7.2
$ErrorActionPreference='Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$old=$env:DBM_SCENARIO_ROOT
try {
 if (([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {throw "Run as a standard user"}
 $env:DBM_SCENARIO_ROOT=Join-Path $PWD ("local\checks-"+[guid]::NewGuid().ToString("N").Substring(0,8))
 python -X utf8 -I -B tests/prepare.py $env:DBM_SCENARIO_ROOT
 if ($LASTEXITCODE) {throw "Sample preparation failed"}
 cargo test --release --locked -j 4 -- --test-threads=1 --include-ignored
 if ($LASTEXITCODE) {throw "Tests failed"}
 Write-Output "Session ledger at $env:DBM_SCENARIO_ROOT\results.jsonl"
} finally {$env:DBM_SCENARIO_ROOT=$old;Pop-Location}
