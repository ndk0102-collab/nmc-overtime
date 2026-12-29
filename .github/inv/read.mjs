// 발행 사이트 계산서 화면 읽기 — GitHub 자동 작업 (.github/workflows/inv.yml)
// 예약은 30분마다지만 실제로는 1~11시간 간격으로 실행됩니다(2026-12-23~29 실행 기록). 회사 컴퓨터(inv-pc)가 켜져 있으면 그쪽이 30분마다 먼저 읽고, 이 작업은 컴퓨터가 꺼져 있을 때의 보조입니다.
//
// 회사 서버가 처리할 알림 메일 건(사이트 · 메일의 계산서 링크)을 주면, 브라우저로 링크를 열어
// (사업자번호를 넣어야 하는 곳은 정해 둔 사이트 주소에서만 사업자번호 칸에 넣고) 계산서 화면을 서버로 보냅니다.
// 서버가 화면을 읽어 확인한 뒤 공문함 · 장부에 넣습니다.
//
// · 인증: 실행마다 GitHub가 서명한 토큰(OIDC). 비밀번호 · 키를 두지 않습니다.
// · 공개 저장소라 실행 기록이 공개됩니다 — 기록에는 사이트 이름과 결과만 남기고, 링크 · 사업자번호 · 계산서 내용은 쓰지 않습니다.
// · 비밀번호 칸이 있는 화면, 주민등록번호 칸에는 아무것도 넣지 않습니다. 승인 · 거부 · 발행 같은 단추는 누르지 않습니다. 파일을 받지 않습니다.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import tls from 'node:tls';
import dns from 'node:dns/promises';

const API = process.env.NMC_API || '';
const AUD = 'nmc-inv';
const T0 = Date.now();
const TEST = process.env.GITHUB_ACTIONS !== 'true' && process.env.INV_TEST === '1';   // 작업 공간 시험 (GitHub 밖에서만)
const HOSTS = {   // 사업자번호를 넣어도 되는 사이트 주소
  ecount: /(^|\.)ecount\.com$/, taxbill365: /(^|\.)taxbill365\.com$/, unipost: /(^|\.)unipost\.co\.kr$/,
  smartbill: /(^|\.)smartbill\.co\.kr$/, bolta: /(^|\.)bolta\.io$/, drbill: /(^|\.)softcity\.co\.kr$/
};
const NAME = { ecount: '이카운트', taxbill365: 'TaxBill365', unipost: '유니포스트', smartbill: '스마트빌', bolta: '볼타', drbill: '경영박사' };
const say = (m) => console.log(m);
const quit = () => { say('중단: 처리 중 오류'); process.exit(0); };
process.on('uncaughtException', quit);
process.on('unhandledRejection', quit);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── 서버 ── */
async function idToken() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error('oidc');
  const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'audience=' + AUD, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) throw new Error('oidc');
  const j = await r.json();
  if (!j || !j.value) throw new Error('oidc');
  return j.value;
}
async function api(fn, body) {
  const jwt = await idToken();
  let j = null;
  for (let k = 0; k < 3 && !j; k++) {
    try {
      const r = await fetch(API, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: 'inv.call', fn, jwt }, body || {})) });
      j = await r.json();
    } catch (e) { j = null; await sleep(3000); }
  }
  if (!j) throw new Error('net');
  if (!j.ok) { const e = new Error('api'); e.code = String(j.error || '').replace(/[^a-z_]/g, '').slice(0, 20); throw e; }
  return j.data;
}

/* ── 브라우저 ── */
async function browser() {
  const dir = '/tmp/nmc-pw';
  execSync('npm i --prefix ' + dir + ' --no-audit --no-fund --silent playwright-core@1', { stdio: 'ignore' });
  const { chromium } = createRequire(dir + '/')('playwright-core');
  if (TEST && process.env.PW_EXEC) return chromium.launch({ executablePath: process.env.PW_EXEC, headless: true });
  try { return await chromium.launch({ channel: 'chrome', headless: true }); } catch (e) { /* 설치된 Chrome이 없으면 아래 */ }
  execSync('node ' + dir + '/node_modules/playwright-core/cli.js install chromium', { stdio: 'ignore' });
  return chromium.launch({ headless: true });
}
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
const allowed = (site, u) => TEST ? hostOf(u) === 'localhost' || hostOf(u) === '127.0.0.1' : !!(HOSTS[site] && HOSTS[site].test(hostOf(u)));

// 한 프레임 훑기 (화면 안에서 실행)
const SCAN = () => {
  const T = (document.body && document.body.innerText) || '';
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const ins = Array.from(document.querySelectorAll('input')).filter((e) => e.type !== 'hidden' && vis(e));
  const lab = (e) => { const l = e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); return [e.name, e.id, e.placeholder, e.title, e.getAttribute('aria-label'), l && l.textContent].filter(Boolean).join(' '); };
  const jumin = (e) => /CORP_NO[45]|jumin|resident|ssn|주민|생년|birth/i.test(lab(e));   // TaxBill365: 주민번호 뒷자리(CORP_NO5)가 type=password — 비밀번호 화면이 아님
  const bizPw = (e) => e.type === 'password' && e.id === 'input_saup' && e.name === 'companyNo';   // 경영박사: 사업자번호 칸이 글자를 가리는 칸 — 비밀번호 화면이 아님
  return { inv: /승\s*인\s*번\s*호/.test(T) && /공\s*급\s*가\s*액/.test(T) && /등\s*록\s*번\s*호/.test(T), pw: ins.some((e) => e.type === 'password' && !jumin(e) && !bizPw(e)),
    tables: document.querySelectorAll('table').length, len: T.length, title: document.title || '',
    ins: ins.slice(0, 12).map((e) => (e.type || 'text') + (e.maxLength > 0 && e.maxLength < 100 ? '/' + e.maxLength : '')),
    expired: /조회\s*(기간|가능\s*기간)[^.]{0,20}(지났|만료|경과)|기간이\s*(지났|만료)|만료된|존재하지\s*않는|찾을\s*수\s*없습니다/.test(T) };
};
// 사업자번호 칸 표시 (data-nmc-biz = 1 · 2 · 3 = 3-2-5 칸, 0 = 한 칸). 주민번호 · 비밀번호 칸은 고르지 않음
const MARK_BIZ = () => {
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
  const one = ins.find((e) => /사업자|biz|corp|saup|regno|business|등록된?\s*번호/i.test(lab(e)));   // 볼타: '문서에 등록된 번호'
  if (one) { one.setAttribute('data-nmc-biz', '0'); return one.maxLength === 12 ? '1d' : '1'; }
  return '';
};
// 확인 단추 표시 (data-nmc-go) — 사업자번호 칸 바로 뒤의 '확인 · 조회 · 보기' (승인 · 거부 · 발행 등은 고르지 않음)
const MARK_GO = () => {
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
};

async function frames(ctx, site) {   // 그 사이트 주소의 프레임만 훑음 (광고 프레임 등은 건너뜀)
  const out = [];
  for (const p of ctx.pages()) for (const f of p.frames()) {
    if (!allowed(site, f.url())) continue;
    let s = null;
    try { s = await f.evaluate(SCAN); } catch (e) { s = null; }
    if (s) out.push({ f, s, url: f.url() });
  }
  return out;
}
async function findInv(ctx, ms, site) {
  const end = Date.now() + ms;
  for (;;) {
    const fs = await frames(ctx, site), hit = fs.find((x) => x.s.inv);
    if (hit || Date.now() > end) return { hit, fs };
    await sleep(1500);
  }
}
async function typeIn(loc, s) { await loc.click({ timeout: 5000 }).catch(() => {}); await loc.fill('').catch(() => {}); await loc.pressSequentially(s, { delay: 40 }); }
async function settle(p) { await p.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {}); await p.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {}); }

/** 한 건 → { html, note } 또는 { fail, note, html? } */
async function readOne(br, it) {
  const ctx = await br.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 1280, height: 1800 }, acceptDownloads: false,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + br.version().split('.')[0] + '.0.0.0 Safari/537.36',
    extraHTTPHeaders: { 'Accept-Language': 'ko-KR,ko;q=0.9' } });
  const notes = [], dlg = [];
  ctx.on('page', (p) => p.on('dialog', (d) => { dlg.push(d.message().replace(/\s+/g, ' ').slice(0, 60)); d.dismiss().catch(() => {}); }));
  try {
    const page = await ctx.newPage();
    let st = 0, gerr = '';
    for (let k = 0; k < 2 && !st; k++) {   // 느린 곳 · 잠깐 끊김 → 한 번 더
      try { const r = await page.goto(it.url, { waitUntil: 'commit', timeout: 60000 }); st = r ? r.status() || 200 : 200; }
      catch (e) { gerr = (String((e && e.message) || '').match(/net::ERR_[A-Z_]+|Timeout \d+ms/) || ['other'])[0]; await sleep(3000); }
    }
    if (!st) { const pr = await probe(hostOf(it.url)); return { fail: /tls (timeout|ECONNRESET|ECONNREFUSED)/.test(pr) ? 'blocked' : 'open', note: 'goto ' + gerr + ' · ' + pr }; }   // 해외 접속을 막는 곳(연결이 아예 안 됨) = blocked
    if (st === 403 || st === 451 || st === 429) return { fail: 'blocked', note: 'http ' + st };
    await settle(page);
    let got = await findInv(ctx, it.site === 'ecount' ? 30000 : 4000, it.site);
    if (!got.hit && it.biz) {   // 사업자번호를 넣어야 열리는 곳
      if (got.fs.some((x) => x.s.pw)) return { fail: 'pw', note: 'password', html: await page.content().catch(() => '') };
      if (got.fs.some((x) => x.s.expired)) return { fail: 'expired', note: diag(got.fs, notes, dlg) };
      let done = '';
      for (const x of got.fs) {
        if (!allowed(it.site, x.url)) continue;
        let m = '';
        try { m = await x.f.evaluate(MARK_BIZ); } catch (e) { m = ''; }
        if (!m) continue;
        const b = it.biz;
        if (m === '3') { await typeIn(x.f.locator('[data-nmc-biz="1"]'), b.slice(0, 3)); await typeIn(x.f.locator('[data-nmc-biz="2"]'), b.slice(3, 5)); await typeIn(x.f.locator('[data-nmc-biz="3"]'), b.slice(5)); }
        else await typeIn(x.f.locator('[data-nmc-biz="0"]'), m === '1d' ? b.slice(0, 3) + '-' + b.slice(3, 5) + '-' + b.slice(5) : b);
        let go = '';
        try { go = await x.f.evaluate(MARK_GO); } catch (e) { go = ''; }
        notes.push('칸 ' + m + (go ? ' · 단추 ' + go : ' · Enter'));
        if (go) await x.f.locator('[data-nmc-go="1"]').first().click({ timeout: 8000 }).catch(() => notes.push('단추 못 누름'));
        else await x.f.locator(m === '3' ? '[data-nmc-biz="3"]' : '[data-nmc-biz="0"]').press('Enter').catch(() => {});
        done = m;
        break;
      }
      if (!done) return { fail: 'nobiz_in', note: diag(got.fs, notes, dlg), html: await page.content().catch(() => '') };
      await sleep(1500);
      for (const p of ctx.pages()) await settle(p);
      got = await findInv(ctx, 25000, it.site);
    }
    if (got.hit) {
      const html = await got.hit.f.content();
      return { html: html.slice(0, 2900000), note: diag(got.fs, notes, dlg, got.hit) };
    }
    if (got.fs.some((x) => x.s.pw)) return { fail: 'pw', note: diag(got.fs, notes, dlg) };
    if (got.fs.some((x) => x.s.expired)) return { fail: 'expired', note: diag(got.fs, notes, dlg) };
    const all = [];
    for (const x of got.fs) { try { all.push('<!-- frame ' + hostOf(x.url) + ' -->' + (await x.f.content())); } catch (e) { /* 넘어감 */ } }
    return { fail: 'nopage', note: diag(got.fs, notes, dlg), html: all.join('\n').slice(0, 2900000) };
  } finally {
    await ctx.close().catch(() => {});
  }
}
/** 열리지 않을 때: 이름 찾기 · 보안 연결(443)이 되는지만 (막힘인지 느림인지) */
async function probe(host) {
  if (!host) return '주소 없음';
  let ip = '';
  try { ip = (await dns.lookup(host)).address ? 'dns ok' : 'dns ?'; } catch (e) { return 'dns ' + String((e && e.code) || 'fail'); }
  const t0 = Date.now();
  const r = await new Promise((res) => {
    const so = tls.connect({ host, port: 443, servername: host, timeout: 15000 }, () => { res('tls ok ' + (Date.now() - t0) + 'ms'); so.destroy(); });
    so.on('timeout', () => { res('tls timeout 15s'); so.destroy(); });
    so.on('error', (e) => { res('tls ' + String((e && e.code) || 'error')); });
  });
  let h = '';
  try {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), 20000), t1 = Date.now();
    const x = await fetch('https://' + host + '/', { signal: c.signal, redirect: 'manual' });
    clearTimeout(tm); h = 'http ' + x.status + ' ' + (Date.now() - t1) + 'ms';
  } catch (e) { h = 'http ' + (e && e.name === 'AbortError' ? 'timeout 20s' : String((e && e.cause && e.cause.code) || 'error')); }
  return [ip, r, h].join(' · ');
}
/** 화면 요약 (서버의 비공개 기록 시트에만): 프레임마다 주소(경로까지) · 표 수 · 입력 칸, 넣은 칸 · 누른 단추, 알림 창 글 */
function diag(fs, notes, dlg, hit) {
  const f = fs.slice(0, 6).map((x) => { let p = ''; try { const u = new URL(x.url); p = u.hostname + u.pathname; } catch (e) { p = '?'; } return p.slice(0, 60) + ' 표' + x.s.tables + (x.s.ins.length ? ' 칸[' + x.s.ins.join(',') + ']' : '') + (x.s.inv ? ' 계산서' : ''); });
  return [hit ? '읽은 프레임 ' + fs.indexOf(hit) : '', 'frames ' + fs.length + ': ' + f.join(' | '), notes.join(' · '), dlg.length ? '알림: ' + dlg.join(' / ') : '', fs[0] ? '제목 ' + fs[0].s.title.slice(0, 40) : ''].filter(Boolean).join(' · ');
}

async function main() {
  if (!API) { say('설정 없음'); return; }
  let P;
  try { P = await api('pend'); } catch (e) { say('서버 연결 실패: ' + (e.code || e.message)); return; }
  const items = (P && P.items) || [];
  say('처리할 건 ' + items.length + (P && P.left ? ' (남은 건 ' + P.left + ')' : ''));
  if (!items.length) return;
  if (!TEST) for (const it of items) { if (it.url) console.log('::add-mask::' + it.url); if (it.biz) console.log('::add-mask::' + it.biz); }
  let br;
  try { br = await browser(); } catch (e) { say('브라우저를 열지 못함'); await api('done', { n: 0, ok: 0, ms: Date.now() - T0, note: 'browser' }).catch(() => {}); return; }
  let ok = 0, n = 0, ck = 0, ckOk = 0;
  for (const it of items) {
    let r;
    try { r = await readOne(br, it); } catch (e) { r = { fail: 'err', note: 'exception' }; }
    let res = null;
    try { res = await api('put', Object.assign({ id: it.id }, r)); } catch (e) { res = { ok: false, why: e.code || 'net' }; }
    const why = String((res && res.why) || r.fail || '?').replace(/[^a-z_]/g, '').slice(0, 20) || '?';
    if (it.check) {   // 시험 읽기 (이미 읽은 계산서 — 서버는 맞는지만 기록)
      ck++; if (res && res.ok) ckOk++;
      say((NAME[it.site] || it.site) + ' 시험 읽기: ' + (res && res.ok ? '일치' : '맞지 않음 (' + why + ')'));
      continue;
    }
    n++; if (res && res.ok) ok++;
    say((NAME[it.site] || it.site) + ': ' + (res && res.ok ? (res.dup ? '이미 있음' : '읽음') : '못 읽음 (' + why + ')'));
  }
  await br.close().catch(() => {});
  await api('done', { n, ok, ms: Date.now() - T0, note: 'chrome ' + br.version().split('.')[0] + (ck ? ' · 시험 ' + ckOk + '/' + ck : '') }).catch(() => {});
  say('끝: ' + ok + '/' + n + (ck ? ' · 시험 ' + ckOk + '/' + ck : '') + ' · ' + Math.round((Date.now() - T0) / 1000) + '초');
}
main().then(() => process.exit(0), quit);
