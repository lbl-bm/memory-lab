# This entry is for subsequent local calibration only. It cannot add to the sealed score.
param([string]$Cache = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f', [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
$prior = $env:APP_ROOT
try {
    & .\windows\preflight.ps1
    $cacheRoot = (Resolve-Path -LiteralPath $Cache).Path
    node.exe "$PSScriptRoot/evaluator/verify.mjs" $cacheRoot
    if ($LASTEXITCODE) { throw 'Frozen inputs differ' }
    $receipt = Get-Content -LiteralPath "$PSScriptRoot/h01.json" -Raw | ConvertFrom-Json
    $action = Join-Path $PSScriptRoot 'editor-trial.mjs'
    if ((Get-FileHash -LiteralPath $action -Algorithm SHA256).Hash -ne $receipt.scriptSha) { throw 'Action changed' }
    $inputs = @('runner','build-dependencies','resource-observer','ownership-observer','observation-meter',
                'write-sites','ownership-report','config','deadline','capture-evidence')
    $sources = foreach ($name in $inputs) { (Resolve-Path -LiteralPath "src/$name.mjs").Path }
    if ($CheckOnly) { return }
    $path = Join-Path 'runs' ('h01-replay-' + [guid]::NewGuid().ToString('N'))
    $driver = New-Item -ItemType Directory -Path $path
    $src = New-Item -ItemType Directory -Path (Join-Path $driver.FullName 'src')
    Copy-Item -LiteralPath $sources -Destination $src.FullName
    Copy-Item -LiteralPath $action,'package.json','pnpm-lock.yaml' -Destination $driver.FullName
    Write-Host $driver.FullName
    foreach ($side in 'before','fixed') {
        $app = if ($side -eq 'before') { 'sealed-old' } else { 'sealed-fixed' }
        $env:APP_ROOT = Join-Path $cacheRoot $app
        node.exe (Join-Path $driver.FullName 'editor-trial.mjs') --score $side
        if ($LASTEXITCODE) { throw "Incomplete $side. See $path" }
    }
    node.exe "$PSScriptRoot/evaluator/review.mjs" $driver.FullName (Join-Path $driver.FullName 'review.json')
    if ($LASTEXITCODE) { throw 'Replay integrity check failed' }
} finally {
    $env:APP_ROOT = $prior
    Pop-Location
}
