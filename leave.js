/* 인사·급여 › 연차 관리 (v184, 2026-12-24 · 관리대장 v215, 2026-12-28)
   연차유급휴가관리대장 = 옮겨 적은 지난 기간(서버 book) + 그다음 기간부터 근태로 계산(payroll.js leaveBook). 연차 기산일은 직원마다 바꿀 수 있고 비면 입사일.
   잔여 연차 = 근태 기록을 payroll.js leaveOf 가 계산(급여명세서와 같은 수). 신청서를 저장하면 근태에 연차가 함께 들어가고, 취소하면 함께 빠집니다.
   결재는 전산으로 하지 않고 출력해서 자필 서명. 직원 이름 · 기록은 이 파일에 없고 로그인 뒤 서버에서 받습니다. */
(function () {
  'use strict';
  window.NMCLeave = function (X) {
    var S = X.S, P = X.P, esc = X.esc, L = S.lv = { name: '', f: null, docs: null, book: null, bed: null, err: '', busy: 0, grp: null, lastg: null, q: '' };
    var KINDS = ['연차', '오전 반차', '오후 반차'];
    function n1(v) { var r = Math.round(v * 10) / 10; return (r < 0 ? '−' : '') + Math.abs(r); }
    function dot(s) { return s ? s.split('-').map(Number).join('.') : ''; }
    function ko(s) { var p = s.split('-').map(Number); return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일'; }
    function wd(d) { return '일월화수목금토'.charAt(new Date(d + 'T00:00:00Z').getUTCDay()); }
    function today() { return S.data.today; }
    function atts(n) { return (S.data.att || []).filter(function (a) { return a.name === n; }); }
    function people() { var t = today(); return X.staff().filter(function (e) { var l = P.leftOf(e); return e.active && !e.attOff && !(l && l < t); }); }
    function emp(n) { return X.staff().filter(function (e) { return e.name === n; })[0] || P.employee({ name: n }); }
    function next(d) { return new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10); }
    function gap(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
    function ok(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d)); }
    function rid() { var a = new Uint8Array(12); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
    /** 그 날짜가 속한 연차 기간의 잔여 (앞날 신청이면 그날까지 발생할 연차 포함) */
    function bal(n, on) {
      var e = emp(n), t = today(), v = P.leaveOf(e, atts(n), t);
      if (!ok(on)) return v;
      return on > t || (v && on < v.start) ? P.leaveOf(e, atts(n), on) : v;
    }
    function split(v) { var t = today(), a = 0, b = 0; v.usedList.forEach(function (x) { var d = x.kind === '반차' ? 0.5 : 1; if (x.date > t) b += d; else a += d; }); return [a, b]; }
    function load() {
      if (L.docs || L.busy) return;
      L.busy = 1;
      X.call('lev.call', { fn: 'list', args: [] }).then(function (r) { L.busy = 0; L.docs = r.docs || []; L.book = r.book || null; L.err = ''; if (S.tab === 'leave' && !L.f) X.render(); },
        function (e) { L.busy = 0; L.docs = []; L.err = X.errText(e); if (S.tab === 'leave' && !L.f) X.render(); });
    }
    function got(r) { L.docs = r.docs || L.docs; L.book = r.book || L.book; if (r.att) S.data.att = r.att; L.err = ''; }
    function bookOf(n) { return (L.book || []).filter(function (r) { return r.name === n; }); }
    function ledger(n) { return P.leaveBook(emp(n), atts(n), today(), bookOf(n), X.isHol); }

    /* ── 목록 ── */
    function staffTable() {
      return '<div class="scroll"><table class="grid" id="lvTable"><thead><tr><th>직원</th><th>입사일</th><th>근속</th><th>연차 기간</th><th class="n">발생</th><th class="n">조정</th><th class="n">사용</th><th class="n">사용 예정</th><th class="n">잔여</th><th>' + (L.grp ? '등록 대상 · 등록 후 잔여' : '') + '</th></tr></thead><tbody>' +
        people().map(function (e) {
          var v = bal(e.name), nm = '<td class="name"><button type="button" class="linkish" data-lv="who" data-v="' + esc(e.name) + '">' + esc(e.name) + '</button></td>';
          if (!v) return '<tr>' + nm + '<td colspan="8"><span class="muted">입사일이 없어 연차를 계산할 수 없습니다. </span><button type="button" class="linkish" data-editemp="' + esc(e.name) + '">입사일 입력</button></td><td></td></tr>';
          var u = split(v), left = gap(today(), v.end);
          return '<tr>' + nm + '<td>' + dot(v.joined) + (v.base !== v.joined ? ' <small class="muted">기산 ' + dot(v.base) + '</small>' : '') + '</td><td>' + (v.tenure ? v.tenure + '년' : '1년 미만') + '</td><td>' + dot(v.start) + ' ~ ' + dot(v.end) + (left <= 90 && v.left > 0 ? ' <span class="pill bad">소멸 ' + left + '일 전</span>' : '') + '</td>' +
            '<td class="n">' + v.accrued + '일</td><td class="n">' + (v.adj ? (v.adj > 0 ? '+' : '') + n1(v.adj) + '일' : '') + '</td><td class="n">' + n1(u[0]) + '일</td><td class="n">' + (u[1] ? n1(u[1]) + '일' : '') + '</td><td class="n' + (v.left < 0 ? ' neg' : '') + '"><b>' + n1(v.left) + '일</b></td>' +
            '<td>' + (L.grp ? '<label class="check lvgp"><input type="checkbox" data-gp="' + esc(e.name) + '"' + (L.grp.off[e.name] ? '' : ' checked') + '> <span data-go="' + esc(e.name) + '">' + grpTxt(e.name) + '</span></label>' : '<button type="button" class="btn small" data-lv="new" data-v="' + esc(e.name) + '">신청서 작성</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    function docRows(list) {
      if (!L.docs) return '<p class="muted">불러오는 중…</p>';
      if (!list.length) return '<p class="muted">연차신청서가 없습니다.</p>';
      return '<div class="scroll"><table class="grid" id="lvDocs"><thead><tr><th>문서번호</th><th>신청일</th><th>직원</th><th>종류</th><th>사용 기간</th><th class="n">일수</th><th>사유</th><th>상태</th><th></th></tr></thead><tbody>' + list.slice(0, 500).map(function (d) {
        var cx = d.st === '취소', gone = !cx && d.att.some(function (i) { return !(S.data.att || []).some(function (a) { return a.id === i; }); });
        return '<tr' + (cx ? ' class="muted"' : '') + '><td>' + esc(d.no) + '</td><td>' + dot(d.date) + '</td><td class="name">' + esc(d.name) + '</td><td>' + esc(d.kind) + '</td><td>' + dot(d.from) + (d.to !== d.from ? ' ~ ' + dot(d.to) : '') + '</td><td class="n">' + n1(d.days) + '일</td><td style="white-space:normal;min-width:120px">' + esc(d.why) + '</td>' +
          '<td>' + (cx ? '<span class="pill off">취소</span>' : gone ? '<span class="pill bad">근태 기록 삭제됨</span>' : d.from > today() ? '<span class="pill ok">사용 예정</span>' : '<span class="pill off">사용</span>') + '</td>' +
          '<td>' + (cx ? '' : '<button type="button" class="btn small" data-lv="print" data-v="' + esc(d.id) + '">인쇄</button> <button type="button" class="btn small danger" data-lv="cancel" data-v="' + esc(d.id) + '">신청 취소</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function viewList() {
      var q = L.q.trim(), list = (L.docs || []).filter(function (d) { return !q || [d.no, d.name, d.why, d.date].join(' ').indexOf(q) >= 0; });
      return '<div class="toolbar"><h2>연차 관리</h2><span class="muted">' + dot(today()) + ' 기준 · 입사일 기준 계산</span>' +
          (L.grp ? '<button type="button" class="btn" data-lv="grpoff">닫기</button><button type="button" class="btn primary" data-lv="grpsave">단체 휴가 등록</button>' : (L.book ? '<button type="button" class="btn" data-lv="bookall">연차관리대장 전체 인쇄</button>' : '') + '<button type="button" class="btn" data-lv="grp">단체 휴가 등록</button>') + '</div>' +
        (L.err ? '<p class="nbar err" style="margin:0 0 12px">연차신청서를 불러오지 못했습니다: ' + esc(L.err) + '</p>' : '') +
        (L.lastg && !L.grp ? '<p class="nbar info" style="margin:0 0 12px">' + esc(L.lastg.t) + ' 등록했습니다. <button type="button" class="linkish" data-lv="grpundo">등록 취소</button></p>' : '') +
        (L.grp ? grpForm() : '') + staffTable() +
        leavers() + '<div class="toolbar" style="margin:22px 0 10px"><h2 style="font-size:16px">연차신청서 목록</h2><input id="lvQ" class="lvq" type="search" placeholder="이름 · 문서번호 검색" aria-label="연차신청서 검색" value="' + esc(L.q) + '"></div><div id="lvDocBox">' + docRows(list) + '</div>' +
        '<ul class="note"><li><b>잔여 = 발생 + 조정 − 사용 − 사용 예정.</b> 신청서를 저장하면 근태 기록에 연차가 함께 들어가 잔여에서 바로 빠지고, 신청을 취소하면 되돌아옵니다.</li>' +
        '<li>1년 미만은 한 달 개근마다 1일(최대 11일), 1년부터 15일, 그다음 해부터 해마다 1일 추가(최대 25일) — 회사 연차유급휴가관리대장 기준이며 법정 일수(2년마다 1일 추가)보다 적지 않습니다. 사용하지 않은 연차는 연차 기간이 끝나면 소멸하는 것으로 계산합니다.</li></ul>';
    }
    /** 퇴사자: 옮겨 적은 대장이 있는 사람 */
    function leavers() {
      var on = people().map(function (e) { return e.name; }), out = [];
      (L.book || []).forEach(function (r) { if (on.indexOf(r.name) < 0 && out.indexOf(r.name) < 0) out.push(r.name); });
      return out.length ? '<p class="muted" id="lvGone" style="margin:10px 0 0">퇴사자 연차관리대장: ' + out.map(function (n) { return '<button type="button" class="linkish" data-lv="who" data-v="' + esc(n) + '">' + esc(n) + '</button>'; }).join(' · ') + '</p>' : '';
    }
    function isGone(n) { var e = X.staff().filter(function (x) { return x.name === n; })[0], l = e && P.leftOf(e); return !e || !!(l && l < today()); }
    /* ── 단체 휴가 등록: 고른 직원 모두에게 같은 날 연차 ── */
    function grpDays() {
      var g = L.grp, to = g.to || g.from, r = { dates: [], off: 0, bad: '' };
      if (!ok(g.from) || !ok(to)) r.bad = '시작일과 종료일을 입력해 주십시오.';
      else if (to < g.from) r.bad = '종료일이 시작일보다 빠릅니다.';
      else if (gap(g.from, to) > 30) r.bad = '한 번에 30일 이내로 등록해 주십시오.';
      else { for (var d = g.from; d <= to; d = next(d)) { if (X.isHol(d)) r.off++; else r.dates.push(d); } if (!r.dates.length) r.bad = '선택한 날짜가 모두 휴일입니다.'; else if (r.dates.length > 10) r.bad = '단체 휴가는 한 번에 평일 10일까지 등록할 수 있습니다.'; }
      return r;
    }
    /** 그 사람에게 새로 들어갈 날 (이미 하루짜리 근태 · 연차 · 반차가 있는 날은 뺌) */
    function grpNew(n, dates) { var had = atts(n).filter(function (a) { return a.kind !== '연차 조정' && a.kind !== '지각·조퇴'; }).map(function (a) { return a.date; }); return dates.filter(function (d) { return had.indexOf(d) < 0; }); }
    function grpTxt(n) {
      var c = grpDays();
      if (c.bad) return '';
      var add = grpNew(n, c.dates), v = bal(n, c.dates[0]), skip = c.dates.length - add.length;
      if (!v) return '입사일 없음';
      var left = v.left - add.filter(function (d) { return d <= v.end; }).length;
      return (L.grp.off[n] ? '' : '<b' + (left < 0 ? ' class="neg"' : '') + '>' + n1(left) + '일</b>') + (skip ? ' <small class="muted">이미 기록 ' + skip + '일</small>' : '');
    }
    function grpMsg() {
      var c = grpDays(), who = people().filter(function (e) { return !L.grp.off[e.name]; }).length;
      return c.bad || '평일 ' + c.dates.length + '일' + (c.off ? ' (휴일 ' + c.off + '일 제외)' : '') + '을 ' + who + '명에게 연차로 등록합니다. 저장하면 잔여에서 빠지고 급여에는 영향이 없습니다.';
    }
    function grpForm() {
      var g = L.grp;
      return '<div class="lvadj" style="margin:0 0 10px"><label for="lvGf">시작일</label><input type="date" id="lvGf" data-g="from" value="' + esc(g.from) + '"><label for="lvGt">종료일</label><input type="date" id="lvGt" data-g="to" value="' + esc(g.to) + '"><label for="lvGm">휴가 이름</label><input id="lvGm" data-g="memo" maxlength="40" list="lvGl" value="' + esc(g.memo) + '" placeholder="예: 하계휴가"><datalist id="lvGl"><option value="하계휴가"><option value="동계휴가"><option value="설휴가"><option value="추석휴가"></datalist></div>' +
        '<p class="nbar info" id="lvGrpMsg" style="margin:0 0 12px">' + esc(grpMsg()) + '</p>';
    }
    function grpLive() {
      document.getElementById('lvGrpMsg').textContent = grpMsg();
      document.querySelectorAll('[data-go]').forEach(function (e) { e.innerHTML = grpTxt(e.getAttribute('data-go')); });
    }
    function grpSave() {
      var g = L.grp, c = grpDays(), memo = g.memo.trim(), list = [], who = 0;
      if (c.bad) return alert(c.bad);
      if (!memo) return alert('휴가 이름을 입력해 주십시오.');
      people().forEach(function (e) { if (g.off[e.name]) return; var add = grpNew(e.name, c.dates); if (add.length) who++; add.forEach(function (d) { list.push({ name: e.name, date: d, kind: '연차', memo: memo }); }); });
      if (!list.length) return alert('등록할 직원이 없거나 이미 모두 기록되어 있습니다.');
      var a = c.dates[0], b = c.dates[c.dates.length - 1], t = memo + ' ' + dot(a) + (b !== a ? ' ~ ' + dot(b) : '') + ' · ' + who + '명';
      if (!confirm(t + '에게 연차 ' + list.length + '건을 등록하시겠습니까?')) return;
      X.guard(X.call('stock.call', { fn: 'apiAttMany', args: [list] })).then(function (r) {
        S.data.att = r.att || S.data.att; L.grp = null; L.lastg = (r.ids || []).length ? { t: t, ids: r.ids } : null; X.recompute(); scrollTo(0, 0);
        X.toast('연차 ' + (r.ids || []).length + '건을 등록했습니다' + ((r.skip || []).length ? ' — 이미 기록이 있는 ' + r.skip.length + '건 제외' : ''));
      }, function () {});
    }
    /* ── 개인 ── */
    /** 같은 내용으로 이어진 연차(사이가 쉬는 날뿐)는 한 줄로. 최근 것부터 */
    function runs(list, v) {
      var out = [], t = today(), far = function (d) { return (v && d < v.start ? 'a' : 'b') + (d > t ? 'c' : 'd'); };
      var near = function (a, b) { if (gap(a, b) > 15) return false; for (var d = next(a); d < b; d = next(d)) if (!X.isHol(d)) return false; return true; };
      list.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (a) {
        var p = out[out.length - 1], adj = a.kind === '연차 조정', m = a.memo || '';
        if (p && a.kind === '연차' && p.kind === '연차' && p.memo === m && far(p.b) === far(a.date) && near(p.b, a.date)) { p.b = a.date; p.n += 1; return; }
        out.push({ a: a.date, b: a.date, kind: a.kind, memo: m, adj: adj, n: adj ? a.days : a.kind === '반차' ? 0.5 : 1 });
      });
      return out.reverse();
    }
    function viewWho() {
      if (isGone(L.name)) return viewGone(L.name);
      var n = L.name, v = bal(n), t = today(), all = atts(n).filter(function (a) { return /^(연차|반차|연차 조정)$/.test(a.kind); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var u = v ? split(v) : [0, 0], tile = function (a, b, c) { return '<div class="lvt' + (c || '') + '"><small>' + a + '</small><b>' + b + '일</b></div>'; };
      return '<button type="button" class="linkish" data-lv="back">← 연차 관리</button><div class="toolbar" style="margin-top:8px"><h2>' + esc(n) + ' 연차</h2><button type="button" class="btn" data-lv="blank" data-v="' + esc(n) + '">빈 신청서 인쇄</button><button type="button" class="btn primary" data-lv="new" data-v="' + esc(n) + '">신청서 작성</button></div>' +
        (v ? '<p class="muted">입사일 ' + dot(v.joined) + ' · 근속 ' + (v.tenure ? v.tenure + '년' : '1년 미만') + ' · 연차 기간 ' + dot(v.start) + ' ~ ' + dot(v.end) + '</p><div class="lvts">' + tile('발생', v.accrued) + tile('조정', (v.adj > 0 ? '+' : '') + n1(v.adj)) + tile('사용', n1(u[0])) + tile('사용 예정', n1(u[1])) + tile('잔여', n1(v.left), ' on') + '</div>' + (v.note ? '<p class="nbar warn">' + esc(v.note) + '</p>' : '') :
          '<p class="nbar warn">입사일이 없어 연차를 계산할 수 없습니다. <button type="button" class="linkish" data-editemp="' + esc(n) + '">입사일 입력</button></p>') +
        viewBook(n, v) +
        '<h3 class="h3">연차 사용 · 조정 내역</h3>' + (all.length ? '<div class="scroll"><table class="grid" id="lvUse"><thead><tr><th>날짜</th><th>구분</th><th class="n">일수</th><th>내용</th></tr></thead><tbody>' + runs(all, v).map(function (a) {
          return '<tr><td>' + dot(a.a) + ' (' + wd(a.a) + ')' + (a.b !== a.a ? ' ~ ' + dot(a.b) + ' (' + wd(a.b) + ')' : '') + (v && a.b < v.start ? ' <span class="pill off">지난 기간</span>' : !a.adj && a.a > t ? ' <span class="pill ok">예정</span>' : '') + '</td><td>' + esc(a.kind) + '</td><td class="n">' + (a.adj && a.n > 0 ? '+' : '') + n1(a.n) + '일</td><td style="white-space:normal">' + esc(a.memo) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="muted">내역이 없습니다.</p>') +
        '<h3 class="h3">연차 조정</h3><form id="lvAdj" class="lvadj"><input type="number" name="days" step="0.5" min="-30" max="30" required placeholder="예: -3" aria-label="조정 일수"><input name="memo" maxlength="100" placeholder="사유 (예: 포상 휴가)" aria-label="조정 사유"><button class="btn">조정 저장</button></form><p class="muted">기사용분을 빼려면 −, 추가로 부여하려면 + 로 입력하십시오. 잘못 넣은 조정은 「근태·연차」 탭에서 그 달을 열어 지울 수 있습니다.</p>' +
        '<h3 class="h3">연차신청서</h3>' + docRows((L.docs || []).filter(function (d) { return d.name === n; }));
    }
    function viewGone(n) {
      var l = P.leftOf(emp(n));
      return '<button type="button" class="linkish" data-lv="back">← 연차 관리</button><div class="toolbar" style="margin-top:8px"><h2>' + esc(n) + ' 연차</h2></div><p class="muted">퇴사자' + (l ? ' · 퇴사일 ' + dot(l) : '') + '</p>' + viewBook(n, null) + '<h3 class="h3">연차신청서</h3>' + docRows((L.docs || []).filter(function (d) { return d.name === n; }));
    }
    /* ── 연차유급휴가관리대장 ── */
    function viewBook(n, v) {
      if (!L.book) return L.docs && !L.err ? '' : '<h3 class="h3">연차유급휴가관리대장</h3><p class="muted">불러오는 중…</p>';
      if (L.bed) return '<h3 class="h3">연차유급휴가관리대장 — 지난 기간 수정</h3><p class="muted">끝난 연차 기간만 입력합니다. 지금 기간은 근태 기록으로 자동 계산합니다.</p><div class="scroll"><table class="grid lvbe"><thead><tr><th>시작일</th><th>종료일</th><th>발생</th><th>사용</th><th>비고</th><th></th></tr></thead><tbody>' + L.bed.map(function (r, i) {
          var inp = function (k, t, x) { return '<td><input data-bk="' + k + '" data-i="' + i + '" type="' + t + '"' + x + ' value="' + esc(r[k]) + '" aria-label="' + ({ from: '시작일', to: '종료일', got: '발생 일수', used: '사용 일수', memo: '비고' })[k] + '"></td>'; };
          return '<tr>' + inp('from', 'date', '') + inp('to', 'date', '') + inp('got', 'number', ' min="0" max="99" step="0.5"') + inp('used', 'number', ' min="0" max="99" step="0.5"') + inp('memo', 'text', ' maxlength="300"') + '<td><button type="button" class="btn small danger" data-lv="bkdel" data-v="' + i + '">삭제</button></td></tr>';
        }).join('') + '</tbody></table></div><div class="toolbar"><button type="button" class="btn" data-lv="bkadd">기간 추가</button><button type="button" class="btn" data-lv="bkoff">닫기</button><button type="button" class="btn primary" data-lv="bksave">대장 저장</button></div>';
      var rows = ledger(n), b = v && v.base !== v.joined ? v.base : '';
      return '<div class="toolbar" style="margin:20px 0 8px"><h3 class="h3" style="margin:0">연차유급휴가관리대장</h3><button type="button" class="btn small" data-lv="bkedit">지난 기간 수정</button><button type="button" class="btn small primary" data-lv="bkprint">대장 인쇄</button></div>' +
        (rows.length ? '<div class="scroll"><table class="grid" id="lvBook"><thead><tr><th>연차 기간</th><th class="n">발생</th><th class="n">조정</th><th class="n">사용</th><th class="n">사용 예정</th><th class="n">미사용</th><th>비고</th></tr></thead><tbody>' + rows.map(function (r) {
          return '<tr' + (r.live && r.to >= today() ? ' class="now"' : '') + '><td>' + dot(r.from) + ' ~ ' + dot(r.to) + '</td><td class="n">' + n1(r.got) + '</td><td class="n">' + (r.adj ? (r.adj > 0 ? '+' : '') + n1(r.adj) : '') + '</td><td class="n">' + n1(r.used) + '</td><td class="n">' + (r.plan ? n1(r.plan) : '') + '</td><td class="n' + (r.left < 0 ? ' neg' : '') + '"><b>' + n1(r.left) + '</b></td><td class="mm">' + esc(r.memo) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="muted">내역이 없습니다.</p>') +
        (!v ? '' : '<form id="lvBase" class="lvadj" style="margin-top:10px"><label for="lvBaseD">연차 기산일</label><input type="date" id="lvBaseD" name="base" value="' + esc(b) + '"><button class="btn">기산일 저장</button></form><p class="muted">연차 기간과 일수를 이 날부터 셉니다. 비우면 입사일부터이며 급여 계산에는 영향이 없습니다.</p>');
    }
    /** 인쇄 한 장: 회사 대장 양식(가로) */
    function bookHtml(n) {
      var e = emp(n), rows = ledger(n), J0 = P.parseJoined(e.joined), J = rows.length && (!J0 || rows[0].from < J0) ? rows[0].from : J0, sum = [0, 0, 0], two = function (d) { return d ? d.replace(/-/g, '.') : ''; };
      rows.forEach(function (r) { sum[0] += r.got; sum[1] += r.used + r.plan - r.adj; sum[2] += r.left; });
      var body = rows.map(function (r, i) {
        return '<tr><td>' + (i ? '' : 1) + '</td><td>' + (i ? '' : esc(n)) + '</td><td>' + (i ? '' : two(J)) + '</td><td>' + two(r.from) + ' ~ ' + two(r.to) + '</td><td>' + n1(r.got) + '</td><td>' + n1(r.used + r.plan - r.adj) + '</td><td' + (r.left < 0 ? ' class="neg"' : '') + '>' + n1(r.left) + '</td><td></td><td></td><td></td><td></td><td class="m">' + esc(r.memo) + '</td></tr>';
      }).join('');
      for (var k = rows.length; k < 8; k++) body += '<tr>' + new Array(13).join('<td></td>') + '</tr>';
      return '<section class="lvk"><h1>연차유급휴가관리대장</h1><p class="hd"><span>◈ 사업장명 : ' + esc(S.month.config.company || '') + '</span><span>휴가사용년도 : 입사일 기준 1년간</span></p>' +
        '<table><colgroup><col style="width:3.5%"><col style="width:7%"><col style="width:8%"><col style="width:16.5%"><col style="width:5.5%"><col style="width:5.5%"><col style="width:5.5%"><col style="width:5%"><col style="width:6%"><col style="width:5.5%"><col style="width:6.5%"><col></colgroup>' +
        '<thead><tr><th rowspan="2">연<br>번</th><th rowspan="2">성 명</th><th rowspan="2">입사일</th><th rowspan="2">연차휴가 발생기간<br>(입사일로부터 1년)</th><th colspan="3">연차유급휴가(일수)</th><th colspan="2">연차휴가근로수당(원)</th><th rowspan="2">소정근<br>로시간</th><th rowspan="2">지급액</th><th rowspan="2">비 고</th></tr><tr><th>발생일수</th><th>사용일수</th><th>미사용</th><th>지급월</th><th>통상임금</th></tr></thead>' +
        '<tbody>' + body + '<tr class="s"><td colspan="4">합 계</td><td>' + n1(sum[0]) + '</td><td>' + n1(sum[1]) + '</td><td' + (sum[2] < 0 ? ' class="neg"' : '') + '>' + n1(sum[2]) + '</td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table>' +
        '<p class="ft"><span>* 근로기준법 제49조(임금의 시효) 이 법에 따른 임금채권은 3년간 행사하지 아니하면 시효로 소멸한다.</span><span>' + dot(today()) + ' 기준</span></p></section>';
    }
    function saveBook(n) {
      var rows = L.bed.filter(function (r) { return r.from || r.to || r.memo || String(r.got) !== '' || String(r.used) !== ''; }), bad = '';
      rows.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
      var half = function (v) { var x = Number(v); return String(v).trim() !== '' && x >= 0 && x <= 99 && x * 2 === Math.round(x * 2); };
      rows.forEach(function (r, i) { if (bad) return; if (!ok(r.from) || !ok(r.to) || r.to < r.from) bad = '시작일과 종료일을 확인해 주십시오.'; else if (r.to >= today()) bad = '끝난 연차 기간만 입력할 수 있습니다: ' + dot(r.from) + ' ~ ' + dot(r.to); else if (i && r.from <= rows[i - 1].to) bad = '기간이 겹칩니다: ' + dot(r.from); else if (!half(r.got) || !half(r.used)) bad = '발생 · 사용 일수는 0.5일 단위로 입력해 주십시오.'; });
      if (bad) return alert(bad);
      X.guard(X.call('lev.call', { fn: 'book', args: [n, rows.map(function (r) { return { from: r.from, to: r.to, got: Number(r.got), used: Number(r.used), memo: r.memo }; })] })).then(function (r) { got(r); L.bed = null; X.recompute(); X.toast('연차관리대장을 저장했습니다'); }, function () {});
    }
    /* ── 신청서 (고정 양식) ── */
    function start(n) {
      var last = (L.docs || []).filter(function (d) { return d.name === n; })[0] || {};
      L.f = { name: n, dept: last.dept || '', pos: last.pos || '', tel: last.tel || '', kind: '연차', from: '', to: '', why: '', date: today(), rid: rid() }; L.ferr = '';
    }
    function calc(f) {
      var r = { dates: [], off: 0, bad: '', days: 0, before: null, after: null }, to = f.kind === '연차' ? f.to || f.from : f.from;
      if (ok(f.from) && ok(to)) {
        if (to < f.from) r.bad = '종료일이 시작일보다 빠릅니다.';
        else if (gap(f.from, to) > 60) r.bad = '한 번에 60일 이내로 신청해 주십시오.';
        else for (var d = f.from; d <= to; d = next(d)) { if (X.isHol(d)) r.off++; else r.dates.push(d); }
        if (!r.bad && !r.dates.length) r.bad = '선택한 날짜가 모두 휴일입니다.';
        if (!r.bad && r.dates.length > 31) r.bad = '연차는 한 번에 31일까지 신청할 수 있습니다.';
        r.days = f.kind === '연차' ? r.dates.length : r.dates.length ? 0.5 : 0;
        var dup = atts(f.name).filter(function (a) { return r.dates.indexOf(a.date) >= 0 && a.kind !== '연차 조정' && (f.kind === '연차' || a.kind !== '지각·조퇴'); });
        if (!r.bad && dup.length) r.bad = '이미 근태 기록이 있는 날짜입니다: ' + dup.map(function (a) { return dot(a.date) + ' ' + a.kind; }).join(', ');
      }
      var v = bal(f.name, r.dates[0]);
      if (v) {
        r.before = v.left; r.after = v.left - r.days;
        if (!r.bad && r.dates.length && r.dates[r.dates.length - 1] > v.end) r.bad = '연차 기간(' + dot(v.end) + '까지)을 넘는 날짜가 있습니다. 기간별로 나누어 신청해 주십시오.';
        if (!r.bad && r.dates.length && r.after < 0) r.warn = '잔여 연차보다 ' + n1(-r.after) + '일 많습니다. 저장하면 잔여가 음수로 표시됩니다.';
      }
      return r;
    }
    var th = function (k, e) { return '<th>' + k + '<small>' + e + '</small></th>'; };
    /** d = 값, f = 있으면 입력 칸, blank = 손으로 쓸 빈 양식 */
    function docHtml(d, f, blank) {
      var i = function (k, m, t, ph) { return f ? '<input class="pi" data-k="' + k + '" type="' + (t || 'text') + '" maxlength="' + m + '" value="' + esc(f[k]) + '" placeholder="' + (ph || '') + '" aria-label="' + ({ dept: '부서', pos: '직책', tel: '비상연락처', from: '시작일', to: '종료일', date: '신청일', why: '사유' })[k] + '" autocomplete="off">' : t === 'date' ? dot(d[k]) : esc(d[k]); };
      var one = d.kind !== '연차', num = function (v) { return v == null || blank ? '' : n1(v) + '일'; };
      var kinds = f ? '<div class="ks">' + KINDS.map(function (k) { return '<label><input type="radio" name="lvk" value="' + k + '"' + (f.kind === k ? ' checked' : '') + '> ' + k + '</label>'; }).join('') + '</div>' :
        '<div class="ks">' + KINDS.map(function (k) { return '<span>' + (!blank && d.kind === k ? '☑' : '☐') + ' ' + k + '</span>'; }).join('') + '</div>';
      var per = blank ? '<span class="w">　　　　년　　월　　일 ~ 　　　　년　　월　　일</span>' : f ? '<div class="pr">' + i('from', 10, 'date') + (one ? '' : '<span>~</span>' + i('to', 10, 'date')) + '</div>' : dot(d.from) + ' (' + wd(d.from) + ')' + (one || d.to === d.from ? '' : ' ~ ' + dot(d.to) + ' (' + wd(d.to) + ')');
      return '<div class="lvp"><div class="dh"><h1>연차신청서<small>Leave Application</small></h1><table class="ap"><tr><th class="v" rowspan="2">결<br>재</th><th>담당</th><th>검토</th><th>결재</th></tr><tr><td></td><td></td><td></td></tr></table></div>' +
        '<table><colgroup><col style="width:18%"><col style="width:32%"><col style="width:18%"><col style="width:32%"></colgroup>' +
        '<tr>' + th('문서번호', 'No.') + '<td>' + esc(d.no || (f ? '저장 시 발급' : '')) + '</td>' + th('신청일', 'Date') + '<td>' + i('date', 10, 'date') + '</td></tr>' +
        '<tr>' + th('성명', 'Name') + '<td><b>' + esc(d.name) + '</b></td>' + th('입사일', 'Joined') + '<td>' + dot(d.joined) + '</td></tr>' +
        '<tr>' + th('부서', 'Dept.') + '<td>' + i('dept', 30) + '</td>' + th('직책', 'Position') + '<td>' + i('pos', 30) + '</td></tr>' +
        '<tr>' + th('종류', 'Type') + '<td colspan="3">' + kinds + '</td></tr><tr>' + th('사용 기간', 'Period') + '<td colspan="3">' + per + '</td></tr>' +
        '<tr>' + th('사용 일수', 'Days') + '<td data-o="days">' + (blank ? '' : num(d.days)) + '</td>' + th('비상연락처', 'Contact') + '<td>' + i('tel', 30, 'tel') + '</td></tr>' +
        '<tr>' + th('신청 전 잔여', 'Balance before') + '<td data-o="before">' + (blank && d.before != null ? n1(d.before) + '일 (' + dot(today()) + ' 기준)' : num(d.before)) + '</td>' + th('신청 후 잔여', 'Balance after') + '<td data-o="after">' + num(d.after) + '</td></tr>' +
        '<tr class="wy">' + th('사유', 'Reason') + '<td colspan="3">' + i('why', 100) + '</td></tr></table>' +
        '<p class="t1">위와 같이 연차 사용을 신청합니다.<small>I hereby apply for leave as stated above.</small></p>' +
        '<p class="t2">' + (blank || !d.date ? '　　　　년　　　월　　　일' : ko(d.date)) + '</p><p class="t3">신청인 <span>' + esc(d.name) + '</span> (서명)</p><p class="t4">' + esc(S.month.config.company || '') + ' 귀중</p></div>';
    }
    function full(d) { var o = {}; Object.keys(d).forEach(function (k) { o[k] = d[k]; }); o.joined = P.parseJoined(emp(d.name).joined); return o; }
    function viewForm() {
      var f = L.f, c = calc(f), d = full(f); d.days = c.days; d.before = c.before; d.after = c.after;
      return '<button type="button" class="linkish" data-lv="back">← ' + (L.name ? esc(L.name) + ' 연차' : '연차 관리') + '</button><div class="toolbar" style="margin-top:8px"><h2>연차신청서 작성</h2><button type="button" class="btn" data-lv="save">저장</button><button type="button" class="btn primary" data-lv="saveprint">저장 후 인쇄</button></div>' +
        '<p id="lvMsg" role="alert">' + msg(c) + '</p><div class="lved">' + docHtml(d, f) + '</div>';
    }
    function msg(c) {
      if (L.ferr || c.bad) return '<span class="nbar err">' + esc(L.ferr || c.bad) + '</span>';
      if (c.warn) return '<span class="nbar warn">' + esc(c.warn) + '</span>';
      return '<span class="nbar info">파란 칸에 입력하십시오. 토 · 일 · 공휴일은 사용 일수에서 자동으로 제외됩니다' + (c.off ? ' (이번 신청 ' + c.off + '일 제외)' : '') + '. 결재란은 출력 후 자필로 서명합니다.</span>';
    }
    function live() {
      var c = calc(L.f), set = function (k, v) { var e = document.querySelector('.lvp [data-o="' + k + '"]'); if (e) e.textContent = v == null ? '' : n1(v) + '일'; };
      set('days', c.days); set('before', c.before); set('after', c.after); document.getElementById('lvMsg').innerHTML = msg(c);
    }
    function save(pr) {
      var f = L.f, c = calc(f);
      L.ferr = !c.dates.length && !c.bad ? '사용 기간을 입력해 주십시오.' : !ok(f.date) ? '신청일을 입력해 주십시오.' : '';
      if (L.ferr || c.bad) { live(); scrollTo(0, 0); return; }
      X.guard(X.call('lev.call', { fn: 'save', args: [{ name: f.name, dept: f.dept, pos: f.pos, tel: f.tel, kind: f.kind, dates: c.dates, why: f.why, date: f.date, before: c.before, after: c.after }, f.rid] })).then(function (r) {
        got(r); L.f = null; X.recompute(); scrollTo(0, 0);
        var d = (L.docs || []).filter(function (x) { return x.id === r.id; })[0];
        X.toast((d ? d.no + ' ' : '') + '저장했습니다 — 잔여 ' + n1(c.after == null ? 0 : c.after) + '일'); if (pr && d) X.print('lev', docHtml(full(d)));
      }, function (e) { if (!/^(net|timeout)$/.test(String(e && e.message))) f.rid = rid(); });
    }
    function adjust(list) {   // [{name, days, memo}] 차례로 저장
      var p = Promise.resolve(), done = [];
      list.forEach(function (x) { p = p.then(function () { return X.call('stock.call', { fn: 'apiAttSave', args: [{ name: x.name, date: today(), kind: '연차 조정', days: x.days, memo: x.memo }] }).then(function (r) { S.data.att = r.att || S.data.att; done.push(x.name); }); }); });
      return X.guard(p).then(function () { return done; }, function () { X.recompute(); throw 0; });
    }
    var DO = {
      who: function (v) { L.name = v; L.f = null; L.bed = null; }, back: function () { if (L.f) L.f = null; else L.name = ''; L.bed = null; },
      bkedit: function () { L.bed = bookOf(L.name).map(function (r) { return { from: r.from, to: r.to, got: r.got, used: r.used, memo: r.memo }; }); if (!L.bed.length) DO.bkadd(); }, bkoff: function () { L.bed = null; },
      bkadd: function () { L.bed.push({ from: '', to: '', got: '', used: '', memo: '' }); }, bkdel: function (v) { L.bed.splice(Number(v), 1); }, 'new': function (v) { start(v); },
      grp: function () { L.grp = { from: '', to: '', memo: '', off: {} }; L.lastg = null; }, grpoff: function () { L.grp = null; }
    };
    function act(a, v) {
      if (DO[a]) {
        if (L.f && a === 'back' && (L.f.from || L.f.why) && !confirm('작성 중인 내용이 저장되지 않습니다. 나가시겠습니까?')) return;
        DO[a](v); X.render(); if (a.slice(0, 2) !== 'bk') scrollTo(0, 0); return;
      }
      var d = (L.docs || []).filter(function (x) { return x.id === v; })[0];
      if (a === 'save' || a === 'saveprint') return save(a === 'saveprint');
      if (a === 'print' && d) return X.print('lev', docHtml(full(d)));
      if (a === 'bksave') return saveBook(L.name);
      if (a === 'bkprint') return X.print('ledger', bookHtml(L.name));
      if (a === 'bookall') return X.print('ledger', people().map(function (e) { return bookHtml(e.name); }).join(''));
      if (a === 'blank') { var b = bal(v), e = full({ name: v, dept: '', pos: '', tel: '', why: '', kind: '', date: '', from: '', to: '' }); e.before = b ? b.left : null; return X.print('lev', docHtml(e, null, true)); }
      if (a === 'cancel' && d) {
        if (!confirm(d.no + ' ' + d.name + ' ' + n1(d.days) + '일 신청을 취소하시겠습니까?\n근태 기록에서도 삭제되고 잔여 연차가 되돌아옵니다.')) return;
        X.guard(X.call('lev.call', { fn: 'cancel', args: [d.id] })).then(function (r) { got(r); X.recompute(); X.toast('신청을 취소했습니다'); }, function () {}); return;
      }
      if (a === 'grpsave') return grpSave();
      if (a === 'grpundo' && L.lastg) {
        if (!confirm(L.lastg.t + '의 연차 ' + L.lastg.ids.length + '건을 취소하시겠습니까?')) return;
        X.guard(X.call('stock.call', { fn: 'apiAttDelMany', args: [L.lastg.ids] })).then(function (r) { S.data.att = r.att || S.data.att; L.lastg = null; X.recompute(); X.toast('등록을 취소했습니다'); }, function () {});
      }
    }
    function bind(app) {
      if (S.tab !== 'leave') return;
      load();
      app.querySelectorAll('[data-lv]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-lv'), b.getAttribute('data-v')); }); });
      bindDocs(app);
      app.querySelectorAll('[data-g]').forEach(function (i) { i.addEventListener('input', function () { L.grp[i.getAttribute('data-g')] = i.value; if (i.id !== 'lvGm') grpLive(); }); });
      app.querySelectorAll('[data-gp]').forEach(function (i) { i.addEventListener('change', function () { L.grp.off[i.getAttribute('data-gp')] = !i.checked; grpLive(); }); });
      app.querySelectorAll('.lvp [data-k]').forEach(function (i) { i.addEventListener('input', function () { var k = i.getAttribute('data-k'); L.f[k] = i.value; L.ferr = ''; if (k === 'date' && ok(i.value)) document.querySelector('.lvp .t2').textContent = ko(i.value); live(); }); });
      app.querySelectorAll('.lvp [name=lvk]').forEach(function (i) { i.addEventListener('change', function () { L.f.kind = i.value; L.ferr = ''; X.render(); }); });
      app.querySelectorAll('[data-bk]').forEach(function (i) { i.addEventListener('input', function () { L.bed[Number(i.getAttribute('data-i'))][i.getAttribute('data-bk')] = i.value; }); });
      var bf = document.getElementById('lvBase');
      if (bf) bf.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var d = bf.base.value, n = L.name;
        if (d && (!ok(d) || d > today())) return alert('기산일은 오늘까지의 날짜로 입력해 주십시오.');
        X.guard(X.call('lev.call', { fn: 'base', args: [n, d] })).then(function (r) { got(r); (S.data.settings || []).forEach(function (e) { if (e && e.name === n) e.leaveBase = d; }); X.recompute(); X.toast('연차 기산일을 저장했습니다'); }, function () {});
      });
      var af = document.getElementById('lvAdj');
      if (af) af.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var n = Number(af.days.value);
        if (!n || Math.abs(n) > 30 || n * 2 !== Math.round(n * 2)) return alert('조정 일수는 0.5일 단위로 −30일부터 +30일까지 입력해 주십시오.');
        adjust([{ name: L.name, days: n, memo: af.memo.value.trim() }]).then(function () { X.recompute(); X.toast('연차 조정을 저장했습니다'); }, function () {});
      });
    }
    function bindDocs(app) {
      var q = document.getElementById('lvQ');
      if (q) q.addEventListener('input', function () {
        L.q = q.value; var s = L.q.trim(), box = document.getElementById('lvDocBox');
        box.innerHTML = docRows((L.docs || []).filter(function (d) { return !s || [d.no, d.name, d.why, d.date].join(' ').indexOf(s) >= 0; }));
        box.querySelectorAll('[data-lv]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-lv'), b.getAttribute('data-v')); }); });
      });
    }
    return {
      view: function () { return L.f ? viewForm() : L.name ? viewWho() : viewList(); }, bind: bind, reset: function () { L.docs = null; L.book = null; L.bed = null; L.grp = null; L.lastg = null; },
      /* 기록: sheet = 열어 본 직원, lv2 = 신청서 작성 (저장하면 닫힌 것으로 보고 한 걸음 되돌림) */
      nav: function () { return S.tab === 'leave' && L.name ? 'lv:' + L.name : ''; }, nav2: function () { return S.tab === 'leave' && L.f ? 'form' : ''; },
      setNav: function (s, f) { s = String(s || ''); var was = L.name; L.name = s.indexOf('lv:') === 0 ? s.slice(3) : ''; if (!f) L.f = null; if (L.name !== was) L.bed = null; }
    };
  };
})();
