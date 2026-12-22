# Invoice reader launcher - the scheduled task runs this file (2026-12-22).
# 1) Reads inv-pc/latest.txt on the repo main branch: "<commit> <sha256 of nmc-inv.ps1> <sha256 of run.ps1>".
# 2) If nmc-inv.ps1 in this folder differs, downloads that commit's nmc-inv.ps1 and replaces it only when its SHA-256 matches.
# 3) Runs nmc-inv.ps1 (which keeps this launcher up to date the same way).
$ProgressPreference = 'SilentlyContinue'
$d = $PSScriptRoot
$p = Join-Path $d 'nmc-inv.ps1'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $base = 'https://raw.githubusercontent.com/ndk0102-collab/nmc-overtime/'
  $t = ([string](Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 -Uri ($base + 'main/inv-pc/latest.txt')).Content).Trim()
  if ($t -match '^([0-9a-f]{40})\s+([0-9a-f]{64})\s+([0-9a-f]{64})$') {
    $env:NMC_INV_LATEST = $t
    $c = $Matches[1]; $h = $Matches[2]
    $cur = ''
    if (Test-Path -LiteralPath $p) { $cur = (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLowerInvariant() }
    if ($cur -ne $h) {
      $tmp = $p + '.new'
      Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 -Uri ($base + $c + '/inv-pc/nmc-inv.ps1') -OutFile $tmp
      if ((Get-FileHash -Algorithm SHA256 -LiteralPath $tmp).Hash.ToLowerInvariant() -eq $h) { Move-Item -LiteralPath $tmp -Destination $p -Force }
      else { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
    }
  }
} catch { }
if (Test-Path -LiteralPath $p) { & $p }
