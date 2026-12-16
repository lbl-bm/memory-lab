# Verify the committed score against the original local evidence. No launches or downloads.
param([string]$Grid = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f',
      [string]$Editor = 'runs/setter-9d2d6efd2e8a44f19a2819921e8bb478')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
try {
    node.exe "$PSScriptRoot/check-seal.mjs"
    if ($LASTEXITCODE) { throw 'Probe or protocol changed' }
    node.exe "$PSScriptRoot/review-small.mjs"
    if ($LASTEXITCODE) { throw 'Timer controls differ' }
    node.exe "$PSScriptRoot/../callback-identity/check-inputs.mjs" $Grid
    if ($LASTEXITCODE) { throw 'H01 sources differ' }
    $summary = Get-Content -LiteralPath "$PSScriptRoot/results.json" -Raw | ConvertFrom-Json
    $root = Join-Path 'runs' $summary.inputs.run
    $vs = Join-Path 'runs' $summary.inputs.vsRun
    node.exe "$PSScriptRoot/review.mjs" $root $vs $Grid $Editor
    if ($LASTEXITCODE) { throw 'Regression receipts differ' }
} finally { Pop-Location }
