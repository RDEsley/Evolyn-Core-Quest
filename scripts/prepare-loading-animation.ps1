$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

# Preparação manual de arte: o build consome o JSON versionado, sem depender de PowerShell.
$projectRoot = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $projectRoot 'client/public/assets/loading_evolyn.lottie'
$targetPath = Join-Path $projectRoot 'client/public/assets/loading_evolyn.json'
$archive = [System.IO.Compression.ZipFile]::OpenRead($sourcePath)

function Read-ZipText($entry) {
  if ($null -eq $entry) { throw 'Arquivo esperado não encontrado no pacote dotLottie.' }
  $reader = [System.IO.StreamReader]::new($entry.Open())
  try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
}

try {
  $manifest = (Read-ZipText ($archive.GetEntry('manifest.json'))) | ConvertFrom-Json
  $animationId = $manifest.initial.animation
  if (-not $animationId) { $animationId = $manifest.animations[0].id }
  $json = Read-ZipText ($archive.GetEntry("a/$animationId.json"))
  $animation = $json | ConvertFrom-Json
  if (-not ($animation.w -gt 0 -and $animation.h -gt 0 -and $animation.fr -gt 0)) {
    throw 'A animação não tem dimensões/FPS válidos.'
  }
  if ($animation.assets | Where-Object { $_.p -and -not $_.e }) {
    throw 'A animação contém arquivos externos; prepare os assets antes de substituir o loader.'
  }
  [System.IO.File]::WriteAllText($targetPath, $json, [System.Text.UTF8Encoding]::new($false))
} finally {
  $archive.Dispose()
}

$assetHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $sourcePath).Hash.ToLowerInvariant().Substring(0, 12)
Write-Output "JSON preparado. Use /assets/loading_evolyn.json?v=$assetHash em SYSTEM_LOADING_ASSET."
