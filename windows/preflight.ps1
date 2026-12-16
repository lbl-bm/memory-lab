param([string]$Manifest = "$PSScriptRoot\standard.json", [switch]$NodeOnly)
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\.."
try {
    $m = Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json
    if ((node.exe -p process.versions.node) -ne $m.node) { throw "Expected Node $($m.node)" }
    if ((pnpm.cmd --version) -ne $m.pnpm) { throw "Expected pnpm $($m.pnpm)" }
    $head = git rev-parse HEAD
    if ($LASTEXITCODE) { throw 'Git checkout required' }
    $lock = (Get-FileHash pnpm-lock.yaml -Algorithm SHA256).Hash
    node.exe -e "const p=require('./package.json');for(const [k,v] of Object.entries({...p.dependencies,...p.devDependencies}))if(require('./node_modules/'+k+'/package.json').version!==v)throw Error(k)"
    if ($LASTEXITCODE) { throw 'Run pnpm.cmd install --frozen-lockfile --ignore-scripts' }
    Write-Host "Node $($m.node) pnpm $($m.pnpm) HEAD $head lock $lock"
    if (!$NodeOnly) {
        $paths = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
                   "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
                   ([Environment]::GetFolderPath('ProgramFilesX86') + '\Google\Chrome\Application\chrome.exe'))
        if ($env:MEMORY_LAB_CHROME) { $paths = @($env:MEMORY_LAB_CHROME) }
        $chrome = $paths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
        if (!$chrome) { throw 'Set MEMORY_LAB_CHROME to Google Chrome' }
        $info = (Get-Item -LiteralPath $chrome).VersionInfo
        if ($info.ProductName -ne 'Google Chrome' -or $info.ProductVersion -ne $m.chrome) {
            throw "Expected Google Chrome $($m.chrome), found $($info.ProductName) $($info.ProductVersion)"
        }
        Write-Host "Chrome $($info.ProductVersion)"
        $chrome
    }
} finally { Pop-Location }
