param([ValidateSet('VS02','H01','H02','H03')][string[]]$CaseId = @('H03','H02','H01','VS02'))
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
try {
    & .\windows\preflight.ps1 -Manifest "$PSScriptRoot\..\callback-identity\runtime.json"
    node.exe "$PSScriptRoot\run.mjs" @CaseId
    if ($LASTEXITCODE) { throw 'Incomplete batch. Inspect the receipt before proceeding.' }
} finally {
    Pop-Location
}
