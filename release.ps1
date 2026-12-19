# Silent Horizon 出包与桌面同步脚本
# 用法：提交改动到 dev 后，在整合包根目录执行 .\release.ps1
# 流程：packwiz refresh -> packwiz mr export -> 以提交短哈希命名复制到桌面并清理同前缀旧包
$ErrorActionPreference = 'Stop'
$packRoot = $PSScriptRoot
Push-Location -LiteralPath $packRoot
try {
    $commit = & git rev-parse --short HEAD 2>$null
    if ($commit) { $commit = ([string]$commit).Trim() }
    if (-not $commit) { throw '无法获取当前 git 提交，请确认在 git 仓库内并已提交。' }

    $dirty = & git status --porcelain
    if ($dirty) { Write-Warning "工作区存在未提交改动；导出包对应提交 $commit，不包含未提交改动。" }

    & packwiz refresh
    if ($LASTEXITCODE -ne 0) { throw "packwiz refresh 失败（退出码 $LASTEXITCODE）。" }

    $log = & packwiz mr export 2>&1
    $log | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) { throw "packwiz mr export 失败（退出码 $LASTEXITCODE）。" }

    $exportedName = $null
    foreach ($line in $log) {
        $m = [regex]::Match([string]$line, 'Modpack exported to (.+\.mrpack)\s*$')
        if ($m.Success) { $exportedName = $m.Groups[1].Value }
    }
    if (-not $exportedName) { throw '无法从 packwiz 输出中识别导出包文件名。' }

    $exported = Join-Path $packRoot $exportedName
    if (-not (Test-Path -LiteralPath $exported)) { throw "未找到导出包：$exported" }

    $base = [IO.Path]::GetFileNameWithoutExtension($exported)
    $desktop = [Environment]::GetFolderPath('Desktop')
    if (-not $desktop -or -not (Test-Path -LiteralPath $desktop)) { throw '未找到桌面目录。' }
    $dest = Join-Path $desktop ("{0}-{1}.mrpack" -f $base, $commit)

    $old = Get-ChildItem -LiteralPath $desktop -Filter ($base + '*.mrpack') -File -ErrorAction SilentlyContinue
    foreach ($f in $old) {
        if ($f.FullName -ne $dest) {
            Remove-Item -LiteralPath $f.FullName -Force
            Write-Host "已删除旧桌面包：$($f.Name)"
        }
    }

    Copy-Item -LiteralPath $exported -Destination $dest -Force
    $srcHash = (Get-FileHash -LiteralPath $exported -Algorithm SHA256).Hash
    $dstHash = (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash
    if ($srcHash -ne $dstHash) { throw '桌面副本 SHA256 与导出包不一致。' }
    Write-Host "已同步到桌面：$dest"
    Write-Host "SHA256: $srcHash"
} finally {
    Pop-Location
}