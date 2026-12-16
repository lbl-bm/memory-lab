param([ValidateSet('VS02','H01','H02','H03')][string[]]$CaseId = @('H03','H02','H01','VS02'))
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
try {
    & .\windows\preflight.ps1 -Manifest "$PSScriptRoot\..\callback-identity\runtime.json"
    node.exe "$PSScriptRoot\run.mjs" @CaseId | Tee-Object -Variable output
    if ($LASTEXITCODE) { throw 'Incomplete batch. Inspect the receipt before proceeding.' }
    $receipt = ($output | Where-Object { $_ -like 'Receipt *' } | Select-Object -First 1)
    if (-not $receipt) { throw 'Missing run directory' }
    node.exe "$PSScriptRoot\report.mjs" $receipt.Substring(8)
    if ($LASTEXITCODE) { throw 'Report verification failed' }
} finally {
    Pop-Location
}
