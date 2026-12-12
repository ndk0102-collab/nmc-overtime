/* NMC 원가 · 가격 시뮬레이션 — 계산식 (v123, 2026-12-11 지시 "관리프로그램에 나만 쓸 수 있게 … 실시간으로 … 한 달에 한 번씩 예약 … 예상 시뮬레이션")
   v125 (같은 날 지시 "12개월 평균 잡아서 한 달에 얼마 나갔는지로 … 평균 몇 톤 나가는지 몇 톤 하는지 얼마를 쓰는지"): 기준을 '평균 한 달'로 —
   최근 끝난 달(최대 12개월)의 판매 · 생산 · 잔업 실적 평균으로 한 달 손익을 계산합니다. 석 달 현금 전망은 그대로 둡니다.
   화면(cost.html)과 서버(월간 분석용 자료)가 같은 식을 씁니다. 이 파일에는 회사 숫자가 없습니다 —
   배합 · 단가 · 지출 설정과 판매 · 매입 실적은 서버가 지정 계정에만 내려 줍니다.

   set     = 설정 { mats, recipes, use, price, comp, fixed, vari, ref, plan }
   live    = 실적 { today, ym, ship, prod, stock, due, labor, … } (서버가 시트 기록에서 집계)
   reports = 월간 분석 기록 (최신이 앞) — 석 달 계획의 기본값
   단위는 kg · 원. 묶음: nm = NM칩 묶음(락칩 밖의 칼라칩), lok = 락칩

   계산
   · 원재료 실단가 = 매입 단가 ÷ (1 − 로스율)                       (수분 작업처럼 넣기 전에 줄어드는 원료)
   · 배치 = 투입 합계 + 되넣는 미분, 판매 가능량 = 배치 × 수율, kg당 재료비 = 재료비 ÷ 판매 가능량
   · kg당 공헌이익 = 판매가 − kg당 재료비
   · ㎡당 고객 부담 = ㎡당 칩 × 판매가 + ㎡당 칩 × 바인더 비율 × 바인더 단가
   · 평균 한 달 = 최근 끝난 달(최대 12개월) 실적의 월평균 판매량 · 생산량 · 잔업 수당 (설정에 숫자를 넣으면 그 값)
   · 월 지출(원재료 제외) = 급여 + 잔업 + 회사 부담 + 전기 + 운영비 + 식당 + 이자 + 포장재(생산 kg) + 납품 물류(판매 kg)
   · 평균 한 달 남는 금액 = 판매 대금(판매 kg × 단가) − 원재료(생산 kg × kg당 재료비) − SBR 원료 − 월 지출
   · NM칩 실판매 단가 = 판매가 − 최근 실적의 할인 폭 (실판매 평균을 직접 넣으면 그 값)
   · 손익분기 판매량 = 평균 한 달의 월 지출 ÷ kg당 평균 공헌이익
   · 석 달 현금 = 판매 대금(이미 나간 실적 + 남은 계획 × 단가) − 원재료(생산 kg × kg당 재료비) − 월 지출 (− 대출 원금) */
var NMCCost = (function () {
  'use strict';
  var VERSION = 'model-5';
  var CHIP = ['nm', 'gen', 'ks'];   // NM칩 묶음에 넣는 재고 묶음 (NM-CHIP · 일반 EPDM · KS)

  function N(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymAdd(ym, k) {
    var y = Number(String(ym).slice(0, 4)), m = Number(String(ym).slice(5, 7)) - 1 + k;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + pad2(m + 1);
  }
  function keysOf(g) { return g === 'nm' ? CHIP : [g]; }

  /* ── 실적 읽기 ── */
  /** 그 달 출고: [외부 판매 kg, 금액, 기준 단가로 추정한 kg, 자사 출고 kg] */
  function shipOf(live, ym, g) {
    var o = [0, 0, 0, 0], row = live && live.ship && live.ship[ym];
    if (!row) return o;
    keysOf(g).forEach(function (k) { var a = row[k]; if (a) for (var i = 0; i < 4; i++) o[i] += N(a[i]); });
    return o;
  }
  function prodOf(live, ym, g) {
    var s = 0, row = live && live.prod && live.prod[ym];
    if (row) keysOf(g).forEach(function (k) { s += N(row[k]); });
    return s;
  }
  function stockOf(live, g) {
    var s = 0, row = live && live.stock;
    if (row) keysOf(g).forEach(function (k) { s += N(row[k]); });
    return s;
  }
  /** 그 달 출고예정: [외부 kg, 자사 kg] */
  function dueOf(live, ym, g) {
    var o = [0, 0], row = live && live.due && live.due[ym];
    if (row) keysOf(g).forEach(function (k) { var a = row[k]; if (a) { o[0] += N(a[0]); o[1] += N(a[1]); } });
    return o;
  }
  function hasMonth(live, ym) { return !!(live && live.ship && own(live.ship, ym)); }
  /** 지난 n달(이번 달 제외)의 월평균 외부 판매 kg — 기록이 있는 달만 */
  function avgShip(live, g, n) {
    var s = 0, c = 0, ym = String((live && live.ym) || '');
    if (!ym) return 0;
    for (var i = 1; i <= n; i++) { var k = ymAdd(ym, -i); if (hasMonth(live, k)) { s += shipOf(live, k, g)[0]; c++; } }
    return c ? s / c : 0;
  }
  /** 최근 실판매 평균 단가 (지난달 + 이번 달, 금액이 있는 출고) */
  function avgPrice(live, g) {
    var ym = String((live && live.ym) || ''), kg = 0, amt = 0;
    if (!ym) return 0;
    [ymAdd(ym, -1), ym].forEach(function (k) { var a = shipOf(live, k, g); if (a[1] > 0) { kg += a[0]; amt += a[1]; } });
    return kg > 0 ? Math.round(amt / kg * 10) / 10 : 0;
  }

  /** 최근 끝난 달(이번 달 제외, 기록이 있는 달만) 최대 12개월의 달별 실적과 월평균.
      락칩처럼 중간에 나오기 시작한 제품은 처음 나온 달부터의 평균(lokSince)을 따로 냄 — 나오기 전 달을 0으로 넣지 않음 */
  function yearAvg(live) {
    var ym = String((live && live.ym) || ''), rows = [], ot = (live && live.labor && live.labor.ot) || {};
    if (ym) for (var i = 12; i >= 1; i--) {
      var k = ymAdd(ym, -i);
      if (!hasMonth(live, k) && !(live.prod && own(live.prod, k))) continue;
      var a = shipOf(live, k, 'nm'), l = shipOf(live, k, 'lok'), s = shipOf(live, k, 'sbr'), o = ot[k] || [0, 0];
      rows.push({ ym: k, nm: a[0], nmAmt: a[1], nmNoPrice: a[2], lok: l[0], lokAmt: l[1], own: a[3] + l[3], sbr: s[0], sbrAmt: s[1],
        pNm: prodOf(live, k, 'nm'), pLok: prodOf(live, k, 'lok'), otH: N(o[0]), ot: N(o[1]) });
    }
    var n = rows.length, keys = ['nm', 'nmAmt', 'nmNoPrice', 'lok', 'lokAmt', 'own', 'sbr', 'sbrAmt', 'pNm', 'pLok', 'otH', 'ot'], sum = {}, mean = {};
    keys.forEach(function (k) { sum[k] = 0; });
    rows.forEach(function (r) { keys.forEach(function (k) { sum[k] += r[k]; }); });
    keys.forEach(function (k) { mean[k] = n ? sum[k] / n : 0; });
    mean.chip = mean.nm + mean.lok; mean.prod = mean.pNm + mean.pLok;
    mean.nmPrice = sum.nm - sum.nmNoPrice > 0 ? sum.nmAmt / (sum.nm - sum.nmNoPrice) : 0;
    var f = -1, ls = { n: 0, from: '', kg: 0 };
    rows.forEach(function (r, i) { if (f < 0 && (r.lok > 0 || r.pLok > 0)) f = i; });
    if (f >= 0) { var s2 = 0; for (var j = f; j < n; j++) s2 += rows[j].lok; ls = { n: n - f, from: rows[f].ym, kg: s2 / (n - f) }; }
    return { n: n, from: n ? rows[0].ym : '', to: n ? rows[n - 1].ym : '', rows: rows, mean: mean, lokSince: ls };
  }

  /* ── 배합 ── */
  function matMap(mats) {
    var M = {};
    (Array.isArray(mats) ? mats : []).forEach(function (m) {
      if (!m || !m.k) return;
      var loss = Math.min(0.9, Math.max(0, N(m.loss))), price = N(m.price);
      M[m.k] = { k: m.k, n: String(m.n || m.k), price: price, loss: loss, eff: price / (1 - loss), rub: !!m.rub, kw: String(m.kw || '') };
    });
    return M;
  }
  /** 배합 한 배치 */
  function batch(rec, M) {
    var inKg = 0, cost = 0, lines = [], q = {};
    (Array.isArray(rec.items) ? rec.items : []).forEach(function (it) {
      var k = it[0], kg = N(it[1]), m = M[k], eff = m ? m.eff : 0;
      inKg += kg; cost += kg * eff; q[k] = (q[k] || 0) + kg;
      lines.push({ k: k, n: m ? m.n : k, kg: kg, price: m ? m.price : 0, eff: eff, amt: kg * eff, miss: !m });
    });
    var fines = N(rec.fines), kg = inKg + fines, y = N(rec.y) > 0 ? N(rec.y) : 1, sell = kg * y;
    return { k: rec.k, n: String(rec.n || rec.k), g: rec.g === 'lok' ? 'lok' : 'nm', inKg: inKg, fines: fines, kg: kg, y: y, sell: sell, cost: cost,
      per: sell > 0 ? cost / sell : 0, q: q, m2: N(rec.m2), binder: N(rec.binder), lines: lines };
  }
  /** 그 배합으로 kg을 만들 때 드는 원료 (rub 표시 원료만): { 원료: [건조 kg, 매입 kg] } · 배치 수 */
  function rubberFor(b, M, kg) {
    var out = { batches: b.sell > 0 ? kg / b.sell : 0, r: {} };
    Object.keys(b.q).forEach(function (k) {
      var m = M[k]; if (!m || !m.rub) return;
      var dry = out.batches * b.q[k];
      out.r[k] = [dry, dry / (1 - m.loss)];
    });
    return out;
  }

  /* ── 석 달 계획 ── */
  function cleanMonth(m) {
    if (!m || typeof m !== 'object' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m.ym || ''))) return null;
    var o = { ym: String(m.ym) };
    ['nm', 'lok', 'sbr', 'pNm', 'pLok', 'ot'].forEach(function (k) { if (m[k] != null && m[k] !== '' && isFinite(Number(m[k])) && Number(m[k]) >= 0) o[k] = Number(m[k]); });
    return o;
  }
  function planMonths(p) {
    var out = {};
    ((p && Array.isArray(p.m)) ? p.m : []).forEach(function (m) { var c = cleanMonth(m); if (c) out[c.ym] = c; });
    return out;
  }
  /** 실적으로 저절로 정하는 한 달 계획 (월간 분석 기록이 없을 때) */
  function autoMonth(ctx, ym) {
    var live = ctx.live, isNow = ym === live.ym, last = ymAdd(ym, -12), o = { ym: ym };
    var nmAvg = avgShip(live, 'nm', 3), season = hasMonth(live, last) && nmAvg > 0 ? Math.min(1.5, Math.max(0.2, shipOf(live, last, 'nm')[0] / nmAvg)) : 1;
    ['nm', 'lok', 'sbr'].forEach(function (g) {
      var v = hasMonth(live, last) ? shipOf(live, last, g)[0] : avgShip(live, g, 3);
      if (hasMonth(live, last) && !(v > 0)) v = avgShip(live, g, 3) * season;   // 지난해 그 달에는 아직 없던 제품
      if (isNow) v = Math.max(v, shipOf(live, ym, g)[0] + dueOf(live, ym, g)[0]);
      o[g] = Math.round(v);
    });
    o.pNm = Math.max(o.nm, isNow ? prodOf(live, ym, 'nm') : 0);
    o.pLok = stockOf(live, 'lok') >= o.lok * 3 ? (isNow ? prodOf(live, ym, 'lok') : 0) : o.lok;
    var ot = live.labor && live.labor.ot && live.labor.ot[last];
    o.ot = ot ? Math.round(N(ot[1])) : N(ctx.F.ot);
    return o;
  }
  /** 석 달 계획: 화면에서 고친 값 → 월간 분석 기록 → 실적 자동 */
  function plan(ctx) {
    var live = ctx.live, user = planMonths(ctx.set.plan), rep = {}, repAt = '', out = [];
    (Array.isArray(ctx.reports) ? ctx.reports : []).slice().sort(function (a, b) { var x = String((a && a.at) || ''), y = String((b && b.at) || ''); return x < y ? -1 : x > y ? 1 : 0; }).forEach(function (r) {   // 오래된 기록부터 — 새 기록이 덮어씀
      var pm = planMonths(r && r.data && r.data.plan);
      Object.keys(pm).forEach(function (k) { rep[k] = pm[k]; rep[k].at = String((r && r.at) || ''); });
    });
    for (var i = 0; i < 3; i++) {
      var ym = ymAdd(live.ym, i), a = autoMonth(ctx, ym), src = 'auto', b = a;
      if (rep[ym]) { b = rep[ym]; src = 'report'; repAt = repAt || rep[ym].at; }
      if (user[ym]) { b = user[ym]; src = 'user'; }
      var m = { ym: ym, src: src };
      ['nm', 'lok', 'sbr', 'pNm', 'pLok', 'ot'].forEach(function (k) { m[k] = b[k] != null ? N(b[k]) : N(a[k]); });
      out.push(m);
    }
    return { m: out, repAt: repAt };
  }

  /* ── 석 달 현금 ── */
  function simulate(ctx, pm) {
    var live = ctx.live, F = ctx.F, P = ctx.P, V = ctx.V, rNm = ctx.rNm, rLok = ctx.rLok, rNow = ctx.rNow, M = ctx.M;
    var nmStock = stockOf(live, 'nm'), lokStock = stockOf(live, 'lok'), rows = [];
    var tot = { nm: 0, nmRev: 0, lok: 0, lokRev: 0, sbrRev: 0, inflow: 0, mat: 0, out: 0, net: 0, principal: 0, netP: 0, pNm: 0, pLok: 0, rub: {} };
    pm.forEach(function (p) {
      var isNow = p.ym === live.ym;
      var dn = isNow ? shipOf(live, p.ym, 'nm') : [0, 0, 0, 0], dl = isNow ? shipOf(live, p.ym, 'lok') : [0, 0, 0, 0];
      var pdN = isNow ? prodOf(live, p.ym, 'nm') : 0, pdL = isNow ? prodOf(live, p.ym, 'lok') : 0;
      var dueN = dueOf(live, p.ym, 'nm'), dueL = dueOf(live, p.ym, 'lok'), firm = p.src === 'user' ? 0 : 1;   // 받아 둔 주문(출고예정)은 계획의 바닥 — 직접 고친 달은 실적까지만
      var nm = Math.max(N(p.nm), dn[0] + firm * dueN[0]), lok = Math.max(N(p.lok), dl[0] + firm * dueL[0]), sbr = N(p.sbr);
      var pNm = Math.max(N(p.pNm), pdN), pLok = Math.max(N(p.pLok), pdL);
      var nmRev = dn[1] + (nm - dn[0]) * ctx.realNm, lokRev = dl[1] + (lok - dl[0]) * N(P.lok), sbrRev = sbr * (N(P.sbr) + N(P.steel));
      var mat = pdN * (rNow ? rNow.per : 0) + (pNm - pdN) * (rNm ? rNm.per : 0) + pLok * (rLok ? rLok.per : 0);
      var wage = N(F.wage) + N(p.ot), burden = wage * N(F.burden), other = N(F.ops) + N(F.meal) + N(F.interest);
      var logi = N(V.logi) * (nm + lok), pack = N(V.pack) * (pNm + pLok);
      var inflow = nmRev + lokRev + sbrRev, out = mat + N(F.sbrRaw) + wage + burden + N(F.elec) + other + logi + pack;
      var own = dueN[1], ownL = dueL[1];   // 자사 출고예정 (판매는 아니지만 재고는 줄어듦)
      nmStock += (pNm - pdN) - (nm - dn[0]) - own; lokStock += (pLok - pdL) - (lok - dl[0]) - ownL;
      var rub = {};
      [[rNow, pdN], [rNm, pNm - pdN], [rLok, pLok]].forEach(function (x) {
        if (!x[0] || !(x[1] > 0)) return;
        var rf = rubberFor(x[0], M, x[1]);
        Object.keys(rf.r).forEach(function (k) { rub[k] = rub[k] || [0, 0]; rub[k][0] += rf.r[k][0]; rub[k][1] += rf.r[k][1]; });
      });
      var row = { ym: p.ym, src: p.src || '', now: isNow, nm: nm, lok: lok, sbr: sbr, pNm: pNm, pLok: pLok, ot: N(p.ot),
        nmDone: dn[0], nmDoneAmt: dn[1], lokDone: dl[0], lokDoneAmt: dl[1], pNmDone: pdN, pLokDone: pdL,
        nmDue: dueN[0], lokDue: dueL[0], planNm: N(p.nm), planLok: N(p.lok),
        nmRev: nmRev, lokRev: lokRev, sbrRev: sbrRev, inflow: inflow,
        mat: mat, sbrRaw: N(F.sbrRaw), wage: wage, burden: burden, elec: N(F.elec), other: other, logi: logi, pack: pack, out: out,
        net: inflow - out, principal: N(F.principal), netP: inflow - out - N(F.principal), nmStock: nmStock, lokStock: lokStock, rub: rub };
      rows.push(row);
      ['nm', 'nmRev', 'lok', 'lokRev', 'sbrRev', 'inflow', 'mat', 'out', 'net', 'principal', 'netP', 'pNm', 'pLok'].forEach(function (k) { tot[k] += row[k]; });
      Object.keys(rub).forEach(function (k) { tot.rub[k] = tot.rub[k] || [0, 0]; tot.rub[k][0] += rub[k][0]; tot.rub[k][1] += rub[k][1]; });
    });
    return { months: rows, tot: tot };
  }

  /* ── 전체 계산 ── */
  function context(set, live, reports) {
    set = set || {}; live = live || {};
    var M = matMap(set.mats), R = {}, order = [];
    (Array.isArray(set.recipes) ? set.recipes : []).forEach(function (r) { if (r && r.k) { R[r.k] = batch(r, M); order.push(r.k); } });
    var use = set.use || {};
    function first(g) { for (var i = 0; i < order.length; i++) if (R[order[i]].g === g) return R[order[i]]; return null; }
    var rNm = (R[use.nm] && R[use.nm].g === 'nm') ? R[use.nm] : first('nm');
    var rLok = (R[use.lok] && R[use.lok].g === 'lok') ? R[use.lok] : first('lok');
    var rNow = (R[use.nmNow] && R[use.nmNow].g === 'nm') ? R[use.nmNow] : rNm;
    var P = set.price || {}, F = clone(set.fixed || {}) || {}, V = set.vari || {}, ref = set.ref || {};
    if (F.principal == null || F.principal === '') F.principal = live.pnl && live.pnl.principal != null ? N(live.pnl.principal) : 0;
    var A = yearAvg(live), otAuto = F.ot == null || F.ot === '';
    if (otAuto) F.ot = Math.round(A.mean.ot);                                   // 잔업 수당: 비워 두면 실적 평균
    var wageAuto = F.wage == null || F.wage === '';
    if (wageAuto) F.wage = live.labor ? Math.round(N(live.labor.base) + N(live.labor.bonus)) : 0;   // 급여: 비워 두면 급여 설정 재직자 기본급 + 성과급 (실측)
    /* NM칩 실판매 단가: 최근에 가장 많이 받은 단가(대표 단가)보다 실판매 평균이 낮은 폭(낮은 단가 거래분)만큼 판매가에서 뺌 —
       판매가를 바꾸면 실판매도 같이 움직임. 대표 단가는 서버가 출고 기록에서 구해 줌(없으면 평균 단가를 10원 단위로 본 값) */
    var liveAvg = avgPrice(live, 'nm');
    var lref = N(live.nmList) > 0 ? N(live.nmList) : Math.round(Math.max(liveAvg, A.mean.nmPrice) / 10) * 10;
    var gap = liveAvg > 0 && lref > 0 ? Math.max(-0.1 * lref, Math.min(0.1 * lref, lref - liveAvg)) : 0;
    var realNm = N(P.nmReal) > 0 ? N(P.nmReal) : Math.max(0, N(P.nm) - gap);
    return { set: set, live: live, reports: reports || [], M: M, R: R, order: order, rNm: rNm, rLok: rLok, rNow: rNow, P: P, F: F, V: V, ref: ref,
      realNm: realNm, liveAvg: liveAvg, gap: gap, lref: lref, avg: A, otAuto: otAuto, wageAuto: wageAuto, scarce: String(use.scarce || '') };
  }

  /** lite = 평균 한 달까지만 (석 달 전망 · 가정 변화 · 원료 표는 건너뜀 — 여러 안을 견줄 때) */
  function compute(set, live, reports, lite) {
    var ctx = context(set, live, reports), M = ctx.M, P = ctx.P, F = ctx.F, V = ctx.V, ref = ctx.ref, B = N(P.binder);
    var out = { ver: VERSION, mats: M, rec: {}, order: ctx.order, use: { nm: ctx.rNm ? ctx.rNm.k : '', lok: ctx.rLok ? ctx.rLok.k : '', nmNow: ctx.rNow ? ctx.rNow.k : '' } };

    /* 배합별 */
    ctx.order.forEach(function (k) {
      var b = ctx.R[k], list = b.g === 'lok' ? N(P.lok) : N(P.nm), real = b.g === 'lok' ? N(P.lok) : ctx.realNm;
      var cm = real - b.per, sc = ctx.scarce && b.q[ctx.scarce] ? b.q[ctx.scarce] : 0, rubDry = 0;
      Object.keys(b.q).forEach(function (m) { if (M[m] && M[m].rub) rubDry += b.q[m]; });
      out.rec[k] = { k: k, n: b.n, g: b.g, inKg: b.inKg, fines: b.fines, kg: b.kg, y: b.y, sell: b.sell, cost: b.cost, per: b.per, list: list, real: real,
        cm: cm, cmPct: real > 0 ? cm / real : 0, cmBatch: cm * b.sell, rubDry: rubDry, scarceKg: sc, cmScarce: sc > 0 ? cm * b.sell / sc : 0,
        m2: { kg: b.m2, binder: b.binder, cust: b.m2 * list + b.m2 * b.binder * B, cm: b.m2 * cm, scarce: b.sell > 0 ? b.m2 * sc / b.sell : 0 }, lines: b.lines };
    });

    /* 타사 · 기준선 */
    out.comp = (Array.isArray(ctx.set.comp) ? ctx.set.comp : []).map(function (c) {
      return { n: String(c.n || ''), price: N(c.price), m2: N(c.m2), binder: N(c.binder), cust: N(c.m2) * N(c.price) + N(c.m2) * N(c.binder) * B };
    });
    var oNm = ctx.rNm ? out.rec[ctx.rNm.k] : null, oLok = ctx.rLok ? out.rec[ctx.rLok.k] : null;
    out.price = { nm: N(P.nm), lok: N(P.lok), nmReal: ctx.realNm, liveAvg: ctx.liveAvg, gap: ctx.gap, listNow: ctx.lref, realSet: N(P.nmReal) > 0, binder: B, sbr: N(P.sbr), steel: N(P.steel) };
    if (oLok && oLok.m2.kg > 0) {
      var lb = oLok.m2.kg * oLok.m2.binder * B;
      out.price.lokEqComp = out.comp.length ? (out.comp[0].cust - lb) / oLok.m2.kg : 0;   // 락칩 ㎡당 = 타사(첫 줄)
      out.price.lokEqNm = oNm ? (oNm.m2.cust - lb) / oLok.m2.kg : 0;                      // 락칩 ㎡당 = 자사 NM칩
    }

    /* 평균 한 달: 최근 끝난 달(최대 12개월) 실적 평균이 기준 — 판매량 · 생산량은 설정에 숫자를 넣으면 그 값 */
    var A = ctx.avg, am = A.mean;
    var vAuto = !(N(ref.vol) > 0), vol = vAuto ? am.chip : N(ref.vol);
    var lAuto = ref.lok == null || ref.lok === '', lokVol = Math.min(vol, lAuto ? A.lokSince.kg : N(ref.lok)), nmVol = vol - lokVol;
    var sAuto = !(N(ref.sbr) > 0), sbrVol = sAuto ? am.sbr : N(ref.sbr);
    var pAuto = !(N(ref.prod) > 0), prodVol = pAuto ? Math.max(0, am.prod + (vol - am.chip)) : N(ref.prod);   // 판매량을 바꾸면 생산량도 그만큼 따라감
    var pLokM = Math.min(prodVol, lokVol), pNmM = prodVol - pLokM;
    var wage = N(F.wage) + N(F.ot), sp = { vol: vol, lokVol: lokVol, nmVol: nmVol, prodVol: prodVol, wage: N(F.wage), ot: N(F.ot), burden: wage * N(F.burden), elec: N(F.elec), ops: N(F.ops), meal: N(F.meal),
      interest: N(F.interest), pack: N(V.pack) * prodVol, logi: N(V.logi) * vol, principal: N(F.principal) };
    sp.total = sp.wage + sp.ot + sp.burden + sp.elec + sp.ops + sp.meal + sp.interest + sp.pack + sp.logi;
    out.spend = sp;
    var perNm = oNm ? oNm.per : 0, perLok = oLok ? oLok.per : 0;
    var mo = { n: A.n, from: A.from, to: A.to, auto: { vol: vAuto, lok: lAuto, sbr: sAuto, prod: pAuto, ot: ctx.otAuto, wage: ctx.wageAuto },
      vol: vol, nmVol: nmVol, lokVol: lokVol, sbrVol: sbrVol, prodVol: prodVol, pNm: pNmM, pLok: pLokM,
      nmRev: nmVol * ctx.realNm, lokRev: lokVol * N(P.lok), sbrRev: sbrVol * (N(P.sbr) + N(P.steel)),
      matNm: pNmM * perNm, matLok: pLokM * perLok, sbrRaw: N(F.sbrRaw), spend: sp.total, principal: sp.principal, rub: {} };
    mo.inflow = mo.nmRev + mo.lokRev + mo.sbrRev; mo.mat = mo.matNm + mo.matLok;
    mo.out = mo.mat + mo.sbrRaw + sp.total; mo.left = mo.inflow - mo.out; mo.leftP = mo.left - sp.principal; mo.year = mo.left * 12; mo.yearP = mo.leftP * 12;
    [[ctx.rNm, pNmM], [ctx.rLok, pLokM]].forEach(function (x) {      // 평균 한 달 생산에 드는 고무 [건조 kg, 매입 kg]
      if (!x[0] || !(x[1] > 0)) return;
      var rf = rubberFor(x[0], M, x[1]);
      Object.keys(rf.r).forEach(function (k) { mo.rub[k] = mo.rub[k] || [0, 0]; mo.rub[k][0] += rf.r[k][0]; mo.rub[k][1] += rf.r[k][1]; });
    });
    out.month = mo; out.avg = A;

    /* 손익분기 · 영업이익률 */
    var cmNm = oNm ? oNm.cm : 0, cmLok = oLok ? oLok.cm : 0, cmTot = nmVol * cmNm + lokVol * cmLok, cmAvg = vol > 0 ? cmTot / vol : 0;
    var sbrNet = mo.sbrRev - mo.sbrRaw, share = N(ref.chipShare), target = N(ref.target);
    var f = vol > 0 ? share * (sp.total - sp.interest) / vol : 0;
    var pAvg = vol > 0 ? (nmVol * ctx.realNm + lokVol * N(P.lok)) / vol : 0, matAvg = vol > 0 ? (nmVol * perNm + lokVol * perLok) / vol : 0;
    var den = pAvg * (1 - target) - matAvg;
    out.be = { cmNm: cmNm, cmLok: cmLok, cmTot: cmTot, cmAvg: cmAvg, sbrNet: sbrNet, left: mo.left, leftP: mo.leftP,
      be: cmAvg > 0 ? sp.total / cmAvg : 0, beSbr: cmAvg > 0 ? Math.max(0, sp.total - sbrNet) / cmAvg : 0, beP: cmAvg > 0 ? Math.max(0, sp.total + sp.principal - sbrNet) / cmAvg : 0,
      share: share, target: target, f: f,
      opNm: ctx.realNm > 0 && oNm ? (ctx.realNm - oNm.per - f) / ctx.realNm : 0, opLok: N(P.lok) > 0 && oLok ? (N(P.lok) - oLok.per - f) / N(P.lok) : 0,
      needNm: oNm && target < 1 ? (oNm.per + f) / (1 - target) : 0, needLok: oLok && target < 1 ? (oLok.per + f) / (1 - target) : 0,
      volTarget: den > 0 ? share * (sp.total - sp.interest) / den : 0 };

    if (lite) return out;
    out.inv = invPrices(set, live);   // 계산서 품목 줄에서 본 원재료 단가 (설정 단가 대조용)

    /* 석 달 */
    var pl = plan(ctx), base = simulate(ctx, pl.m);
    out.sim = { months: base.months, tot: base.tot, repAt: pl.repAt, plan: pl.m };
    out.sens = sensitivity(ctx, pl.m, base.tot);

    /* 고무 수급: 생산량별 · 석 달 계획 */
    out.rubber = { tons: [], plan: base.tot.rub };
    [60, 100, 150, 200, 250].forEach(function (t) {
      var row = { t: t, rec: {} };
      ctx.order.forEach(function (k) { var b = ctx.R[k]; if (b.g === 'nm') row.rec[k] = rubberFor(b, M, t * 1000); });
      out.rubber.tons.push(row);
    });

    /* 실적 요약 */
    var live = ctx.live;
    out.now = { ym: live.ym || '', today: live.today || '', nm: shipOf(live, live.ym, 'nm'), lok: shipOf(live, live.ym, 'lok'), sbr: shipOf(live, live.ym, 'sbr'),
      nmDue: dueOf(live, live.ym, 'nm'), lokDue: dueOf(live, live.ym, 'lok'), nmAvg3: avgShip(live, 'nm', 3), lokAvg3: avgShip(live, 'lok', 3), sbrAvg3: avgShip(live, 'sbr', 3),
      nmStock: stockOf(live, 'nm'), lokStock: stockOf(live, 'lok'), pNm: prodOf(live, live.ym, 'nm'), pLok: prodOf(live, live.ym, 'lok') };
    return out;
  }

  /** 찾는 말('|'로 여러 말) → 정규식. 없거나 틀리면 null */
  function kwRe(kw) {
    var k = String(kw == null ? '' : kw).trim();
    if (!k) return null;
    try { return new RegExp(k.replace(/[.*+?^${}()[\]\\]/g, '\\$&'), 'i'); } catch (e) { return null; }
  }
  /** 계산서 품목 줄(live.lines = [[날짜, 거래처, 품목, 단위, 수량, 단가, 공급가액, 번호]] · 최근 것부터)을 원재료의 찾는 말로 묶어
      계산서에 적힌 품목 이름마다 단가를 정리 (장부는 계산서 한 장이 한 줄이라 여러 품목이 섞인 계산서의 단가를 알 수 없음).
      → { 원재료 키: { n, kg, amt, avg, last, items: [{ name, unit, n, kg, amt, avg, min, max, last: [날짜, 거래처, 수량, 단가], from, to }] } }
      평균 = 단가가 적힌 줄의 공급가액 합 ÷ 수량 합 (반품 · 취소 줄은 빼는 쪽으로 함께). last = 수량 · 단가가 모두 0보다 큰 가장 최근 줄(같은 날이면 수량이 많은 줄) */
  function invPrices(set, live) {
    var out = {}, lines = (live && Array.isArray(live.lines)) ? live.lines : [];
    ((set && set.mats) || []).forEach(function (m) {
      var re = kwRe(m.kw);
      if (!re) return;
      var by = {}, order = [], tot = { n: 0, kg: 0, amt: 0, last: null };
      lines.forEach(function (l) {
        if (!Array.isArray(l)) return;
        var name = String(l[2] == null ? '' : l[2]);
        if (!re.test(name)) return;
        var g = by['$' + name];
        if (!g) { g = by['$' + name] = { name: name, unit: String(l[3] == null ? '' : l[3]), n: 0, kg: 0, amt: 0, avg: null, min: null, max: null, last: null, from: String(l[0]), to: String(l[0]) }; order.push(g); }
        var d = String(l[0]), q = l[4], p = l[5];
        g.n++; tot.n++;
        if (d < g.from) g.from = d;
        if (d > g.to) g.to = d;
        if (q == null || p == null || !(N(p) > 0) || N(q) === 0) return;
        var a = l[6] != null ? N(l[6]) : N(q) * N(p);
        g.kg += N(q); g.amt += a; tot.kg += N(q); tot.amt += a;
        if (N(q) > 0) {
          if (g.min == null || N(p) < g.min) g.min = N(p);
          if (g.max == null || N(p) > g.max) g.max = N(p);
          if (!g.last || d > g.last[0] || (d === g.last[0] && N(q) > g.last[2])) g.last = [d, String(l[1] == null ? '' : l[1]), N(q), N(p)];   // 같은 날이면 수량이 많은 줄
          if (!tot.last || d > tot.last[0] || (d === tot.last[0] && N(q) > tot.last[2])) tot.last = [d, String(l[1] == null ? '' : l[1]), N(q), N(p), name, g.unit];
        }
      });
      if (!order.length) return;
      order.forEach(function (g) { g.avg = g.kg > 0 ? g.amt / g.kg : null; });
      order.sort(function (a, b) { return a.to < b.to ? 1 : a.to > b.to ? -1 : b.kg - a.kg; });   // 최근 품목이 앞, 같은 날이면 수량이 많은 품목
      out[m.k] = { n: tot.n, kg: tot.kg, amt: tot.amt, avg: tot.kg > 0 ? tot.amt / tot.kg : null, last: tot.last, items: order };
    });
    return out;
  }

  /** 보고용 비교 (2026-12-11 지시: 보고받는 사람도 판매가 · 배합 안마다의 결과를 바로 견줄 수 있게):
      락칩 판매가를 바꿨을 때와 NM칩 배합 안마다의 평균 한 달 결과를 나란히. 판매량은 지금 평균과 같다고 보고,
      그 대신 '본전'(지금과 같은 금액이 남는 판매량 변화)을 함께 냄.
      opt.lokPrices = 견줄 락칩 판매가 (없으면 지금 값 −100 · −50 · 지금 · +50) */
  function compare(set, live, reports, opt) {
    var base = compute(set, live, reports, true), mo = base.month, P = base.price, V = (set && set.vari) || {}, vc = N(V.pack) + N(V.logi);
    var oNm = base.rec[base.use.nm] || null, c0 = base.comp.length ? base.comp[0] : null;
    var out = { lok: [], nm: [], left: mo.left, lokNow: P.lok, lokVol: mo.lokVol, nmVol: mo.nmVol, pNm: mo.pNm, comp: c0 ? c0.n : '', nmM2: oNm ? oNm.m2.cust : 0, compM2: c0 ? c0.cust : 0 };
    var prices = (opt && Array.isArray(opt.lokPrices) && opt.lokPrices.length ? opt.lokPrices : [P.lok - 100, P.lok - 50, P.lok, P.lok + 50]).map(N);
    prices.push(P.lok);
    prices = prices.filter(function (p, i) { return p > 0 && prices.indexOf(p) === i; }).sort(function (a, b) { return a - b; }).slice(0, 6);
    if (base.use.lok) prices.forEach(function (p) {
      var s2 = clone(set); s2.price = s2.price || {}; s2.price.lok = p;
      var o = compute(s2, live, reports, true), r = o.rec[o.use.lok], d = o.month.left - mo.left, unit = r ? p - r.per - vc : 0;   // unit = 락칩 1kg을 더 팔 때 남는 금액 (재료비 · 포장 · 물류를 뺀 것)
      out.lok.push({ price: p, now: p === P.lok, rev: o.month.lokRev, cm: r ? r.cm : 0, left: o.month.left, d: d, m2: r ? r.m2.cust : 0,
        dNm: r && oNm ? r.m2.cust - oNm.m2.cust : null, dComp: r && c0 ? r.m2.cust - c0.cust : null, evenKg: unit > 0 ? Math.abs(d) / unit : 0 });
    });
    base.order.forEach(function (k) {
      if (base.rec[k].g !== 'nm') return;
      var s2 = clone(set); s2.use = s2.use || {}; s2.use.nm = k;
      var o = compute(s2, live, reports, true), r = o.rec[k], d = o.month.left - mo.left, unit = r.real - r.per - vc;
      out.nm.push({ k: k, n: r.n, now: k === base.use.nm, rubDry: r.rubDry, per: r.per, cm: r.cm, left: o.month.left, d: d, rub: o.month.rub, m2kg: r.m2.kg, m2: r.m2.cust,
        dM2: oNm ? r.m2.cust - oNm.m2.cust : 0, evenKg: unit > 0 ? Math.abs(d) / unit : 0 });   // evenKg = 이 안의 이득(손해)이 사라지는 NM칩 판매량 변화
    });
    return out;
  }

  /** 석 달 합계(원금 상환 전)가 가정 하나를 바꿀 때 얼마나 달라지나 */
  function sensitivity(ctx, pm, tot) {
    var out = [];
    function run(label, key, mod) {
      var c = {}; Object.keys(ctx).forEach(function (k) { c[k] = ctx[k]; });
      c.P = clone(ctx.P); var p2 = clone(pm);
      if (mod(c, p2) === false) return;
      var t = simulate(c, p2).tot;
      out.push({ k: key, n: label, d: t.net - tot.net, net: t.net });
    }
    ctx.order.forEach(function (k) {
      var b = ctx.R[k];
      if (b.g !== 'nm' || !ctx.rNm || k === ctx.rNm.k) return;
      run('NM칩 배합: ' + b.n, 'rec:' + k, function (c) { c.rNm = b; });
    });
    run('락칩 단가 100원 인하', 'lok-100', function (c) { c.P.lok = N(c.P.lok) - 100; });
    run('이번 달 판매 20톤 증가', 'm0+20', function (c, p) { if (!p[0]) return false; p[0].nm = N(p[0].nm) + 20000; });
    run('이번 달 판매 20톤 감소', 'm0-20', function (c, p) { if (!p[0]) return false; p[0].nm = Math.max(0, N(p[0].nm) - 20000); });
    run('다음 두 달 판매 20% 증가', 'later+20', function (c, p) { for (var i = 1; i < p.length; i++) { p[i].nm = N(p[i].nm) * 1.2; p[i].lok = N(p[i].lok) * 1.2; } });
    run('다음 두 달 판매 20% 감소', 'later-20', function (c, p) { for (var i = 1; i < p.length; i++) { p[i].nm = N(p[i].nm) * 0.8; p[i].lok = N(p[i].lok) * 0.8; } });
    run('다음 두 달 생산 절반', 'prod-half', function (c, p) { for (var i = 1; i < p.length; i++) { p[i].pNm = N(p[i].pNm) * 0.5; p[i].pLok = N(p[i].pLok) * 0.5; } });
    return out;
  }

  return { VERSION: VERSION, compute: compute, batch: batch, matMap: matMap, rubberFor: rubberFor, ymAdd: ymAdd, shipOf: shipOf, prodOf: prodOf, stockOf: stockOf, dueOf: dueOf, avgShip: avgShip, avgPrice: avgPrice, yearAvg: yearAvg, compare: compare, kwRe: kwRe, invPrices: invPrices };
})();
