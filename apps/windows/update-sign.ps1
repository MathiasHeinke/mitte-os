#requires -Version 7.3
using namespace System.Security.Cryptography
param([switch]$Einrichten)
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Der Windows-Schlüsselspeicher wird benötigt.' }
$name = 'Mitte.Windows.Beta.1'
$datei = Join-Path $PSScriptRoot 'update-pruefschluessel.txt'
$anbieter = [CngProvider]::MicrosoftSoftwareKeyStorageProvider
if ($Einrichten -and !(Test-Path -LiteralPath $datei) -and ![CngKey]::Exists($name, $anbieter)) {
  $vorgaben = [CngKeyCreationParameters]::new()
  $vorgaben.Provider = $anbieter
  $vorgaben.KeyUsage = [CngKeyUsages]::Signing
  $vorgaben.ExportPolicy = [CngExportPolicies]::None
  [CngKey]::Create([CngAlgorithm]::ECDsaP256, $name, $vorgaben).Dispose()
}
if (![CngKey]::Exists($name, $anbieter)) { throw 'Der MITTE-Updateschlüssel fehlt in diesem Windows-Konto.' }
$schluessel = [CngKey]::Open($name, $anbieter)
$signierer = [ECDsaCng]::new($schluessel)
try {
  $offen = [Convert]::ToBase64String($signierer.ExportSubjectPublicKeyInfo())
  if ($Einrichten -and !(Test-Path -LiteralPath $datei)) {
    Set-Content -LiteralPath $datei -Value $offen -Encoding ascii
  }
  if ((Get-Content -LiteralPath $datei -Raw).Trim() -cne $offen) {
    throw 'Der öffentliche Prüfschlüssel gehört zu einem anderen Signierrechner.'
  }
  if ($Einrichten) { return }
  $daten = [Console]::In.ReadToEnd()
  if (!$daten -or $daten.Length -gt 8192 -or ($daten | ConvertFrom-Json).kanal -cne 'mitte-windows-beta-v1') {
    throw 'Die Windows-Versionsliste fehlt.'
  }
  $signatur = $signierer.SignData([Text.Encoding]::UTF8.GetBytes($daten), [HashAlgorithmName]::SHA256,
    [DSASignatureFormat]::Rfc3279DerSequence)
  [Convert]::ToBase64String($signatur)
} finally {
  $signierer.Dispose()
  $schluessel.Dispose()
}
