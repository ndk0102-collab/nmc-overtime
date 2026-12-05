/* NMC 사무실 인쇄 (v1, 2026-12-05 지시 "관리프로그램에서 하는 모든인쇄는 어디에서 인쇄누르더라도 우리사무실인쇄기로 인쇄되도록")
   - 관리자로 로그인한 화면에서 인쇄(화면의 인쇄 단추 · Ctrl+P)를 누르면, 그 순간 인쇄될 모양(화면 HTML)을 서버에 맡깁니다.
     사무실 인쇄 PC의 '사무실 인쇄' 창(print.html)이 몇 초 안에 받아 대화상자 없이 사무실 인쇄기로 인쇄합니다.
   - 사무실 인쇄 PC를 아직 지정하지 않았으면 예전처럼 이 PC의 인쇄 창이 뜹니다.
   - 사무실 인쇄 PC가 응답하지 않으면(PC 꺼짐 · 창 닫힘) 알림에 [이 PC에서 인쇄]가 나옵니다. 켜지면 맡긴 것은 이어서 인쇄됩니다.
   - 어떤 PC는 늘 직접 인쇄하게 하려면 그 PC의 '사무실 인쇄' 화면 → '이 PC의 인쇄 방식'에서 바꿉니다.
   - 직원 계정 · 로그인 전 화면 · 브라우저 메뉴의 인쇄는 예전 그대로 이 PC 인쇄 창입니다. */
(function () {
  'use strict';
  if (window.NMCPrint) return;
  var W = window, D = document, NATIVE = W.print;
  var K_MODE = 'nmc_print_mode', K_SRV = 'nmc_print_srv', K_STATION = 'nmc_print_station';
  var STALE = 45000;          // 사무실 인쇄 PC가 이보다 오래 묻지 않았으면 '응답 없음'
  var SRV_TTL = 120000;       // '사무실 인쇄 PC 지정 전'을 기억하는 시간 (그동안은 묻지 않고 바로 이 PC 인쇄 창)
  var MAXLEN = 7000000;       // 보내는 글자 수 한도 (서버 한도 안쪽)
  var T0 = D.title || '';
  var JOBS = [], seq = 0, timer = 0, inPrint = false;

  function noop() {}
  function ls(k, v) {
    try {
      if (arguments.length < 2) return localStorage.getItem(k);
      if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { /* 저장 못 함 */ }
    return null;
  }
  function token() {
    var t = '';
    try { t = sessionStorage.getItem('nmc_pay_token') || ''; } catch (e) { t = ''; }
    if (!t && W.NMCAuth && NMCAuth.isAdmin && NMCAuth.isAdmin()) t = NMCAuth.token() || '';
    return t;
  }
  function who() { try { var a = W.NMCAuth && NMCAuth.get && NMCAuth.get(); return (a && a.name) || ''; } catch (e) { return ''; } }
  function fromName() { return String(T0 || D.title || '').replace(/^NMC\s*/, '').trim() || (location.pathname.split('/').pop() || '화면'); }
  function srv() { try { var s = JSON.parse(ls(K_SRV) || 'null'); return s && typeof s.at === 'number' ? s : null; } catch (e) { return null; } }
  function setSrv(r) {
    if (!r || typeof r.now !== 'number') return;
    var off = Date.now() - r.now;   // 서버 시각 → 이 PC 시각
    ls(K_SRV, JSON.stringify({ key: !!r.key, at: Date.now(), seen: r.seen ? r.seen + off : 0 }));
  }
  function post(body) {
    var S = W.__SERVER__ || null;   // 시험용 화면에서만
    if (S) return new Promise(function (res, rej) { setTimeout(function () { try { var j = JSON.parse(S.post(JSON.stringify(body))); if (j.ok) res(j.data); else rej(new Error(j.error)); } catch (e) { rej(e); } }, 20); });
    var API = String(W.NMC_API || '');
    if (!API || !W.fetch) return Promise.reject(new Error('net'));
    var ctl = W.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 60000);
    return fetch(API, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('net'); return r.json(); }, function (e) { throw new Error(e && e.name === 'AbortError' ? 'timeout' : 'net'); })
      .then(function (j) { clearTimeout(tm); if (!j || !j.ok) throw new Error((j && j.error) || 'server'); return j.data; }, function (e) { clearTimeout(tm); throw e; });
  }
  function call(fn, args) { return post({ action: 'stock.call', fn: fn, args: args || [], token: token() }); }
  function code(e) { return String((e && e.message) || e || ''); }

  /* ── 어디로 인쇄할지 ── */
  function canSend() {
    return typeof CompressionStream !== 'undefined' && typeof Promise !== 'undefined' && typeof TextEncoder !== 'undefined';
  }
  /** 'local' = 이 PC 인쇄 창 그대로 · 'office' = 사무실 인쇄기로 · 'ask' = 서버에 지정 여부를 물은 뒤 */
  function route() {
    if (ls(K_STATION) === '1' || ls(K_MODE) === 'local' || !token() || !canSend()) return 'local';
    var s = srv();
    if (s && Date.now() - s.at < SRV_TTL) return s.key ? 'office' : 'local';
    if (s && s.key) return 'office';
    return 'ask';
  }

  /* ── 인쇄될 모양 뜨기: 지금 화면(인쇄용 class · @page 포함)을 그대로 복제, 입력값 · 캔버스 그림을 박아 넣고 스크립트를 뺌 ── */
  function cssOf(sheet) {
    try { return Array.prototype.map.call(sheet.cssRules || [], function (r) { return r.cssText; }).join('\n'); } catch (e) { return ''; }
  }
  function fix(x, y) {
    var t = x.tagName;
    if (t === 'INPUT') {
      var ty = String(x.type || '').toLowerCase();
      if (ty === 'checkbox' || ty === 'radio') { if (x.checked) y.setAttribute('checked', ''); else y.removeAttribute('checked'); }
      else if (ty === 'password' || ty === 'file') y.removeAttribute('value');
      else if (ty !== 'hidden') y.setAttribute('value', x.value);
    } else if (t === 'TEXTAREA') {
      y.textContent = x.value;
    } else if (t === 'SELECT') {
      for (var j = 0; j < x.options.length && j < y.options.length; j++) {
        if (x.options[j].selected) y.options[j].setAttribute('selected', ''); else y.options[j].removeAttribute('selected');
      }
    } else if (t === 'CANVAS') {
      try {
        var im = D.createElement('img');
        for (var k = 0; k < x.attributes.length; k++) im.setAttribute(x.attributes[k].name, x.attributes[k].value);
        im.setAttribute('src', x.toDataURL('image/png'));
        if (y.parentNode) y.parentNode.replaceChild(im, y);
      } catch (e) { /* 다른 곳 그림이 섞인 캔버스 — 빈칸 */ }
    } else if (t === 'IMG') {
      y.removeAttribute('loading');
      var src = x.currentSrc || x.src || '';
      if (/^blob:/i.test(src) && x.complete && x.naturalWidth) {   // 이 PC에서만 열리는 주소 → 그림 자체로
        try {
          var c = D.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight;
          c.getContext('2d').drawImage(x, 0, 0);
          y.setAttribute('src', c.toDataURL('image/png')); y.removeAttribute('srcset');
        } catch (e) { /* 못 바꿈 */ }
      }
    } else if (t === 'STYLE') {
      if (!String(x.textContent || '').trim() && x.sheet) { var css = cssOf(x.sheet); if (css) y.textContent = css; }   // 스크립트가 규칙을 넣은 style
    }
  }
  function snapshot() {
    var root = D.documentElement, copy = root.cloneNode(true), SEL = 'input,textarea,select,canvas,img,style';
    var a = root.querySelectorAll(SEL), b = copy.querySelectorAll(SEL);
    if (a.length !== b.length) throw new Error('clone');
    for (var i = 0; i < a.length; i++) fix(a[i], b[i]);
    var head = copy.querySelector('head');
    if (!head) { head = D.createElement('head'); copy.insertBefore(head, copy.firstChild); }
    try {
      if (D.adoptedStyleSheets && D.adoptedStyleSheets.length) {
        var st = D.createElement('style'); st.textContent = Array.prototype.map.call(D.adoptedStyleSheets, cssOf).join('\n'); head.appendChild(st);
      }
    } catch (e) { /* 없음 */ }
    Array.prototype.forEach.call(copy.querySelectorAll('script,noscript,template,iframe,object,embed,base,meta[charset],meta[http-equiv],' +
      'link[rel~="preload"],link[rel~="modulepreload"],link[rel~="prefetch"],link[rel~="manifest"],[data-nmc-print-ui]'), function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    var base = D.createElement('base'); base.setAttribute('href', D.baseURI || location.href);
    head.insertBefore(base, head.firstChild);
    var cs = D.createElement('meta'); cs.setAttribute('charset', 'utf-8');
    head.insertBefore(cs, head.firstChild);
    return { html: '<!DOCTYPE html>\n' + copy.outerHTML, title: guessTitle().replace(/^NMC\s*/, '').slice(0, 80) };
  }
  /** 인쇄 이름: 화면 제목이 바뀌었으면 그것 → 열린 창(대화상자)의 제목 → 고른 탭 → 화면 이름 */
  function vis(e) { return !!(e && (e.offsetWidth || e.offsetHeight || (e.getClientRects && e.getClientRects().length))); }
  function txt(e) { return e ? String(e.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function guessTitle() {
    var cur = String(D.title || '').trim();
    if (cur && cur !== T0) return cur;
    var dl = D.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]');
    for (var i = dl.length - 1; i >= 0; i--) {
      var e = dl[i];
      if (!vis(e) || e.closest('[data-nmc-print-ui]')) continue;
      var lb = e.getAttribute('aria-labelledby'), t = txt(lb ? D.getElementById(lb) : e.querySelector('h1,h2,h3'));
      if (t) return t;
    }
    var tab = D.querySelector('[role="tab"][aria-selected="true"]');
    if (tab && vis(tab) && txt(tab)) return fromName() + ' · ' + txt(tab);
    return fromName();
  }

  /* ── gzip + base64 ── */
  function b64(buf) {
    var u = new Uint8Array(buf), s = '', CH = 0x8000;
    for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
    return btoa(s);
  }
  function gzip(text) {
    return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(b64);
  }

  /* ── 이 PC에서 인쇄 (뜬 모양을 숨은 틀에 넣어 이 PC 인쇄 창) ── */
  function frame(html) {
    var fr = D.createElement('iframe');
    fr.setAttribute('sandbox', 'allow-same-origin allow-modals');
    fr.setAttribute('aria-hidden', 'true'); fr.setAttribute('data-nmc-print-ui', '1'); fr.tabIndex = -1;
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:700px;border:0';
    var go = false;
    fr.onload = function () {
      if (go) return; go = true;
      var d = fr.contentDocument, w = fr.contentWindow;
      ready(d).then(function () {
        try { (W.__NMC_PRINT_TEST__ || function (x) { x.focus(); x.print(); })(w, d); } catch (e) { NATIVE.call(W); }   // 시험용 화면은 인쇄 대신 기록만
        setTimeout(function () { if (fr.parentNode) fr.parentNode.removeChild(fr); }, 1000);
      });
    };
    fr.srcdoc = html;
    (D.body || D.documentElement).appendChild(fr);
  }
  function ready(d) {
    var t0 = Date.now();
    return new Promise(function (res) {
      (function chk() {
        var ok = true;
        try {
          Array.prototype.forEach.call(d.images, function (im) { if (!im.complete) ok = false; });
          if (d.fonts && d.fonts.status === 'loading') ok = false;
        } catch (e) { ok = true; }
        if (ok || Date.now() - t0 > 8000) setTimeout(res, 120); else setTimeout(chk, 100);
      })();
    });
  }

  /* ── 보내기 · 지켜보기 ── */
  function send(job) {
    job.st = 'send'; job.t0 = Date.now(); job.long = false; ui(job);
    gzip(job.html).then(function (z) {
      if (z.length > MAXLEN) throw new Error('too_big');
      return call('apiPrintPut', [{ title: job.title, from: fromName(), who: who(), gz: z }]);
    }).then(function (r) {
      setSrv(r);
      job.id = r.id; job.seen = r.seen; job.now = r.now; job.at = Date.now();
      if (!r.key) { call('apiPrintCancel', [r.id]).catch(noop); job.id = ''; here(job, 'nokey'); return; }
      job.st = '대기'; ui(job); watch(2500);
    }, function (e) {
      var c = code(e);
      if (c === 'too_big' || c === 'bad_action' || c === 'bad_print') { if (c === 'bad_action') ls(K_SRV, JSON.stringify({ key: false, at: Date.now(), seen: 0 })); here(job, c); return; }
      job.st = 'sendfail'; job.err = c; ui(job);
    });
  }
  function decide(job) {   // 서버에 사무실 인쇄 PC 지정 여부만 묻고 (내용 없이) 정함
    job.st = 'check'; ui(job);
    call('apiPrintState', [[]]).then(function (r) {
      setSrv(r);
      if (r.key) send(job); else here(job, 'nokey');
    }, function (e) {
      var c = code(e);
      if (c === 'bad_action') ls(K_SRV, JSON.stringify({ key: false, at: Date.now(), seen: 0 }));
      here(job, c || 'net');
    });
  }
  /** 이 PC에서 인쇄 — 사무실 쪽에 아직 남아 있으면 거둠 */
  function here(job, why) {
    if (job.id && (job.st === '대기' || job.st === '인쇄 중' || job.st === 'send')) call('apiPrintCancel', [job.id]).catch(noop);
    job.st = 'local'; job.why = why || ''; job.fin = true;
    if (why === 'bad_action') drop(job); else ui(job);   // 서버에 아직 사무실 인쇄가 없음 → 알림 없이 예전처럼
    frame(job.html);
  }
  function watch(ms) {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      var now = Date.now(), act = JOBS.filter(function (j) { return j.id && !j.fin && (j.st === '대기' || j.st === '인쇄 중') && now - j.t0 < 1800000; });
      if (!act.length) return;
      call('apiPrintState', [act.map(function (j) { return j.id; })]).then(function (r) {
        setSrv(r);
        act.forEach(function (j) {
          if (j.fin) return;   // 그사이 [이 PC에서 인쇄]를 누름
          var s = r.jobs && r.jobs[j.id];
          if (s) { j.st = s.st; j.memo = s.memo || ''; j.doneAt = s.done || ''; }
          j.seen = r.seen; j.now = r.now;
          if (j.st !== '대기' && j.st !== '인쇄 중') j.fin = true;
          if (!j.fin && Date.now() - j.t0 > 180000) j.long = true;
          ui(j);
        });
      }, noop).then(function () {
        var slow = act.every(function (j) { return Date.now() - j.t0 > 180000; });
        watch(slow ? 10000 : 2500);
      });
    }, ms || 2500);
  }

  /* ── 알림 (화면 오른쪽 아래, 인쇄에는 안 나옴) ── */
  var host = null, box = null;
  var IC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>';
  var CSS = ':host{all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;flex-direction:column;gap:8px;width:min(390px,calc(100vw - 32px));' +
    'font:14px/1.45 "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#16201C}' +
    '@media print{:host{display:none!important}}' +
    '.c{background:#fff;border:1px solid #D9DFDC;border-left:5px solid #1E5AA8;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.16);padding:11px 10px 12px 13px}' +
    '.c.ok{border-left-color:#1F8A4C}.c.warn{border-left-color:#B07A00}.c.bad{border-left-color:#C2372E}' +
    '.h{display:flex;align-items:center;gap:8px;font-weight:800;font-size:14.5px;color:#1E5AA8}.c.ok .h{color:#1F8A4C}.c.warn .h{color:#7A5200}.c.bad .h{color:#C2372E}' +
    '.h span{flex:1;min-width:0}' +
    '.x{flex:none;border:0;background:none;font:inherit;font-size:20px;line-height:1;cursor:pointer;color:#5E6B66;padding:2px 6px;border-radius:6px}' +
    '.t{margin:3px 0 0;font-size:13.5px;font-weight:700;word-break:break-all}' +
    '.s{margin:3px 0 0;font-size:13px;color:#5E6B66}.c.warn .s,.c.bad .s{color:#6B2A00}' +
    '.b{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.b:empty{display:none}' +
    '.b button{min-height:34px;padding:4px 12px;border-radius:8px;border:1px solid #1E5AA8;background:#fff;color:#1E5AA8;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer}' +
    '.b button.p{background:#1E5AA8;color:#fff}' +
    'button:focus-visible{outline:3px solid #F4B400;outline-offset:2px}';
  function mount() {
    if (box) return box;
    host = D.createElement('div');
    host.setAttribute('data-nmc-print-ui', '1');
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483000';
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    root.innerHTML = '<style>' + CSS + '</style><div class="list" style="display:contents" role="status" aria-live="polite"></div>';
    box = root.querySelector('.list');
    root.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[data-a]') : null;
      if (!b) return;
      var j = JOBS.filter(function (x) { return x.n === Number(b.getAttribute('data-n')); })[0];
      if (!j) return;
      var a = b.getAttribute('data-a');
      if (a === 'x') { drop(j); return; }
      if (a === 'here') { here(j, 'user'); return; }
      if (a === 'again') { j.id = ''; j.fin = false; send(j); return; }
    });
    (D.body || D.documentElement).appendChild(host);
    return box;
  }
  function drop(j) {
    if (j.el && j.el.parentNode) j.el.parentNode.removeChild(j.el);
    j.el = null; j.hidden = true;
  }
  function hm(ms) { var d = new Date(ms); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function seenTxt(j) {
    if (!j.seen) return '사무실 인쇄 PC 확인 기록이 없습니다';
    var age = Math.max(0, (j.now || Date.now()) - j.seen);
    return age > STALE ? '사무실 인쇄 PC 마지막 확인 ' + hm(Date.now() - age) : '';
  }
  var ERR = { net: '인터넷 연결을 확인해 주십시오.', timeout: '응답이 지연되고 있습니다.', auth: '로그인 유효 시간이 지났습니다. 다시 로그인해 주십시오.',
    login: '로그인 유효 시간이 지났습니다. 다시 로그인해 주십시오.', too_big: '인쇄 내용이 너무 커서 보낼 수 없습니다.', server: '서버가 응답하지 않습니다.' };
  function ui(j) {
    if (j.hidden) return;
    var b = mount(), cls = '', h = '', s = '', btn = '';
    var stale = (j.st === '대기') && (!j.seen || (j.now || Date.now()) - j.seen > STALE);
    var bHere = '<button type="button" data-a="here" data-n="' + j.n + '">이 PC에서 인쇄</button>';
    if (j.st === 'check') { h = '사무실 인쇄기 연결을 확인하고 있습니다'; }
    else if (j.st === 'send') { h = '사무실 인쇄기로 보내고 있습니다'; }
    else if (j.st === '대기') {
      if (stale || j.long) {
        cls = 'warn'; h = j.long ? '아직 인쇄되지 않았습니다' : '사무실 인쇄 PC가 응답하지 않습니다';
        s = (seenTxt(j) ? seenTxt(j) + '. ' : '') + '사무실 PC가 켜져 있고 \'사무실 인쇄\' 창이 열려 있는지 확인해 주십시오. 켜지면 이어서 인쇄됩니다.';
        btn = bHere;
      } else { h = '사무실 인쇄기로 보냈습니다'; s = '사무실 인쇄 PC가 받으면 바로 인쇄됩니다.'; btn = bHere; }
    } else if (j.st === '인쇄 중') { h = '사무실 인쇄기에서 인쇄하고 있습니다'; }
    else if (j.st === '인쇄') { cls = 'ok'; h = '사무실 인쇄기로 인쇄했습니다'; s = j.doneAt ? String(j.doneAt).slice(11, 19) : ''; }
    else if (j.st === '실패') { cls = 'bad'; h = '사무실 인쇄 PC에서 인쇄하지 못했습니다'; s = j.memo || ''; btn = '<button type="button" class="p" data-a="again" data-n="' + j.n + '">다시 보내기</button>' + bHere; }
    else if (j.st === '만료') { cls = 'bad'; h = '24시간 동안 인쇄되지 않아 취소되었습니다'; btn = bHere; }
    else if (j.st === '취소') { cls = 'warn'; h = '사무실 인쇄를 취소했습니다'; btn = bHere; }
    else if (j.st === 'sendfail') { cls = 'bad'; h = '사무실 인쇄기로 보내지 못했습니다'; s = ERR[j.err] || ('(' + j.err + ')'); btn = '<button type="button" class="p" data-a="again" data-n="' + j.n + '">다시 보내기</button>' + bHere; }
    else if (j.st === 'local') {
      h = '이 PC의 인쇄 창을 열었습니다';
      s = j.why === 'nokey' ? '사무실 인쇄 PC가 아직 지정되지 않았습니다.' : j.why === 'user' ? '' :
        j.why === 'bad_action' ? '서버에 사무실 인쇄가 아직 준비되지 않았습니다.' : ERR[j.why] ? ERR[j.why] : '';
    }
    if (!j.el) { j.el = D.createElement('div'); b.insertBefore(j.el, b.firstChild); }
    j.el.className = 'c' + (cls ? ' ' + cls : '');
    j.el.innerHTML = '<div class="h">' + IC + '<span>' + esc(h) + '</span><button type="button" class="x" data-a="x" data-n="' + j.n + '" aria-label="닫기" title="닫기">×</button></div>' +
      '<p class="t">' + esc(j.title) + '</p>' + (s ? '<p class="s">' + esc(s) + '</p>' : '') + '<div class="b">' + btn + '</div>';
    clearTimeout(j.auto);
    if (j.st === '인쇄' || j.st === 'local') j.auto = setTimeout(function () { drop(j); }, j.st === '인쇄' ? 8000 : 6000);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ── window.print 바꿔 끼우기 ── */
  function fire(type) { try { W.dispatchEvent(new Event(type)); } catch (e) { /* 옛 브라우저 */ } }
  function office() {
    inPrint = true;
    var snap = null;
    try { fire('beforeprint'); snap = snapshot(); } catch (e) { snap = null; }
    if (!snap) { inPrint = false; return NATIVE.call(W); }   // 모양을 못 뜨면 예전처럼 이 PC 인쇄 창
    fire('afterprint');   // 화면이 인쇄용으로 바꿔 둔 것을 되돌림 (인쇄 창이 닫혔을 때와 같게)
    inPrint = false;
    var job = { n: ++seq, title: snap.title, html: snap.html, t0: Date.now() };
    JOBS.push(job);
    if (JOBS.length > 20) JOBS.splice(0, JOBS.length - 20).forEach(drop);
    return job;
  }
  function print() {
    if (inPrint) return NATIVE.call(W);
    var r = route();
    if (r === 'local') return NATIVE.call(W);
    var job = office();
    if (!job || !job.html) return;
    if (r === 'office') send(job); else decide(job);
  }
  W.print = print;
  /* 화면을 열 때 사무실 인쇄 PC 지정 여부를 미리 알아 둠 (2분에 한 번까지) — 인쇄를 누를 때 기다리지 않게 */
  function prefetch() {
    if (ls(K_STATION) === '1' || ls(K_MODE) === 'local' || !token() || !canSend()) return;
    var s = srv();
    if (s && (s.key || Date.now() - s.at < SRV_TTL)) return;
    call('apiPrintState', [[]]).then(setSrv, function (e) {
      if (code(e) === 'bad_action') ls(K_SRV, JSON.stringify({ key: false, at: Date.now(), seen: 0 }));   // 서버에 아직 없음 → 예전처럼 이 PC 인쇄
    });
  }
  setTimeout(prefetch, 600);
  /* Ctrl+P 도 같은 길로 (한글 입력 상태 포함) */
  D.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (!(e.code === 'KeyP' || e.key === 'p' || e.key === 'P' || e.keyCode === 80)) return;
    if (route() === 'local') return;
    e.preventDefault(); e.stopPropagation();
    W.print();
  }, true);

  W.NMCPrint = {
    mode: function (m) { if (arguments.length) ls(K_MODE, m === 'local' ? 'local' : null); return ls(K_MODE) === 'local' ? 'local' : 'office'; },
    route: route,
    native: function () { return NATIVE.call(W); },
    snapshot: snapshot,
    jobs: function () { return JOBS.map(function (j) { return { n: j.n, id: j.id || '', st: j.st, title: j.title, why: j.why || '', long: !!j.long }; }); }
  };
})();
