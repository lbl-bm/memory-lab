param([string]$GridReceipt, [string]$VSReceipt,
      [string]$Grid = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f',
      [string]$Editor = 'runs/setter-9d2d6efd2e8a44f19a2819921e8bb478')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
$previous = $env:APP_ROOT
try {
    $spec = Get-Content -LiteralPath "$PSScriptRoot/cases.json" -Raw | ConvertFrom-Json
    $root = $vs = $null
    $cache = (Resolve-Path -LiteralPath $Editor).Path
    node.exe "$PSScriptRoot/packet.mjs" $cache
    if ($LASTEXITCODE) { throw 'H02 input mismatch' }
    $runner = "$PSScriptRoot/../callback-identity/run.ps1"
    if ($GridReceipt -or $VSReceipt) {
        & .\windows\preflight.ps1 -Manifest "$PSScriptRoot/../callback-identity/runtime.json"
        $root = (Resolve-Path -LiteralPath $GridReceipt).Path
        $vs = (Resolve-Path -LiteralPath $VSReceipt).Path
        foreach ($dir in $root,$vs) {
            $run = Get-Content -LiteralPath "$dir/run.json" -Raw | ConvertFrom-Json
            if ($run.revision -ne $spec.probe) { throw 'Receipts require the same pinned probe' }
        }
    } else {
        & $runner -CaseId H01 -ProbeRevision $spec.probe -Receipt ([ref]$root) -Cache $Grid
        & $runner -CaseId VS02 -ProbeRevision $spec.probe -Receipt ([ref]$vs)
    }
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
    node.exe "$PSScriptRoot/review.mjs" $root $vs $Grid $cache "$root/comparison.json"
    if ($LASTEXITCODE) { throw 'Regression evidence insufficient' }
    Write-Host "Verified $root/comparison.json"
} finally {
    $env:APP_ROOT = $previous
    Pop-Location
}
