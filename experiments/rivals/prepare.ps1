param([Parameter(Mandatory)][ValidatePattern('^R[1-9][0-9]*$')][string]$Case)
$ErrorActionPreference = 'Stop'
$q = $Case.ToUpperInvariant()
$root = (Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
$source = Join-Path $PSScriptRoot "fixtures/$q/private"
if (!(Test-Path -LiteralPath "$source/key.json")) {throw 'Cannot find registered input'}
Push-Location -LiteralPath $root
try {
    $runner = 'experiments/rivals/study.mjs'
    $dir = "runs/rivals/$q"
    if (Test-Path -LiteralPath $dir) {throw 'Slot already used. Use a separate clean checkout.'}
    if (!(Test-Path -LiteralPath 'runs/rivals/desk.mjs')) {
        node.exe $runner install
        if ($LASTEXITCODE) {throw 'Cannot install frozen study scripts'}
    }
    New-Item -ItemType Directory -Path $dir | Out-Null
    Copy-Item -LiteralPath $source -Destination $dir -Recurse
    node.exe "$dir/private/prepare.mjs"
    if ($LASTEXITCODE) {throw 'Cannot prepare the two releases'}
    node.exe $runner controls $q
    if ($LASTEXITCODE) {throw 'Comparison failed'}
    node.exe $runner pilot-stage $q
    if ($LASTEXITCODE) {throw 'Cannot issue pilots'}
    New-Item -ItemType Directory -Path "$dir/pilot/assess" | Out-Null
} finally {
    Pop-Location
}
