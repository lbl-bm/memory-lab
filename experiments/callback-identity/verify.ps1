param([switch]$Run,
      [string]$Cache = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
$audit = $null
try {
    # Replay the published results with exactly the modules used when H02 was held out.
    $audit = New-Item -ItemType Directory -Path ('runs/audit-4d87711-' + [guid]::NewGuid().ToString('N'))
    git archive -o "$audit/source.tar" 4d8771158e103511488d7410d80a1bb883e0c34e -- src package.json pnpm-lock.yaml experiments windows
    if ($LASTEXITCODE) { throw 'Cannot export historical reviewer' }
    tar.exe -xf "$audit/source.tar" -C $audit.FullName
    if ($LASTEXITCODE) { throw 'Cannot extract historical reviewer' }
    $scripts = Join-Path $audit.FullName 'experiments/callback-identity'
    node.exe "$scripts/check-seal.mjs"
    if ($LASTEXITCODE) { throw 'Probe or protocol changed' }
    if ($Run) {
        $baseDir = $null
        $newDir = $null
        & "$PSScriptRoot/run.ps1" -Baseline -Cache $Cache -Receipt ([ref]$baseDir)
        & "$PSScriptRoot/run.ps1" -Cache $Cache -Receipt ([ref]$newDir)
        $out = Join-Path $newDir 'comparison.json'
        node.exe "$scripts/review.mjs" $baseDir $newDir $Cache $out
        if ($LASTEXITCODE) { throw 'Calibration evidence insufficient' }
        Write-Host "Verified comparison $out"
    } else {
        node.exe "$scripts/check-inputs.mjs" $Cache
        if ($LASTEXITCODE) { throw 'Unexpected H01 inputs' }
        $data = Get-Content -LiteralPath "$PSScriptRoot/regressions.json" -Raw | ConvertFrom-Json
        $baseDir = Join-Path 'runs' $data.baseline.inputs.run
        $newDir = Join-Path 'runs' $data.current.inputs.run
        node.exe "$scripts/review.mjs" $baseDir $newDir $Cache
        if ($LASTEXITCODE) { throw 'Regression receipts differ' }
        node.exe "$scripts/transfer/review.mjs"
        if ($LASTEXITCODE) { throw 'Independent transfer receipts differ' }
        $checks = Get-Content -LiteralPath "$PSScriptRoot/checks.json" -Raw | ConvertFrom-Json
        foreach ($log in $checks.logs.PSObject.Properties) {
            $file = Join-Path $checks.folder $log.Name
            if ((Get-FileHash -LiteralPath $file).Hash -ne $log.Value.sha256) { throw "Changed log $file" }
            if ($log.Value.tests) { Write-Host "$file $($log.Value.pass)/$($log.Value.tests)" }
        }
    }
} finally {
    if ($audit -and $audit.Parent.FullName -eq (Resolve-Path -LiteralPath 'runs').Path -and $audit.Name -match '^audit-4d87711-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $audit.FullName -Recurse -Force
    }
    Pop-Location
}
