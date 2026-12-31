# requires -Version 7.3
using namespace System.Security.Cryptography
param([switch]$Einrichten)
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Der Windows-Schlüsselspeicher wird benötigt.' }
$name = 'Mitte.Windows.Beta.1'
$file = Join-Path $PSScriptRoot 'update-public-key.txt'
$provider = [CngProvider]::MicrosoftSoftwareKeyStorageProvider
if ($Einrichten -and !(Test-Path -LiteralPath $file) -and ![CngKey]::Exists($name, $provider)) {
  $parameters = [CngKeyCreationParameters]::new()
  $parameters.Provider = $provider
  $parameters.KeyUsage = [CngKeyUsages]::Signing
  $parameters.ExportPolicy = [CngExportPolicies]::None
  [CngKey]::Create([CngAlgorithm]::ECDsaP256, $name, $parameters).Dispose()
}
if (![CngKey]::Exists($name, $provider)) { throw 'Der MITTE-Updateschlüssel fehlt in diesem Windows-Konto.' }
$key = [CngKey]::Open($name, $provider)
$signer = [ECDsaCng]::new($key)
try {
  $public = [Convert]::ToBase64String($signer.ExportSubjectPublicKeyInfo())
  if ($Einrichten -and !(Test-Path -LiteralPath $file)) {
    Set-Content -LiteralPath $file -Value $public -Encoding ascii
  }
  if ((Get-Content -LiteralPath $file -Raw).Trim() -cne $public) {
    throw 'Der öffentliche Prüfschlüssel gehört zu einem anderen Signierrechner.'
  }
  if ($Einrichten) { return }
  $data = [Console]::In.ReadToEnd()
  if (!$data -or $data.Length -gt 8192 -or ($data | ConvertFrom-Json).kanal -cne 'mitte-windows-beta-v1') {
    throw 'Die Windows-Versionsliste fehlt.'
  }
  $signature = $signer.SignData([Text.Encoding]::UTF8.GetBytes($data), [HashAlgorithmName]::SHA256,
    [DSASignatureFormat]::Rfc3279DerSequence)
  [Convert]::ToBase64String($signature)
} finally {
  $signer.Dispose()
  $key.Dispose()
}
