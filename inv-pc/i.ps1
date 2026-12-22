# Invoice reader - one-step setup for a Windows PC in Korea (2026-12-22)
# Reads inv-pc/latest.txt on the repo main branch ("<commit> <sha256 nmc-inv.ps1> <sha256 run.ps1>"), downloads both files of that
# commit into %LOCALAPPDATA%\NMC\inv, checks each SHA-256, then runs nmc-inv.ps1 -Setup.
# Nothing else is installed: the reader uses Windows PowerShell and the Chrome/Edge already on this PC.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $base = 'https://raw.githubusercontent.com/ndk0102-collab/nmc-overtime/'
  $t = ([string](Invoke-WebRequest -UseBasicParsing -Uri ($base + 'main/inv-pc/latest.txt')).Content).Trim()
  if ($t -notmatch '^([0-9a-f]{40})\s+([0-9a-f]{64})\s+([0-9a-f]{64})$') { throw 'version file unreadable' }
  $c = $Matches[1]
  $want = @(@{ f = 'nmc-inv.ps1'; h = $Matches[2] }, @{ f = 'run.ps1'; h = $Matches[3] })
  $d = Join-Path $env:LOCALAPPDATA 'NMC\inv'
  New-Item -ItemType Directory -Force -Path $d | Out-Null
  Write-Host ('Downloading the invoice reader (' + $c.Substring(0, 7) + ') ...')
  foreach ($w in $want) {
    $p = Join-Path $d $w.f
    $tmp = $p + '.new'
    Invoke-WebRequest -UseBasicParsing -Uri ($base + $c + '/inv-pc/' + $w.f) -OutFile $tmp
    $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $tmp).Hash.ToLowerInvariant()
    if ($h -ne $w.h) { Remove-Item -LiteralPath $tmp -Force; throw ('file check failed: ' + $w.f + ' ' + $h) }
    Move-Item -LiteralPath $tmp -Destination $p -Force
  }
  Write-Host 'File check OK. Starting setup ...'
  & (Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File (Join-Path $d 'nmc-inv.ps1') -Setup
} catch {
  Write-Host ('Setup stopped: ' + $_.Exception.Message)
}
Read-Host 'Press Enter to close this window'
