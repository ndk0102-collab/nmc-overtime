# Invoice reader - one-step setup for a Windows PC in Korea (2026-12-22)
# Downloads the reader (nmc-inv.ps1, pinned commit) into %LOCALAPPDATA%\NMC\inv, checks its SHA-256, then runs its -Setup.
# Nothing else is downloaded or installed: the reader uses Windows PowerShell and the Chrome/Edge already on this PC.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $d = Join-Path $env:LOCALAPPDATA 'NMC\inv'
  New-Item -ItemType Directory -Force -Path $d | Out-Null
  $p = Join-Path $d 'nmc-inv.ps1'
  Write-Host 'Downloading the invoice reader ...'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/ndk0102-collab/nmc-overtime/1f4bee7138edef02f2902e3a7f1111373085ba14/inv-pc/nmc-inv.ps1' -OutFile $p
  $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLowerInvariant()
  if ($h -ne '164e224601e6db7eb2d7404ec355d83dbd19491c04aec3b21da1dfb4de29b2ab') { throw ('file check failed: ' + $h) }
  Write-Host 'File check OK. Starting setup ...'
  & (Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File $p -Setup
} catch {
  Write-Host ('Setup stopped: ' + $_.Exception.Message)
}
Read-Host 'Press Enter to close this window'
