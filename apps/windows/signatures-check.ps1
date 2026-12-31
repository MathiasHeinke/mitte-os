param(
  [Parameter(Mandatory)][string]$Ordner,
  [Parameter(Mandatory)][string]$Version,
  [Parameter(Mandatory)][string]$Herausgeber
)
$ErrorActionPreference = 'Stop'
$files = @(
  'Mitte-Installieren.exe'
  'x64\win-unpacked\Mitte.exe'
  'arm64\win-arm64-unpacked\Mitte.exe'
  "x64\Mitte-$Version-x64.exe"
  "arm64\Mitte-$Version-arm64.exe"
)
foreach ($file in $files) {
  $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $Ordner $file)
  if ($signature.Status -ne 'Valid' -or !$signature.TimeStamperCertificate) {
    throw "Signatur oder Zeitstempel fehlt oder ist ungueltig: $file"
  }
  $name = $signature.SignerCertificate.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
  if ($name -cne $Herausgeber) { throw "Unerwarteter Herausgeber: $file" }
  if ($env:MITTE_WINDOWS_ZERTIFIKAT -and $signature.SignerCertificate.Thumbprint -ne $env:MITTE_WINDOWS_ZERTIFIKAT) {
    throw "Unerwartetes Signaturzertifikat: $file"
  }
}
