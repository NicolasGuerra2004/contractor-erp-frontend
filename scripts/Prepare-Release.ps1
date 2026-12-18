param([switch]$AuthorizeSigning, [switch]$Rehearsal, [switch]$FrontendOnly, [string]$PreviousUpdates)
$ErrorActionPreference = 'Stop'
$secret = $null
$priorPassword = $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD
Push-Location (Join-Path $PSScriptRoot '..')
try {
  if (!$PreviousUpdates) { throw 'Falta la carpeta site/updates de la versión anterior publicada.' }
  node scripts/release.mjs previous $PreviousUpdates
  if ($LASTEXITCODE -ne 0) { throw 'Revisar el paquete anterior antes de firmar.' }
  $options = @()
  if ($PreviousUpdates) { $options += $PreviousUpdates }
  if ($FrontendOnly) { $options += '--frontend-only' }
  if ($Rehearsal) {
    node scripts/release.mjs rehearsal @options
  } else {
    if (!$AuthorizeSigning) { throw "Firma no autorizada" }
    $key = Join-Path $HOME '.tauri\contractor-erp.key'
    if (!(Test-Path -LiteralPath $key -PathType Leaf) -or !(Test-Path -LiteralPath "$key.pub" -PathType Leaf)) {
      throw 'Recupere la clave permanente de firma desde su respaldo privado. No genere otra.'
    }
    $secret = Read-Host 'Clave de firma - contrasena del propietario' -AsSecureString
    if (!$secret.Length) { throw 'Se requiere contrasena' }
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [Net.NetworkCredential]::new('', $secret).Password
    node scripts/release.mjs prepare @options
  }
  if ($LASTEXITCODE -ne 0) { throw 'Preparacion incompleta. No publicar.' }
} finally {
  if ($secret) {
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $priorPassword
    $secret.Dispose()
  }
  Pop-Location
}
