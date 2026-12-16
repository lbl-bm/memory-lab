param([string]$Grid = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f',
      [string]$Editor = 'runs/setter-9d2d6efd2e8a44f19a2819921e8bb478')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
$previous = $env:APP_ROOT
try {
    $spec = Get-Content -LiteralPath "$PSScriptRoot/cases.json" -Raw | ConvertFrom-Json
    $root = $null
    $cache = (Resolve-Path -LiteralPath $Editor).Path
    node.exe "$PSScriptRoot/packet.mjs" $cache
    if ($LASTEXITCODE) { throw 'H02 input mismatch' }
    & "$PSScriptRoot/../callback-identity/run.ps1" -ProbeRevision $spec.probe -Receipt ([ref]$root) -Cache $Grid
    node.exe "$PSScriptRoot/packet.mjs" $cache $root
    if ($LASTEXITCODE) { throw 'H02 export failed' }
    foreach ($side in 'old','fixed') {
        $watch = [Diagnostics.Stopwatch]::StartNew()
        Push-Location "$root/cm-$side"
        try {
            pnpm.cmd install --offline --prod --frozen-lockfile --ignore-scripts *> install.log
            if ($LASTEXITCODE) { throw 'H02 locked offline install failed' }
            $env:APP_ROOT = Join-Path $cache $side
            foreach ($step in 'freeze','measure','verify') {
                node.exe run.mjs $step
                if ($LASTEXITCODE) { throw "H02 $side $step incomplete" }
            }
            $watch.ElapsedMilliseconds | Set-Content -LiteralPath batch-ms.txt -Encoding ascii
        } finally { Pop-Location }
    }
    node.exe "$PSScriptRoot/review.mjs" $root $Grid $cache "$root/comparison.json"
    if ($LASTEXITCODE) { throw 'Regression evidence insufficient' }
    Write-Host "Verified $root/comparison.json"
} finally {
    $env:APP_ROOT = $previous
    Pop-Location
}
