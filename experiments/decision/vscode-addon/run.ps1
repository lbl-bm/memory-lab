param([ValidateSet('all','VS01','VS02','VS03','VS-R01')][string]$CaseId = 'all')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\..\.."
try {
    & .\windows\preflight.ps1 -NodeOnly:($CaseId -eq 'VS-R01')
    node.exe "$PSScriptRoot\run.mjs" $CaseId
    if ($LASTEXITCODE) { throw 'Incomplete execution. Check result.json for each independent case.' }
} finally { Pop-Location }
