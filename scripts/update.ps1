$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot

if ((Test-Path (Join-Path $Root '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host 'Pulling latest updates via git...'
  git -C $Root pull --ff-only origin main
  if ($LASTEXITCODE -ne 0) {
    throw 'git pull failed. Resolve local changes or download release zip instead.'
  }
} else {
  $ReleaseUrl = 'https://github.com/Ghost4786/AetherTab-Anime/releases/latest/download/AetherTab-extension.zip'
  $FallbackUrl = 'https://github.com/Ghost4786/AetherTab-Anime/archive/refs/heads/main.zip'
  $TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("aethertab_upd_" + [Guid]::NewGuid().ToString('N'))
  $ZipPath = Join-Path $TempDir 'update.zip'
  $ExtractDir = Join-Path $TempDir 'unzipped'
  New-Item -ItemType Directory -Path $ExtractDir -Force | Out-Null

  try {
    Write-Host 'Downloading latest clean AetherTab release...'
    try {
      Invoke-WebRequest -Uri $ReleaseUrl -OutFile $ZipPath -UseBasicParsing
    } catch {
      Write-Host 'Release asset unavailable yet; falling back to main archive...'
      Invoke-WebRequest -Uri $FallbackUrl -OutFile $ZipPath -UseBasicParsing
    }

    Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force
    $SourceRoot = $ExtractDir
    if (-not (Test-Path (Join-Path $SourceRoot 'manifest.json'))) {
      $Nested = Get-ChildItem -Path $ExtractDir -Directory | Select-Object -First 1
      if ($Nested -and (Test-Path (Join-Path $Nested.FullName 'manifest.json'))) {
        $SourceRoot = $Nested.FullName
      } else {
        throw 'Downloaded archive did not contain manifest.json'
      }
    }

    foreach ($Item in @('manifest.json', 'newtab.html', 'popup.html', 'LICENSE', 'assets', 'css', 'data', 'icons', 'js')) {
      $Src = Join-Path $SourceRoot $Item
      if (Test-Path $Src) {
        Copy-Item -Path $Src -Destination $Root -Recurse -Force
      }
    }
  } finally {
    Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

$Manifest = Get-Content (Join-Path $Root 'manifest.json') -Raw | ConvertFrom-Json
Write-Host ""
Write-Host "AetherTab updated cleanly to v$($Manifest.version)." -ForegroundColor Green
Write-Host "Open chrome://extensions (or edge://extensions) and click Reload on AetherTab."
