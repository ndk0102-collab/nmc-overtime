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
  Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/ndk0102-collab/nmc-overtime/1919d19756d3e0afd008a7c6b5d638276767a06d/inv-pc/nmc-inv.ps1' -OutFile $p
  $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLowerInvariant()
  if ($h -ne '3e38ceaec43abcbf0bd9bac4ea0883a769038b04ad104f4897aa8e00f79289e6') { throw ('file check failed: ' + $h) }
  Write-Host 'File check OK. Starting setup ...'
  & (Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File $p -Setup
} catch {
  Write-Host ('Setup stopped: ' + $_.Exception.Message)
}
Read-Host 'Press Enter to close this window'
