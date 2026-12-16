param([ValidateSet('spa','node')][string]$Target = 'spa', [string]$Manifest = "$PSScriptRoot\standard.json")
$ErrorActionPreference = 'Stop'
$Manifest = (Resolve-Path -LiteralPath $Manifest).Path
Push-Location "$PSScriptRoot\.."
try {
    $chrome = & "$PSScriptRoot\preflight.ps1" -Manifest $Manifest -NodeOnly:($Target -eq 'node')
    node.exe windows/run.mjs $Target $Manifest $chrome
    if ($LASTEXITCODE) { throw 'Experiment failed or incomplete' }
} finally { Pop-Location }
