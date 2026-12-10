/* NMC 원가 · 가격 시뮬레이션 — 계산식 (v123, 2026-12-11 지시 "관리프로그램에 나만 쓸 수 있게 … 실시간으로 … 한 달에 한 번씩 예약 … 예상 시뮬레이션")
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
   · 월 지출(원재료 제외) = 급여 + 잔업 + 회사 부담 + 전기 + 운영비 + 식당 + 이자 + 포장재(생산 kg) + 납품 물류(판매 kg)
   · 손익분기 판매량 = 기준 판매량의 월 지출 ÷ kg당 평균 공헌이익
   · 석 달 현금 = 판매 대금(이미 나간 실적 + 남은 계획 × 단가) − 원재료(생산 kg × kg당 재료비) − 월 지출 (− 대출 원금) */
var NMCCost = (function () {
  'use strict';
  var VERSION = 'model-1';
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
    var liveAvg = avgPrice(live, 'nm');
    var realNm = N(P.nmReal) > 0 ? N(P.nmReal) : (liveAvg > 0 ? liveAvg : N(P.nm));
    return { set: set, live: live, reports: reports || [], M: M, R: R, order: order, rNm: rNm, rLok: rLok, rNow: rNow, P: P, F: F, V: V, ref: ref,
      realNm: realNm, liveAvg: liveAvg, scarce: String(use.scarce || '') };
  }

  function compute(set, live, reports) {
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
    out.price = { nm: N(P.nm), lok: N(P.lok), nmReal: ctx.realNm, liveAvg: ctx.liveAvg, binder: B, sbr: N(P.sbr), steel: N(P.steel) };
    if (oLok && oLok.m2.kg > 0) {
      var lb = oLok.m2.kg * oLok.m2.binder * B;
      out.price.lokEqComp = out.comp.length ? (out.comp[0].cust - lb) / oLok.m2.kg : 0;   // 락칩 ㎡당 = 타사(첫 줄)
      out.price.lokEqNm = oNm ? (oNm.m2.cust - lb) / oLok.m2.kg : 0;                      // 락칩 ㎡당 = 자사 NM칩
    }

    /* 월 지출 (기준 판매량) · 손익분기 */
    var vol = N(ref.vol), lokVol = Math.min(vol, N(ref.lok)), nmVol = vol - lokVol;
    var wage = N(F.wage) + N(F.ot), sp = { vol: vol, lokVol: lokVol, nmVol: nmVol, wage: N(F.wage), ot: N(F.ot), burden: wage * N(F.burden), elec: N(F.elec), ops: N(F.ops), meal: N(F.meal),
      interest: N(F.interest), pack: N(V.pack) * vol, logi: N(V.logi) * vol, principal: N(F.principal) };
    sp.total = sp.wage + sp.ot + sp.burden + sp.elec + sp.ops + sp.meal + sp.interest + sp.pack + sp.logi;
    out.spend = sp;
    var cmNm = oNm ? oNm.cm : 0, cmLok = oLok ? oLok.cm : 0, cmTot = nmVol * cmNm + lokVol * cmLok, cmAvg = vol > 0 ? cmTot / vol : 0;
    var sbrNet = N(F.sbrNet), share = N(ref.chipShare), target = N(ref.target);
    var f = vol > 0 ? share * (sp.total - sp.interest) / vol : 0;
    var pAvg = vol > 0 ? (nmVol * ctx.realNm + lokVol * N(P.lok)) / vol : 0, matAvg = vol > 0 ? (nmVol * (oNm ? oNm.per : 0) + lokVol * (oLok ? oLok.per : 0)) / vol : 0;
    var den = pAvg * (1 - target) - matAvg;
    out.be = { cmNm: cmNm, cmLok: cmLok, cmTot: cmTot, cmAvg: cmAvg, sbrNet: sbrNet, left: cmTot + sbrNet - sp.total, leftP: cmTot + sbrNet - sp.total - sp.principal,
      be: cmAvg > 0 ? sp.total / cmAvg : 0, beSbr: cmAvg > 0 ? Math.max(0, sp.total - sbrNet) / cmAvg : 0, beP: cmAvg > 0 ? Math.max(0, sp.total + sp.principal - sbrNet) / cmAvg : 0,
      share: share, target: target, f: f,
      opNm: ctx.realNm > 0 && oNm ? (ctx.realNm - oNm.per - f) / ctx.realNm : 0, opLok: N(P.lok) > 0 && oLok ? (N(P.lok) - oLok.per - f) / N(P.lok) : 0,
      needNm: oNm && target < 1 ? (oNm.per + f) / (1 - target) : 0, needLok: oLok && target < 1 ? (oLok.per + f) / (1 - target) : 0,
      volTarget: den > 0 ? share * (sp.total - sp.interest) / den : 0 };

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

  return { VERSION: VERSION, compute: compute, batch: batch, matMap: matMap, rubberFor: rubberFor, ymAdd: ymAdd, shipOf: shipOf, prodOf: prodOf, stockOf: stockOf, dueOf: dueOf, avgShip: avgShip, avgPrice: avgPrice };
})();
