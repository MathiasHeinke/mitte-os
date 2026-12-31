# requires -Version 7.0
$ErrorActionPreference = 'Stop'
$selection = Join-Path $PSScriptRoot '../../windows/certum-prepare.ps1'
$check = Join-Path $PSScriptRoot '../../windows/signatures-check.ps1'

# Only in this test process. Read neither the certificate store nor real files.
function New-TestCertificates {
  param([string]$LiteralPath, [switch]$CodeSigningCert)
  if (!$CodeSigningCert -or $LiteralPath -ne 'Cert:\CurrentUser\My') { throw 'Falscher Zertifikatsspeicher' }
  $store
}
function New-TestSignature {
  param([string]$LiteralPath)
  [void]$loaded.Add($LiteralPath)
  [pscustomobject]@{Status = 'Valid'; TimeStamperCertificate = $true; SignerCertificate = $signer}
}
Set-Alias -Name Get-ChildItem -Value New-TestCertificates -Scope Script
Set-Alias -Name Get-AuthenticodeSignature -Value New-TestSignature -Scope Script
function Assert-TestFailure([scriptblock]$Aktion, [string]$Muster) {
  try { & $Aktion } catch {
    if ($_.Exception.Message -match $Muster) { return }
    throw
  }
  throw "Fehler erwartet für $Muster"
}
function New-TestCertificate([string]$Zeichen) {
  $data = [pscustomobject]@{
    Issuer = 'CN=Certum Test'; Thumbprint = $Zeichen * 40; HasPrivateKey = $true
    NotBefore = (Get-Date).AddDays(-1); NotAfter = (Get-Date).AddDays(1)
  }
  Add-Member -InputObject $data -MemberType ScriptMethod -Name GetNameInfo -Value { 'Testverlag' }
  $data
}

$old = New-TestCertificate '1'
$old.NotAfter = (Get-Date).AddHours(-1)
$without = New-TestCertificate '2'
$without.HasPrivateKey = $false
$foreign = New-TestCertificate '3'
$foreign.Issuer = 'CN=Teststelle'
$store = @($old, $without, $foreign)
Assert-TestFailure { & $selection } 'Kein passendes'
$signer = New-TestCertificate 'A'
$store += $signer
& $selection
if ($env:MITTE_WINDOWS_ZERTIFIKAT -ne $signer.Thumbprint -or
    $env:MITTE_WINDOWS_HERAUSGEBER -cne 'Testverlag') { throw 'Falsche Zertifikatsauswahl' }
$second = New-TestCertificate 'B'
$store += $second
Assert-TestFailure { & $selection } 'Mehrere'
Assert-TestFailure { & $selection -Fingerabdruck $old.Thumbprint } 'Kein passendes'
Assert-TestFailure { & $selection -Fingerabdruck 'ungültig' } 'Fingerabdruck'
& $selection -Fingerabdruck $second.Thumbprint

$loaded = [System.Collections.Generic.HashSet[string]]::new()
Assert-TestFailure { & $check $PSScriptRoot '1.2.3.4' 'Testverlag' } 'Unerwartetes Signaturzertifikat'
$loaded.Clear()
$signer = $second
Assert-TestFailure { & $check $PSScriptRoot '1.2.3.4' 'Fremder Verlag' } 'Unerwarteter Herausgeber'
$loaded.Clear()
& $check $PSScriptRoot '1.2.3.4' 'Testverlag'
if ($loaded.Count -ne 5) { throw 'Starter, beide Apps und beide Installer prüfen.' }
