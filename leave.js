/* 인사·급여 › 연차 관리 (v184, 2026-12-24 지시 "각자 개인 연차에 대해서 연차신청서와 연차몇개 남아있는지 이런걸 관리하고 쓸수잇도록")
   잔여 연차 = 근태 기록을 payroll.js leaveOf 가 계산(급여명세서와 같은 수). 신청서를 저장하면 근태에 연차가 함께 들어가고, 취소하면 함께 빠집니다.
   결재는 전산으로 하지 않고 출력해서 자필 서명. 직원 이름 · 기록은 이 파일에 없고 로그인 뒤 서버에서 받습니다. */
(function () {
  'use strict';
  window.NMCLeave = function (X) {
    var S = X.S, P = X.P, esc = X.esc, L = S.lv = { name: '', f: null, docs: null, err: '', busy: 0, bulk: null, q: '' };
    var KINDS = ['연차', '오전 반차', '오후 반차'], PRE = '프로그램 사용 전 연차 사용분';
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
      X.call('lev.call', { fn: 'list', args: [] }).then(function (r) { L.busy = 0; L.docs = r.docs || []; L.err = ''; if (S.tab === 'leave' && !L.f) X.render(); },
        function (e) { L.busy = 0; L.docs = []; L.err = X.errText(e); if (S.tab === 'leave' && !L.f) X.render(); });
    }
    function got(r) { L.docs = r.docs || L.docs; if (r.att) S.data.att = r.att; L.err = ''; }

    /* ── 목록 ── */
    function staffTable() {
      return '<div class="scroll"><table class="grid" id="lvTable"><thead><tr><th>직원</th><th>입사일</th><th>근속</th><th>연차 기간</th><th class="n">발생</th><th class="n">조정</th><th class="n">사용</th><th class="n">사용 예정</th><th class="n">잔여</th><th>' + (L.bulk ? '기사용 일수' : '') + '</th></tr></thead><tbody>' +
        people().map(function (e) {
          var v = bal(e.name), nm = '<td class="name"><button type="button" class="linkish" data-lv="who" data-v="' + esc(e.name) + '">' + esc(e.name) + '</button></td>';
          if (!v) return '<tr>' + nm + '<td colspan="8"><span class="muted">입사일이 없어 연차를 계산할 수 없습니다. </span><button type="button" class="linkish" data-editemp="' + esc(e.name) + '">입사일 입력</button></td><td></td></tr>';
          var u = split(v), left = gap(today(), v.end);
          return '<tr>' + nm + '<td>' + dot(v.joined) + '</td><td>' + (v.firstYear ? '1년 미만' : v.years + '년') + '</td><td>' + dot(v.start) + ' ~ ' + dot(v.end) + (left <= 90 && v.left > 0 ? ' <span class="pill bad">소멸 ' + left + '일 전</span>' : '') + '</td>' +
            '<td class="n">' + v.accrued + '일</td><td class="n">' + (v.adj ? (v.adj > 0 ? '+' : '') + n1(v.adj) + '일' : '') + '</td><td class="n">' + n1(u[0]) + '일</td><td class="n">' + (u[1] ? n1(u[1]) + '일' : '') + '</td><td class="n' + (v.left < 0 ? ' neg' : '') + '"><b>' + n1(v.left) + '일</b></td>' +
            '<td>' + (L.bulk ? '<input class="lvb" type="number" min="0" max="30" step="0.5" data-pre="' + esc(e.name) + '" value="' + esc(L.bulk[e.name] || '') + '" aria-label="' + esc(e.name) + ' 기사용 일수">' : '<button type="button" class="btn small" data-lv="new" data-v="' + esc(e.name) + '">신청서 작성</button>') + '</td></tr>';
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
          (L.bulk ? '<button type="button" class="btn" data-lv="bulkoff">닫기</button><button type="button" class="btn primary" data-lv="bulksave">기사용 연차 저장</button>' : '<button type="button" class="btn" data-lv="bulk">기사용 연차 일괄 입력</button>') + '</div>' +
        (L.err ? '<p class="nbar err" style="margin:0 0 12px">연차신청서를 불러오지 못했습니다: ' + esc(L.err) + '</p>' : '') +
        (L.bulk ? '<p class="nbar info" style="margin:0 0 12px">이 프로그램에 기록하지 않고 이미 사용한 연차를, 현재 연차 기간 분만 오른쪽 칸에 일수로 입력하십시오. 저장하면 잔여 연차에서 빠지고 급여에는 영향이 없습니다.</p>' : '') + staffTable() +
        '<div class="toolbar" style="margin:22px 0 10px"><h2 style="font-size:16px">연차신청서 목록</h2><input id="lvQ" class="lvq" type="search" placeholder="이름 · 문서번호 검색" aria-label="연차신청서 검색" value="' + esc(L.q) + '"></div><div id="lvDocBox">' + docRows(list) + '</div>' +
        '<ul class="note"><li><b>잔여 = 발생 + 조정 − 사용 − 사용 예정.</b> 신청서를 저장하면 근태 기록에 연차가 함께 들어가 잔여에서 바로 빠지고, 신청을 취소하면 되돌아옵니다.</li>' +
        '<li>1년 미만은 한 달 개근마다 1일(최대 11일), 1년부터 15일, 3년부터 2년마다 1일 추가(최대 25일). 사용하지 않은 연차는 연차 기간이 끝나면 소멸하는 것으로 계산합니다.</li></ul>';
    }
    /* ── 개인 ── */
    function viewWho() {
      var n = L.name, v = bal(n), t = today(), all = atts(n).filter(function (a) { return /^(연차|반차|연차 조정)$/.test(a.kind); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var u = v ? split(v) : [0, 0], tile = function (a, b, c) { return '<div class="lvt' + (c || '') + '"><small>' + a + '</small><b>' + b + '일</b></div>'; };
      return '<button type="button" class="linkish" data-lv="back">← 연차 관리</button><div class="toolbar" style="margin-top:8px"><h2>' + esc(n) + ' 연차</h2><button type="button" class="btn" data-lv="blank" data-v="' + esc(n) + '">빈 신청서 인쇄</button><button type="button" class="btn primary" data-lv="new" data-v="' + esc(n) + '">신청서 작성</button></div>' +
        (v ? '<p class="muted">입사일 ' + dot(v.joined) + ' · 연차 기간 ' + dot(v.start) + ' ~ ' + dot(v.end) + '</p><div class="lvts">' + tile('발생', v.accrued) + tile('조정', (v.adj > 0 ? '+' : '') + n1(v.adj)) + tile('사용', n1(u[0])) + tile('사용 예정', n1(u[1])) + tile('잔여', n1(v.left), ' on') + '</div>' + (v.note ? '<p class="nbar warn">' + esc(v.note) + '</p>' : '') :
          '<p class="nbar warn">입사일이 없어 연차를 계산할 수 없습니다. <button type="button" class="linkish" data-editemp="' + esc(n) + '">입사일 입력</button></p>') +
        '<h3 class="h3">연차 사용 · 조정 내역</h3>' + (all.length ? '<div class="scroll"><table class="grid"><thead><tr><th>날짜</th><th>구분</th><th class="n">일수</th><th>내용</th></tr></thead><tbody>' + all.map(function (a) {
          var adj = a.kind === '연차 조정', d = adj ? a.days : a.kind === '반차' ? 0.5 : 1;
          return '<tr><td>' + dot(a.date) + ' (' + wd(a.date) + ')' + (v && a.date < v.start ? ' <span class="pill off">지난 기간</span>' : !adj && a.date > t ? ' <span class="pill ok">예정</span>' : '') + '</td><td>' + esc(a.kind) + '</td><td class="n">' + (adj && d > 0 ? '+' : '') + n1(d) + '일</td><td style="white-space:normal">' + esc(a.memo) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="muted">내역이 없습니다.</p>') +
        '<h3 class="h3">연차 조정</h3><form id="lvAdj" class="lvadj"><input type="number" name="days" step="0.5" min="-30" max="30" required placeholder="예: -3" aria-label="조정 일수"><input name="memo" maxlength="100" placeholder="사유 (예: ' + PRE + ')" aria-label="조정 사유"><button class="btn">조정 저장</button></form><p class="muted">기사용분을 빼려면 −, 추가로 부여하려면 + 로 입력하십시오. 잘못 넣은 조정은 「근태·연차」 탭에서 그 달을 열어 지울 수 있습니다.</p>' +
        '<h3 class="h3">연차신청서</h3>' + docRows((L.docs || []).filter(function (d) { return d.name === n; }));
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
      return X.guard(p).then(function () { return done; }, function () { if (L.bulk) done.forEach(function (n) { delete L.bulk[n]; }); X.recompute(); throw 0; });   // 저장된 사람은 칸을 비워 두 번 빠지지 않게
    }
    var DO = {
      who: function (v) { L.name = v; L.f = null; }, back: function () { if (L.f) L.f = null; else L.name = ''; }, 'new': function (v) { start(v); },
      bulk: function () { L.bulk = {}; }, bulkoff: function () { L.bulk = null; }
    };
    function act(a, v) {
      if (DO[a]) {
        if (L.f && a === 'back' && (L.f.from || L.f.why) && !confirm('작성 중인 내용이 저장되지 않습니다. 나가시겠습니까?')) return;
        DO[a](v); X.render(); scrollTo(0, 0); return;
      }
      var d = (L.docs || []).filter(function (x) { return x.id === v; })[0];
      if (a === 'save' || a === 'saveprint') return save(a === 'saveprint');
      if (a === 'print' && d) return X.print('lev', docHtml(full(d)));
      if (a === 'blank') { var b = bal(v), e = full({ name: v, dept: '', pos: '', tel: '', why: '', kind: '', date: '', from: '', to: '' }); e.before = b ? b.left : null; return X.print('lev', docHtml(e, null, true)); }
      if (a === 'cancel' && d) {
        if (!confirm(d.no + ' ' + d.name + ' ' + n1(d.days) + '일 신청을 취소하시겠습니까?\n근태 기록에서도 삭제되고 잔여 연차가 되돌아옵니다.')) return;
        X.guard(X.call('lev.call', { fn: 'cancel', args: [d.id] })).then(function (r) { got(r); X.recompute(); X.toast('신청을 취소했습니다'); }, function () {}); return;
      }
      if (a === 'bulksave') {
        var list = [], bad = '';
        people().forEach(function (e) { var s = String(L.bulk[e.name] || '').trim(), n = Number(s); if (!s || n === 0) return; if (!(n > 0 && n <= 30) || n * 2 !== Math.round(n * 2)) bad = bad || e.name; list.push({ name: e.name, days: -n, memo: PRE }); });
        if (bad) return alert(bad + ': 0.5일 단위로 30일까지 입력해 주십시오.');
        if (!list.length) return alert('기사용 일수를 입력해 주십시오.');
        if (!confirm(list.length + '명의 기사용 연차 합계 ' + n1(-list.reduce(function (s, x) { return s + x.days; }, 0)) + '일을 저장하시겠습니까?')) return;
        adjust(list).then(function (x) { L.bulk = null; X.recompute(); X.toast(x.length + '명의 기사용 연차를 저장했습니다'); }, function () {});
      }
    }
    function bind(app) {
      if (S.tab !== 'leave') return;
      load();
      app.querySelectorAll('[data-lv]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-lv'), b.getAttribute('data-v')); }); });
      bindDocs(app);
      app.querySelectorAll('[data-pre]').forEach(function (i) { i.addEventListener('input', function () { L.bulk[i.getAttribute('data-pre')] = i.value; }); });
      app.querySelectorAll('.lvp [data-k]').forEach(function (i) { i.addEventListener('input', function () { var k = i.getAttribute('data-k'); L.f[k] = i.value; L.ferr = ''; if (k === 'date' && ok(i.value)) document.querySelector('.lvp .t2').textContent = ko(i.value); live(); }); });
      app.querySelectorAll('.lvp [name=lvk]').forEach(function (i) { i.addEventListener('change', function () { L.f.kind = i.value; L.ferr = ''; X.render(); }); });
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
      view: function () { return L.f ? viewForm() : L.name ? viewWho() : viewList(); }, bind: bind, reset: function () { L.docs = null; },
      /* 기록: sheet = 열어 본 직원, lv2 = 신청서 작성 (저장하면 닫힌 것으로 보고 한 걸음 되돌림) */
      nav: function () { return S.tab === 'leave' && L.name ? 'lv:' + L.name : ''; }, nav2: function () { return S.tab === 'leave' && L.f ? 'form' : ''; },
      setNav: function (s, f) { s = String(s || ''); L.name = s.indexOf('lv:') === 0 ? s.slice(3) : ''; if (!f) L.f = null; }
    };
  };
})();
