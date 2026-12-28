/* NMC 급여명세서 한 장 (slip.js, 2026-12-28) — 인사·급여의 「명세서」와 잔업 앱 「내 기록 › 급여명세서」가 같은 양식을 씁니다.
   pack(month, row)  payroll.js 한 달 계산 → 명세서에 찍는 값만 (계좌는 끝 4자리만). 급여를 확정하면 이 값을 그대로 보관합니다.
   html(doc)         양식 한 장 (한국어 · 영어). doc.est = 확정 전 표시
   label · how       외국어 화면의 항목 이름 · 계산 방법. CSS = 잔업 앱에서 양식을 보일 때의 모양 (.slipdoc 안)
   이 파일에는 개인 자료가 없습니다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NMCSlip = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var EN_M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { n = Number(n) || 0; return (n < 0 ? '-' : '') + String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtRate(n) {
    var r = Math.round((Number(n) || 0) * 100) / 100, w = Math.floor(r), d = Math.round((r - w) * 100);
    return fmt(w) + (d ? '.' + (d < 10 ? '0' + d : String(d)).replace(/0$/, '') : '');
  }
  function hrs(min) { return String(Math.round(min / 60 * 100) / 100); }
  /** 계좌는 끝 4자리만 (이미 가린 것은 그대로) */
  function mask(a) {
    var s = String(a == null ? '' : a).trim();
    if (/^\*+\d{1,4}$/.test(s)) return s;
    var d = s.replace(/[^0-9]/g, '');
    return d.length <= 4 ? d : new Array(d.length - 3).join('*') + d.slice(-4);
  }
  function md(date) { var p = String(date).split('-').map(Number); return p[1] + '/' + p[2] + '(' + WD[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()] + ')'; }
  function dot(s) { var p = String(s || '').split('-'); return p.length === 3 ? Number(p[0]) + '.' + Number(p[1]) + '.' + Number(p[2]) : ''; }
  function dayNum(v) { var r = Math.round((Number(v) || 0) * 10) / 10; return (r < 0 ? '−' : '') + String(Math.abs(r)); }

  /** 한 달 계산(NMCPay.computeMonth)의 한 사람 → 명세서 값 */
  function pack(m, r) {
    var e = r.emp, c = m.config, L = r.leave, a = r.att || {}, plan = 0, has = !!e.account;
    function line(x) { return { key: x.key, label: x.label, en: x.en || '', how: x.how || '', amount: x.amount }; }
    if (L) L.usedList.forEach(function (x) { if (x.date > (m.leaveAsOf || '')) plan += x.kind === '반차' ? 0.5 : 1; });   // 기준 날짜 뒤로 잡혀 있는 연차
    return {
      v: 1, ym: m.ym, payDate: m.payDate, company: c.company, name: r.name, idno: e.idno || '', nation: e.nation || '',
      bank: has ? e.bank : '', acct: has ? mask(e.account) : '', holder: has ? e.holder : '',
      pay: r.pay.map(line), ded: r.ded.map(line), gross: r.gross, dedTotal: r.dedTotal, net: r.net,
      hourly: r.hourly, rate: { ot: c.otRate, night: c.nightAdd, hol: c.holRate, over: c.holOverRate }, otExempt: r.otExempt || 0,
      hours: { ot: r.hours.ot, night: r.hours.night, hol: r.hours.hol, over: r.hours.holOver },
      days: r.hours.days.map(function (d) { return { date: d.date, minutes: d.minutes, type: d.type }; }),
      leave: L ? { left: L.left, start: L.start, end: L.end, accrued: L.accrued, used: L.used - plan, plan: plan, adj: L.adj } : null,
      paid: (a.paid || []).slice(), half: (a.half || []).slice()
    };
  }

  function leaveHtml(d) {
    var L = d.leave, bits = [], paid = d.paid || [], half = d.half || [];
    if (paid.length) bits.push('연차 ' + paid.map(md).join(', '));
    if (half.length) bits.push('반차 ' + half.map(md).join(', '));
    if (!L && !bits.length) return '';
    return '<div class="slip-days"><b>연차 Annual leave</b> ' +
      (L ? '남은 연차 <b>' + dayNum(L.left) + '일</b> left (' + dot(L.start) + ' ~ ' + dot(L.end) + ' · 생긴 ' + L.accrued + ' · 쓴 ' + dayNum(L.used) + (L.plan ? ' · 예정 ' + dayNum(L.plan) : '') +
        (L.adj ? ' · 조정 ' + (L.adj > 0 ? '+' : '') + dayNum(L.adj) : '') + ')' : '') +
      (bits.length ? (L ? ' — ' : '') + '이번 달 This month: ' + esc(bits.join(' · ')) : '') + '</div>';
  }

  /** 양식 한 장 */
  function html(d) {
    function rows(list) {
      return list.map(function (x) {
        return '<tr><td class="lbl"><b>' + esc(x.label) + '</b>' + (x.en ? '<small>' + esc(x.en) + '</small>' : '') + '</td>' +
          '<td class="how">' + esc(x.how || '') + '</td><td class="amt">' + fmt(x.amount) + '</td></tr>';
      }).join('');
    }
    var H = d.hours, y = d.ym.slice(0, 4), mo = Number(d.ym.slice(5, 7));
    var days = d.days.map(function (x) { return md(x.date) + ' ' + hrs(x.minutes) + 'h' + (x.type === 'holiday' ? '(휴일)' : ''); }).join(' · ');
    var hourTxt = '연장 ' + hrs(H.ot * 60) + '시간' + (H.night ? ' · 야간 ' + hrs(H.night * 60) + '시간' : '') + ' · 휴일 ' + hrs((H.hol + H.over) * 60) + '시간';
    var acct = d.bank || d.acct ? esc(d.bank) + ' ' + esc(d.acct) + (d.holder ? ' (' + esc(d.holder) + ')' : '') : '미등록';
    return '<article class="slip">' +
      '<div class="slip-h"><div><div class="t1">' + y + '년 ' + mo + '월 급여명세서' + (d.est ? ' <span class="slip-est">확정 전 Not final</span>' : '') + '</div><div class="t2">Payslip · ' + EN_M[mo - 1] + ' ' + y + '</div></div>' +
      '<div style="text-align:right"><div class="co">' + esc(d.company) + '</div><div class="t2">지급일 Pay date <b>' + esc(d.payDate) + '</b></div></div></div>' +
      '<div class="slip-who"><div>성명 Name&nbsp; <b>' + esc(d.name) + '</b></div>' +
      '<div>생년월일·사번 ID&nbsp; <b>' + esc(d.idno || '-') + '</b></div>' +
      '<div>국적 Nationality&nbsp; <b>' + esc(d.nation || '-') + '</b></div></div>' +
      '<div class="slip-cols">' +
      '<table class="slip-t"><caption>지급 내역 Earnings</caption><colgroup><col class="c1"><col class="c2"><col class="c3"></colgroup><tr><th>항목</th><th>계산 방법</th><th>금액(원)</th></tr>' + rows(d.pay) +
      '<tr class="sum"><td colspan="2">지급 합계 Total earnings</td><td class="amt">' + fmt(d.gross) + '</td></tr></table>' +
      '<table class="slip-t"><caption>공제 내역 Deductions</caption><colgroup><col class="c1"><col class="c2"><col class="c3"></colgroup><tr><th>항목</th><th>계산 방법</th><th>금액(원)</th></tr>' + rows(d.ded) +
      '<tr class="sum"><td colspan="2">공제 합계 Total deductions</td><td class="amt">' + fmt(d.dedTotal) + '</td></tr></table>' +
      '</div>' +
      '<div class="slip-net"><div>실지급액 Net pay&nbsp; <span class="v">' + fmt(d.net) + '원</span></div><div class="acct">입금 계좌 ' + acct + '</div></div>' +
      '<div class="slip-days"><b>근무 기록 Work record</b> ' + hourTxt + (days ? ' — ' + esc(days) : '') + '</div>' +
      leaveHtml(d) +
      '<p class="slip-note">통상시급 ' + fmtRate(d.hourly) + '원 기준 · 연장근로 ×' + d.rate.ot + ' · 야간(22시~) +' + d.rate.night +
      ' · 휴일 8시간까지 ×' + d.rate.hol + ', 8시간 넘으면 ×' + d.rate.over +
      (d.otExempt ? ' · 비과세 연장근로수당 ' + fmt(d.otExempt) + '원' : '') + '</p>' +
      '</article>';
  }

  /** 두 명세서의 금액이 같은가 (확정한 뒤 바뀐 사람 찾기) */
  function same(a, b) {
    function k(d) { return JSON.stringify([d.pay.concat(d.ded).map(function (x) { return [x.key, Math.round(x.amount)]; }), Math.round(d.gross), Math.round(d.dedTotal), Math.round(d.net)]); }
    return !!a && !!b && k(a) === k(b);
  }

  /* 항목 이름 (외국어 화면). 추가 · 공제에서 직접 적은 항목은 적은 글 그대로 */
  var LABEL = {
    base: { th: 'ค่าจ้างพื้นฐาน', vi: 'Lương cơ bản', my: 'အခြေခံလစာ', mn: 'Үндсэн цалин' },
    juhu: { th: 'ค่าจ้างวันหยุดประจำสัปดาห์', vi: 'Lương nghỉ tuần', my: 'အပတ်စဉ်ပိတ်ရက်ကြေး', mn: 'Долоо хоногийн амралтын хөлс' },
    ot: { th: 'ค่าโอที', vi: 'Tiền tăng ca', my: 'အချိန်ပိုကြေး', mn: 'Илүү цагийн хөлс' },
    night: { th: 'ค่าทำงานกลางคืน', vi: 'Phụ cấp làm đêm', my: 'ညအလုပ်ကြေး', mn: 'Шөнийн цагийн нэмэгдэл' },
    hol: { th: 'ค่าทำงานวันหยุด', vi: 'Tiền làm ngày nghỉ', my: 'ပိတ်ရက်အလုပ်ကြေး', mn: 'Амралтын өдрийн ажлын хөлс' },
    bonus: { th: 'โบนัส', vi: 'Tiền thưởng', my: 'ဆုကြေး', mn: 'Урамшуулал' },
    allow: { th: 'เงินเพิ่มประจำเดือน', vi: 'Phụ cấp cố định', my: 'လစဉ်ထောက်ပံ့ကြေး', mn: 'Тогтмол нэмэгдэл' },
    att: { th: 'หักขาดงาน · มาสาย', vi: 'Trừ vắng mặt · đi muộn', my: 'ပျက်ကွက် · နောက်ကျ ဖြတ်ငွေ', mn: 'Тасалсан · хоцорсны суутгал' },
    np: { th: 'เงินบำนาญแห่งชาติ', vi: 'Bảo hiểm hưu trí', my: 'အမျိုးသားပင်စင်', mn: 'Үндэсний тэтгэвэр' },
    hi: { th: 'ประกันสุขภาพ', vi: 'Bảo hiểm y tế', my: 'ကျန်းမာရေးအာမခံ', mn: 'Эрүүл мэндийн даатгал' },
    ltc: { th: 'ประกันการดูแลระยะยาว', vi: 'Bảo hiểm chăm sóc dài hạn', my: 'ရေရှည်စောင့်ရှောက်မှုအာမခံ', mn: 'Урт хугацааны асаргааны даатгал' },
    ei: { th: 'ประกันการจ้างงาน', vi: 'Bảo hiểm việc làm', my: 'အလုပ်အကိုင်အာမခံ', mn: 'Хөдөлмөр эрхлэлтийн даатгал' },
    it: { th: 'ภาษีเงินได้', vi: 'Thuế thu nhập', my: 'ဝင်ငွေခွန်', mn: 'Орлогын албан татвар' },
    lt: { th: 'ภาษีเงินได้ท้องถิ่น', vi: 'Thuế thu nhập địa phương', my: 'ဒေသဆိုင်ရာ ဝင်ငွေခွန်', mn: 'Орон нутгийн орлогын татвар' },
    dorm: { th: 'ค่าหอพัก', vi: 'Tiền ký túc xá', my: 'အဆောင်ကြေး', mn: 'Байрны төлбөр' }
  };
  /** 그 말의 항목 이름 (없으면 영어, 그것도 없으면 적은 글) */
  function label(x, lang) { return !lang || lang === 'ko' ? x.label : (LABEL[x.key] && LABEL[x.key][lang]) || x.en || x.label; }

  /* 계산 방법: 외국어 화면에서는 숫자는 그대로, 낱말만 영어로 (직접 적은 메모는 그대로) */
  function mon(n) { return EN_M[Number(n) - 1].slice(0, 3); }
  var HOW = [
    [/(\d+)월 (\d+)일 합산/g, function (_, m, n) { return '+' + n + 'd of ' + mon(m); }],
    [/(\d+)월 (\d+)번 합산/g, function (_, m, n) { return '+' + n + ' of ' + mon(m); }],
    [/(\d+\/\d+) 입사/g, 'joined $1'], [/(\d+\/\d+) 퇴사/g, 'left $1'],
    [/평일 (\d+)일/g, 'Weekdays $1d'], [/일요일 (\d+)번/g, 'Sundays $1'],
    [/22시 이후 ([\d.]+)시간/g, '$1h after 22:00'], [/8시간 넘은 ([\d.]+)시간/g, '$1h over 8h'],
    [/공단 고지 금액/g, 'official billed amount'], [/신고 보수 /g, 'reported pay '], [/건강보험료/g, 'health insurance'],
    [/간이세액표 /g, 'tax table '], [/가족 (\d+)명/g, 'family $1'], [/자녀 (\d+)명/g, 'children $1'], [/소득세/g, 'income tax'],
    [/결근한 주 주휴 (\d+)일/g, 'weekly holiday pay $1d (absent week)'], [/주휴 (\d+)일은 지난달에 뺌/g, 'weekly holiday pay $1d deducted last month'],
    [/결근 (\d+)일/g, 'absent $1d'], [/무급 휴가 (\d+)일/g, 'unpaid leave $1d'], [/지각·조퇴 /g, 'late / left early '],
    [/매월 고정|월 고정/g, 'fixed monthly'], [/매월/g, 'monthly'],
    [/(\d)시간/g, '$1h'], [/(\d)분/g, '$1m'], [/(\d[\d,.]*)원/g, '₩$1']
  ];
  function how(x, lang) {
    var s = String(x.how || '');
    if (!lang || lang === 'ko' || !s || !LABEL[x.key]) return s;
    HOW.forEach(function (p) { s = s.replace(p[0], p[1]); });
    return s;
  }

  /* 잔업 앱에서 양식을 보일 때의 모양 — 휴대폰에서는 한 줄로, 인쇄하면 A4 세로 한 장 */
  var CSS = [
    '.slipdoc .slip{background:#fff;border:1.5px solid #2B3A4D;padding:12px;font-size:14px;line-height:1.35;color:#111;text-align:left}',
    '.slipdoc .slip-h{display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #2B3A4D;padding-bottom:7px}',
    '.slipdoc .slip-h>div:last-child{margin-left:auto}',
    '.slipdoc .t1{font-size:18px;font-weight:800;letter-spacing:-.3px}',
    '.slipdoc .t2{font-size:12px;color:#444}',
    '.slipdoc .co{font-weight:800;font-size:14px}',
    '.slipdoc .slip-est{display:inline-block;padding:1px 7px;border:1px solid #B45309;border-radius:6px;color:#92400E;font-size:12px;font-weight:800;vertical-align:2px;letter-spacing:0}',
    '.slipdoc .slip-who{display:grid;gap:3px 14px;padding:7px 0;border-bottom:1px solid #999;font-size:13px}',
    '.slipdoc .slip-who b{font-size:14.5px}',
    '.slipdoc .slip-cols{display:grid;gap:12px;margin-top:8px;align-items:start}',
    '.slipdoc .slip-t{width:100%;border-collapse:collapse;table-layout:fixed}',
    '.slipdoc .slip-t col.c1,.slipdoc .slip-t col.c3{width:30%}',
    '.slipdoc .slip-t caption{text-align:left;font-weight:800;padding:0 0 3px;font-size:14px}',
    '.slipdoc .slip-t th,.slipdoc .slip-t td{border:1px solid #9AA4B1;padding:3px 5px;vertical-align:top;line-height:1.28;text-align:left}',
    '.slipdoc .slip-t th{background:#EEF2F7;font-size:12px;font-weight:700;text-align:center}',
    '.slipdoc .slip-t td.lbl b{font-weight:600}',
    '.slipdoc .slip-t td.lbl small{display:block;font-size:11px;color:#555;line-height:1.2}',
    '.slipdoc .slip-t td.how{font-size:12px;color:#333;word-break:keep-all;overflow-wrap:anywhere}',
    '.slipdoc .slip-t td.amt{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.slipdoc .slip-t tr.sum td{font-weight:800;background:#F3F6FA}',
    '.slipdoc .slip-net{display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:space-between;align-items:center;margin-top:9px;border:2px solid #2B3A4D;padding:7px 10px}',
    '.slipdoc .slip-net .v{font-size:19px;font-weight:900}',
    '.slipdoc .slip-net .acct{font-size:12.5px;color:#333}',
    '.slipdoc .slip-days{margin-top:7px;font-size:12px;color:#222;line-height:1.4}',
    '.slipdoc .slip-note{margin:5px 0 0;font-size:11.5px;color:#444}',
    '#slipprint{display:none}',
    '@media print{',
    'body.slipprinting>*:not(#slipprint){display:none!important}',
    'body.slipprinting #slipprint{display:block}',
    '#slipprint .slip{border-width:1.2px;padding:4mm 5mm 3mm;font-size:9.2pt;line-height:1.3}',
    '#slipprint .slip-h{flex-wrap:nowrap;padding-bottom:1.8mm}#slipprint .t1{font-size:14pt}#slipprint .t2{font-size:9pt}#slipprint .co{font-size:11pt}#slipprint .slip-est{font-size:9pt}',
    '#slipprint .slip-who{grid-template-columns:1.2fr 1fr 1fr;gap:1mm 4mm;padding:1.5mm 0;font-size:9pt}#slipprint .slip-who b{font-size:10.5pt}',
    '#slipprint .slip-cols{grid-template-columns:1fr 1fr;gap:3.5mm;margin-top:1.8mm}',
    '#slipprint .slip-t col.c1{width:31%}#slipprint .slip-t col.c3{width:22%}#slipprint .slip-t caption{font-size:9.2pt;padding:0 0 .8mm}',
    '#slipprint .slip-t th,#slipprint .slip-t td{padding:.5mm 1.2mm;line-height:1.22}#slipprint .slip-t th{font-size:7.6pt}#slipprint .slip-t td.lbl{font-size:8.6pt}#slipprint .slip-t td.lbl small{font-size:6.5pt}',
    '#slipprint .slip-t td.how{font-size:6.9pt}#slipprint .slip-t td.amt{font-size:9pt}#slipprint .slip-t tr.sum td{font-size:8.6pt}',
    '#slipprint .slip-net{flex-wrap:nowrap;margin-top:2mm;padding:1.4mm 3mm}#slipprint .slip-net .v{font-size:14pt}#slipprint .slip-net .acct{font-size:8.6pt}',
    '#slipprint .slip-days{margin-top:1.6mm;font-size:7.4pt;line-height:1.3}#slipprint .slip-note{margin:1mm 0 0;font-size:6.9pt}',
    '}'
  ].join('\n');

  return { pack: pack, html: html, same: same, label: label, how: how, fmt: fmt, fmtRate: fmtRate, hrs: hrs, dot: dot, md: md, dayNum: dayNum, mask: mask, LABEL: LABEL, CSS: CSS };
});
