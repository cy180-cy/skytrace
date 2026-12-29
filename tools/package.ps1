param([switch]$OfflineOnly)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$distribution = [System.IO.Path]::GetDirectoryName($projectRoot)
$encoding = [Text.UTF8Encoding]::new($true)
$guide = Join-Path $distribution '云巡_操作说明.txt'
$guideSource = Join-Path $projectRoot 'docs/操作指南.txt'
$instructions = [IO.File]::ReadAllText($guideSource) -replace '\r?\n', "`r`n"
[IO.File]::WriteAllText($guide, $instructions, $encoding)
$game = Join-Path $distribution '云巡 SKYTRACE.html'
function Write-VerifiedGameArchive {
  param([string]$Name, [string[]]$Files, [string]$Base = $distribution, [string]$SinglePath = '')
  $path = Join-Path $distribution $Name
  $outstream = [IO.File]::Open($path,[System.IO.FileMode]::Create,[System.IO.FileAccess]::Write)
  $zip = [System.IO.Compression.ZipArchive]::new($outstream,[System.IO.Compression.ZipArchiveMode]::Create,$false,[Text.Encoding]::UTF8)
  try {
     foreach ($file in $Files) {
        $rel = if ($SinglePath) { $SinglePath } else { [System.IO.Path]::GetRelativePath($Base, $file).Replace('\','/') }
        if ($rel.StartsWith('..') -or $rel -match '(^|/)(node_modules|artifacts|build|\.git)(/|$)|(^|/)(\.env(\..*)?|\.npmrc|Thumbs\.db|\.DS_Store)$|\.(tmp|log)$') {throw "Unexpected file $rel"}
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file,$rel,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
     }
  } finally { $zip.Dispose(); $outstream.Dispose() }
  $verify = Join-Path $projectRoot ('artifacts\unpack-' + [System.IO.Path]::GetFileNameWithoutExtension($Name))
  [System.IO.Compression.ZipFile]::ExtractToDirectory($path,$verify,[Text.Encoding]::UTF8,$true)
  foreach ($file in $Files) {
     $rel = if ($SinglePath) { $SinglePath } else { [System.IO.Path]::GetRelativePath($Base, $file) }
     $original = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
     $copy = (Get-FileHash -LiteralPath (Join-Path $verify $rel) -Algorithm SHA256).Hash
     if ($original -ne $copy) {throw "Archive content mismatch $rel"}
  }
  [PSCustomObject]@{Archive=$Name; Files=$Files.Count; Verified=$true; Bytes=(Get-Item -LiteralPath $path).Length}
}
if ($OfflineOnly) {
  $version = (Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
  if ($version -notmatch '^\d+\.\d+\.\d+$' -or !$instructions.Contains("V$version") -or ![IO.File]::ReadAllText($game).Contains("V$version ")) {
    throw 'Build the current version of the game and update its guide before sharing.'
  }
  Write-VerifiedGameArchive "云巡_SKYTRACE_v${version}_离线畅玩版.zip" @($game,$guide)
  return
}
$source = @('README.md','LICENSE','.gitattributes','.gitignore','package.json','package-lock.json') | ForEach-Object { Join-Path $projectRoot $_ }
foreach ($subdir in @('src','assets','tests','tools','docs')) {
  $source += @(Get-ChildItem -LiteralPath (Join-Path $projectRoot $subdir) -Recurse -File | Select-Object -ExpandProperty FullName)
}
Write-VerifiedGameArchive '云巡_离线版.zip' @($game,$guide)
Write-VerifiedGameArchive '云巡_源码.zip' ($source + @($guide))
Write-VerifiedGameArchive '云巡_服务器静态版.zip' @($game) -SinglePath 'skytrace/index.html'
