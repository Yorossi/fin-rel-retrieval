#requires -Version 5.1
<#
.SYNOPSIS
  把插件打成"可发布到 npm"的包：改名、去 private、同步 cordis.patch.yml、补 keywords，再 pnpm pack。

.DESCRIPTION
  当前开发目录里包名是 @local/fin-rel-retrieval，且 private: true，不能发布。
  本脚本不修改开发目录，而是复制一份到 dist\publish\ 再改写，产出 dist\<name>-<version>.tgz，
  并打印给对方使用的安装 spec 与发布命令。

.PARAMETER PackageName
  发布用包名。必须是 npm 上可用的名字，例如 dsh-plugin-fin-rel-retrieval 或 @yourscope/dsh-fin-rel-retrieval。
  不能用 @local/ 开头。

.PARAMETER Version
  可选，覆盖版本号（默认沿用 package.json）。

.PARAMETER Repository
  可选，仓库地址，写进 package.json 的 repository 字段。

.PARAMETER Registry
  可选，发布目标 registry 的 http(s) 地址（公司私有源）。留空则是 npm 官方源。

.PARAMETER Publish
  打包后立即发布。不加则只打包并打印命令，不联网。

.PARAMETER DryRun
  只打印将要写入的 manifest 与实际产出位置，不做发布。
#>
param(
  [Parameter(Mandatory = $true)][string]$PackageName,
  [string]$Version = '',
  [string]$Repository = '',
  [string[]]$Keywords = @('dsh', 'dsh-plugin', 'deepseek-harness', 'skill', 'claude-code', 'codex', 'cursor', 'finance', 'financial-analysis', '财务', '关系检索'),
  [string]$Registry = '',
  [string]$Copyright = '',
  [switch]$Publish,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

if ($PackageName -like '@local/*') {
  throw "@local/ 作用域不能发布到 npm；请换成 dsh-plugin-<名字> 或 @你的scope/<名字>。"
}
if ($PackageName -notmatch '^(?:@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*$') {
  throw "包名不合法：$PackageName（只能小写字母、数字、- . _，scope 形式为 @scope/name）"
}

$PluginDir = Split-Path $PSScriptRoot -Parent
$Workspace = Split-Path $PluginDir -Parent
$Workspace = Split-Path $Workspace -Parent
$DistDir = Join-Path $Workspace 'dist'
$BuildRoot = Join-Path $DistDir 'publish'
$SafeName = $PackageName -replace '^@', '' -replace '/', '-'
$BuildDir = Join-Path $BuildRoot $SafeName

if (Test-Path -LiteralPath $BuildDir) { Remove-Item -LiteralPath $BuildDir -Recurse -Force }
New-Item -ItemType Directory -Path $BuildDir -Force | Out-Null

# 复制发布所需内容（跳过 dist / node_modules / .git）
$items = @('index.js', 'bin', 'package.json', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'skills', 'locale', 'docs', 'test', 'scripts')
foreach ($item in $items) {
  $src = Join-Path $PluginDir $item
  if (Test-Path -LiteralPath $src) {
    Copy-Item -LiteralPath $src -Destination $BuildDir -Recurse -Force
  }
}

# MIT 许可证的版权人署名（不传则沿用仓库里的 LICENSE）
if ($Copyright -ne '') {
  $licensePath = Join-Path $BuildDir 'LICENSE'
  $license = Get-Content -LiteralPath $licensePath -Raw -Encoding UTF8
  $license = [regex]::Replace($license, '(?m)^Copyright \(c\) \d{4} .*$', "Copyright (c) $((Get-Date).Year) $Copyright")
  [System.IO.File]::WriteAllText($licensePath, $license, (New-Object System.Text.UTF8Encoding($false)))
}

# 改写 manifest
$manifestPath = Join-Path $BuildDir 'package.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$manifest.name = $PackageName
if ($Version -ne '') { $manifest.version = $Version }
$manifest.PSObject.Properties.Remove('private')
if ($null -eq $manifest.license) {
  $manifest | Add-Member -NotePropertyName license -NotePropertyValue 'MIT'
}
$manifest | Add-Member -NotePropertyName keywords -NotePropertyValue $Keywords -Force
if ($Repository -ne '') {
  $manifest | Add-Member -NotePropertyName repository -NotePropertyValue ([pscustomobject]@{ type = 'git'; url = $Repository }) -Force
}
$json = $manifest | ConvertTo-Json -Depth 20
[System.IO.File]::WriteAllText($manifestPath, $json + "`n", (New-Object System.Text.UTF8Encoding($false)))

# 同步 patch 里的 name（漏改这一处，装上去就是空行）
$patchPath = Join-Path $BuildDir 'cordis.patch.yml'
$patch = Get-Content -LiteralPath $patchPath -Raw -Encoding UTF8
$patch = [regex]::Replace($patch, "(?m)^(\s*name:\s*)'[^']*'\s*$", "`$1'$PackageName'")
[System.IO.File]::WriteAllText($patchPath, $patch, (New-Object System.Text.UTF8Encoding($false)))

if ($DryRun) {
  Write-Host "== package.json (publish copy) =="
  Write-Host $json
  Write-Host "== cordis.patch.yml =="
  Write-Host $patch
  Write-Host "== build dir: $BuildDir"
  exit 0
}

# 打包
$node = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
if (-not (Test-Path -LiteralPath $node)) {
  $node = Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\node\bin\node.exe'
}
$pnpm = Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness\resources\runtime\pnpm\bin\pnpm.cjs'
if (-not (Test-Path -LiteralPath $node) -or -not (Test-Path -LiteralPath $pnpm)) {
  throw '找不到 DSH 自带的 node/pnpm，可改用系统 pnpm：pnpm pack --pack-destination <dist>'
}

Push-Location $BuildDir
try {
  # 用 node 重新缩进 manifest，避免 ConvertTo-Json 的空格格式
  & $node (Join-Path $PSScriptRoot 'format-json.mjs') $manifestPath
  $packOut = & $node $pnpm pack --pack-destination $DistDir 2>&1
  if ($LASTEXITCODE -ne 0) { throw "pnpm pack 失败：`n$($packOut -join "`n")" }
} finally {
  Pop-Location
}

$tgzName = ($manifest.name -replace '^@', '' -replace '/', '-') + '-' + $manifest.version + '.tgz'
$tgzPath = Join-Path $DistDir $tgzName
if (-not (Test-Path -LiteralPath $tgzPath)) {
  # pnpm 可能按 name-version 命名 tarball，找不到就用最新的
  $tgzPath = (Get-ChildItem $DistDir -Filter '*.tgz' | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
  $tgzName = Split-Path $tgzPath -Leaf
}

Write-Host ''
Write-Host "已产出：$tgzPath" -ForegroundColor Green
Write-Host ''
Write-Host '发布到 registry：'
if ($Registry -ne '') {
  Write-Host "  npm publish `"$tgzPath`" --registry $Registry"
} else {
  Write-Host "  npm publish `"$tgzPath`"            # 先 npm login"
  Write-Host "  # 或： pnpm publish `"$tgzPath`""
}

if ($Publish) {
  $npm = Get-Command npm -ErrorAction SilentlyContinue
  if (-not $npm) { throw '系统里没有 npm，无法执行 -Publish；上面命令可在装有 npm 的机器上手动运行。' }
  $npmArgs = @('publish', $tgzPath)
  if ($Registry -ne '') { $npmArgs += @('--registry', $Registry) }
  & $npm.Source @npmArgs
  if ($LASTEXITCODE -ne 0) { throw "npm publish 失败，退出码 $LASTEXITCODE" }
  Write-Host '已发布。' -ForegroundColor Green
}

Write-Host ''
Write-Host '对方安装（二选一）：'
Write-Host "  · 网页：侧栏 插件 → 添加插件 → 填 $($manifest.name) → 安装"
Write-Host "  · 对话：用 plugin_manager 安装 $($manifest.name)"
Write-Host ''
Write-Host '提醒：当前 DSH 版本插件不支持自动更新，升级需先卸载再装新版。'
