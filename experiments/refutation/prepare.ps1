param([Parameter(Mandatory)][ValidateSet('P1','P2','P3','L1','L2')][string]$Case)
$ErrorActionPreference = 'Stop'
$Case = $Case.ToUpperInvariant()
$root = (Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
$slot = "P" + $Case[1]
$work = $root
if ($Case.StartsWith('L')) {
    # Preserve the exact command surface and allowance of the first cohort.
    $work = Join-Path $root 'runs/limits'
    $version = '385bc0a0c74d807b831ccd46f6d93df2367c873a'
    if (!(Test-Path -LiteralPath $work)) {
        git -C $root worktree add --detach $work $version
        if ($LASTEXITCODE) { throw 'Cannot create a clean supplementary checkout' }
    }
    if (!(Test-Path -LiteralPath "$work/.git") -or (git -C $work rev-parse HEAD) -ne $version) {
        throw 'Use a clean checkout for this cohort'
    }
    $slotDir = "$work/experiments/refutation/fixtures/$slot"
    if (Test-Path -LiteralPath $slotDir) { throw 'Question already installed' }
    New-Item -ItemType Directory -Path $slotDir | Out-Null
    Copy-Item -LiteralPath "$PSScriptRoot/limits/fixtures/$slot/private" -Destination $slotDir -Recurse
}
Push-Location -LiteralPath $work
try {
    $dir = "runs/refutation/$slot"
    if (Test-Path -LiteralPath $dir) { throw 'Question already prepared' }
    New-Item -ItemType Directory -Path $dir | Out-Null
    Copy-Item -LiteralPath "experiments/refutation/fixtures/$slot/private" -Destination $dir -Recurse
    node.exe "$dir/private/prepare.mjs"
    if ($LASTEXITCODE) { throw 'Fixture generation failed' }
    $runner = 'experiments/refutation/study.mjs'
    node.exe $runner controls $slot
    if ($LASTEXITCODE) { throw 'Browser controls failed' }
    Write-Host "Working directory $work / slot $slot"
    if ($slot -ne 'P3') {
        node.exe $runner pilot-stage $slot
        if ($LASTEXITCODE) { throw 'Cannot issue pilot tickets' }
        New-Item -ItemType Directory -Path "$dir/pilot/assess" | Out-Null
    } else {
        node.exe $runner stage $slot
        if ($LASTEXITCODE) { throw 'Cannot issue tickets' }
    }
} finally {
    Pop-Location
}
