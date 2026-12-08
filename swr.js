/* NMC 받아 둔 자료 — 여러 화면 공통 (v97, 2026-12-08 11:20 지시 "지금 뭘 누르면 바뀌는 속도가 굉장히 느리다. 속도좀 빠르게 해서 바로바로반응하게 못하냐?")
   · 서버(구글 Apps Script)는 한 번 왕복에 4~7초가 걸립니다(12/8 실측). 화면마다 마지막으로 받은 자료를 이 기기(localStorage)에 적어 두고,
     다음에 열면 그 자료로 바로 그린 뒤 뒤에서 새로 받아 바꿉니다. 새로 받는 동안 화면 아래에 '최신 기록 확인 중'.
   · 새로 받기 전에 누른 저장 · 수정은 새 자료가 온 뒤에 서버로 보냅니다(화면의 call이 NMCSwr.wait()를 기다림).
   · 12시간이 지난 자료는 쓰지 않습니다. 로그아웃 · 열쇠 만료 때, 로그인 정보가 없는 화면을 열 때 모두 지웁니다.
   이 파일에는 회사 자료가 없습니다. */
(function () {
  'use strict';
  if (window.NMCSwr) return;
  var PFX = 'nmc_c_', MAX = 12 * 3600000;
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  function ss() { try { return window.sessionStorage; } catch (e) { return null; } }
  function keysOf(st) {
    var out = [];
    try { for (var i = 0; i < st.length; i++) { var k = st.key(i); if (k && k.indexOf(PFX) === 0) out.push(k); } } catch (e) { /* 못 읽음 */ }
    return out;
  }
  function atOf(st, k) { try { return JSON.parse(st.getItem(k)).at || 0; } catch (e) { return 0; } }
  /** 받아 둔 자료 (없거나 maxMs(기본 12시간)보다 오래되었으면 null) */
  function get(k, maxMs) {
    var st = ls();
    if (!st) return null;
    try {
      var o = JSON.parse(st.getItem(PFX + k) || 'null');
      if (!o || typeof o !== 'object' || !o.at || Date.now() - o.at > (maxMs || MAX)) return null;
      return o.v;
    } catch (e) { return null; }
  }
  /** 적어 둠 — 자리가 모자라면 가장 오래된 것부터 지우고 다시 */
  function set(k, v) {
    var st = ls(), s;
    if (!st) return false;
    try { s = JSON.stringify({ at: Date.now(), v: v }); } catch (e) { return false; }
    if (s.length > 2000000) return false;
    for (var t = 0; t < 6; t++) {
      try { st.setItem(PFX + k, s); return true; } catch (e) {
        var ks = keysOf(st).filter(function (x) { return x !== PFX + k; });
        if (!ks.length) return false;
        ks.sort(function (a, b) { return atOf(st, a) - atOf(st, b); });
        try { st.removeItem(ks[0]); } catch (er) { return false; }
      }
    }
    return false;
  }
  function del(k) { var st = ls(); try { if (st) st.removeItem(PFX + k); } catch (e) { /* 그대로 */ } }
  /** 모두 지움 (로그아웃 · 열쇠 만료) — 메뉴 창의 담당자 이름도 */
  function clear() {
    [ls(), ss()].forEach(function (st) {
      if (!st) return;
      keysOf(st).forEach(function (k) { try { st.removeItem(k); } catch (e) { /* 그대로 */ } });
      try { st.removeItem('nmc_menu_owners'); } catch (e) { /* 그대로 */ }
    });
  }
  /* 로그인 정보가 하나도 없으면(로그아웃한 기기) 남은 자료를 지움 */
  (function () {
    var tok = '', au = '';
    try { tok = (ss() && ss().getItem('nmc_pay_token')) || ''; } catch (e) { tok = ''; }
    try { au = (ls() && ls().getItem('nmc_auth')) || ''; } catch (e) { au = ''; }
    if (!tok && !au) clear();
  })();

  /* 화면 아래 '최신 기록 확인 중' */
  var pend = 0;
  function chip(on) {
    var el = document.getElementById('nmcSwrChip');
    if (!el && !on) return;
    if (!el) {
      el = document.createElement('div');
      el.id = 'nmcSwrChip';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:90;display:inline-flex;align-items:center;gap:7px;' +
        'padding:7px 14px;border-radius:999px;background:rgba(27,58,107,.94);color:#fff;font-weight:700;font-size:13px;line-height:1.3;box-shadow:0 6px 18px rgba(15,23,42,.25);pointer-events:none';
      el.innerHTML = '<i class="nmcSwrSp" aria-hidden="true"></i>최신 기록 확인 중';
      (document.body || document.documentElement).appendChild(el);
      try {
        var css = document.createElement('style');
        css.textContent = '#nmcSwrChip[hidden]{display:none!important}' +
          '.nmcSwrSp{width:10px;height:10px;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;border-radius:50%;animation:nmcSwrSpin .8s linear infinite}' +
          '@keyframes nmcSwrSpin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.nmcSwrSp{animation:none}}' +
          '@media print{#nmcSwrChip{display:none!important}}';
        document.head.appendChild(css);
      } catch (e) { /* 꾸밈만 */ }
    }
    el.hidden = !on;
  }
  var waitP = null;
  /** 받아 둔 자료로 먼저 그리고(onData(자료, true)) 서버 것으로 다시(onData(자료, false)).
   *  fetch = 서버에 묻는 함수(Promise). onErr(e, 받아 둔 자료가 있었는지)가 없으면 오류를 그대로 던짐. → 서버 쪽 Promise */
  function load(key, fetch, onData, onErr) {
    var c = get(key), p = fetch();
    var q = p.then(function (d) {
      set(key, d);
      if (c) { pend = Math.max(0, pend - 1); chip(pend > 0); }
      onData(d, false);
      return d;
    }, function (e) {
      if (c) { pend = Math.max(0, pend - 1); chip(pend > 0); }
      if (String((e && e.message) || '') === 'auth') clear();
      if (onErr) return onErr(e, !!c);
      throw e;
    });
    if (c) {
      pend++; chip(true);
      var w = q.then(function () { if (waitP === w) waitP = null; }, function () { if (waitP === w) waitP = null; });
      waitP = w;
      try { onData(c, true); } catch (e) { setTimeout(function () { throw e; }, 0); }
    }
    return q;
  }
  /** 먼저 그린 자료를 새로 받는 중이면 그 Promise (저장 · 수정은 이것을 기다린 뒤에 보냄), 아니면 null */
  function wait() { return waitP; }

  window.NMCSwr = { get: get, set: set, del: del, clear: clear, load: load, wait: wait, chip: chip, MAX: MAX };
})();
