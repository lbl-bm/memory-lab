# Local receipt audit. This entry does not start a browser or fetch source.
param([string]$After = 'runs/vscode-addon-hkNyGd/result.json',
      [string]$Cache = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
try {
    $vs = Get-Content -LiteralPath "$PSScriptRoot/vs02.json" -Raw | ConvertFrom-Json
    foreach ($run in @($vs.before, $vs.meter, $vs.final)) {
        $file = "runs/$($run.receipt)/result.json"
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $run.sha256) { throw "Receipt changed $file" }
    }
    $heldOut = Get-Content -LiteralPath "$PSScriptRoot/h01.json" -Raw | ConvertFrom-Json
    foreach ($side in 'before','fixed') {
        $file = Join-Path $Cache "driver/$side/SHA256SUMS"
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $heldOut.$side.manifestSha256) {
            throw "Sealed manifest changed $file"
        }
    }
    node.exe "$PSScriptRoot/compare.mjs" runs/vscode-addon-20ovVM/result.json runs/vscode-addon-rchl1l/result.json $After
    if ($LASTEXITCODE) { throw 'VS02 evidence mismatch' }
    node.exe "$PSScriptRoot/evaluator/verify.mjs" $Cache
    if ($LASTEXITCODE) { throw 'Frozen inputs differ' }
    node.exe "$PSScriptRoot/evaluator/review.mjs" (Join-Path $Cache 'driver')
    if ($LASTEXITCODE) { throw 'H01 receipt mismatch' }
    $checks = Get-Content -LiteralPath "$PSScriptRoot/checks.json" -Raw | ConvertFrom-Json
    foreach ($entry in $checks.logs.PSObject.Properties) {
        $file = Join-Path $checks.folder $entry.Name
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $entry.Value.sha256) {
            throw "Test log mismatch $file"
        }
        if ($entry.Value.tests) { Write-Host "$file $($entry.Value.pass)/$($entry.Value.tests)" }
    }
} finally {
    Pop-Location
}
