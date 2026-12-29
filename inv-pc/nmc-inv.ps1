<#
  NMC 발행 사이트 계산서 읽기 — 한국 컴퓨터용 (2026-12-22)

  TaxBill365처럼 해외 접속을 막는 발행 사이트의 알림 메일 링크를, 이 컴퓨터(한국)에 깔린 Chrome 또는 Edge로 열어
  계산서 화면을 회사 서버로 보냅니다. 서버가 화면을 읽어 확인한 뒤 공문함 · 장부에 넣습니다.
  (GitHub 자동 작업이 하는 일과 같습니다 — GitHub 컴퓨터는 해외에 있어 이 사이트에 접속하지 못합니다.)

  · 작업 스케줄러가 30분마다 창 없이 실행합니다. 설치 때 관리자 확인([예])을 받으면 로그인하지 않아도 실행하고(절전 중이면 깨워서),
    못 받으면 이 사용자가 로그인해 있을 때만 실행합니다. 처리할 건이 없으면 서버에 한 번 묻고 끝납니다.
  · 인증: 이 컴퓨터에서 만든 열쇠(이 컴퓨터에서만 풀리게 잠가 사용자 폴더에 둠 — 로그인 없이 도는 작업도 풀 수 있게). 서버에는 열쇠의 해시만 있습니다.
  · 비밀번호 칸 · 주민번호 칸에는 아무것도 넣지 않습니다. 승인 · 거부 · 발행 같은 단추는 누르지 않습니다. 사이트에서 파일을 받지 않습니다.
  · 새 판: 작업은 run.ps1을 실행합니다. run.ps1과 이 파일은 저장소 main의 inv-pc/latest.txt(커밋 · 파일별 SHA-256)를 보고,
    다르면 그 커밋의 파일을 받아 SHA-256이 맞을 때만 바꿉니다(다음 실행부터 적용).
  · 확인: 회사 서버 '발행 사이트 읽기 기록' 시트의 실행 요약에 '판 xxxxxxx · 로그인 없이(또는 로그인 상태)'가 남습니다.
  · 이 컴퓨터에 남기는 것: 이 프로그램이 있는 폴더의 열쇠 파일(key.dat, 잠김)과 실행 기록(log.txt — 사이트 이름과 결과만). 브라우저는 매번 빈 임시 프로필로 열고 지웁니다.
  · 따로 까는 것 없음: 윈도우에 들어 있는 PowerShell과 이미 깔린 Chrome(없으면 Edge)만 씁니다.

  사용:  (없음) 한 번 실행 · -Setup 설치(연결 신청 → 승인 기다림 → 작업 스케줄러 등록 · 시험 실행) · -Pair · -Install · -Uninstall · -Status
#>
param([switch]$Pair, [switch]$Install, [switch]$Uninstall, [switch]$Status, [switch]$Setup, [switch]$Elevated, [string]$TaskUser = '')

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }

$OnWin = ($env:OS -eq 'Windows_NT')
$Api = 'https://script.google.com/macros/s/AKfycbzg5mbJ9hkPn6Ld7hzNICzRYcsTDM_vVFdWZXV2qAy6QSYJFQVOvREsvE5NjIyy_05M/exec'
$Test = ($env:NMC_INV_TEST -eq '1' -and [string]$env:NMC_API -ne '')   # 작업 공간 시험 (가짜 서버 · 가짜 사이트)
if ($Test) { $Api = $env:NMC_API }
$Home0 = $(if ($Test -and $env:NMC_INV_DIR) { $env:NMC_INV_DIR } elseif ($PSScriptRoot) { $PSScriptRoot } else { Join-Path $HOME '.nmc-inv' })   # 열쇠 · 기록은 이 프로그램이 있는 폴더에
New-Item -ItemType Directory -Force -Path $Home0 | Out-Null
$KeyFile = Join-Path $Home0 'key.dat'
$LogFile = Join-Path $Home0 'log.txt'
$TaskName = 'NMC 계산서 읽기'
$Repo = 'https://raw.githubusercontent.com/ndk0102-collab/nmc-overtime/'
$Mode = $(try { if ([Diagnostics.Process]::GetCurrentProcess().SessionId -eq 0 -and $OnWin) { '로그인 없이' } else { '로그인 상태' } } catch { '' })   # 세션 0 = 로그인 없이 도는 작업
$Ver = $(try { if ($PSCommandPath) { (Get-FileHash -Algorithm SHA256 -LiteralPath $PSCommandPath).Hash.Substring(0, 7).ToLowerInvariant() } else { '' } } catch { '' })
$T0 = Get-Date
$Hosts = @{ ecount = '(^|\.)ecount\.com$'; taxbill365 = '(^|\.)taxbill365\.com$'; unipost = '(^|\.)unipost\.co\.kr$'; smartbill = '(^|\.)smartbill\.co\.kr$'; bolta = '(^|\.)bolta\.io$'; drbill = '(^|\.)softcity\.co\.kr$' }
$Names = @{ ecount = '이카운트'; taxbill365 = 'TaxBill365'; unipost = '유니포스트'; smartbill = '스마트빌'; bolta = '볼타'; drbill = '경영박사' }

function Say([string]$m) {
  $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $m
  try { [Console]::Out.WriteLine($line) } catch { }
  try {
    if ((Test-Path -LiteralPath $LogFile) -and (Get-Item -LiteralPath $LogFile).Length -gt 300KB) {
      $keep = Get-Content -LiteralPath $LogFile -Encoding UTF8 | Select-Object -Last 1500
      Set-Content -LiteralPath $LogFile -Value $keep -Encoding UTF8
    }
    Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
  } catch { }
}

# ───────── 열쇠 (이 윈도우 사용자만 풀 수 있게 DPAPI로 잠금) ─────────
function B64u([byte[]]$b) { return [Convert]::ToBase64String($b).TrimEnd('=').Replace('+', '-').Replace('/', '_') }
function Sha256Hex([string]$s) {
  $sha = [Security.Cryptography.SHA256]::Create()
  try { $h = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($s)) } finally { $sha.Dispose() }
  return (($h | ForEach-Object { $_.ToString('x2') }) -join '')
}
function Lock-Text([string]$s) {   # 이 컴퓨터에서만 풀림(DPAPI LocalMachine). 파일은 사용자 폴더 안이라 이 사용자 · 관리자만 읽음
  if ($OnWin) {
    Add-Type -AssemblyName System.Security
    $b = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($s), $null, [Security.Cryptography.DataProtectionScope]::LocalMachine)
    return 'dpapim:' + [Convert]::ToBase64String($b)
  }
  return 'plain:' + $s   # 윈도우가 아닌 곳(작업 공간 시험)만
}
function Unlock-Text([string]$t) {
  if ($t.StartsWith('dpapim:') -or $t.StartsWith('dpapi:')) {
    Add-Type -AssemblyName System.Security
    $m = $(if ($t.StartsWith('dpapim:')) { [Security.Cryptography.DataProtectionScope]::LocalMachine } else { [Security.Cryptography.DataProtectionScope]::CurrentUser })
    $b = [Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($t.Substring($t.IndexOf(':') + 1)), $null, $m)
    return [Text.Encoding]::UTF8.GetString($b)
  }
  if ($t.StartsWith('plain:') -and -not $OnWin) { return $t.Substring(6) }
  throw 'key-format'
}
function Fix-KeyScope {   # 예전 열쇠(이 사용자 잠금)를 이 컴퓨터 잠금으로 다시 잠금 — 같은 열쇠라 다시 승인할 필요 없음
  if (-not $OnWin -or -not (Test-Path -LiteralPath $KeyFile)) { return }
  try {
    $t = (Get-Content -LiteralPath $KeyFile -Raw).Trim()
    if (-not $t.StartsWith('dpapi:')) { return }
    $k = Unlock-Text $t
    Set-Content -LiteralPath $KeyFile -Value (Lock-Text $k) -Encoding ASCII
    Say '열쇠를 이 컴퓨터 잠금으로 바꿈 (로그인 없이 실행 대비)'
  } catch { }
}
function Get-Key([switch]$Make) {
  if (Test-Path -LiteralPath $KeyFile) { return (Unlock-Text ((Get-Content -LiteralPath $KeyFile -Raw).Trim())) }
  if (-not $Make) { return $null }
  $b = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($b) } finally { $rng.Dispose() }
  $k = B64u $b
  Set-Content -LiteralPath $KeyFile -Value (Lock-Text $k) -Encoding ASCII
  return $k
}
function Rand-Tag([int]$n) {
  $b = New-Object byte[] $n
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($b) } finally { $rng.Dispose() }
  $abc = 'abcdefghijkmnpqrstuvwxyz23456789'
  return -join ($b | ForEach-Object { $abc[$_ % $abc.Length] })
}

# ───────── 회사 서버 ─────────
function JStr([string]$s) {   # JSON 글자 (큰 화면도 빠르게 — 내장 치환)
  if ($null -eq $s) { return 'null' }
  $s = $s.Replace('\', '\\').Replace('"', '\"').Replace("`r", '\r').Replace("`n", '\n').Replace("`t", '\t')
  if ($s -match '[\x00-\x1f\u2028\u2029]') { $s = [regex]::Replace($s, '[\x00-\x1f\u2028\u2029]', { param($m) '\u' + ([int][char]$m.Value).ToString('x4') }) }
  return '"' + $s + '"'
}
function Http-Send([string]$method, [string]$url, [byte[]]$body) {
  $req = [Net.HttpWebRequest]::Create($url)
  $req.Method = $method
  $req.AllowAutoRedirect = $false
  $req.Timeout = 180000
  $req.ReadWriteTimeout = 180000
  $req.UserAgent = 'NMC-inv-pc/1'
  if ($null -ne $body) {
    $req.ContentType = 'text/plain; charset=utf-8'
    $req.ContentLength = $body.Length
    $st = $req.GetRequestStream()
    try { $st.Write($body, 0, $body.Length) } finally { $st.Close() }
  }
  $resp = $null
  try { $resp = $req.GetResponse() } catch [Net.WebException] { $resp = $_.Exception.Response; if ($null -eq $resp) { throw } }
  try {
    $code = [int]$resp.StatusCode
    $loc = [string]$resp.Headers['Location']
    $ms = New-Object IO.MemoryStream
    $rs = $resp.GetResponseStream()
    try { $rs.CopyTo($ms) } finally { $rs.Close() }
    return @{ code = $code; loc = $loc; text = [Text.Encoding]::UTF8.GetString($ms.ToArray()) }
  } finally { $resp.Close() }
}
function Api([string]$fn, [hashtable]$p) {
  $parts = New-Object 'System.Collections.Generic.List[string]'
  $parts.Add('"action":"inv.call"')
  $parts.Add('"fn":' + (JStr $fn))
  foreach ($k in $p.Keys) {
    $v = $p[$k]
    if ($null -eq $v) { continue }
    if ($v -is [string]) { $parts.Add((JStr $k) + ':' + (JStr $v)) }
    elseif ($v -is [bool]) { $parts.Add((JStr $k) + ':' + $(if ($v) { 'true' } else { 'false' })) }
    else { $parts.Add((JStr $k) + ':' + ([long]$v).ToString([Globalization.CultureInfo]::InvariantCulture)) }
  }
  $body = [Text.Encoding]::UTF8.GetBytes('{' + ($parts -join ',') + '}')
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $j = $null; $last = ''
  for ($k = 0; $k -lt 3 -and $null -eq $j; $k++) {
    try {
      $r = Http-Send 'POST' $Api $body
      $hop = 0
      while (($r.code -eq 301 -or $r.code -eq 302 -or $r.code -eq 303 -or $r.code -eq 307) -and $r.loc -and $hop -lt 5) { $r = Http-Send 'GET' $r.loc $null; $hop++ }   # 구글 서버는 결과를 다른 주소로 넘겨 줌
      if ($r.code -ne 200) { throw ('http ' + $r.code) }
      $j = $r.text | ConvertFrom-Json
    } catch { $j = $null; $last = [string]$_.Exception.Message; Start-Sleep -Seconds 3 }
  }
  if ($null -eq $j) { throw ('net: ' + $last) }
  if (-not $j.ok) { $e = New-Object Exception ('api:' + ([string]$j.error -replace '[^a-z_]', '')); throw $e }
  return $j.data
}

# ───────── 브라우저 (Chrome DevTools 연결 — 이 컴퓨터의 Chrome/Edge를 창 없이) ─────────
function Find-Browser {
  if ($Test -and $env:NMC_BROWSER) { return $env:NMC_BROWSER }
  $c = @()
  foreach ($root in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)) {
    if ($root) { $c += (Join-Path $root 'Google\Chrome\Application\chrome.exe') }
  }
  foreach ($root in @(${env:ProgramFiles(x86)}, $env:ProgramFiles)) {
    if ($root) { $c += (Join-Path $root 'Microsoft\Edge\Application\msedge.exe') }
  }
  foreach ($p in $c) { if (Test-Path -LiteralPath $p) { return $p } }
  return $null
}
$script:Ws = $null; $script:CdpId = 0; $script:Proc = $null; $script:Udd = $null
$script:RxBuf = New-Object byte[] 1048576
$script:RxAcc = New-Object IO.MemoryStream
$script:RxTask = $null
$script:Sess = New-Object 'System.Collections.Generic.List[string]'   # 이 건의 화면들 (페이지 · 다른 주소 프레임 · 팝업)
$script:SessType = @{}
$script:MainCtx = @{}   # 세션|프레임 → 페이지 자체 스크립트 영역
$script:IsoCtx = @{}    # 세션|프레임 → 읽기 전용 영역
$script:Dialogs = New-Object 'System.Collections.Generic.List[string]'
$script:Ctx = $null; $script:PageSid = $null; $script:PageTarget = $null; $script:UA = $null

function Cdp-SendRaw([string]$json) {
  $b = [Text.Encoding]::UTF8.GetBytes($json)
  $seg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(, $b)
  [void]$script:Ws.SendAsync($seg, [Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).GetAwaiter().GetResult()
}
function Cdp-Recv([int]$ms) {   # 한 통 받기 (시간 안에 못 받으면 $null — 받기는 계속 걸어 둠)
  $end = [DateTime]::UtcNow.AddMilliseconds($ms)
  while ($true) {
    if ($null -eq $script:RxTask) {
      $seg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(, $script:RxBuf)
      $script:RxTask = $script:Ws.ReceiveAsync($seg, [Threading.CancellationToken]::None)
    }
    $left = [int][Math]::Max(0, ($end - [DateTime]::UtcNow).TotalMilliseconds)
    if (-not $script:RxTask.Wait($left)) { return $null }
    $r = $script:RxTask.Result
    $script:RxTask = $null
    if ($r.MessageType -eq [Net.WebSockets.WebSocketMessageType]::Close) { throw 'cdp closed' }
    $script:RxAcc.Write($script:RxBuf, 0, $r.Count)
    if ($r.EndOfMessage) {
      $s = [Text.Encoding]::UTF8.GetString($script:RxAcc.ToArray())
      $script:RxAcc.SetLength(0)
      return $s
    }
  }
}
function Cdp-Post([string]$method, $params, [string]$sid) {   # 보내기만 (응답은 Cdp가 버림)
  $script:CdpId++
  $o = [ordered]@{ id = $script:CdpId; method = $method; params = $(if ($null -eq $params) { @{} } else { $params }) }
  if ($sid) { $o.sessionId = $sid }
  Cdp-SendRaw ($o | ConvertTo-Json -Depth 20 -Compress)
  return $script:CdpId
}
function Add-Sess([string]$sid, [string]$type) {
  if ($script:Sess.Contains($sid)) { return }
  $script:Sess.Add($sid); $script:SessType[$sid] = $type
  [void](Cdp-Post 'Page.enable' @{} $sid)
  [void](Cdp-Post 'Runtime.enable' @{} $sid)
  [void](Cdp-Post 'Target.setAutoAttach' @{ autoAttach = $true; waitForDebuggerOnStart = $false; flatten = $true } $sid)
  if ($script:UA) { [void](Cdp-Post 'Network.setUserAgentOverride' @{ userAgent = $script:UA; acceptLanguage = 'ko-KR,ko;q=0.9'; platform = 'Win32' } $sid) }
  if ($type -eq 'page') { [void](Cdp-Post 'Emulation.setFocusEmulationEnabled' @{ enabled = $true } $sid) }
}
function Cdp-Event($m) {
  $p = $m.params
  switch ([string]$m.method) {
    'Page.javascriptDialogOpening' {   # 알림 창은 닫고 글만 적어 둠
      $script:Dialogs.Add((([string]$p.message) -replace '\s+', ' '))
      [void](Cdp-Post 'Page.handleJavaScriptDialog' @{ accept = $false } ([string]$m.sessionId))
    }
    'Target.attachedToTarget' {
      $ti = $p.targetInfo
      if ($ti.browserContextId -and $script:Ctx -and $ti.browserContextId -ne $script:Ctx) { return }
      if ($ti.type -eq 'iframe' -or $ti.type -eq 'page') { Add-Sess ([string]$p.sessionId) ([string]$ti.type) }
    }
    'Target.targetCreated' {   # 이 건에서 새로 뜬 창(팝업)도 봄
      $ti = $p.targetInfo
      if ($ti.type -eq 'page' -and $ti.openerId -and $script:Ctx -and $ti.browserContextId -eq $script:Ctx -and $ti.targetId -ne $script:PageTarget) {
        [void](Cdp-Post 'Target.attachToTarget' @{ targetId = [string]$ti.targetId; flatten = $true } $null)
      }
    }
    'Target.detachedFromTarget' { $sid = [string]$p.sessionId; [void]$script:Sess.Remove($sid) }
    'Runtime.executionContextCreated' {
      $c = $p.context
      if ($c.auxData -and $c.auxData.isDefault) { $script:MainCtx[[string]$m.sessionId + '|' + [string]$c.auxData.frameId] = [int]$c.id }
    }
    'Runtime.executionContextsCleared' {
      $pre = [string]$m.sessionId + '|'
      foreach ($k in @($script:MainCtx.Keys)) { if ($k.StartsWith($pre)) { $script:MainCtx.Remove($k) } }
      foreach ($k in @($script:IsoCtx.Keys)) { if ($k.StartsWith($pre)) { $script:IsoCtx.Remove($k) } }
    }
  }
}
function Cdp([string]$method, $params, [string]$sid, [int]$ms = 30000) {
  $id = Cdp-Post $method $params $sid
  $end = [DateTime]::UtcNow.AddMilliseconds($ms)
  while ($true) {
    $left = [int](($end - [DateTime]::UtcNow).TotalMilliseconds)
    if ($left -le 0) { throw ('cdp timeout ' + $method) }
    $raw = Cdp-Recv $left
    if ($null -eq $raw) { throw ('cdp timeout ' + $method) }
    $m = $raw | ConvertFrom-Json
    if ($null -ne $m.id) {
      if ([int]$m.id -eq $id) {
        if ($m.error) { throw ('cdp ' + $method + ': ' + [string]$m.error.message) }
        return $m.result
      }
      continue
    }
    Cdp-Event $m
  }
}
function Cdp-Pump([int]$ms) {   # 기다리는 동안 들어온 알림 처리
  $end = [DateTime]::UtcNow.AddMilliseconds($ms)
  while ($true) {
    $left = [int](($end - [DateTime]::UtcNow).TotalMilliseconds)
    if ($left -le 0) { return }
    $raw = Cdp-Recv $left
    if ($null -eq $raw) { return }
    $m = $raw | ConvertFrom-Json
    if ($null -eq $m.id) { Cdp-Event $m }
  }
}
function Start-Browser {
  $exe = Find-Browser
  if (-not $exe) { throw 'nobrowser' }
  $script:Udd = Join-Path ([IO.Path]::GetTempPath()) ('nmc-inv-' + (Rand-Tag 8))
  New-Item -ItemType Directory -Force -Path $script:Udd | Out-Null
  $a = @('--headless=new', '--remote-debugging-port=0', ('"--user-data-dir=' + $script:Udd + '"'), '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--mute-audio', '--lang=ko-KR', '--window-size=1280,1800', '--disable-features=Translate,IsolateOrigins,site-per-process', '--disable-site-isolation-trials', 'about:blank')
  if (-not $OnWin -and $Test) { $a += '--no-sandbox' }
  if ($OnWin) { $script:Proc = Start-Process -FilePath $exe -ArgumentList $a -PassThru -WindowStyle Hidden }
  else { $script:Proc = Start-Process -FilePath $exe -ArgumentList $a -PassThru -RedirectStandardError (Join-Path ([IO.Path]::GetTempPath()) 'nmc-inv-browser.err') -RedirectStandardOutput (Join-Path ([IO.Path]::GetTempPath()) 'nmc-inv-browser.out') }
  $portFile = Join-Path $script:Udd 'DevToolsActivePort'
  $end = (Get-Date).AddSeconds(30)
  while (-not (Test-Path -LiteralPath $portFile)) {
    if ((Get-Date) -gt $end -or $script:Proc.HasExited) { throw 'browser-start' }
    Start-Sleep -Milliseconds 300
  }
  Start-Sleep -Milliseconds 300
  $l = @(Get-Content -LiteralPath $portFile)
  $script:Ws = New-Object System.Net.WebSockets.ClientWebSocket
  [void]$script:Ws.ConnectAsync([Uri]('ws://127.0.0.1:' + $l[0].Trim() + $l[1].Trim()), [Threading.CancellationToken]::None).GetAwaiter().GetResult()
  $v = Cdp 'Browser.getVersion' @{} $null
  $script:UA = ([string]$v.userAgent) -replace 'Headless(Chrome|Edg)', '$1'
  if ($OnWin -eq $false) { $script:UA = $script:UA -replace '\(X11; Linux x86_64\)', '(Windows NT 10.0; Win64; x64)' }
  try { [void](Cdp 'Browser.setDownloadBehavior' @{ behavior = 'deny' } $null) } catch { }
  [void](Cdp 'Target.setDiscoverTargets' @{ discover = $true } $null)
  return ([string]$v.product)
}
function Stop-Browser {
  try { if ($script:Ws -and $script:Ws.State -eq 'Open') { [void](Cdp-Post 'Browser.close' @{} $null) } } catch { }
  try { if ($script:Proc -and -not $script:Proc.WaitForExit(8000)) { Stop-Process -Id $script:Proc.Id -Force } } catch { }   # 이 프로그램이 연 브라우저만
  try { if ($script:Ws) { $script:Ws.Dispose() } } catch { }
  Start-Sleep -Milliseconds 500
  try { if ($script:Udd) { Remove-Item -LiteralPath $script:Udd -Recurse -Force } } catch { }
}
function New-Item-Page {   # 건마다 새 브라우저 영역 (쿠키 · 기록 섞이지 않게)
  $script:Sess.Clear(); $script:SessType.Clear(); $script:MainCtx.Clear(); $script:IsoCtx.Clear(); $script:Dialogs.Clear()
  $script:Ctx = [string](Cdp 'Target.createBrowserContext' @{ disposeOnDetach = $true } $null).browserContextId
  $t = Cdp 'Target.createTarget' @{ url = 'about:blank'; browserContextId = $script:Ctx } $null
  $script:PageTarget = [string]$t.targetId
  $a = Cdp 'Target.attachToTarget' @{ targetId = $script:PageTarget; flatten = $true } $null
  $script:PageSid = [string]$a.sessionId
  Add-Sess $script:PageSid 'page'
  Cdp-Pump 300
}
function Close-Item-Page {
  try { if ($script:Ctx) { [void](Cdp 'Target.disposeBrowserContext' @{ browserContextId = $script:Ctx } $null 15000) } } catch { }
  $script:Ctx = $null; $script:PageSid = $null; $script:Sess.Clear()
}

# ───────── 화면 안에서 실행하는 글 (GitHub 자동 작업 read.mjs와 같은 규칙) ─────────
$JsScan = @'
(() => {
  const T = (document.body && document.body.innerText) || '';
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const ins = Array.from(document.querySelectorAll('input')).filter((e) => e.type !== 'hidden' && vis(e));
  const lab = (e) => { const l = e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); return [e.name, e.id, e.placeholder, e.title, e.getAttribute('aria-label'), l && l.textContent].filter(Boolean).join(' '); };
  const jumin = (e) => /CORP_NO[45]|jumin|resident|ssn|주민|생년|birth/i.test(lab(e));   // TaxBill365: 주민번호 뒷자리(CORP_NO5)가 type=password — 비밀번호 화면이 아님
  const bizPw = (e) => e.type === 'password' && e.id === 'input_saup' && e.name === 'companyNo';   // 경영박사: 사업자번호 칸이 글자를 가리는 칸 — 비밀번호 화면이 아님
  return JSON.stringify({ inv: /승\s*인\s*번\s*호/.test(T) && /공\s*급\s*가\s*액/.test(T) && /등\s*록\s*번\s*호/.test(T), pw: ins.some((e) => e.type === 'password' && !jumin(e) && !bizPw(e)),
    tables: document.querySelectorAll('table').length, len: T.length, title: document.title || '', ready: document.readyState,
    ins: ins.slice(0, 12).map((e) => (e.type || 'text') + (e.maxLength > 0 && e.maxLength < 100 ? '/' + e.maxLength : '')),
    expired: /조회\s*(기간|가능\s*기간)[^.]{0,20}(지났|만료|경과)|기간이\s*(지났|만료)|만료된|존재하지\s*않는|찾을\s*수\s*없습니다/.test(T) });
})()
'@
$JsMarkBiz = @'
(() => {
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const lab = (e) => { const l = e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); return [e.name, e.id, e.placeholder, e.title, e.getAttribute('aria-label'), l && l.textContent].filter(Boolean).join(' '); };
  const bizPw = (e) => e.type === 'password' && e.id === 'input_saup' && e.name === 'companyNo';   // 경영박사
  const bad = (e) => !bizPw(e) && (e.type === 'password' || /CORP_NO[45]|jumin|resident|주민|생년|birth|passw|pwd|비밀/i.test(lab(e)));
  const ins = Array.from(document.querySelectorAll('input')).filter((e) => (/^(text|tel|number|search)?$/.test(e.type || '') || bizPw(e)) && vis(e) && !e.disabled && !e.readOnly && !bad(e));
  document.querySelectorAll('[data-nmc-biz]').forEach((e) => e.removeAttribute('data-nmc-biz'));
  const named = ['CORP_NO1', 'CORP_NO2', 'CORP_NO3'].map((n) => ins.find((e) => e.name === n));
  if (named.every(Boolean)) { named.forEach((e, i) => e.setAttribute('data-nmc-biz', String(i + 1))); return '3'; }
  for (let i = 0; i + 2 < ins.length; i++) {
    if (ins[i].maxLength === 3 && ins[i + 1].maxLength === 2 && ins[i + 2].maxLength === 5) { [0, 1, 2].forEach((k) => ins[i + k].setAttribute('data-nmc-biz', String(k + 1))); return '3'; }
  }
  const one = ins.find((e) => /사업자|biz|corp|saup|regno|business|등록된?\s*번호/i.test(lab(e)));
  if (one) { one.setAttribute('data-nmc-biz', '0'); return one.maxLength === 12 ? '1d' : '1'; }
  return '';
})()
'@
$JsMarkGo = @'
(() => {
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const banned = /승인|거부|반려|수신|삭제|발행|전송|결제|가입|탈퇴|취소|인쇄|다운|저장|XML|PDF/i;
  const txt = (e) => [e.innerText, e.value, e.alt, e.title, e.getAttribute('aria-label'), e.querySelector && e.querySelector('img') && e.querySelector('img').alt].filter(Boolean).join(' ').trim();
  const hint = (e) => txt(e) + ' ' + (e.getAttribute('src') || '') + ' ' + (e.getAttribute('onclick') || '') + ' ' + (e.getAttribute('href') || '');
  const last = document.querySelector('[data-nmc-biz="3"]') || document.querySelector('[data-nmc-biz="0"]');
  const all = Array.from(document.querySelectorAll('button, input[type=submit], input[type=button], input[type=image], a, img'));
  const ok = (e) => vis(e) && !banned.test(txt(e)) && /확인|조회|보기|열람|로그인|다음|confirm|btn_?ok|submit|check|login|search/i.test(hint(e));
  document.querySelectorAll('[data-nmc-go]').forEach((e) => e.removeAttribute('data-nmc-go'));
  let pick = null;
  if (last) pick = all.find((e) => (last.compareDocumentPosition(e) & 4) && ok(e)) || null;
  if (!pick) pick = all.find(ok) || null;
  if (!pick) return '';
  const t = pick.tagName === 'IMG' && pick.closest('a') ? pick.closest('a') : pick;
  t.setAttribute('data-nmc-go', '1');
  return (pick.tagName + ' ' + txt(pick)).replace(/\s+/g, ' ').slice(0, 24);
})()
'@

function Host-Of([string]$u) { try { return ([Uri]$u).Host.ToLowerInvariant() } catch { return '' } }
function Allowed([string]$site, [string]$u) {
  $h = Host-Of $u
  if ($Test) { return ($h -eq 'localhost' -or $h -eq '127.0.0.1') }
  return ($Hosts.ContainsKey($site) -and $h -match $Hosts[$site])
}
function Get-Frames {   # 모든 화면의 프레임 { sid, id, url }
  $out = New-Object 'System.Collections.Generic.List[object]'
  foreach ($sid in @($script:Sess)) {
    $t = $null
    try { $t = Cdp 'Page.getFrameTree' @{} $sid 10000 } catch { continue }
    $stack = New-Object System.Collections.Stack
    $stack.Push($t.frameTree)
    while ($stack.Count -gt 0) {
      $n = $stack.Pop()
      $out.Add(@{ sid = $sid; id = [string]$n.frame.id; url = [string]$n.frame.url })
      if ($n.childFrames) { foreach ($c in @($n.childFrames)) { $stack.Push($c) } }
    }
  }
  return $out
}
function Eval-In($f, [string]$js, [switch]$Main) {   # 프레임 안에서 실행 → 글 (못 하면 $null)
  $key = $f.sid + '|' + $f.id
  if ($Main) {
    if (-not $script:MainCtx.ContainsKey($key)) { return $null }
    $ctxId = $script:MainCtx[$key]
  } else {
    if (-not $script:IsoCtx.ContainsKey($key)) {
      try { $w = Cdp 'Page.createIsolatedWorld' @{ frameId = $f.id; worldName = 'nmc'; grantUniveralAccess = $true } $f.sid 10000 } catch { return $null }
      $script:IsoCtx[$key] = [int]$w.executionContextId
    }
    $ctxId = $script:IsoCtx[$key]
  }
  try { $r = Cdp 'Runtime.evaluate' @{ expression = $js; contextId = $ctxId; returnByValue = $true; awaitPromise = $true } $f.sid 30000 }
  catch { if (-not $Main) { $script:IsoCtx.Remove($key) }; return $null }
  if ($r.exceptionDetails) { if (-not $Main) { $script:IsoCtx.Remove($key) }; return $null }
  if ($null -eq $r.result.value) { return '' }
  return [string]$r.result.value
}
function Scan-Frames([string]$site) {   # 그 사이트 주소의 프레임만 훑음 (광고 프레임 등은 건너뜀)
  $out = New-Object 'System.Collections.Generic.List[object]'
  $seen = @{}
  foreach ($f in @(Get-Frames)) {
    if ($seen.ContainsKey($f.id) -or -not (Allowed $site $f.url)) { continue }
    $s = Eval-In $f $JsScan
    if (-not $s) { continue }
    $seen[$f.id] = 1
    $out.Add(@{ f = $f; s = ($s | ConvertFrom-Json); url = $f.url })
  }
  return $out
}
function Find-Inv([string]$site, [int]$ms) {
  $end = (Get-Date).AddMilliseconds($ms)
  while ($true) {
    $fs = @(Scan-Frames $site)
    $hit = $null
    foreach ($x in $fs) { if ($x.s.inv) { $hit = $x; break } }
    if ($hit -or (Get-Date) -gt $end) { return @{ hit = $hit; fs = $fs } }
    Cdp-Pump 1500
  }
}
function Settle([int]$ms) {   # 첫 화면이 다 열릴 때까지 (최대 ms)
  $end = (Get-Date).AddMilliseconds($ms)
  while ((Get-Date) -lt $end) {
    $st = ''
    try { $st = [string](Cdp 'Runtime.evaluate' @{ expression = 'document.readyState'; returnByValue = $true } $script:PageSid 10000).result.value } catch { $st = '' }
    if ($st -eq 'complete') { break }
    Cdp-Pump 500
  }
  Cdp-Pump 1500
}
function Key-Press([string]$ch) {
  $code = ''; $vk = 0
  if ($ch -match '^\d$') { $code = 'Digit' + $ch; $vk = 48 + [int]$ch } elseif ($ch -eq '-') { $code = 'Minus'; $vk = 189 } else { return }
  [void](Cdp 'Input.dispatchKeyEvent' @{ type = 'keyDown'; key = $ch; code = $code; text = $ch; unmodifiedText = $ch; windowsVirtualKeyCode = $vk; nativeVirtualKeyCode = $vk } $script:PageSid)
  [void](Cdp 'Input.dispatchKeyEvent' @{ type = 'keyUp'; key = $ch; code = $code; windowsVirtualKeyCode = $vk; nativeVirtualKeyCode = $vk } $script:PageSid)
}
function Type-In($f, [string]$sel, [string]$val) {   # 칸에 실제 타자처럼 넣고, 안 들어갔으면 값으로 넣음
  $q = "document.querySelector('" + $sel + "')"
  $ok = Eval-In $f ("(() => { const e = " + $q + "; if (!e) return 'no'; e.scrollIntoView({ block: 'center' }); e.focus(); e.value = ''; return document.activeElement === e ? 'ok' : 'nofocus'; })()")
  if ($ok -eq 'ok') { foreach ($ch in $val.ToCharArray()) { Key-Press ([string]$ch) } }
  $now = Eval-In $f ("(() => { const e = " + $q + "; return e ? e.value : ''; })()")
  if ($now -ne $val) {
    [void](Eval-In $f ("(() => { const e = " + $q + "; if (!e) return 'no'; const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); d.set.call(e, " + (JStr $val) + "); " +
      "['input', 'change', 'keyup'].forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true }))); return 'set'; })()"))
    return 'set'
  }
  return 'typed'
}
function Click-Go($f) {   # 표시한 단추 누름 (페이지 자체 스크립트 영역에서 — javascript: 링크도 그대로 실행)
  $js = "(() => { const e = document.querySelector('[data-nmc-go=""1""]'); if (!e) return 'no'; e.scrollIntoView({ block: 'center' }); e.click(); return 'ok'; })()"
  $r = Eval-In $f $js -Main
  if ($null -eq $r) { $r = Eval-In $f $js }
  return $r
}
function Press-Enter {
  [void](Cdp 'Input.dispatchKeyEvent' @{ type = 'keyDown'; key = 'Enter'; code = 'Enter'; text = "`r"; windowsVirtualKeyCode = 13; nativeVirtualKeyCode = 13 } $script:PageSid)
  [void](Cdp 'Input.dispatchKeyEvent' @{ type = 'keyUp'; key = 'Enter'; code = 'Enter'; windowsVirtualKeyCode = 13; nativeVirtualKeyCode = 13 } $script:PageSid)
}
function Get-Html($f) {   # 프레임 화면 전체 (나눠서 받음)
  $n = Eval-In $f "(() => { window.__nmcH = '<!DOCTYPE html>\n' + document.documentElement.outerHTML; return String(window.__nmcH.length); })()"
  if (-not $n) { return '' }
  $len = [Math]::Min([int]$n, 2900000)
  $sb = New-Object Text.StringBuilder $len
  for ($i = 0; $i -lt $len; $i += 400000) {
    $part = Eval-In $f ("window.__nmcH.substr(" + $i + ", " + [Math]::Min(400000, $len - $i) + ")")
    if ($null -eq $part) { break }
    [void]$sb.Append($part)
  }
  return $sb.ToString()
}
function Diag($fs, $notes, $hit) {
  $f = @()
  $k = 0
  foreach ($x in @($fs)) {
    if ($k -ge 6) { break }; $k++
    $p = '?'
    try { $u = [Uri]$x.url; $p = $u.Host + $u.AbsolutePath } catch { }
    if ($p.Length -gt 60) { $p = $p.Substring(0, 60) }
    $f += ($p + ' 표' + $x.s.tables + $(if (@($x.s.ins).Count) { ' 칸[' + (@($x.s.ins) -join ',') + ']' } else { '' }) + $(if ($x.s.inv) { ' 계산서' } else { '' }))
  }
  $a = @()
  if ($hit) { $a += ('읽은 프레임 ' + [array]::IndexOf(@($fs), $hit)) }
  $a += ('frames ' + @($fs).Count + ': ' + ($f -join ' | '))
  if (@($notes).Count) { $a += (@($notes) -join ' · ') }
  if ($script:Dialogs.Count) { $a += ('알림: ' + ((@($script:Dialogs) | ForEach-Object { if ($_.Length -gt 60) { $_.Substring(0, 60) } else { $_ } }) -join ' / ')) }
  if (@($fs).Count) { $t = [string]@($fs)[0].s.title; if ($t.Length -gt 40) { $t = $t.Substring(0, 40) }; $a += ('제목 ' + $t) }
  return ($a -join ' · ')
}

function Read-One($it) {   # 한 건 → @{ html; note } 또는 @{ fail; note; html }
  $notes = New-Object 'System.Collections.Generic.List[string]'
  New-Item-Page
  try {
    $err = ''
    for ($k = 0; $k -lt 2; $k++) {   # 느린 곳 · 잠깐 끊김 → 한 번 더
      try { $nav = Cdp 'Page.navigate' @{ url = [string]$it.url } $script:PageSid 90000; $err = [string]$nav.errorText } catch { $err = [string]$_.Exception.Message }
      if (-not $err) { break }
      Start-Sleep -Seconds 3
    }
    if ($err) {
      $m = [regex]::Match($err, 'net::ERR_[A-Z_]+|timeout'); $e = $(if ($m.Success) { $m.Value } else { 'other' })
      return @{ fail = $(if ($e -match 'TIMED_OUT|CONNECTION_RESET|CONNECTION_REFUSED|CONNECTION_CLOSED') { 'blocked' } else { 'open' }); note = ('goto ' + $e) }
    }
    Settle 15000
    $got = Find-Inv $it.site $(if ($it.site -eq 'ecount') { 30000 } else { 4000 })
    if (-not @($got.fs).Count) {   # 그 사이트 주소의 화면이 하나도 없음 (다른 곳으로 넘어감 · 오류 화면)
      $top = ''
      try { $top = Host-Of ([string](Cdp 'Runtime.evaluate' @{ expression = 'location.href'; returnByValue = $true } $script:PageSid 10000).result.value) } catch { }
      return @{ fail = 'open'; note = ('그 사이트 화면이 아님 · 첫 화면 ' + $(if ($top) { $top } else { '?' })) }
    }
    if (-not $got.hit -and $it.biz) {   # 사업자번호를 넣어야 열리는 곳
      foreach ($x in @($got.fs)) { if ($x.s.pw) { return @{ fail = 'pw'; note = 'password'; html = (Get-Html $x.f) } } }
      foreach ($x in @($got.fs)) { if ($x.s.expired) { return @{ fail = 'expired'; note = (Diag $got.fs $notes $null) } } }
      $done = ''
      foreach ($x in @($got.fs)) {
        if (-not (Allowed $it.site $x.url)) { continue }
        $m = Eval-In $x.f $JsMarkBiz
        if (-not $m) { continue }
        $b = [string]$it.biz
        if ($m -eq '3') {
          $t1 = Type-In $x.f '[data-nmc-biz="1"]' $b.Substring(0, 3)
          $t2 = Type-In $x.f '[data-nmc-biz="2"]' $b.Substring(3, 2)
          $t3 = Type-In $x.f '[data-nmc-biz="3"]' $b.Substring(5)
          if ($t1 -eq 'set' -or $t2 -eq 'set' -or $t3 -eq 'set') { $notes.Add('값으로 넣음') }
        } else {
          $v = $(if ($m -eq '1d') { $b.Substring(0, 3) + '-' + $b.Substring(3, 2) + '-' + $b.Substring(5) } else { $b })
          if ((Type-In $x.f '[data-nmc-biz="0"]' $v) -eq 'set') { $notes.Add('값으로 넣음') }
        }
        $go = Eval-In $x.f $JsMarkGo
        $notes.Add('칸 ' + $m + $(if ($go) { ' · 단추 ' + $go } else { ' · Enter' }))
        if ($go) { if ((Click-Go $x.f) -ne 'ok') { $notes.Add('단추 못 누름') } }
        else { [void](Eval-In $x.f ("(() => { const e = document.querySelector('" + $(if ($m -eq '3') { '[data-nmc-biz="3"]' } else { '[data-nmc-biz="0"]' }) + "'); if (e) e.focus(); return 'ok'; })()")); Press-Enter }
        $done = $m
        break
      }
      if (-not $done) {
        $all = ''
        foreach ($x in @($got.fs)) { $all += ('<!-- frame ' + (Host-Of $x.url) + ' -->' + (Get-Html $x.f)) }
        return @{ fail = 'nobiz_in'; note = (Diag $got.fs $notes $null); html = $all }
      }
      Cdp-Pump 1500
      Settle 12000
      $got = Find-Inv $it.site 25000
    }
    if ($got.hit) {
      $html = Get-Html $got.hit.f
      if ($html) { return @{ html = $html; note = (Diag $got.fs $notes $got.hit) } }
    }
    foreach ($x in @($got.fs)) { if ($x.s.pw) { return @{ fail = 'pw'; note = (Diag $got.fs $notes $null) } } }
    foreach ($x in @($got.fs)) { if ($x.s.expired) { return @{ fail = 'expired'; note = (Diag $got.fs $notes $null) } } }
    $all = ''
    foreach ($x in @($got.fs)) { $all += ('<!-- frame ' + (Host-Of $x.url) + ' -->' + (Get-Html $x.f)) }
    if ($all.Length -gt 2900000) { $all = $all.Substring(0, 2900000) }
    return @{ fail = 'nopage'; note = (Diag $got.fs $notes $null); html = $all }
  } finally {
    Close-Item-Page
  }
}

function Update-Self {   # 저장소 main의 inv-pc/latest.txt = "커밋 SHA256(nmc-inv.ps1) SHA256(run.ps1)" — 다르면 그 커밋의 파일을 받아 해시가 맞을 때만 바꿈(다음 실행부터)
  if ($Test -or -not $OnWin) { return }
  try {
    $t = [string]$env:NMC_INV_LATEST   # run.ps1이 이미 받아 둔 것
    if (-not $t) { $t = [string](Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 -Uri ($Repo + 'main/inv-pc/latest.txt')).Content }
    $t = $t.Trim()
    if ($t -notmatch '^([0-9a-f]{40})\s+([0-9a-f]{64})\s+([0-9a-f]{64})$') { return }
    $c = $Matches[1]
    $want = @(@{ f = 'nmc-inv.ps1'; h = $Matches[2] }, @{ f = 'run.ps1'; h = $Matches[3] })
    foreach ($w in $want) {
      $dst = Join-Path $Home0 $w.f
      $cur = $(if (Test-Path -LiteralPath $dst) { (Get-FileHash -Algorithm SHA256 -LiteralPath $dst).Hash.ToLowerInvariant() } else { '' })
      if ($cur -eq $w.h) { continue }
      $tmp = $dst + '.new'
      Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 -Uri ($Repo + $c + '/inv-pc/' + $w.f) -OutFile $tmp
      if ((Get-FileHash -Algorithm SHA256 -LiteralPath $tmp).Hash.ToLowerInvariant() -ne $w.h) { Remove-Item -LiteralPath $tmp -Force; Say ($w.f + ' 새 판 파일 확인 실패 — 바꾸지 않음'); continue }
      Move-Item -LiteralPath $tmp -Destination $dst -Force
      Say ($w.f + ' 새 판(' + $c.Substring(0, 7) + ')으로 바꿈 — 다음 실행부터 적용')
    }
  } catch { Say ('새 판 확인 건너뜀: ' + (([string]$_.Exception.Message) -replace '\s+', ' ')) }
}
function Run-Locked {   # 한 번에 하나만 (로그인 없이 도는 작업과 창에서 돌린 것이 겹치지 않게 — 전역 이름)
  $mtx = $null
  try { $mtx = New-Object Threading.Mutex($false, 'Global\NMC-inv-reader') } catch { $mtx = New-Object Threading.Mutex($false, 'Local\NMC-inv-reader') }
  $have = $false
  try { $have = $mtx.WaitOne(0) } catch [Threading.AbandonedMutexException] { $have = $true }
  if (-not $have) { Say '이미 실행 중입니다'; $mtx.Dispose(); return }
  try {
    Say ('실행 시작 · ' + $Mode + ' · 판 ' + $Ver)
    Fix-KeyScope
    Run-Once
  } finally { try { $mtx.ReleaseMutex() } catch { }; $mtx.Dispose() }
}

function Run-Once {
  $key = Get-Key
  if (-not $key) { Say '연결 열쇠가 없습니다 (-Pair로 연결 신청부터)'; return }
  $tag = (Get-Date -Format 'yyyyMMddHHmmss') + (Rand-Tag 4)
  $P = $null
  try { $P = Api 'pend' @{ dk = $key; run = $tag } }
  catch {
    $m = [string]$_.Exception.Message
    if ($m -eq 'api:auth') { Say '서버가 이 컴퓨터를 승인하지 않았습니다 (연결 신청 뒤 편집기 invDevOk, 또는 끊김)' } else { Say ('서버 연결 실패: ' + $m) }
    return
  }
  $items = @($P.items)
  if (-not $items.Count -or $null -eq $items[0]) { Say ('처리할 건 0' + $(if ($P.left) { ' (남은 건 ' + $P.left + ')' } else { '' })); return }
  Say ('처리할 건 ' + $items.Count)
  $prod = ''
  try { $prod = Start-Browser }
  catch { Say ('브라우저를 열지 못함: ' + $_.Exception.Message); try { [void](Api 'done' @{ dk = $key; run = $tag; n = 0; ok = 0; ms = [long]((Get-Date) - $T0).TotalMilliseconds; note = 'browser' }) } catch { }; Stop-Browser; return }
  $ok = 0; $n = 0; $ck = 0; $ckOk = 0
  try {
    foreach ($it in $items) {
      $r = $null
      try { $r = Read-One $it } catch { $em = 'exception ' + (([string]$_.Exception.Message) -replace '\s+', ' '); if ($em.Length -gt 80) { $em = $em.Substring(0, 80) }; $r = @{ fail = 'err'; note = $em } }
      $body = @{ dk = $key; run = $tag; id = [string]$it.id; note = [string]$r.note }
      if ($r.fail) { $body.fail = [string]$r.fail; if ($r.html) { $body.html = [string]$r.html } } else { $body.html = [string]$r.html }
      $res = $null; $why = ''
      try { $res = Api 'put' $body } catch { $why = ([string]$_.Exception.Message) -replace '^api:', '' }
      if ($res -and -not $res.ok) { $why = [string]$res.why }
      if (-not $why -and $r.fail) { $why = [string]$r.fail }
      $nm = $(if ($Names.ContainsKey([string]$it.site)) { $Names[[string]$it.site] } else { [string]$it.site })
      if ($it.check) {
        $ck++; if ($res -and $res.ok) { $ckOk++ }
        Say ($nm + ' 시험 읽기: ' + $(if ($res -and $res.ok) { '일치' } else { '맞지 않음 (' + $why + ')' }))
        continue
      }
      $n++; if ($res -and $res.ok) { $ok++ }
      Say ($nm + ': ' + $(if ($res -and $res.ok) { $(if ($res.dup) { '이미 있음' } else { '읽음' }) } else { '못 읽음 (' + $why + ')' }))
    }
  } finally {
    Stop-Browser
  }
  $ms = [long]((Get-Date) - $T0).TotalMilliseconds
  try { [void](Api 'done' @{ dk = $key; run = $tag; n = $n; ok = $ok; ms = $ms; note = ($prod + ' · 판 ' + $Ver + ' · ' + $Mode + $(if ($ck) { ' · 시험 ' + $ckOk + '/' + $ck } else { '' })) }) } catch { }
  Say ('끝: ' + $ok + '/' + $n + $(if ($ck) { ' · 시험 ' + $ckOk + '/' + $ck } else { '' }) + ' · ' + [int]($ms / 1000) + '초')
}

function Do-Pair {
  $key = Get-Key -Make
  $dh = Sha256Hex $key
  $name = ([string]$env:COMPUTERNAME) -replace '[^0-9A-Za-z _.\-]', ''
  if (-not $name) { $name = 'PC' }
  $r = Api 'pair' @{ dh = $dh; name = $name }
  if ($r.paired) { Say ('이미 연결된 컴퓨터입니다: ' + $dh.Substring(0, 10) + ' (' + $name + ')') }
  else { Say ('연결 신청 번호: ' + $dh.Substring(0, 10) + ' (' + $name + ') — 30분 안에 편집기 invDevs()에서 같은 번호를 확인한 뒤 invDevOk()') }
}
function Me-User { if ($env:USERDOMAIN) { return ($env:USERDOMAIN + '\' + $env:USERNAME) } else { return [string]$env:USERNAME } }
function Is-Admin { try { return (New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) } catch { return $false } }
function Log-Since([datetime]$t0) {   # 기록(log.txt)에서 t0 뒤의 줄
  if (-not (Test-Path -LiteralPath $LogFile)) { return @() }
  $k = $t0.ToString('yyyy-MM-dd HH:mm:ss')
  return @(Get-Content -LiteralPath $LogFile -Encoding UTF8 | Where-Object { $_.Length -ge 19 -and $_.Substring(0, 19) -ge $k })
}
function New-Task([string]$user, [switch]$NoLogon) {   # 작업 스케줄러 등록 — NoLogon: 로그인하지 않아도 실행(S4U, 비밀번호 저장 안 함 · 관리자 권한 필요) · 절전 중이면 깨움
  $ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $run = Join-Path $Home0 'run.ps1'
  $target = $(if (Test-Path -LiteralPath $run) { $run } else { $PSCommandPath })
  $psArg = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $target + '"'
  if ($NoLogon) { $action = New-ScheduledTaskAction -Execute $ps -Argument $psArg -WorkingDirectory $Home0 }
  else { $action = New-ScheduledTaskAction -Execute (Join-Path $env:WINDIR 'System32\conhost.exe') -Argument ('--headless "' + $ps + '" ' + $psArg) -WorkingDirectory $Home0 }
  $start = (Get-Date).AddMinutes(2)
  if ($NoLogon) { $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -WakeToRun -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew }
  else { $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew }
  $pr = New-ScheduledTaskPrincipal -UserId $user -LogonType $(if ($NoLogon) { 'S4U' } else { 'Interactive' }) -RunLevel Limited
  $desc = '발행 사이트(TaxBill365 등) 세금계산서 화면을 30분마다 읽어 회사 서버로 보냅니다' + $(if ($NoLogon) { ' — 로그인하지 않아도 실행, 절전 중이면 깨워서 실행' } else { ' — 로그인해 있을 때' }) + '. 창 없이 실행. 끄려면 이 작업을 사용 안 함으로.'
  foreach ($k in 0, 1) {
    if ($k -eq 0) { $rep = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 30) }   # 기간 없음 = 계속
    else { $rep = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650) }
    $trig = $(if ($NoLogon) { @($rep) } else { @((New-ScheduledTaskTrigger -AtLogOn -User $user), $rep) })
    try { Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trig -Settings $set -Principal $pr -Description $desc -Force | Out-Null; break }
    catch { if ($k -eq 1) { throw } }
  }
  $t = Get-ScheduledTask -TaskName $TaskName
  return ([string]$t.State + ' · ' + $(if ($NoLogon) { '로그인 없이도' } else { '로그인했을 때' }) + ' · 30분마다')
}
function Install-Elevated {   # 관리자 창(설치 창이 띄움)에서: 로그인 없이 도는 작업 등록 → 한 번 돌려 확인 → 안 되면 로그인했을 때 도는 작업으로 → 결과를 install.txt에
  $res = Join-Path $Home0 'install.txt'
  $out = ''
  try {
    if (-not $TaskUser) { throw '사용자 이름 없음' }
    $info = New-Task $TaskUser -NoLogon
    $t0 = Get-Date
    Start-ScheduledTask -TaskName $TaskName
    $end = (Get-Date).AddMinutes(4)
    $fin = $false
    Start-Sleep -Seconds 5
    while ((Get-Date) -lt $end) {
      $i = Get-ScheduledTaskInfo -TaskName $TaskName
      if ($i.LastRunTime -ge $t0.AddSeconds(-5) -and [string](Get-ScheduledTask -TaskName $TaskName).State -ne 'Running') { $fin = $true; break }
      Start-Sleep -Seconds 3
    }
    $i = Get-ScheduledTaskInfo -TaskName $TaskName
    $lines = Log-Since $t0
    $ran = @($lines | Where-Object { $_ -like '*실행 시작 · 로그인 없이*' }).Count -gt 0
    $talk = @($lines | Where-Object { $_ -like '*처리할 건*' -or $_ -like '*서버가 이 컴퓨터를 승인하지 않았습니다*' }).Count -gt 0
    if ($fin -and $ran -and $talk) { $out = 'ok · ' + $info + ' · ' + $t0.ToString('yyyy-MM-dd HH:mm:ss') }
    else {
      $why = $(if (-not $fin) { '시험 실행이 끝나지 않음' } elseif (-not $ran) { '시험 실행이 시작되지 않음 (결과 0x' + ([uint32]$i.LastTaskResult).ToString('X') + ')' } else { 'server/key: ' + ([string]($lines | Select-Object -Last 1)) })
      try { Stop-ScheduledTask -TaskName $TaskName } catch { }
      $info2 = New-Task $TaskUser
      $out = 'fallback · ' + $info2 + ' · ' + $why
    }
  } catch { $out = 'fail · ' + (([string]$_.Exception.Message) -replace '\s+', ' ') }
  try { Set-Content -LiteralPath $res -Value $out -Encoding UTF8 } catch { }
}
function Do-Install {   # 로그인 없이 도는 작업은 관리자 확인이 한 번 필요 — 사용자 계정 컨트롤 창 → [예]
  if (-not $OnWin) { throw 'windows-only' }
  $me = Me-User
  $res = Join-Path $Home0 'install.txt'
  Remove-Item -LiteralPath $res -Force -ErrorAction SilentlyContinue
  $p0 = Get-Date
  if (Is-Admin) { $script:TaskUser = $me; Install-Elevated }
  else {
    Say '로그인하지 않아도 돌게 하려면 관리자 확인이 한 번 필요합니다. 화면에 [사용자 계정 컨트롤] 창이 뜨면 [예]를 누르십시오. (확인 뒤 시험으로 한 번 읽느라 1~3분 걸립니다)'
    try {
      $ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
      [void](Start-Process -FilePath $ps -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $PSCommandPath + '"'), '-Install', '-Elevated', '-TaskUser', ('"' + $me + '"')))
    } catch { Say ('관리자 확인을 받지 못했습니다: ' + (([string]$_.Exception.Message) -replace '\s+', ' ')) }
  }
  $r = $(if (Test-Path -LiteralPath $res) { ([string](Get-Content -LiteralPath $res -Raw -Encoding UTF8)).Trim() } else { '' })
  if ($r.StartsWith('ok')) {
    Say ('작업 스케줄러 등록: ' + $TaskName + ' · ' + $r.Substring(5))
    Log-Since $p0 | Where-Object { $_ -notlike '*관리자 확인이 한 번 필요*' } | ForEach-Object { [Console]::Out.WriteLine('  (시험) ' + $_.Substring(21)) }
    return 'nologon'
  }
  if ($r.StartsWith('fallback')) { Say ('로그인 없이 실행은 이 컴퓨터에서 안 되어, 로그인했을 때 도는 작업으로 등록했습니다 — ' + $r); return 'logon' }
  if ($r) { Say ('관리자 창 등록 실패: ' + $r) }
  $info = New-Task $me
  Say ('작업 스케줄러 등록: ' + $TaskName + ' · ' + $info + ' (로그인했을 때만)')
  return 'logon'
}
function Do-Setup {   # 설치: 연결 신청 → 서버 승인 기다림(최대 20분) → 작업 스케줄러 등록(관리자 확인 → 로그인 없이) · 시험 실행
  Say ('설치를 시작합니다 — 이 컴퓨터: ' + [string]$env:COMPUTERNAME + ' · 판 ' + $Ver)
  $b = Find-Browser
  if (-not $b) { Say 'Chrome이나 Edge를 찾지 못했습니다. 설치를 멈춥니다.'; return }
  Say ('브라우저: ' + $b)
  Do-Pair
  Fix-KeyScope
  Say '서버 승인을 확인합니다 (최대 20분). 이 창은 그대로 두십시오.'
  $key = Get-Key
  $end = (Get-Date).AddMinutes(20)
  $ok = $false
  while ((Get-Date) -lt $end) {
    try { [void](Api 'done' @{ dk = $key; run = ((Get-Date -Format 'yyyyMMddHHmmss') + 'ping'); n = 0; ok = 0; ms = 0 }); $ok = $true; break }
    catch { $m = [string]$_.Exception.Message; if ($m -ne 'api:auth') { Say ('서버 확인 중 오류: ' + $m) } }
    Start-Sleep -Seconds 10
  }
  if (-not $ok) { Say '아직 승인되지 않았습니다. 승인된 뒤 이 설치를 한 번 더 실행해 주십시오.'; return }
  Say '승인되어 있습니다.'
  $how = 'logon'
  if ($OnWin) { try { $how = Do-Install } catch { Say ('작업 스케줄러 등록 실패: ' + (([string]$_.Exception.Message) -replace '\s+', ' ')) } }
  if ($how -ne 'nologon') { Say '지금 한 번 읽어 봅니다.'; Run-Locked }
  Say $(if ($how -eq 'nologon') { '설치가 끝났습니다. 이 컴퓨터가 켜져 있으면(절전 포함) 로그인하지 않아도 30분마다 저절로 읽고, 새 판도 저절로 받습니다. 창을 닫으셔도 됩니다.' } else { '설치가 끝났습니다. 이 컴퓨터가 켜져 있고 로그인되어 있으면 30분마다 저절로 읽고, 새 판도 저절로 받습니다. 창을 닫으셔도 됩니다.' })
}
function Do-Uninstall {
  if ($OnWin) { try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false; Say '작업 스케줄러 등록을 지웠습니다' } catch { Say '등록된 작업이 없습니다' } }
}
function Do-Status {
  Say ('열쇠: ' + $(if (Test-Path -LiteralPath $KeyFile) { '있음 · 번호 ' + (Sha256Hex (Get-Key)).Substring(0, 10) } else { '없음' }))
  if ($OnWin) { try { $t = Get-ScheduledTask -TaskName $TaskName; $i = Get-ScheduledTaskInfo -TaskName $TaskName; Say ('작업: ' + $t.State + ' · ' + $t.Principal.LogonType + ' · 마지막 ' + $i.LastRunTime + ' (결과 ' + $i.LastTaskResult + ') · 다음 ' + $i.NextRunTime) } catch { Say '작업: 등록 안 됨' } }
  Say ('판: ' + $Ver + ' · ' + $Mode)
  $b = Find-Browser; Say ('브라우저: ' + $(if ($b) { $b } else { '없음' }))
  if (Test-Path -LiteralPath $LogFile) { Get-Content -LiteralPath $LogFile -Encoding UTF8 | Select-Object -Last 12 | ForEach-Object { [Console]::Out.WriteLine('  ' + $_) } }
}

if ($Test -and $env:NMC_INV_LIB -eq '1') { return }   # 시험: 함수만 불러옴
try {
  if ($Install -and $Elevated) { Install-Elevated }
  elseif ($Setup) { Do-Setup }
  elseif ($Pair) { Do-Pair }
  elseif ($Install) { [void](Do-Install) }
  elseif ($Uninstall) { Do-Uninstall }
  elseif ($Status) { Do-Status }
  else { Update-Self; Run-Locked }
} catch {
  Say ('중단: ' + (([string]$_.Exception.Message) -replace '\s+', ' '))
}
exit 0
