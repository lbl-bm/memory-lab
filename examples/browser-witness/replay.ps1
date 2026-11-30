param(
  [string]$Run = 'browser-witness-replay',
  [switch]$Recapture
)
$ErrorActionPreference = 'Stop'
if ($Run -notmatch '^[a-zA-Z0-9_-]+$') { throw 'Choose a new run name using letters, numbers, underscores or hyphens.' }
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$history = (Resolve-Path (Join-Path $root '../memory-lab-retention-quality/runs')).Path
$assets = Join-Path $history 'quality-assets'
function Invoke-Node([string[]]$Arguments) {
  & node @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Node exited with $LASTEXITCODE" }
}
Push-Location $root
try {
  $out = Join-Path (Join-Path $root 'runs') $Run
  if (Test-Path -LiteralPath $out) { throw 'Choose a new run directory.' }
  New-Item -ItemType Directory -Path $out | Out-Null
  $measure = 'examples/browser-witness/measure.mjs'
  $old = 'ab7fd172ef589809c5b720841f4b0ccb60fbb622'
  $new = '903b30831a0f96fafb5bab66742ad44aa5fb762b'
  foreach ($set in @('quality-v1','quality-repeat')) {
    $data = Join-Path $history $set
    Invoke-Node @($measure,$data,'historical',$old,(Join-Path $out "history-$set-ab7fd17"))
    Invoke-Node @($measure,$data,'historical',$new,(Join-Path $out "history-$set-final"))
  }
  foreach ($case in @(@('browser-witness','browser-eval'),@('browser-repeat','browser-repeat'))) {
    $name = $case[0]
    $prefix = $case[1]
    if ($Recapture) {
      $data = Join-Path $out $name
      Invoke-Node @('examples/browser-witness/capture.mjs',$data,$assets)
    } else {
      $data = Join-Path (Join-Path $root 'runs') $name
      $expected = if ($name -eq 'browser-witness') { '80a757461b623fb520b4118728cf1a8ccdcc2712e53ae36f743283d0102d528d' } else { '9e0f53a784d10f9446424728d695a5c244eea7d67e6d3f9dccb4522e0889fb4a' }
      if ((Get-FileHash -LiteralPath (Join-Path $data 'freeze.json') -Algorithm SHA256).Hash -ne $expected) { throw "Unexpected input manifest for $name" }
    }
    Invoke-Node @($measure,$data,'browser',$old,(Join-Path $out "$prefix-ab7fd17"))
    Invoke-Node @($measure,$data,'browser',$new,(Join-Path $out "$prefix-final"))
    Invoke-Node @($measure,$data,'browser','memlab',(Join-Path $out "$prefix-memlab"))
    if ($name -eq 'browser-witness') {
      Invoke-Node @($measure,$data,'browser',$new,(Join-Path $out 'browser-eval-ablation-final'),'heap-only')
      Invoke-Node @('examples/browser-witness/guards.mjs',$data,(Join-Path $out 'browser-eval-ab7fd17/engine'),(Join-Path $out 'browser-eval-final/engine'),(Join-Path $out 'guards'))
    }
  }
  Invoke-Node @('examples/browser-witness/probe.mjs',(Join-Path $out 'probe.json'))
  Invoke-Node @('examples/browser-witness/compare.mjs',$out,$history,(Join-Path $out 'comparison'))
} finally {
  Pop-Location
}
