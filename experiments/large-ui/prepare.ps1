param([Parameter(Mandatory)][ValidateSet('P1','P2','P3')][string]$Case)
$ErrorActionPreference = 'Stop'
$slot = $Case.ToUpperInvariant()
$source = (Resolve-Path -LiteralPath "$PSScriptRoot/fixtures/$slot/private").Path
$root = (Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
$work = Join-Path $root 'runs/scale'
$version = '385bc0a0c74d807b831ccd46f6d93df2367c873a'
if (!(Test-Path -LiteralPath $work)) {
    git -C $root worktree add --detach $work $version
    if ($LASTEXITCODE) { throw 'Cannot create a clean supplementary checkout' }
}
if (!(Test-Path -LiteralPath "$work/.git") -or (git -C $work rev-parse HEAD) -ne $version) {
    throw 'Use a clean checkout for this cohort'
}
Push-Location -LiteralPath $work
try {
    $dir = "runs/refutation/$slot"
    $fixture = "experiments/refutation/fixtures/$slot"
    if ((Test-Path -LiteralPath $dir) -or (Test-Path -LiteralPath $fixture)) {
        throw 'Slot already used. Use a separate clean checkout.'
    }
    foreach ($target in $dir,$fixture) {
        New-Item -ItemType Directory -Path $target | Out-Null
        Copy-Item -LiteralPath $source -Destination $target -Recurse
    }
    node.exe "$dir/private/prepare.mjs"
    if ($LASTEXITCODE) { throw 'Fixture generation failed' }
    $runner = 'experiments/refutation/study.mjs'
    node.exe $runner controls $slot
    if ($LASTEXITCODE) { throw 'Browser controls failed' }
    node.exe $runner pilot-stage $slot
    if ($LASTEXITCODE) { throw 'Cannot issue pilot tickets' }
    New-Item -ItemType Directory -Path "$dir/pilot/assess" | Out-Null
    Write-Host "Working directory $work / slot $slot"
} finally {
    Pop-Location
}
