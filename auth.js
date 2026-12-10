/* NMC 로그인 열쇠 (v96, 2026-12-02) — 모든 화면이 같이 씁니다.
   - 로그인 화면(login.html)이 이메일 확인 코드로 받은 열쇠를 이 기기에 둡니다 (localStorage 'nmc_auth').
     v97 (2026-12-06): 승인된 사용자의 로그인은 기한 없음 — 로그아웃하거나 서버가 끝났다고 할 때(기기 로그아웃 · 차단 · 거절 · 권한 변경 · 삭제)까지 유지.
   - 관리자 열쇠는 예전 화면들이 쓰던 자리(sessionStorage 'nmc_pay_token')에도 넣어, 고치지 않은 관리자 화면도 그대로 열립니다.
   - 화면에 예전 비밀번호 칸(#loginForm)이 나타나면 그 위에 '이메일로 로그인' 단추를 붙입니다.
     공용 관리자 비밀번호가 꺼진 뒤(서버 설정)에는 비밀번호 칸을 숨깁니다.
   - v121 (2026-12-10 지시 "인사급여와 시스템관리는 못들어가도록" — 최고 관리자 아래에 부관리자를 둠):
     권한 셋 — 관리자(최고 관리자) · 부관리자 · 직원. 부관리자도 관리자 화면 열쇠를 쓰고(isAdmin), 인사·급여 · 시스템 관리 화면은 topOnly()로 가림 (서버도 막음).
   - 로그아웃 단추(#logoutBtn · #outBtn · [data-nmc-logout])를 누르면 이 기기의 열쇠도 지우고 서버 세션도 끝냅니다. */
(function () {
  'use strict';
  var KEY = 'nmc_auth', OLD = 'nmc_pay_token', SRC = 'nmc_pay_src', ST = 'nmc_auth_state';
  var TOP = '관리자', SUB = '부관리자';
  function adm(r) { return r === TOP || r === SUB; }   // 관리자 화면 열쇠 (관리자 · 부관리자)

  function ls(k, v) {
    try {
      if (arguments.length < 2) return localStorage.getItem(k);
      if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { /* 저장 못 함 */ }
    return null;
  }
  function ss(k, v) {
    try {
      if (arguments.length < 2) return sessionStorage.getItem(k);
      if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v);
    } catch (e) { /* 저장 못 함 */ }
    return null;
  }
  function read() {
    var a = null;
    try { a = JSON.parse(ls(KEY) || 'null'); } catch (e) { a = null; }
    if (a && typeof a.t === 'string' && /^[0-9a-f]{64}$/.test(a.t)) return a;   // v97: 이 기기에서 기한으로 지우지 않음 (끝났는지는 서버가 정함)
    if (a) ls(KEY, null);
    return null;
  }
  /* 예전 관리자 화면과 같이 쓰기: 관리자 열쇠를 예전 자리에 (이 열쇠가 넣었다는 표시와 함께) */
  function syncOld(a) {
    var old = ss(OLD) || '', mine = !!old && ss(SRC) === old;   // 예전 자리의 열쇠가 이 파일이 넣은 것인지 (공용 비밀번호로 받은 열쇠는 건드리지 않음)
    if (a && adm(a.role)) { if (!old || mine) { ss(OLD, a.t); ss(SRC, a.t); } }
    else if (mine) { ss(OLD, null); ss(SRC, null); }
  }
  var A = read();
  syncOld(A);

  function post(body, keep) {
    var D = window.__SERVER__ || null;   // 시험용 화면에서만
    if (D) return new Promise(function (res, rej) { setTimeout(function () { try { var j = JSON.parse(D.post(JSON.stringify(body))); if (j.ok) res(j.data); else rej(new Error(j.error)); } catch (e) { rej(e); } }, 20); });
    var API = String(window.NMC_API || '');   // 화면마다 주소를 적는 자리가 달라 부를 때 읽음
    if (!API) return Promise.reject(new Error('net'));
    return fetch(API, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', cache: 'no-store', credentials: 'omit', keepalive: !!keep })
      .then(function (r) { if (!r.ok) throw new Error('net'); return r.json(); }, function () { throw new Error('net'); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'server'); return j.data; });
  }
  function state() { try { return JSON.parse(ls(ST) || 'null'); } catch (e) { return null; } }
  function fetchState() {
    return post({ action: 'auth.call', fn: 'state' }).then(function (d) {
      var s = { legacy: d.legacy !== false, otLogin: d.otLogin === true, at: Date.now() };
      ls(ST, JSON.stringify(s));
      applyState(s);
      return s;
    });
  }
  /** 공용 비밀번호가 꺼졌으면 예전 비밀번호 칸 · 안내를 숨김, 켜져 있으면 보임 */
  function applyState(s) {
    var f = document.getElementById('loginForm');
    if (!f || !f.getAttribute('data-nmc-auth')) return;
    var off = !!(s && s.legacy === false), cap = document.querySelector('.nmc-auth-legacy');
    f.hidden = off; f.style.display = off ? 'none' : '';
    if (cap) cap.hidden = off;
  }
  function here() { var p = location.pathname.split('/').pop() || 'index.html'; return p + location.search; }
  function loginUrl(next, sw) { return 'login.html?next=' + encodeURIComponent(next || here()) + (sw ? '&switch=1' : ''); }
  /** v97: 이 기기에 받아 둔 화면 자료(swr.js · period.js · 메뉴 담당자)도 지움 — 로그아웃 · 열쇠 만료 */
  function purge() {
    ['localStorage', 'sessionStorage'].forEach(function (n) {
      try {
        var st = window[n], ks = [];
        for (var i = 0; i < st.length; i++) { var k = st.key(i); if (k && (k.indexOf('nmc_c_') === 0 || k === 'nmc_menu_owners')) ks.push(k); }
        ks.forEach(function (k) { st.removeItem(k); });
      } catch (e) { /* 못 씀 */ }
    });
  }
  function clear() { ls(KEY, null); A = null; syncOld(null); purge(); }

  var NMCAuth = {
    get: function () { return A; },
    token: function () { return A ? A.t : ''; },
    isAdmin: function () { return !!(A && adm(A.role)); },
    isTop: function () { return !!(A && A.role === TOP); },   // 최고 관리자 (인사·급여 · 시스템 관리)
    isSub: function () { return !!(A && A.role === SUB); },
    /** 최고 관리자만 쓰는 화면(인사·급여 · 사용자 관리 · 사무실 인쇄): 부관리자 계정이면(또는 서버가 forbidden 이면 force) 화면을 가리고 true */
    topOnly: function (what, force) {
      if (!force && !(A && A.role === SUB)) return false;
      function show() {
        if (document.getElementById('nmcTopOnly')) return;
        var d = document.createElement('div');
        d.id = 'nmcTopOnly';
        d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'nmcTopOnlyH');
        d.setAttribute('style', 'position:fixed;inset:0;z-index:2147483600;background:#F4F6F8;display:flex;align-items:center;justify-content:center;padding:24px;overflow:auto');
        d.innerHTML = '<div style="max-width:480px;background:#fff;border:1px solid #D9DEE5;border-radius:14px;padding:24px 22px;color:#1F2933;line-height:1.6;font-size:15px">' +
          '<h2 id="nmcTopOnlyH" style="margin:0 0 8px;font-size:19px;line-height:1.4">' + esc(what || '이') + ' 화면은 최고 관리자만 들어갈 수 있습니다</h2>' +
          '<p style="margin:0 0 16px;color:#4B5563">' + (A ? '지금 ' + esc(A.name) + ' (' + esc(A.role) + ') 계정입니다. ' : '') +
          '부관리자는 <b>인사·급여</b>와 <b>시스템 관리</b>(사용자 관리 · 사무실 인쇄)를 쓸 수 없습니다. 재고 · 출고 · 거래명세서 · 재무 · 입찰 등 다른 관리자 화면은 그대로 씁니다.</p>' +
          '<a href="manage.html" style="display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 20px;border-radius:10px;background:#1E5AA8;color:#fff;font-weight:800;text-decoration:none">관리자 첫 화면으로</a></div>';
        document.body.appendChild(d);
        document.documentElement.style.overflow = 'hidden';
        var a = d.querySelector('a'); if (a) a.focus();
      }
      if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
      return true;
    },
    save: function (a) {
      ls(KEY, JSON.stringify({ t: a.token, role: a.role, name: a.name, link: a.link || '', email: a.email, exp: Number(a.exp) || 0 }));
      A = read(); syncOld(A); return A;
    },
    clear: clear,
    login: function (next, sw) { location.href = loginUrl(next, sw); },
    loginUrl: loginUrl,
    logout: function () {
      var t = A ? A.t : '';
      clear();
      if (t) post({ action: 'auth.call', fn: 'logout', token: t }, true).catch(function () {});
    },
    /** 서버에 이 열쇠가 아직 살아 있는지 (끝났거나 막혔으면 지움) */
    check: function () {
      if (!A) return Promise.resolve(null);
      return post({ action: 'auth.call', fn: 'me', token: A.t }).then(function (d) {
        A.role = d.role; A.name = d.name; A.link = d.link || ''; A.qc = d.qc === true || d.admin === true; if (Number(d.exp) > 0) A.exp = Number(d.exp); ls(KEY, JSON.stringify(A)); syncOld(A); return A;   // qc = 생산 · 품질관리 출입 (2026-12-03)
      }, function (e) { if (String(e && e.message) === 'auth') clear(); throw e; });
    },
    state: state,
    fetchState: fetchState,
    post: post
  };
  window.NMCAuth = NMCAuth;

  /* ───────── 예전 비밀번호 칸 위에 '이메일로 로그인' ───────── */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function decorate() {
    var f = document.getElementById('loginForm');
    if (!f || f.getAttribute('data-nmc-auth')) return;
    f.setAttribute('data-nmc-auth', '1');
    var st = state();
    var box = document.createElement('div');
    box.className = 'nmc-auth-box';
    box.setAttribute('style', 'display:flex;flex-direction:column;gap:8px;margin:6px 0 14px');
    var who = A ? '<p style="margin:0;font-size:13.5px;color:#9A3412">지금 ' + esc(A.name) + ' (' + esc(A.role) + ') 계정입니다. 관리자 권한이 필요한 화면입니다.</p>' : '';
    box.innerHTML = who +
      '<a href="' + esc(loginUrl(here(), !!A)) + '" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:12px 20px;border-radius:10px;background:#1E5AA8;color:#fff;font-weight:800;font-size:16px;text-decoration:none">' +
      (A ? '다른 계정으로 로그인' : '이메일로 로그인') + '</a>' +
      '<p style="margin:0;font-size:13px;color:#5E6B66;line-height:1.5">승인된 이메일로 확인 코드를 받아 들어갑니다. 처음이면 로그인 화면에서 \'사용 신청\'을 누르십시오.</p>' +
      '<p class="nmc-auth-legacy" style="margin:6px 0 0;font-size:12.5px;color:#5E6B66">(전환 기간) 아래 칸은 예전 공용 관리자 비밀번호입니다.</p>';
    f.parentNode.insertBefore(box, f);
    applyState(st);
  }
  function boot() {
    decorate();
    try { new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* 옛 브라우저 */ }
    var st = state();
    if (!st || Date.now() - (st.at || 0) > 600000) fetchState().catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* 로그아웃 단추: 이 기기 열쇠도 지움 (화면 자신의 로그아웃 처리는 그대로) */
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#logoutBtn, #outBtn, [data-nmc-logout]') : null;
    if (b) NMCAuth.logout();
  }, true);
})();
