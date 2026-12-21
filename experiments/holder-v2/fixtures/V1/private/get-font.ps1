$ErrorActionPreference = 'Stop'
$plan = Get-Content "$PSScriptRoot/selection.json" -Raw | ConvertFrom-Json
if (!(Test-Path -LiteralPath "$PSScriptRoot/upstream")) {
  git init --bare "$PSScriptRoot/upstream"
  git -C "$PSScriptRoot/upstream" fetch --no-tags --depth=2 $plan.repository ($plan.order[0].fixed + ':refs/heads/pair')
  if ($LASTEXITCODE -ne 0) { throw 'Pair unavailable' }
}
$path = Join-Path $PSScriptRoot 'codicons-0.0.46-28.tgz'
$lock = git -C "$PSScriptRoot/upstream" show 'c41c97899eaafc31571a0835f4be618bdfcc699e:remote/web/package-lock.json' | Out-String | ConvertFrom-Json -AsHashtable
$pkg = $lock.packages['node_modules/@vscode/codicons']
if ($pkg.resolved -ne 'https://registry.npmjs.org/@vscode/codicons/-/codicons-0.0.46-28.tgz') {throw 'Unexpected URL'}
if (!(Test-Path -LiteralPath $path)) { Invoke-WebRequest -Uri $pkg.resolved -OutFile $path }
if ((Get-FileHash -LiteralPath $path -Algorithm SHA512).Hash -ne [Convert]::ToHexString([Convert]::FromBase64String($pkg.integrity.Substring(7)))) { throw 'Font integrity mismatch' }
Write-Host $pkg.resolved $pkg.integrity $pkg.license

