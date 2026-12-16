param([switch]$Baseline,
      [ValidateSet('both','H01','VS02')][string]$CaseId = 'both',
      [ValidatePattern('^[0-9a-f]{40}$')][string]$ProbeRevision,
      [ref]$Receipt,
      [string]$Cache = 'runs/holdout-0f8a0e02-3b67-4be5-85f9-37dc9e3d065f')
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
$previous = $env:APP_ROOT
try {
    $manifest = Join-Path $PSScriptRoot 'runtime.json'
    & .\windows\preflight.ps1 -Manifest $manifest
    $seal = Get-Content -LiteralPath "$PSScriptRoot/freeze.json" -Raw | ConvertFrom-Json
    $revision = if ($Baseline) { $seal.baseline } else { $seal.probe }
    if ($ProbeRevision) {
        if ($Baseline) { throw 'The historical baseline is fixed' }
        $revision = $ProbeRevision
    }
    $run = New-Item -ItemType Directory -Path ('runs/callback-' + [guid]::NewGuid().ToString('N'))
    Write-Host "Receipt $run revision $revision"
    $archive = Join-Path $run.FullName 'source.tar'
    git archive --format=tar -o $archive $revision -- src package.json pnpm-lock.yaml
    if ($LASTEXITCODE) { throw 'Cannot export pinned inputs' }
    tar.exe -xf $archive -C $run.FullName
    if ($LASTEXITCODE) { throw 'Cannot extract inputs' }
    # Use one host for both probes. Its browser imports resolve inside the selected archive.
    $hostRevision = $seal.host
    git archive --format=tar -o "$run/actions.tar" $hostRevision -- experiments/decision/vscode-addon experiments/decision/cases.json experiments/probe-evidence/editor-trial.mjs
    if ($LASTEXITCODE) { throw 'Cannot export actions' }
    tar.exe -xf "$run/actions.tar" -C $run.FullName
    if ($LASTEXITCODE) { throw 'Cannot extract actions' }
    $windows = New-Item -ItemType Directory -Path "$run/windows"
    Copy-Item -LiteralPath $manifest -Destination "$windows/standard.json"
    Copy-Item -LiteralPath "$run/experiments/probe-evidence/editor-trial.mjs" -Destination $run.FullName
    if ((Get-FileHash "$run/editor-trial.mjs").Hash -ne '679ac40bb5218b9f7c67e9c469c6cba4ae20bd94c2402745579fa1d319a9c629') { throw 'Changed action' }
    $cacheRoot = (Resolve-Path -LiteralPath $Cache).Path
    $result = [ordered]@{revision=$revision; host=$hostRevision; started=[DateTime]::UtcNow.ToString('o'); baseline=[bool]$Baseline; runtime=(Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json)}
    $result.launch = git rev-parse HEAD
    if ($CaseId -ne 'VS02') {
        node.exe "$PSScriptRoot/check-inputs.mjs" $cacheRoot
        if ($LASTEXITCODE) { throw 'H01 sources do not match the pinned trees' }
        foreach ($side in 'before','fixed') {
            $app = if ($side -eq 'before') { 'sealed-old' } else { 'sealed-fixed' }
            $env:APP_ROOT = Join-Path $cacheRoot $app
            $watch = [Diagnostics.Stopwatch]::StartNew()
            node.exe "$run/editor-trial.mjs" --score $side
            if ($LASTEXITCODE) { throw "H01 $side incomplete" }
            $result[$side + 'BatchMs'] = $watch.ElapsedMilliseconds
        }
    }
    if ($CaseId -ne 'H01') {
        $lines = node.exe "$run/experiments/decision/vscode-addon/run.mjs" VS02 | Tee-Object -FilePath "$run/vs02.log"
        $code = $LASTEXITCODE
        $lines | Write-Output
        $result.vs02 = $lines[0].Replace('\','/')
        $result.vs02Exit = $code
    }
    $result.finished = [DateTime]::UtcNow.ToString('o')
    $result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$run/run.json" -Encoding ascii
    if ($result.vs02Exit) { throw 'Incomplete VS02 evidence' }
    if ($Receipt) { $Receipt.Value = $run.FullName }
} finally {
    $env:APP_ROOT = $previous
    Pop-Location
}
