/* NMC 전체 메뉴 — 대분류 → 소분류 (2026-11-25 10:11 지시: "전체카테고리 -소카테고리로 해서 좀 정리를 하자. 정렬도 하고 전체적으로 체계적으로 만들어서 우리가 일하기 편하게")
   · 관리자 첫 화면(manage.html)과 관리자 화면마다 위쪽의 '메뉴' 단추가 이 목록 하나를 같이 씁니다. 메뉴를 바꿀 때는 여기 한 곳만 고칩니다.
   · 소분류는 그 화면의 그 칸으로 바로 엽니다 — 예: 매입 장부 = ledger.html?view=buy, 재고 현황 = stock.html?view=all&tab=cal
   · 순서 = 일하는 순서. 대분류: 업무 → 영업·출고 → 생산·재고 → 폐타이어 → 공사 → 재무 → 인사·급여, 소분류도 업무 흐름대로 (발주서 관리 → 출고 관리 → 거래처 → 매입 장부)
   · 줄임(2026-11-29 02:38 지시 "관리자 페이지에 너무 많다 … 다 줄여라. 줄이고 있어야되는것만"):
     업무 = 업무 현황(오늘 할 일 · 공문함 · 수신 공문 전체를 한 화면으로) + 부서 / 영업·출고 = 발주서 관리 · 출고 관리 · 거래처 · 매입 장부(일일 지출 기입) /
     생산·재고 = 재고 현황 한 칸(현재고 · 예정 · 기간별 · 기록 · 반입 입력이 그 안에). 생산 입력은 홈, 원자재 입고는 폐타이어 칸.
     거래명세서 작성은 발주서 관리 상세에서, 회사 정보는 거래처 화면 안에서 엽니다(메뉴에서 뺌). 발행한 거래명세서 목록은 영업·출고 '거래명세서'(2026-11-30 다시).
   · 폐타이어(2026-11-25 지시): 서식-1 보고서 · 서식-2 보고서 · 계량증명서 관리 · 세금계산서 관리 · 총괄표 — 쓰던 서식 그대로 (tire.html)
   · 인사·급여(2026-11-26 지시): 메뉴에는 '인사·급여' 한 칸만, 세부 칸(잔업 기록 · 근태·연차 · 급여대장 …)은 들어간 화면의 탭
   · 구역 담당자(v96, 2026-12-07 22:04 지시 "영업/출고 옆에 담당자 … 적어놓고 관리하라그래라"): 대분류 이름 옆에 '담당자 ○○○'.
     이름은 서버('업무 구역 담당')에서 관리자 열쇠로 받아 이 탭(sessionStorage)에만 적어 둡니다 — 이 파일에는 이름을 적지 않습니다. 지정은 관리자 첫 화면 '구역 담당자 지정'
   · '메뉴' 단추 = <a href="manage.html" data-nmc-menu> — 이 파일을 못 읽으면 관리자 첫 화면으로 그냥 갑니다.
   · 메뉴 창: 대분류별 소분류 · 지금 보고 있는 화면 표시 · 메뉴 찾기(초성도 됨: ㄱㄹㅁㅅㅅ → 거래명세서) · Esc · 바깥 누르면 닫힘
   회사 자료는 없습니다. */
(function () {
  'use strict';
  if (window.NMCMenu) return;

  var BASE = '';   // 이 파일이 있는 곳 (도면 화면처럼 한 단계 아래 폴더에서 읽어도 주소가 맞게)
  try { var cs = document.currentScript; if (cs && cs.src) BASE = cs.src.replace(/[?#].*$/, '').replace(/[^/]*$/, ''); } catch (e) { BASE = ''; }

  var IC = {
    work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    sales: '<path d="M2 6h12v10H2z"/><path d="M14 9h4.5L22 12.5V16h-8"/><circle cx="6.5" cy="17.5" r="1.9"/><circle cx="17.5" cy="17.5" r="1.9"/>',
    stock: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
    cons: '<path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/>',
    tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.4"/><path d="M12 3v3.2M12 17.8V21M3 12h3.2M17.8 12H21M5.6 5.6l2.3 2.3M16.1 16.1l2.3 2.3M5.6 18.4l2.3-2.3M16.1 7.9l2.3-2.3"/>',
    fin: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    hr: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.6"/><path d="M15.6 14.1c3 .3 5.4 2.7 5.4 5.9"/>'
  };
  function icon(k, px) {
    return '<svg aria-hidden="true" width="' + (px || 20) + '" height="' + (px || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + (IC[k] || '') + '</svg>';
  }
  var MENU_IC = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>';
  var HUB_IC = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>';
  var HOME_IC = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/></svg>';
  var FIND_IC = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>';

  /* ── 부서: 관리자 첫 화면이 서버에서 받은 부서 이름(이름만)을 이 탭에 적어 두면 메뉴 창도 같게 ── */
  var DEPTS0 = ['관리부', '대외사업부'], DKEY = 'nmc_menu_depts';
  function depts() {
    var v = null;
    try { v = JSON.parse(sessionStorage.getItem(DKEY) || 'null'); } catch (e) { v = null; }
    if (Array.isArray(v) && v.length && v.length <= 8 && v.every(function (x) { return typeof x === 'string' && x.length > 0 && x.length <= 20; })) return v;
    return DEPTS0;
  }
  function setDepts(names) {
    if (!Array.isArray(names)) return;
    var v = names.filter(function (x) { return typeof x === 'string' && x.length > 0 && x.length <= 20; }).slice(0, 8);
    if (!v.length) return;
    try { sessionStorage.setItem(DKEY, JSON.stringify(v)); } catch (e) { /* 못 씀 */ }
  }
  function deptItem(n) {
    return { k: 'dept:' + n, n: n, d: '업무 지시 · 업무 목록 · 일정 달력', u: 'work.html?d=' + encodeURIComponent(n), p: { d: n }, kw: '부서업무 업무지시', dept: n };
  }

  /* ── 구역 담당자 (v96): 서버에서 받은 { 대분류 이름표: 담당자 }를 이 탭에 적어 두고 대분류 이름 옆 자리([data-own])에 표시 ── */
  var OKEY = 'nmc_menu_owners', OWN_LOAD = null, OWN_TRIED = false, OWN_RE = /^[a-z][a-z0-9-]{0,19}$/;
  function ownClean(v) {
    var o = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.keys(v).forEach(function (k) {
        var n = typeof v[k] === 'string' ? v[k].replace(/\s+/g, ' ').trim() : '';
        if (OWN_RE.test(k) && n && n.length <= 30) o[k] = n;
      });
    }
    return o;
  }
  function owners() {
    var v = null;
    try { v = JSON.parse(sessionStorage.getItem(OKEY) || 'null'); } catch (e) { v = null; }
    return ownClean(v);
  }
  function hasOwners() { try { return sessionStorage.getItem(OKEY) != null; } catch (e) { return false; } }
  function setOwners(map) { try { sessionStorage.setItem(OKEY, JSON.stringify(ownClean(map))); } catch (e) { /* 못 씀 */ } }
  function clearOwners() { try { sessionStorage.removeItem(OKEY); } catch (e) { /* 못 씀 */ } }
  /** 대분류 이름 옆 담당자 자리 (지금 아는 이름으로 채워 둠, 모르면 숨김) */
  function ownSlot(k, cls) {
    var n = owners()[k] || '';
    return '<span class="' + (cls || 'nmc-own') + '" data-own="' + esc(k) + '"' + (n ? '' : ' hidden') + '>' + (n ? '<i>담당자</i> ' + esc(n) : '') + '</span>';
  }
  /** 화면의 담당자 자리를 지금 아는 이름으로 다시 칠함 */
  function paintOwners(scope) {
    var o = owners();
    Array.prototype.forEach.call((scope || document).querySelectorAll('[data-own]'), function (el) {
      var n = o[el.getAttribute('data-own')] || '';
      el.innerHTML = n ? '<i>담당자</i> ' + esc(n) : '';
      el.hidden = !n;
    });
  }
  /** 서버에서 담당자를 받아 이 탭에 적어 둠 (관리자 열쇠가 있을 때만). force가 아니면 이미 받은 것 그대로.
      → 받은 { 이름표: 담당자 }, 못 받으면 null (서버가 v96 전 · 열쇠 없음 · 인터넷) */
  function loadOwners(force) {
    if (!force && hasOwners()) return Promise.resolve(owners());
    if (!force && OWN_TRIED) return Promise.resolve(null);
    if (OWN_LOAD) return OWN_LOAD;
    var api = String(window.NMC_API || ''), t = '';
    try { t = sessionStorage.getItem('nmc_pay_token') || ''; } catch (e) { t = ''; }
    OWN_TRIED = true;
    if (!api || !t || t.length > 512 || !window.fetch) return Promise.resolve(null);
    OWN_LOAD = fetch(api, { method: 'POST', body: JSON.stringify({ action: 'stock.call', fn: 'apiOwners', args: [], token: t }), redirect: 'follow', cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        OWN_LOAD = null;
        if (!j || !j.ok || !j.data || !j.data.owners) return null;
        setOwners(j.data.owners);
        return owners();
      }, function () { OWN_LOAD = null; return null; });
    return OWN_LOAD;
  }

  /* ── 메뉴 목록 ──
     k: 이름표 · n: 메뉴 이름 · d: 설명 · u: 여는 주소 · p: 지금 화면 맞추기(주소 · 화면 안 칸) · kw: 찾기 말 · w: 관리자 첫 화면에서 넓게(오늘 숫자) */
  /** v122 (2026-12-10 지시 "인사급여와 시스템관리는 못들어가도록 … 보이기에는 똑같이"): 서버가 top=false 라고 한 관리자 계정은 메뉴 · 관리자 첫 화면에서 두 칸을 뺌 (화면 · 서버도 막음) */
  function limited() {
    try {
      var a = window.NMCAuth && NMCAuth.get ? NMCAuth.get() : JSON.parse(localStorage.getItem('nmc_auth') || 'null');
      return !!(a && (a.role === '관리자' || a.role === '부관리자') && a.top === false);
    } catch (e) { return false; }
  }
  var TOP_ONLY = { hr: 1, sys: 1 };
  function groups() {
    var G = [
      /* 업무 (2026-11-29 02:38 지시 "관리부와 대외사업부 두고 오늘할일과 공문함 … 수신공문전체 … 저 세가지를 하나로 통합하고 심플하고 간단하게"):
         '업무 현황' 한 칸 = docs.html (첫 칸 오늘 할 일 · 세금계산서 · 전체 공문). 예전 주소(today.html · docs.html?cat=all)도 그대로 열림 */
      { k: 'work', n: '업무', d: '업무 현황 · 업무일지 · 부서 업무', c: '#3F3D8F', s: '#ECEBF7', items: [
        { k: 'today', n: '업무 현황', d: '오늘 출고 · 처리 대기 공문 · 거래명세서 발행 대기 · 수신 공문 전체 · 아침 알림', u: 'docs.html', w: 1,
          kw: '오늘 할일 오늘할일 공문 공문함 처리대기 메일 팩스 수신 수신공문 전체 달력 아침알림 알림' },
        /* v210 (2026-12-27) 업무일지: 하루 한 장 작성 → 일자별 현황 · 목록 → 출력해서 자필 서명 */
        { k: 'jnl', n: '업무일지', d: '하루 한 장 작성 · 일자별 현황 · 목록 정리 · 출력 (서명은 자필)', u: 'journal.html', kw: '업무일지 일지 일보 일일보고 업무보고 보고 보고서 실적 계획 문제 요청 지시 지시사항 미작성 출력 인쇄' },
        /* v180 (2026-12-24 지시 "품의서 기안서 올릴수있도록 재고관리에 넣어라"): 품의서(지출) · 기안서 작성 → 결재 → 지출 완료 */
        { k: 'apv', n: '품의서 · 기안서', d: '고정 양식에 작성 · 목록 정리 · 출력 (서명은 자필)', u: 'approval.html', kw: '품의 품의서 기안 기안서 결재 지출 지출결의 비용 보고 출력 인쇄' }
      ].concat(depts().map(deptItem)) },
      /* 영업·출고 (같은 지시 "발주서관리 출고관리 거래명세서 거래명세서 작성 거래처 회사정보 굳이 다 있어야되나? … 거래처는 등록해야되니 놔둬야되겠고 …
         영업출고에 매입 장부는 넣어라. 일일지출란 넣어서 우리가 기입할수있도록"): 거래명세서 · 작성은 발주서 관리 상세, 회사 정보는 거래처 화면 안 */
      { k: 'sales', n: '영업·출고', d: '견적서 → 발주서 관리 → 출고 관리 → 거래명세서 · 거래처 · 매입 장부', c: '#1E5AA8', s: '#E6EFFB', items: [
        /* v100 (2026-12-11 지시 "견적서 만들 수 있는 칸 하나 … 관리프로그램에 하나 넣어라"): 견적서 작성 · 메일 발송 — 영업 순서(견적 → 발주 → 출고 → 명세서)대로 맨 앞 */
        { k: 'quote', n: '견적서', d: '견적서 작성 · 메일 발송(PDF 첨부) · 발행 목록 · 인쇄', u: 'quote.html', kw: '견적 견적서 단가 견적금액 quotation 메일 송부 발송 영세율' },
        { k: 'po', n: '발주서 관리', d: '발주서 등록 · 받은 발주서 · 물표 · 거래명세서 · 제품검사성적서 발행 · 수정', u: 'stock.html?view=out&pane=po', p: { view: 'out', pane: 'po' },
          kw: '발주 주문 받은발주서 발주서등록 문자 전화주문 판독 거래명세서 명세서 거래명세 발행 인쇄 물표 성적서 제품검사성적서 검사성적서 시험성적서' },
        { k: 'out', n: '출고 관리', d: '달력 — 날짜별 출고 · 출고 등록(그 날 재고로 나갈 수 있는지 바로 확인) · 확정', u: 'stock.html?view=out', p: { view: 'out', pane: 'ship' }, kw: '출고 출고예정 달력 확정 미확정 거래처찾기 현장' },
        /* v86 (2026-11-30 17:40 지시 "거래명세서 리스트는 … 어디갖다 팔아먹었노?"): 발행한 거래명세서 목록(일일 기록) 다시 — 발행 · 수정은 발주서 관리 상세 그대로 */
        { k: 'stmt', n: '거래명세서', d: '발행한 거래명세서 목록(일일 기록) · 찾기 · 인쇄 · 거래처 메일 발송', u: 'statement.html', p: { view: 'list' },
          kw: '거래명세서 명세서 거래명세 목록 리스트 일일기록 발행 인쇄 메일 내역' },
        { k: 'cust', n: '거래처', d: '거래처 등록 · 수정 · 회사 정보(거래명세서 공급자 칸)', u: 'statement.html?view=cust', p: { view: 'cust' }, kw: '고객 업체 회사정보 공급자 상호' },
        { k: 'buy', n: '매입 장부', d: '일일 지출 기입 · 매입 내역 · 기간별 합계', u: 'ledger.html?view=buy', p: { view: 'buy' }, kw: '매입 지출 비용 일일지출 경비 식대 유류 택배 소모품' }
      ] },
      /* v97 입찰 (2026-12-02 지시 "우리 관리프로그램에 입찰프로그램 만들거다 … 이것도 관리프로그램 안에 넣을 것이다"): 공개 API로 받은 공고 · 계약 · 예산 */
      /* v98 (2026-12-02 지시): 칸 구성을 오늘 · 입찰 · 발주계획 · 낙찰 · 지자체 예산 · 지자체 계약 · 국가 예산으로 */
      { k: 'bidg', n: '입찰', d: '입찰 레이더 — 공고 · 발주계획 · 낙찰 · 지자체 예산 · 계약 · 국가 예산 · 지원사업', c: '#A3354A', s: '#F8E8EC', one: 1, items: [
        { k: 'bid', n: '입찰 레이더', d: '오늘 · 입찰 · 발주계획 · 낙찰 · 지자체 예산 · 지자체 계약 · 국가 예산 · 지원사업 · 실적 · 내 관심 · 설정', u: 'bid.html',
          kw: '입찰 공고 나라장터 조달 사전규격 발주계획 낙찰 계약 지자체 예산 국가예산 국방 국방전자조달 LH 도로공사 학교장터 S2B 벤처나라 혁신장터 지방재정365 열린재정 관심 영업 레이더 수의계약 경쟁사' }
      ] },
      /* 생산·재고 (같은 지시 "생산입력은 어차피 홈에서도 가능하니 저기서는 현재고만 … 재고 현황만 딱 적어넣고 모든 내용이 다 있으면 된다 …
         원자재 입고도 이제는 폐타이어에서 다 처리"): 한 칸 — 현재고 · 예정 · 기간별 · 기록 · 반입 입력은 그 화면 안 */
      { k: 'stock', n: '생산·재고', d: '재고 현황 · 원자재 발주 · 품질관리', c: '#1B7A43', s: '#E4F3EA', items: [
        { k: 'st-stock', n: '재고 현황', d: '현황(지금 재고 · 이번 달 생산 · 출고 · 달력) · 기간별(월별 · 3개월별 · 연별, 월평균) · 재고 기록 · 반입 입력', u: 'stock.html?view=all&tab=cal', p: { view: 'all' }, w: 1,
          kw: '재고 현재고 달력 예정 부족 출고예정 생산예정 현황 기간별 월별 연별 분기 기록 이력 조정 반입 전체관리' },
        /* v135 (2026-12-14 21:16 지시 "발주서를 통합관리 프로그램에서 작성하여 보내고 … 받았는지 안받았는지 확인할수 있도록 … 원자재들이 얼마나 남았는지 발주 시기가 도래했는지도"):
           원자재 발주 — 발주서 작성 · 보내기 · 달력 · 입고 확인(매입 장부로) · 원자재 재고(실사 + 입고 − 품질관리 배치 사용량) · 발주 시기 */
        { k: 'rm', n: '원자재 발주', d: '발주서 작성 · 보내기 · 달력 · 입고 확인(매입 장부) · 원자재 재고 · 발주 시기 · 발주 대기', u: 'buy.html',
          kw: '원자재 원료 발주 발주서 구매 입고 입고확인 미입고 입고지연 납기 공급처 안료 충진재 첨가제 재고 실사 발주시기 매입' },
        /* v99 (2026-12-02 21:20 지시): 품질관리 — 작업지시서(배합 · 롯트번호) · 일일 기록 · 롯트 조회. 홈의 생산 옆 칸과 같은 화면 */
        { k: 'qc', n: '품질관리', d: '작업지시서(배합 · 롯트번호) · 일일 기록(니더 배치 · 미분 · 진비중) · 롯트 조회(총생산 = 생산 입력) · 품질 판정', u: 'qc.html',
          kw: '품질 품질관리 작업지시서 롯트 로트 배합 니더 생산일지 일일기록 포장 미분 로스 수율 진비중 색상 판정 마감' },
        /* v155 (2026-12-18): 로트 재고 — 생산일 로트 · 선입선출로 지금 남은 재고가 어느 로트인지 */
        { k: 'lots', n: '로트 재고', d: '제품 · 색상별로 지금 남은 재고가 어느 생산 로트인지(선입선출) · 다음에 나갈 로트', u: 'cert.html?view=lots', p: { view: 'lots' },
          kw: '로트 롯트 로트재고 로트추적 추적 선입선출 생산일 생산로트 재고 성적서 제품검사성적서' }
      ] },
      { k: 'tire', n: '폐타이어', d: '계근대 계량 · 서식-1 · 서식-2 · 계량증명서 · 세금계산서 · 총괄표', c: '#44505C', s: '#E9EDF1', items: [
        { k: 'tire-gate', n: '계근대 계량', d: '지시계 무게로 1차 · 2차 계량, 계량증명서 발행', u: 'weigh.html', kw: '계근대 계근 계량 저울 지시계 트럭 차량 1차 2차 계량증명서 발행 인쇄 원자재 입고 폐타이어 입고' },
        { k: 'tire-f1', n: '서식-1 보고서', d: '회수 · 재활용 관리 대장 (입고 · 재활용량 · 보관량)', u: 'tire.html?view=f1', p: { view: 'f1' }, kw: '서식1 회수 입고 반입 재활용량 보관량' },
        { k: 'tire-f2', n: '서식-2 보고서', d: '재활용제품 생산 · 판매 및 부산물 처리 관리대장', u: 'tire.html?view=f2', p: { view: 'f2' }, kw: '서식2 생산 고무분말 철심 섬유 판매' },
        { k: 'tire-weigh', n: '계량증명서 관리', d: '계량증명서(매입,매출) — 차량 · 계량 시각 · 총중량 · 공차중량', u: 'tire.html?view=weigh', p: { view: 'weigh' }, kw: '계량증명서 계량 매입 매출 차량 총중량' },
        { k: 'tire-tax', n: '세금계산서 관리', d: '세금계산서(매출) — SBR 고무분말 · 분철 판매', u: 'tire.html?view=tax', p: { view: 'tax' }, kw: '세금계산서 매출 판매 계산서' },
        { k: 'tire-sum', n: '총괄표', d: '폐타이어 재활용 관리대장 총괄표 · 엑셀 5가지 내려받기', u: 'tire.html?view=sum', p: { view: 'sum' }, kw: '총괄표 전년재고 엑셀 내려받기 다운로드 점검' }
      ] },
      { k: 'cons', n: '공사', d: '프로젝트 · 도면 · 배합', c: '#0E7490', s: '#E0F2F7', items: [
        { k: 'pj', n: '프로젝트', d: '프로젝트 목록 · 등록 · 공사 일정 · 도면 · 배합 시뮬레이션 · 물량 산출 기준', u: 'pj.html', kw: '공사 시공 프로젝트 공사등록 일정 달력 도면 스케치북 설계 면적 배합 색상 규격 밀도 바인더 산출 미끄럼방지' }
      ] },
      { k: 'fin', n: '재무', d: '매출 · 세금계산서 → 손익', c: '#9A5B16', s: '#FBEFE1', items: [
        { k: 'sales-l', n: '매출', d: '일별 · 월별 · 분기별 · 연간 · 전년 대비', u: 'ledger.html?view=sales', p: { view: 'sales' }, kw: '판매' },
        { k: 'tax', n: '세금계산서', d: '받은 세금계산서 (매입 · 매출)', u: 'docs.html?cat=tax', p: { cat: 'tax' }, kw: '계산서' },
        { k: 'ledfix', n: '매입 항목 정리', d: '항목이 비어 있는 매입을 거래처별로 확인 · 저장', u: 'ledger.html?view=buy&fix=1', kw: '항목 미기재 세부 항목 분류 매입 정리 계산서 분류' },   // v233
        { k: 'auto', n: '자동 수집', d: '세금계산서 · 통장 · 카드 엑셀 반영', u: 'ledger.html?view=auto', p: { view: 'auto' }, kw: '통장 카드 엑셀' },
        { k: 'sum', n: '매출·매입 종합', d: '기간별 매출 · 매입 합계', u: 'ledger.html?view=sum', p: { view: 'sum' }, kw: '종합 합계' },
        { k: 'pnl', n: '손익계산서', d: '월별 손익계산서 · 월 매출 보고 · 매입 보고 · 월별 추이 (인쇄 · PDF · 엑셀)', u: 'pnl.html', kw: '손익 이익 원가 영업이익 매출 보고 매입 보고 월간 보고서 결산' },   // v95
        { k: 'ana', n: '판매 분석', d: '색상 · 거래처별 판매 · 이익 · 추이', u: 'stock.html?view=all&tab=ana', p: { view: 'all', tab: 'ana' }, kw: '분석 추이' },
        /* v123 (2026-12-11 지시 "관리프로그램에 나만 쓸 수 있게 … 실시간으로"): 원가 · 가격 시뮬레이션 — 인사·급여처럼 지정 계정에만 보임 (top: 1 · 화면 · 서버도 막음) */
        { k: 'cost', n: '원가·가격 시뮬레이션', d: '배합 원가 · 판매가 결정 · 석 달 현금 전망 · 원료 수급 · 월간 분석 기록', u: 'cost.html', top: 1,
          kw: '원가 배합 재료비 단가 판매가 가격 공헌이익 손익분기 시뮬레이션 현금 전망 고무 수급 월간 분석 예측' }
        /* v170 (2026-12-21 지시 "팝빌 이거 돈들잖아. 돈안드는걸로 해라"): '홈택스 연동'(팝빌, 유료) 칸을 뺌 — 세금계산서는 메일로 자동 수집 */
      ] },
      /* 인사·급여 (2026-11-26 11:14 지시 "일반직원들은 들어가볼수없으므로 그냥 인사급여 해놓고 들어가면 상세한 카테고리 볼수있도록"):
         메뉴에는 한 칸만 — 잔업 기록 · 근태·연차 · 급여대장 등 세부 칸은 들어간 화면(admin.html) 위쪽 탭으로 봅니다. one = 대분류 전체가 한 단추 */
      { k: 'hr', n: '인사·급여', d: '잔업 · 근태 → 급여 · 성과점수', c: '#7A3A14', s: '#F6EDE6', one: 1, items: [
        { k: 'pay', n: '인사·급여', d: '잔업 · 근태 · 출퇴근 → 급여', u: 'admin.html', kw: '성과점수 성과점수관리 특별승급 적립 현황판 잔업 기록 야근 연장근무 근태 연차 연차신청서 연차관리 잔여연차 반차 휴가 출퇴근 출근부 출근 퇴근 출퇴근 기록부 위치 출퇴근 휴대폰 위치 동의서 추가 공제 수당 급여대장 급여 월급 급여명세서 명세서 은행 이체 파일 직원 설정 인사 계산 기준 요율 인사규정 취업규칙 규정 직급 직급체계 승진 호봉 호봉표 생산직 직급 반장 부반장 조장 직장 공장장 관리화면 출근확인 퇴근하기 급여확정 직원앱공개' }
      ] },
      /* v96 (2026-12-02 지시 "회원가입하면 당사 승인 … 승인된 이메일로 로그인"): 사용 신청 승인 · 권한 · 잔업 이름 연결 · 차단 · 로그인 기록 */
      /* v107 (2026-12-05 지시 "관리프로그램에서 하는 모든인쇄는 어디에서 인쇄누르더라도 우리사무실인쇄기로"): 사무실 인쇄 추가 → 한 단추 대분류에서 두 메뉴로 */
      { k: 'sys', n: '시스템 관리', d: '사용자 관리 · 사무실 인쇄', c: '#334155', s: '#EEF1F5', items: [
        { k: 'users', n: '사용자 관리', d: '사용 신청 승인 · 권한(직원/관리자) · 직원 이름 연결 · 차단 · 로그인 기록', u: 'users.html', kw: '사용자 회원 가입 승인 로그인 권한 차단 이메일 계정 확인 코드 보안' },
        { k: 'print', n: '사무실 인쇄', d: '모든 인쇄를 사무실 인쇄기로 — 사무실 인쇄 PC 지정 · 이 PC 인쇄 방식 · 인쇄 기록', u: 'print.html', kw: '인쇄 프린터 인쇄기 프린트 출력 사무실 인쇄 PC 시험 인쇄 바로가기 인쇄 기록' }
      ] }
    ];
    if (!limited()) return G;
    return G.filter(function (g) { return !TOP_ONLY[g.k]; }).map(function (g) {   // v123: 대분류 안의 지정 계정 전용 칸(top)도 뺌
      if (!g.items.some(function (it) { return it.top; })) return g;
      var c = {}; for (var k in g) c[k] = g[k];
      c.items = g.items.filter(function (it) { return !it.top; });
      return c;
    });
  }
  function href(it) { return BASE + it.u; }
  function fileOf(u) { return String(u).split('?')[0]; }

  /* ── 지금 보고 있는 화면 = 주소 + 화면 안 칸(nav.js가 적어 둔 기록 칸의 상태) ── */
  var DEF = { 'statement.html': { view: 'list' }, 'pj.html': { view: 'list' }, 'ledger.html': { view: 'buy' }, 'docs.html': { cat: 'todo' }, 'admin.html': { tab: 'ot' }, 'stock.html': { view: 'prod', pane: 'ship' }, 'tire.html': { view: 'f1' } };
  var SV = { 'statement.html': { view: 'tab' }, 'pj.html': { view: 'tab' }, 'ledger.html': { view: 'view' }, 'stock.html': { tab: 'tab', pane: 'pane' }, 'docs.html': { cat: 'cat' }, 'admin.html': { tab: 'tab' }, 'work.html': { d: 'd' }, 'tire.html': { view: 'view' } };
  function hereFile() {
    var path = location.pathname || '';
    if (/\/sketchbook\/(?:index\.html)?$/.test(path)) return 'pj.html';   // v83 도면 · 배합 시뮬레이션은 메뉴의 '프로젝트' 안
    var f = path.replace(/^.*\//, '') || 'index.html';
    return f === 'mix.html' ? 'pj.html' : f;
  }
  function here() {
    var file = hereFile(), cur = {}, d = DEF[file] || {}, k;
    for (k in d) cur[k] = d[k];
    try { new URLSearchParams(location.search).forEach(function (v, key) { cur[key] = v; }); } catch (e) { /* 그대로 */ }
    var st = history.state, v = st && typeof st === 'object' ? st.v : null, map = SV[file];
    if (v && typeof v === 'object' && map) for (k in map) { var x = v[map[k]]; if (x != null && x !== '') cur[k] = String(x); }
    if (file === 'docs.html' && cur.cat === 'gong') cur.cat = 'all';
    var best = null, bs = -1;
    groups().forEach(function (g) {
      g.items.forEach(function (it) {
        if (fileOf(it.u) !== file) return;
        var ok = true, s = 0, p = it.p || {};
        for (var q in p) { if (cur[q] === p[q]) s++; else ok = false; }
        if (ok && s > bs) { best = it; bs = s; }
      });
    });
    return best;
  }

  /* ── 찾기: 이름 · 설명 · 찾기 말 · 대분류 이름, 한글 초성(ㄱㄹㅁㅅㅅ)도 ── */
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function cho(s) {
    var o = '';
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o += c >= 0xAC00 && c <= 0xD7A3 ? CHO.charAt(Math.floor((c - 0xAC00) / 588)) : s.charAt(i); }
    return o;
  }
  function norm(s) { return String(s == null ? '' : s).replace(/[\s·・,.\-→()~%]/g, '').toLowerCase(); }
  /** 찾는 말과 얼마나 맞나 (0 = 안 맞음) — 이름 처음 > 이름 안 > 초성 > 찾기 말 > 대분류 > 설명. 엔터는 가장 잘 맞는 메뉴로.
      설명에만 있는 말은 이름 · 찾기 말 · 대분류로 맞는 메뉴가 하나도 없을 때만 보임 (예: '출고'를 치면 설명에 '출고'가 든 메뉴까지 다 나오지 않게) */
  function score(it, g, n) {
    if (!n) return 1;
    if (/[가-힣a-z0-9][ㄱ-ㅎㅏ-ㅣ]+$/.test(n)) n = n.replace(/[ㄱ-ㅎㅏ-ㅣ]+$/, '');   // 한글을 치는 중(조합 중 끝 글자)은 앞 글자까지로
    var nm = norm(it.n), kw = norm(it.kw || ''), c;
    if (nm === n) return 100;
    if (nm.indexOf(n) === 0) return 90;
    if (nm.indexOf(n) > 0) return 80;
    if (/^[ㄱ-ㅎ]+$/.test(n)) {   // 초성은 메뉴 이름으로만
      c = cho(nm);
      return c.indexOf(n) === 0 ? 70 : c.indexOf(n) > 0 ? 60 : 0;
    }
    if (kw.indexOf(n) >= 0) return 50;
    if (norm(g.n).indexOf(n) >= 0) return 30;
    if (norm(it.d).indexOf(n) >= 0) return 20;
    return 0;
  }
  /** 화면의 [data-g](대분류) · [data-k](소분류)를 찾는 말로 걸러 보임 → { any: 하나라도 보이나, first: 가장 잘 맞는 소분류 칸(엔터로 열 곳, data-best 표시) } */
  function filter(scope, q) {
    var n = norm(q), K = {}, any = false, first = null, top = 0, i, j, el, x;
    groups().forEach(function (g) { g.items.forEach(function (it) { K[it.k] = [it, g]; }); });
    var secs = scope.querySelectorAll('[data-g]'), sc = [];
    for (i = 0; i < secs.length; i++) {
      var els = secs[i].querySelectorAll('[data-k]'), row = [];
      for (j = 0; j < els.length; j++) { el = els[j]; x = K[el.getAttribute('data-k')]; row.push(!n ? 1 : x ? score(x[0], x[1], n) : 0); top = Math.max(top, row[j]); }
      sc.push(row);
    }
    var min = top >= 30 ? 30 : 1;
    for (i = 0; i < secs.length; i++) {
      var sec = secs[i], es = sec.querySelectorAll('[data-k]'), gv = false;
      for (j = 0; j < es.length; j++) {
        var ok = sc[i][j] >= min;
        es[j].hidden = !ok;
        es[j].removeAttribute('data-best');
        if (ok) { gv = true; if (sc[i][j] === top && !first) first = es[j]; }   // 가장 잘 맞는 것 중 위에 있는 것 = 엔터
      }
      sec.hidden = !gv;
      if (gv) any = true;
    }
    if (first && n) first.setAttribute('data-best', '');
    return { any: any, first: first };
  }

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /** 머리글 '메뉴' 단추 (화면이 글로 머리글을 그릴 때) */
  /** '관리자' 단추 = 관리자 첫 화면으로 바로 (2026-11-25 20:31 지시 "모든창구에서 관리자 첫화면으로 돌아가는 버튼 하나 만들어라") */
  function hubBtn(cls) {
    return '<a class="nmc-hub' + (cls ? ' ' + cls : '') + '" href="' + esc(BASE + 'manage.html') + '" data-nmc-home aria-label="관리자 첫 화면" title="관리자 첫 화면">' + HOME_IC + '<span>관리자</span></a>';
  }
  /** 머리글 단추 묶음: 관리자(첫 화면으로) + 메뉴(전체 메뉴 창) — 화면이 글로 머리글을 그릴 때 */
  function btn(cls) {
    return hubBtn(cls) + '<a class="nmc-menu' + (cls ? ' ' + cls : '') + '" href="' + esc(BASE + 'manage.html') + '" data-nmc-menu aria-haspopup="dialog" aria-label="전체 메뉴" title="전체 메뉴">' + MENU_IC + '<span>메뉴</span></a>';
  }
  /** 화면에 그대로 적힌 '메뉴' 단추 앞에 '관리자' 단추를 붙임 (같은 모양 class) — 화면마다 따로 적지 않아도 모든 관리자 화면에 */
  function mountHub() {
    Array.prototype.forEach.call(document.querySelectorAll('a[data-nmc-menu]'), function (m) {
      const prev = m.previousElementSibling;
      if (prev && prev.hasAttribute('data-nmc-home')) return;
      const cls = String(m.className || '').split(/\s+/).filter(function (c) { return c && c !== 'nmc-menu'; }).join(' ');
      m.insertAdjacentHTML('beforebegin', hubBtn(cls));
    });
  }

  function css() {
    if (document.getElementById('nmc-menu-css')) return;
    var el = document.createElement('style');
    el.id = 'nmc-menu-css';
    el.textContent =
      'a.nmc-menu[data-nmc-menu],a.nmc-hub[data-nmc-home]{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}a.nmc-menu[data-nmc-menu] svg,a.nmc-hub[data-nmc-home] svg{flex:none}' +
      '@media (max-width:420px){a.nmc-hub[data-nmc-home]>span,a.nmc-menu[data-nmc-menu]>span{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +   /* 휴대폰: 관리자 = 집 그림 · 메뉴 = 줄 세 개 (머리글 한 줄 — 이름은 읽어 주기 · 손가락 올리면 보임) */
        'header h1>small:not([id]){display:none}}' +   /* 휴대폰: 제목 옆 영문(STATEMENT · PROJECT · MIX)은 숨김 */

      '.nmm{position:fixed;inset:0;z-index:2147483000;display:flex;justify-content:center;align-items:flex-start;color:#0F172A;font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif;font-size:16px;line-height:1.5;word-break:keep-all;text-align:left;-webkit-text-size-adjust:100%}' +
      '.nmm[hidden],.nmm [hidden]{display:none!important}.nmm *{box-sizing:border-box}' +
      '.nmm .nmm-bg{position:absolute;inset:0;background:rgba(15,23,42,.5)}' +
      '.nmm .nmm-p{position:relative;display:flex;flex-direction:column;width:100%;height:100%;margin:0;background:#EEF2F7;outline:none;box-shadow:0 14px 44px rgba(15,23,42,.38)}' +
      '.nmm .nmm-h{display:flex;align-items:center;gap:8px;flex:none;margin:0;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));background:#1B3A6B;color:#fff}' +
      '.nmm .nmm-h h2{margin:0;padding:0;font-size:18px;font-weight:800;line-height:1.3;white-space:nowrap;color:#fff;letter-spacing:0}' +
      '.nmm .nmm-q{flex:1;min-width:0;display:flex;align-items:center;gap:6px;min-height:42px;margin:0;padding:0 10px;border:0;border-radius:12px;background:#fff;color:#5B6474;font-weight:400}' +
      '.nmm .nmm-q input{flex:1;width:auto;min-width:0;height:40px;min-height:0;margin:0;padding:0;border:0;border-radius:0;outline:0;box-shadow:none;background:transparent;-webkit-appearance:none;appearance:none;font:inherit;font-size:16px;color:#0F172A}' +
      '.nmm .nmm-x{flex:none;width:auto;min-width:54px;min-height:42px;margin:0;padding:0 10px;border:0;border-radius:12px;background:rgba(255,255,255,.18);color:#fff;font:inherit;font-size:15px;font-weight:800;cursor:pointer;box-shadow:none}' +
      '.nmm .nmm-x:hover{background:rgba(255,255,255,.28);color:#fff}' +
      '.nmm .nmm-qk{display:flex;flex-wrap:wrap;gap:8px;flex:none;margin:0;padding:10px 12px 0}' +
      '.nmm .nmm-qk a{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:0 14px;border:2px solid #DCE3EC;border-radius:999px;background:#fff;color:#1B3A6B;font-size:14.5px;font-weight:800;text-decoration:none}' +
      '.nmm .nmm-b{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;display:grid;gap:10px;align-content:start;margin:0;padding:10px 12px calc(16px + env(safe-area-inset-bottom))}' +
      '.nmm .nmm-g{min-width:0;margin:0;background:#fff;border:1px solid #DCE3EC;border-top:5px solid var(--c);border-radius:16px;padding:10px;box-shadow:none}' +
      '.nmm .nmm-gh{display:flex;align-items:center;gap:9px;margin:0 0 6px}' +
      '.nmm .nmm-ic{display:inline-flex;align-items:center;justify-content:center;flex:none;width:34px;height:34px;border-radius:10px;background:var(--s);color:var(--c)}' +
      '.nmm .nmm-gh h3{margin:0;padding:0;font-size:17px;font-weight:800;line-height:1.25;color:var(--c)}' +
      '.nmm .nmm-gh small{display:block;margin:0;font-size:12px;font-weight:700;line-height:1.35;color:#5B6474}' +
      '.nmm .nmm-g ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}' +
      '.nmm .nmm-g li{margin:0;padding:0;min-width:0}' +
      '.nmm .nmm-i{display:flex;flex-direction:column;justify-content:center;min-height:50px;height:100%;margin:0;padding:5px 9px;border:2px solid #E6EBF2;border-radius:11px;background:#F8FAFC;color:#0F172A;text-decoration:none}' +
      '.nmm .nmm-i b{display:block;font-size:15.5px;font-weight:800;line-height:1.3;color:#0F172A}' +
      '.nmm .nmm-i small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin:0;font-size:12px;font-weight:600;line-height:1.35;color:#5B6474}' +
      '.nmm .nmm-i:hover{background:var(--s);border-color:var(--c);text-decoration:none}' +
      '.nmm .nmm-i[aria-current="page"]{background:var(--s);border-color:var(--c)}' +
      '.nmm .nmm-i em{display:inline-block;margin-left:5px;padding:0 6px;border-radius:999px;background:var(--c);color:#fff;font-size:11px;font-style:normal;font-weight:800;line-height:1.6;vertical-align:2px}' +
      '.nmm .nmm-none{margin:0;padding:22px 10px;text-align:center;color:#5B6474;font-weight:700}' +
      '.nmm .nmm-gh h3,.nmm .nmm-go h3{display:flex;flex-wrap:wrap;align-items:center;column-gap:6px;row-gap:3px}.nmm .nmm-go h3 em{margin-left:0}' +   /* v96 구역 담당자: 대분류 이름 옆 */
      '.nmm .nmm-own{display:inline-block;padding:1px 8px;border:1px solid var(--c);border-radius:999px;background:var(--s);color:var(--c);font-size:12px;font-weight:800;line-height:1.5;white-space:nowrap}' +
      '.nmm .nmm-own i{font-style:normal;font-weight:700;color:#5B6474}' +
      '.nmm li[data-best] .nmm-i{border-color:var(--c);border-style:dashed;background:#fff}' +
      '.nmm .nmm-g.nmm-one{padding:6px}.nmm .nmm-g.nmm-one ul{grid-template-columns:1fr!important}' +   /* 한 단추 대분류 (인사·급여) */
      '.nmm .nmm-go{flex-direction:row;align-items:center;justify-content:flex-start;gap:9px;min-height:54px;padding:4px 8px;border-color:transparent;background:#fff}' +
      '.nmm .nmm-go .nmm-gt{flex:1;min-width:0}.nmm .nmm-go h3{margin:0;padding:0;font-size:17px;font-weight:800;line-height:1.25;color:var(--c)}' +
      '.nmm .nmm-go small{white-space:normal}.nmm .nmm-go .nmm-ar{flex:none;font-size:24px;font-weight:800;line-height:1;color:var(--c)}' +
      '.nmm .nmm-i:focus-visible,.nmm .nmm-qk a:focus-visible,.nmm .nmm-x:focus-visible{outline:3px solid #F4B400;outline-offset:2px}' +
      '@media (max-width:330px){.nmm .nmm-g ul{grid-template-columns:1fr}}' +
      '@media (min-width:760px){.nmm .nmm-p{width:min(1120px,calc(100vw - 32px));height:auto;max-height:calc(100vh - 32px);margin-top:16px;border-radius:20px;overflow:hidden}' +
        '.nmm .nmm-h{padding:12px 16px}.nmm .nmm-qk{padding:12px 16px 0}.nmm .nmm-b{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:12px 16px 18px}' +
        '.nmm .nmm-i{min-height:48px}}' +
      '@media (min-width:1060px){.nmm .nmm-b{grid-template-columns:repeat(3,minmax(0,1fr))}' +   /* 대분류 7개(2026-11-25 폐타이어 추가): 3칸이면 마지막 줄에 혼자 남는 칸은 한 줄 전체 · 소분류 4칸 */
        '.nmm .nmm-g:last-child:nth-child(3n+1){grid-column:1/-1}.nmm .nmm-g:last-child:nth-child(3n+1) ul{grid-template-columns:repeat(4,minmax(0,1fr))}}' +
      '@media (min-width:1340px){.nmm .nmm-p{width:min(1480px,calc(100vw - 32px))}.nmm .nmm-b{grid-template-columns:repeat(4,minmax(0,1fr))}' +   /* 넓은 PC: 4칸 두 줄 — 메뉴 전체가 한 화면에 */
        '.nmm .nmm-g:last-child:nth-child(3n+1){grid-column:auto}.nmm .nmm-g:last-child:nth-child(3n+1) ul{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      '@media print{.nmm,a.nmc-menu[data-nmc-menu],a.nmc-hub[data-nmc-home]{display:none!important}}';
    (document.head || document.documentElement).appendChild(el);
  }

  /* ── 메뉴 창 ── */
  var D = null, OV = null, LAST = null;
  function $(id) { return document.getElementById(id); }
  function groupsHtml(cur) {
    return groups().map(function (g) {
      if (g.one) {   // 한 단추 대분류 (인사·급여): 머리글 전체가 그 화면으로 가는 단추
        var it = g.items[0], on = !!cur && cur.k === it.k;
        return '<section class="nmm-g nmm-one" data-g="' + g.k + '" style="--c:' + g.c + ';--s:' + g.s + '" aria-labelledby="nmmG-' + g.k + '"><ul><li data-k="' + esc(it.k) + '">' +
          '<a class="nmm-i nmm-go" href="' + esc(href(it)) + '" title="' + esc(it.n + ' — ' + it.d) + '"' + (on ? ' aria-current="page"' : '') + '><span class="nmm-ic">' + icon(g.k, 20) + '</span>' +
          '<span class="nmm-gt"><h3 id="nmmG-' + g.k + '">' + esc(g.n) + ownSlot(g.k, 'nmm-own') + (on ? '<em>현재 화면</em>' : '') + '</h3><small>' + esc(g.d) + '</small></span><span class="nmm-ar" aria-hidden="true">›</span></a></li></ul></section>';
      }
      return '<section class="nmm-g" data-g="' + g.k + '" style="--c:' + g.c + ';--s:' + g.s + '" aria-labelledby="nmmG-' + g.k + '">' +
        '<div class="nmm-gh"><span class="nmm-ic">' + icon(g.k, 20) + '</span><div><h3 id="nmmG-' + g.k + '">' + esc(g.n) + ownSlot(g.k, 'nmm-own') + '</h3><small>' + esc(g.d) + '</small></div></div><ul>' +
        g.items.map(function (it) {
          var on = !!cur && cur.k === it.k;
          return '<li data-k="' + esc(it.k) + '"><a class="nmm-i" href="' + esc(href(it)) + '" title="' + esc(it.n + ' — ' + it.d) + '"' + (on ? ' aria-current="page"' : '') + '><b>' + esc(it.n) + (on ? '<em>현재 화면</em>' : '') + '</b><small>' + esc(it.d) + '</small></a></li>';
        }).join('') + '</ul></section>';
    }).join('');
  }
  function build() {
    css();
    D = document.createElement('div');
    D.className = 'nmm';
    D.id = 'nmcMenu';
    D.hidden = true;
    D.innerHTML = '<div class="nmm-bg" data-nmm-x></div>' +
      '<div class="nmm-p" role="dialog" aria-modal="true" aria-labelledby="nmmT" tabindex="-1">' +
      '<div class="nmm-h"><h2 id="nmmT">전체 메뉴</h2>' +
      '<label class="nmm-q">' + FIND_IC + '<input id="nmmQ" type="search" placeholder="메뉴 찾기 (예: 명세서)" autocomplete="off" enterkeyhint="go" aria-label="메뉴 찾기"></label>' +
      '<button type="button" class="nmm-x" data-nmm-x aria-label="메뉴 닫기">닫기</button></div>' +
      '<div class="nmm-qk"><a href="' + esc(BASE + 'manage.html') + '">' + HUB_IC + '관리자 첫 화면</a><a href="' + esc(BASE + './') + '">' + HOME_IC + '홈</a></div>' +
      '<div class="nmm-b" id="nmmB"></div></div>';
    document.body.appendChild(D);
    var q = $('nmmQ');
    q.addEventListener('input', function () { find(q.value); });
    D.addEventListener('click', function (e) {
      if (e.target.closest('[data-nmm-x]')) { close(); return; }
      var a = e.target.closest('a.nmm-i[aria-current="page"]');
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); close(); }   // 지금 화면 = 닫기만
    });
    D.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229) return;   // 한글 조합 중에는 건드리지 않음
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'Enter' && e.target === q) {
        e.preventDefault(); e.stopPropagation();
        var r = find(q.value), a = r.first && r.first.querySelector('a');
        if (a && q.value.trim()) a.click();
        return;
      }
      if (e.key === 'Tab') {   // 창 안에서만 돎
        var fs = Array.prototype.filter.call(D.querySelectorAll('a[href],button,input'), function (x) { return x.offsetParent !== null; });
        if (!fs.length) return;
        var f0 = fs[0], f1 = fs[fs.length - 1];
        if (e.shiftKey && (document.activeElement === f0 || !D.contains(document.activeElement))) { e.preventDefault(); f1.focus(); }
        else if (!e.shiftKey && document.activeElement === f1) { e.preventDefault(); f0.focus(); }
      }
    });
  }
  function find(v) {
    var b = $('nmmB'), r = filter(b, v), none = $('nmmNone');
    if (!r.any && !none) { b.insertAdjacentHTML('beforeend', '<p class="nmm-none" id="nmmNone">찾는 메뉴가 없습니다. 다른 말로 찾아 주십시오.</p>'); }
    else if (none) none.hidden = r.any;
    return r;
  }
  function isOpen() { return !!D && !D.hidden && document.body.contains(D); }
  function open() {
    if (!document.body) return;
    if (!D || !document.body.contains(D)) build();
    var cur = here(), b = $('nmmB'), q = $('nmmQ');
    b.innerHTML = groupsHtml(cur);
    if (!hasOwners()) loadOwners(false).then(function (o) { if (o && isOpen()) paintOwners(b); });   // v96 이 탭에서 처음 열 때만 서버에 물음
    q.value = '';
    LAST = document.activeElement;
    D.hidden = false;
    OV = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    b.scrollTop = 0;
    var on = b.querySelector('[aria-current="page"]');
    if (on && on.scrollIntoView && b.scrollHeight > b.clientHeight) { try { on.scrollIntoView({ block: 'center' }); } catch (e) { /* 그대로 */ } }
    var fine = false;
    try { fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches; } catch (e) { fine = false; }
    if (fine) q.focus(); else D.querySelector('.nmm-p').focus();   // 휴대폰은 자판이 바로 올라오지 않게
  }
  function close() {
    if (!isOpen()) return;
    D.hidden = true;
    document.documentElement.style.overflow = OV || '';
    if (LAST && LAST.focus && document.body.contains(LAST)) { try { LAST.focus(); } catch (e) { /* 그대로 */ } }
    LAST = null;
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('[data-nmc-menu]') : null;
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   // 새 탭으로 열기는 그대로 (관리자 첫 화면)
    e.preventDefault();
    if (isOpen()) close(); else open();
  }, true);
  window.addEventListener('pagehide', close);   // 다른 화면으로 갔다가 '뒤로'로 오면 닫힌 채로
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountHub); else mountHub();
  css();

  window.NMCMenu = {
    groups: groups, href: href, icon: icon, btn: btn, hubBtn: hubBtn, mountHub: mountHub, here: here, filter: filter, setDepts: setDepts, deptItem: deptItem,
    owners: owners, setOwners: setOwners, clearOwners: clearOwners, loadOwners: loadOwners, ownSlot: ownSlot, paintOwners: paintOwners,   // v96 구역 담당자
    open: open, close: close, isOpen: isOpen, menuIcon: MENU_IC, findIcon: FIND_IC
  };
})();
