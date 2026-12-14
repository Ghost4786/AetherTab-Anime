param(
  [string]$OutDir = ""
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) {
  $OutDir = Join-Path $Root 'dist'
}

$Manifest = Get-Content (Join-Path $Root 'manifest.json') -Raw | ConvertFrom-Json
$Version = $Manifest.version
$Stage = Join-Path ([System.IO.Path]::GetTempPath()) ("aethertab_store_" + [Guid]::NewGuid().ToString('N'))
$ZipName = "AetherTab-edge-store-v$Version.zip"
$ZipOut = Join-Path $OutDir $ZipName

New-Item -ItemType Directory -Path $Stage -Force | Out-Null
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

try {
  foreach ($Item in @('manifest.json', 'newtab.html', 'popup.html', 'LICENSE', 'assets', 'css', 'data', 'icons', 'js')) {
    $Src = Join-Path $Root $Item
    if (Test-Path $Src) {
      Copy-Item -Path $Src -Destination $Stage -Recurse -Force
    }
  }

  if (Test-Path $ZipOut) {
    Remove-Item -Path $ZipOut -Force
  }
  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $ZipArchive = [System.IO.Compression.ZipFile]::Open($ZipOut, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    $StageFiles = Get-ChildItem -Path $Stage -Recurse -File
    foreach ($File in $StageFiles) {
      $RelPath = $File.FullName.Substring($Stage.Length).TrimStart('\', '/').Replace('\', '/')
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $ZipArchive,
        $File.FullName,
        $RelPath,
        [System.IO.Compression.CompressionLevel]::Optimal
      ) | Out-Null
    }
  } finally {
    $ZipArchive.Dispose()
  }
  Write-Host "Built store zip: $ZipOut"
} finally {
  Remove-Item -Path $Stage -Recurse -Force -ErrorAction SilentlyContinue
}
