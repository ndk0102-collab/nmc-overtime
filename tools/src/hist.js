var NMCH = (() => {
  const DB = 'nmc-sketchbook-history', W = 'works', S = 'snaps', D = 'sdata', H = 'heavy';
  const CFG = { debounce: 900, maxWait: 12e3, stageMs: 12e4, keepAllMs: 3 * 36e5, midMs: 7 * 864e5, midBucket: 18e5, oldBucket: 216e5, maxStages: 400, big: 5, poll: 700 };
  const TAG = { start: '시작', auto: '자동', leave: '자동', resume: '이어서 열기', before: '불러오기 전', big: '큰 변경 전', restore: '불러옴', file: '파일 저장', mark: '이름' };
  const LIGHT = new Set(['auto', 'leave', 'resume', 'before', 'big', 'restore']);
  let db = null, ok = false, err = '', wid = null, wm = null, known = new Set(), last = null, lastSt = null;
  let seen = { tn: undefined, ls: '', d: undefined }, timer = 0, pendSince = 0, restoring = false, q = Promise.resolve();
  let busy = 0, savedAt = 0, imgC = { s: null, h: '' }, adds = 0, base, asked = false, failAt = 0, thAt = 0, thLast = '';
  const pend = new Map();   // 아직 쓰는 중인 기록이 가리키는 도면 선 열쇠 (지우지 않게)
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ── 지문(같은 내용인지 가리기) ──
  function hs(s) {
    let a = 0x811c9dc5, b = 5381;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36);
  }
  const stripU = e => { const o = {}; for (const k in e) if (k.charCodeAt(0) !== 95) o[k] = e[k]; return o; };
  // 도면 선 지문 = 저장할 JSON 글의 지문. 싼 표시(lsig)가 그대로면 앞서 잰 것을 씀 — 단계로 남길 때는 늘 새로 잼
  let fpc = { d: null, ls: '', fp: '', json: '' };
  function fpOf(d, full) {
    const ls = lsig();
    if (!full && fpc.d === d && fpc.ls === ls && fpc.fp) return fpc.fp;
    const rk = d.ras ? d._k || 1 : 0, json = JSON.stringify(rk ? d.entities.map(e => e.pts ? { ...stripU(e), pts: e.pts.map(q => q.map(v => Math.round(v / rk * 1e4) / 1e4)) } : stripU(e)) : d.entities.map(stripU));
    let ih = '';
    const im = d.image && d.image.src;
    if (im) { if (im !== imgC.s) imgC = { s: im, h: hs(im) }; ih = imgC.h; }
    fpc = { d, ls, fp: hs(json) + '.' + d.entities.length.toString(36) + '.' + ih, json };
    return fpc.fp;
  }
  // 도면이 바뀌었는지 싸게 보기(0.7초마다)
  function lsig() {
    const d = p.drawing;
    if (!d) return '-';
    let s = d.entities.length + '|' + (d._v || 0) + '|' + d.scale + '|' + JSON.stringify(d.origin || 0) + '|' + (d.image ? d.image.x0 + ',' + d.image.y0 + ',' + d.image.x1 + ',' + d.image.y1 : '') + '|' + d.name + '|';
    for (const l of d.layers) s += (l.visible === false ? '0' : '1') + (l.face === false ? '0' : '1');
    return s;
  }
  function dlj() {
    const d = p.drawing;
    const rk = d && d.ras ? d._k || 1 : 1, bx = v => rk === 1 ? v : Math.round(v / rk * 1e6) / 1e6;
    return d ? JSON.stringify({ name: d.name, ras: d.ras || undefined, source: d.source, sampleId: d.sampleId, scale: d.scale, origin: d.origin,
      layers: d.layers.map(l => ({ name: l.name, color: l.color, visible: l.visible, suggested: l.suggested, ko: l.ko, face: l.face })),
      img: d.image ? { x0: bx(d.image.x0), y0: bx(d.image.y0), x1: bx(d.image.x1), y1: bx(d.image.y1) } : null }) : 'null';
  }
  function cap(full) {
    const tn = typeof Tn === 'string' ? Tn : fl(), dl = dlj(), fp = p.drawing ? fpOf(p.drawing, full) : '';
    const a = p.areas && Number.isFinite(p.areas.total) ? Math.round(p.areas.total * 10) / 10 : null;
    return { tn, dl, fp, sig: hs(tn) + '~' + hs(dl) + '~' + fp, at: Date.now(), name: String(p.name || '스케치'),
      cnt: { z: p.zones.length, i: p.items.length, m: p.motifs.length, l: p.lines.length || undefined, a } };
  }
  const mean = () => { const d = p.drawing; return !!(p.zones.length || p.items.length || p.motifs.length || p.lines.length || d && (d.entities.length || d.image)); };
  // 새 작업을 만들 만한가: 고친 것이 있거나, 받은 도면(DWG·DXF·PDF·그림·파일)을 연 경우. 예시 도면·빈 종이는 고쳐야 시작
  function want() {
    if (!mean()) return false;
    if (Tn !== base) return true;
    const d = p.drawing;
    return !!(d && d.source !== 'sample' && d.source !== 'blank');
  }
  // 단계 그림(작게) — 인쇄용 그림을 그리는 함수(nh)로 전체 설계를 그려 줄임
  function thumb(c) {
    try {
      const e = mo();
      if (!e || !(e.w > 0) || !(e.h > 0)) return '';
      const t = 420, n = Math.max(1, Math.max(e.w, e.h) * 0.04), o = e.w + n * 2, s = e.h + n * 2, i = Math.min(t / o, t / s, 160);
      const r = Math.round(o * i), a = Math.round(s * i);
      nmcThLn = !p.zones.length;
      let cv = null;
      try { cv = nh(t); } finally { nmcThLn = false; }
      if (!cv) return '';
      if (p.areas && Number.isFinite(p.areas.total)) c.a = Math.round(p.areas.total * 10) / 10;
      const Wd = 240, Hd = 150, k = Math.min(Wd / r, Hd / a), w = Math.max(1, Math.round(r * k)), h = Math.max(1, Math.round(a * k));
      const x = document.createElement('canvas');
      x.width = w; x.height = h;
      const g = x.getContext('2d');
      g.fillStyle = '#f3eee4'; g.fillRect(0, 0, w, h);
      g.drawImage(cv, 0, 0, r, Math.min(a, cv.height), 0, 0, w, h);
      return x.toDataURL('image/jpeg', 0.72);
    } catch (e) { return ''; }
  }
  const pad2 = n => String(n).padStart(2, '0');
  function fmt(ts) {
    const d = new Date(ts), now = new Date(), hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const dd = Math.round((day(now) - day(d)) / 864e5);
    if (dd === 0) return '오늘 ' + hm;
    if (dd === 1) return '어제 ' + hm;
    return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
  }
  const cntTxt = c => c ? `구역 ${c.z} · 시설물 ${c.i} · 문양 ${c.m}${c.l ? ` · 선 ${c.l}` : ''}${c.a != null ? ` · 포장 ${Wt(c.a)} ㎡` : ''}` : '';
  const img = (th, cls) => th ? `<img alt="" src="${th}"${cls ? ` class="${cls}"` : ''}>` : '<span class="noimg"></span>';

  // ── 저장소(IndexedDB) ──
  function tx(stores, fn) {
    return new Promise((res, rej) => {
      let t;
      try { t = db.transaction(stores, 'readwrite'); } catch (e) { rej(e); return; }
      t.oncomplete = () => res();
      t.onabort = t.onerror = () => rej(t.error || new Error('abort'));
      fn(t);
    });
  }
  function rd(store, how, arg) {
    return new Promise((res, rej) => {
      let r;
      try { r = db.transaction(store, 'readonly').objectStore(store)[how](arg); } catch (e) { rej(e); return; }
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  const range = w => IDBKeyRange.bound(w + ':', w + ':￿');
  const get = (store, k) => rd(store, 'get', k);
  const smetas = w => rd(S, 'getAll', range(w));                 // 열쇠 = 작업:시각(36진 9자리):난수 → 시각 순서
  const hkeys = w => rd(H, 'getAllKeys', range(w));
  async function works() { const a = await rd(W, 'getAll'); return (a || []).sort((x, y) => (y.updated || 0) - (x.updated || 0)); }
  function put(r) {
    return tx([W, S, D, H], t => {
      t.objectStore(W).put(r.w);
      t.objectStore(D).put(r.cur);
      for (const x of r.stages) { t.objectStore(S).put(x.m); t.objectStore(D).put(x.d); }
      if (r.hv) t.objectStore(H).put(r.hv);
    });
  }
  const chain = f => (q = q.then(f, f));
  function hold(keys, d) { for (const k of keys) if (k) { const n = (pend.get(k) || 0) + d; n > 0 ? pend.set(k, n) : pend.delete(k); } }

  // ── 상태 표시(왼쪽 아래) ──
  function paint() {
    const e = $('stSave');
    if (!e) return;
    let t = '';
    if (db === false) t = '자동 저장 꺼짐(이 브라우저는 저장소를 막음)';
    else if (!ok) t = '';
    else if (err) t = '자동 저장 안 됨 · ' + err;
    else if (busy || timer) t = wid || want() ? '자동 저장 중…' : '';
    else if (savedAt && wid) t = '자동 저장 ' + fmt(savedAt).replace('오늘 ', '');
    e.textContent = t;
    e.classList.toggle('err', !!err || db === false);
  }
  function fail(e) {
    const n = String(e && (e.name || e.message) || e);
    err = /quota/i.test(n) ? '저장 공간 모자람' : '저장 실패';
    paint();
    if (Date.now() - failAt > 6e4) {
      failAt = Date.now();
      ft(`작업 기록에 자동 저장하지 못했습니다(${err}). 「작업 기록 → 모든 작업」에서 사용하지 않는 작업을 삭제하거나, 「저장」으로 파일을 받아 두십시오.`, true);
    }
  }

  // ── 저장 ──
  function newWork() {
    const now = Date.now();
    wid = 'w' + now.toString(36) + Math.random().toString(36).slice(2, 6);
    wm = { id: wid, name: String(p.name || '스케치'), created: now, updated: now, n: 0, th: '', cnt: null, dname: '', cur: null };
    known = new Set(); last = null; lastSt = null;
    if (!asked) {
      asked = true;
      try { navigator.storage && navigator.storage.persisted && navigator.storage.persisted().then(x => x || navigator.storage.persist()).catch(() => {}); } catch (e) { /* 무시 */ }
    }
  }
  const skey = (w, at) => w + ':' + at.toString(36).padStart(9, '0') + ':' + Math.random().toString(36).slice(2, 6);
  function srec(w, s, kind, label) {
    const k = skey(w, s.at);
    return { m: { k, wid: w, at: s.at, kind, label: label || '', sig: s.sig, hk: s.hk || '', cnt: s.cnt, th: s.th || '', name: s.name }, d: { k, st: s.tn, dl: s.dl } };
  }
  const big = (a, b) => a.fp !== b.fp || Math.abs(a.cnt.z - b.cnt.z) + Math.abs(a.cnt.i - b.cnt.i) + Math.abs(a.cnt.m - b.cnt.m) >= CFG.big;
  function startLabel() { const d = p.drawing; return d && d.name ? `「${d.name}」` : ''; }
  // kind: auto(고칠 때마다) · leave(창을 떠나거나 다른 도면 열기 전) · before(단계 불러오기 전) · restore · resume · mark(이름) · file
  function save(kind, label) {
    kind = kind || 'auto';
    clearTimeout(timer); timer = 0; pendSince = 0;
    if (!ok || restoring || !p) return q;
    if (!wid) { if (!((kind === 'mark' || kind === 'file') ? mean() : want())) { paint(); return q; } newWork(); }
    let s = cap(kind === 'mark' || kind === 'file' || kind === 'restore');
    seen = { tn: Tn, ls: lsig(), d: p.drawing };
    const ls = lastSt ? lastSt.sig : '';
    let stage = null;
    if (kind === 'mark' || kind === 'file' || kind === 'restore') stage = kind;
    else if (!lastSt) stage = wm.n > 0 ? 'auto' : 'start';
    else if (s.sig !== ls && (kind === 'before' || kind === 'leave' || kind === 'resume' || s.at - lastSt.at >= CFG.stageMs)) stage = kind;
    if (stage && !(kind === 'mark' || kind === 'file' || kind === 'restore')) s = cap(true);   // 단계는 도면 선 지문을 새로 잼
    const ch = !last || s.sig !== last.sig;
    const keep = !!(last && last.need && ch && last.sig !== ls);   // 이어서 연 뒤 처음 고칠 때: 열었을 때의 상태를 단계로 남김
    const pre = keep || (kind === 'auto' || kind === 'leave') && last && ch && last.sig !== ls && big(last, s) ? last : null;
    if (!ch && !stage) { paint(); return q; }
    if (pre && !pre.th) pre.th = thLast;   // 앞 상태 그림이 없으면 가장 최근 그림(10초 안)
    if (stage || s.at - thAt >= 1e4) { s.th = thumb(s.cnt); thAt = s.at; thLast = s.th; } else s.th = '';
    const w = wid, hk = p.drawing ? w + ':' + s.fp : '';
    s.hk = hk;
    let hv = null;
    if (hk && !known.has(hk)) {
      const json = fpc.d === p.drawing && fpc.fp === s.fp ? fpc.json : JSON.stringify(p.drawing.entities.map(stripU));
      hv = { k: hk, wid: w, n: p.drawing.entities.length, ents: json, src: p.drawing.image && p.drawing.image.src || '' };
      known.add(hk);
    }
    const stages = [];
    if (pre) stages.push(srec(w, pre, keep ? 'resume' : 'big', ''));
    if (stage) stages.push(srec(w, s, stage, label || (stage === 'start' ? startLabel() : '')));
    wm = { ...wm, name: s.name, updated: s.at, th: s.th || wm.th, cnt: s.cnt, dname: p.drawing ? String(p.drawing.name || '') : '', n: (wm.n || 0) + stages.length,
      cur: { at: s.at, sig: s.sig, hk, cnt: s.cnt, th: s.th } };
    const rec = { w: wm, cur: { k: w + ':cur', st: s.tn, dl: s.dl }, stages, hv };
    const refs = [hk, ...stages.map(x => x.m.hk)];
    hold(refs, 1);
    last = s;
    if (stage) lastSt = { sig: s.sig, at: s.at };
    adds += stages.length;
    busy++; paint();
    q = q.then(() => put(rec)).then(() => {
      busy--; hold(refs, -1); savedAt = Date.now(); err = ''; paint();
      if (adds >= 8) { adds = 0; return prune(w).catch(() => {}); }
    }, e => {
      busy--; hold(refs, -1);
      if (hv) known.delete(hv.k);
      if (wid === w) { last = null; lastSt = null; if (wm) wm.n = Math.max(0, (wm.n || 0) - stages.length); }
      fail(e);
    });
    return q;
  }
  function tick() {
    if (!ok || restoring || !p) return;
    const d = p.drawing, l = lsig();
    if (Tn !== seen.tn || l !== seen.ls || d !== seen.d) {
      seen = { tn: Tn, ls: l, d };
      const now = Date.now();
      pendSince = pendSince || now;
      clearTimeout(timer);
      timer = setTimeout(() => save('auto'), now - pendSince >= CFG.maxWait ? 0 : CFG.debounce);
      paint();
    }
  }
  // 새 도면·파일·예시로 넘어감(번들의 Ys 끝에서 부름) — 앞 작업은 Ls(=leave)에서 이미 담아 둠
  function boundary() {
    if (restoring) return;
    clearTimeout(timer); timer = 0; pendSince = 0;
    wid = null; wm = null; known = new Set(); last = null; lastSt = null; base = Tn;
    seen = { tn: undefined, ls: '', d: undefined };
    paint();
  }
  // 번들의 Ls(): 다른 도면을 열기 전 — 자동 저장이 되면 '닫을까요?' 묻지 않고 지금 상태를 단계로 남김
  function leave() { if (!ok || err) return false; save('leave', '다른 도면 열기 전'); return true; }
  // 창을 닫을 때 물을지: 기록에 다 들어가 있으면 묻지 않음
  function safe() {
    if (!ok || err || !p) return false;
    if (!wid) { if (!want()) return true; save('auto'); return false; }
    if (busy || timer) { save('auto'); return false; }
    const s = cap(false);
    if (!last || s.sig !== last.sig) { save('leave'); return false; }
    return true;
  }

  // ── 정리: 3시간 안은 모두, 7일 안은 30분에 하나, 그 전은 6시간에 하나(이름 붙인·시작·파일 단계는 그대로) ──
  async function prune(w) {
    const list = await smetas(w), now = Date.now(), lastM = list[list.length - 1], seenB = new Set(), del = [];
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (s === lastM || !LIGHT.has(s.kind)) continue;
      const age = now - s.at;
      if (age <= CFG.keepAllMs) continue;
      const b = age <= CFG.midMs ? 'm' + Math.floor(s.at / CFG.midBucket) : 'o' + Math.floor(s.at / CFG.oldBucket);
      if (seenB.has(b)) del.push(s.k); else seenB.add(b);
    }
    const ds = new Set(del);
    let over = list.length - del.length - CFG.maxStages;
    for (const s of list) { if (over <= 0) break; if (s !== lastM && LIGHT.has(s.kind) && !ds.has(s.k)) { del.push(s.k); ds.add(s.k); over--; } }
    if (del.length) await tx([S, D], t => { for (const k of del) { t.objectStore(S).delete(k); t.objectStore(D).delete(k); } });
    const keep = list.filter(s => !ds.has(s.k));
    await gc(w, keep);
    if (wid === w && wm) wm.n = keep.length;
    await tx([W], t => { const st = t.objectStore(W), r = st.get(w); r.onsuccess = () => { const x = r.result; if (x) { x.n = keep.length; st.put(x); } }; });
  }
  async function gc(w, keep) {
    const ref = new Set(keep.map(s => s.hk).filter(Boolean));
    const x = await get(W, w);
    if (x && x.cur && x.cur.hk) ref.add(x.cur.hk);
    if (wid === w && last && last.hk) ref.add(last.hk);
    for (const k of pend.keys()) ref.add(k);
    const dead = (await hkeys(w)).filter(k => !ref.has(k));
    if (dead.length) { await tx([H], t => { for (const k of dead) t.objectStore(H).delete(k); }); for (const k of dead) known.delete(k); }
  }

  // ── 불러오기 ──
  // st = 번들 되돌리기와 같은 꼴(fl() 글), dl = 도면 가벼운 부분, hv = 도면 선(무거운 부분)
  function apply(st, dlS, hk, hv, fresh) {
    const dlo = JSON.parse(dlS || 'null'), tfp = hk ? hk.slice(hk.indexOf(':') + 1) : '';
    const same = !fresh && (dlo ? !!(p.drawing && fpOf(p.drawing, true) === tfp) : !p.drawing);
    const oldTn = Tn, past = ze.past.slice();
    restoring = true;
    try {
      if (!same) {
        qs(dlo ? { name: dlo.name, unit: 'm', ras: dlo.ras, source: dlo.source, sampleId: dlo.sampleId, scale: dlo.scale, origin: dlo.origin, layers: dlo.layers,
          entities: hv ? JSON.parse(hv.ents) : [], image: dlo.img && hv && hv.src ? { src: hv.src, ...dlo.img } : null } : null);
      } else if (dlo) {
        const d = p.drawing;
        d.name = dlo.name; d.ras = nmcRiIn(dlo.ras); d.scale = dlo.scale; d.origin = dlo.origin;
        for (const L of dlo.layers || []) { const x = d.layerMap[L.name]; if (x) { x.visible = L.visible; x.suggested = L.suggested; x.face = L.face; x.color = L.color; x.ko = L.ko; } }
        if (d.image && dlo.img) for (const c in dlo.img) d.image[c] = dlo.img[c] * (d.ras ? d._k || 1 : 1);
        O0();
      }
      ul(nmcRiFx(st, same));
      p.sel = null; p.polyPts = []; p.placing = null; nmcLs.pts = []; nmcLs.cur = null; nmcLenRst();
      ze.past.length = 0; ze.future.length = 0;
      if (same && typeof oldTn === 'string') { ze.past.push(...past, oldTn); while (ze.past.length > q0) ze.past.shift(); }
      p.dirty = true;
    } finally { restoring = false; }
    P('projName').value = p.name; ln = null; Ii(); qn(); as(); Vt('select'); oe();
    if (!same) cn();
    seen = { tn: Tn, ls: lsig(), d: p.drawing };
    return same;
  }
  function closeAll() { for (const id of ['histDlg', 'welcome']) { const d = $(id); d && d.open && d.close(); } }
  async function loadStage(k) {
    const m = await get(S, k), d = m && await get(D, k);
    if (!m || !d) throw new Error('이 단계를 찾지 못했습니다');
    const hv = m.hk ? await get(H, m.hk) : null;
    if (m.hk && !hv) throw new Error('이 단계의 도면 선을 찾지 못했습니다');
    return { m, d, hv };
  }
  async function adopt(w) {
    const x = await get(W, w);
    if (!x) throw new Error('이 작업을 찾지 못했습니다');
    const ks = await hkeys(w), list = await smetas(w), L = list[list.length - 1];
    return () => { wid = w; wm = x; known = new Set(ks); lastSt = L ? { sig: L.sig, at: L.at } : null; last = null; };
  }
  // 이 작업의 한 단계를 불러와 거기서부터 고치기 (지금 상태는 먼저 '불러오기 전'으로 남김)
  async function restore(k) {
    if (!ok) return;
    let x, sw = null;
    try {
      await q.catch(() => {});
      x = await loadStage(k);
      if (x.m.wid !== wid) sw = await adopt(x.m.wid);
    } catch (e) { ft(String(e.message || e), true); return; }
    save(sw ? 'leave' : 'before', sw ? '다른 작업 열기 전' : '');
    await q.catch(() => {});
    if (sw) sw();
    const same = apply(x.d.st, x.d.dl, x.m.hk, x.hv, !!sw);
    if (sw) base = Tn;
    save('restore', `${fmt(x.m.at)} 단계를 불러옴`);
    closeAll();
    ft(`${fmt(x.m.at)} 단계를 불러왔습니다. 여기서부터 수정하시면 됩니다${same ? ' · Ctrl+Z 로 불러오기 전으로' : ''}`);
  }
  // 다른 작업을 마지막 상태로 이어서 열기
  async function resume(w) {
    if (!ok) return;
    if (w === wid) { closeAll(); return; }
    let x, c, hv = null, sw;
    try {
      await q.catch(() => {});
      x = await get(W, w); c = await get(D, w + ':cur');
      if (!x || !c) throw new Error('이 작업을 찾지 못했습니다');
      const hk = x.cur && x.cur.hk || '';
      if (hk) { hv = await get(H, hk); if (!hv) throw new Error('이 작업의 도면 선을 찾지 못했습니다'); }
      sw = await adopt(w);
    } catch (e) { ft(String(e.message || e), true); return; }
    save('leave', '다른 작업 열기 전');
    await q.catch(() => {});
    sw();
    apply(c.st, c.dl, x.cur && x.cur.hk || '', hv, true);
    base = Tn;
    const s = cap(true);
    s.th = x.th; s.hk = p.drawing ? w + ':' + s.fp : ''; s.cnt = x.cnt || s.cnt;
    last = !s.hk || known.has(s.hk) ? s : null;
    if (last) last.need = !lastSt || lastSt.sig !== s.sig;
    savedAt = savedAt || x.updated;
    closeAll(); paint();
    ft(`「${x.name}」 작업을 이어서 엽니다 · 마지막 저장 ${fmt(x.updated)}`);
  }
  function delStage(k) {
    return chain(async () => {
      const m = await get(S, k);
      await tx([S, D], t => { t.objectStore(S).delete(k); t.objectStore(D).delete(k); });
      if (!m) return;
      const list = await smetas(m.wid);
      if (m.wid === wid) { const L = list[list.length - 1]; lastSt = L ? { sig: L.sig, at: L.at } : null; if (wm) wm.n = list.length; }
      await gc(m.wid, list);
      await tx([W], t => { const st = t.objectStore(W), r = st.get(m.wid); r.onsuccess = () => { const x = r.result; if (x) { x.n = list.length; st.put(x); } }; });
    });
  }
  function rename(k, name) {
    return chain(() => tx([S], t => { const st = t.objectStore(S), r = st.get(k); r.onsuccess = () => { const x = r.result; if (x) { x.label = name; x.kind = 'mark'; st.put(x); } }; }));
  }
  function delWork(w) {
    if (w === wid) { clearTimeout(timer); timer = 0; wid = null; wm = null; known = new Set(); last = null; lastSt = null; base = Tn; }
    return chain(() => tx([W, S, D, H], t => { const r = range(w); t.objectStore(W).delete(w); t.objectStore(S).delete(r); t.objectStore(D).delete(r); t.objectStore(H).delete(r); }));
  }

  // ── 화면: 작업 기록 창 ──
  let tab = 'work', selK = null;
  async function open(t) {
    const d = $('histDlg');
    if (!d) return;
    if (!ok) { ft(db === false ? '이 브라우저에서는 작업 기록을 사용할 수 없습니다(저장소가 막혀 있음). 「저장」 파일을 사용해 주십시오.' : '작업 기록을 준비하는 중입니다. 잠시 후 다시 눌러 주십시오', true); return; }
    save('auto');
    await q.catch(() => {});
    selK = null;
    d.open || d.showModal();
    show(t || 'work');
  }
  function show(t) {
    tab = t;
    document.querySelectorAll('#histDlg .htabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ht === t)));
    $('hWork').hidden = t !== 'work';
    $('hAll').hidden = t !== 'all';
    (t === 'work' ? drawWork() : drawAll()).catch(e => ft('작업 기록을 읽지 못했습니다: ' + (e.message || e), true));
    note();
  }
  async function note() {
    const e = $('hNote');
    if (!e) return;
    let t = '이 컴퓨터의 이 브라우저 안에만 저장됩니다(브라우저 기록을 삭제하면 함께 삭제됨). 다른 컴퓨터로 옮기실 때는 위쪽 「저장」으로 파일을 받아 사용하십시오.';
    try { if (navigator.storage && navigator.storage.estimate) { const x = await navigator.storage.estimate(); if (x && x.usage) t += ` · 이 사이트가 쓰는 공간 약 ${(x.usage / 1048576).toFixed(1)} MB(앱 파일 포함)`; } } catch (er) { /* 무시 */ }
    e.textContent = t;
  }
  async function drawWork() {
    const list = $('hList'), prev = $('hPrev'), info = $('hInfo');
    list.innerHTML = ''; prev.innerHTML = ''; info.textContent = '';
    if (!wid) {
      list.innerHTML = '<div class="hempty">아직 이 작업의 기록이 없습니다.<br>도면을 열거나 구역을 그리면 자동으로 기록이 시작됩니다.<br>다른 작업은 「모든 작업」에 있습니다.</div>';
      prev.hidden = true;
      return;
    }
    const metas = (await smetas(wid)).reverse(), cs = cap(true).sig;
    prev.hidden = !metas.length;
    if (!metas.length) { list.innerHTML = '<div class="hempty">아직 남은 단계가 없습니다.</div>'; return; }
    if (metas[0].sig !== cs) info.textContent = '지금 화면에는 마지막 단계 뒤에 수정한 내용이 있습니다. 다른 단계를 불러오면 지금 상태를 「불러오기 전」 단계로 먼저 남깁니다.';
    for (const m of metas) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'hrow'; b.dataset.k = m.k; b.setAttribute('aria-selected', 'false');
      const tag = `<span class="tag${m.kind === 'mark' ? ' mark' : ''}">${TAG[m.kind] || m.kind}</span>${m.sig === cs ? '<span class="tag cur">지금 화면</span>' : ''}`;
      b.innerHTML = `${img(m.th)}<span><span class="t1"><b>${fmt(m.at)}</b>${tag}</span>${m.label ? `<span class="t2 lab">${esc(m.label)}</span>` : ''}<span class="t2">${cntTxt(m.cnt)}</span></span>`;
      b.addEventListener('click', () => pick(m, cs));
      list.appendChild(b);
    }
    const want0 = metas.find(m => m.k === selK) || metas[0];
    pick(want0, cs);
  }
  function pick(m, cs) {
    selK = m.k;
    document.querySelectorAll('#hList .hrow').forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === m.k)));
    const prev = $('hPrev'), isNow = m.sig === cs;
    prev.innerHTML = `${img(m.th)}<h4>${fmt(m.at)} · ${TAG[m.kind] || m.kind}${m.label ? ' · ' + esc(m.label) : ''}</h4><p>${cntTxt(m.cnt)}</p>
      <button class="btn pri" type="button" data-a="restore"${isNow ? ' disabled' : ''}>${isNow ? '지금 화면과 같은 단계입니다' : '이 단계 불러와 수정'}</button>
      <div class="row"><input data-a="name" maxlength="40" placeholder="이 단계 이름" value="${m.kind === 'mark' ? esc(m.label) : ''}"><button class="btn sm" type="button" data-a="rename">이름 붙이기</button><button class="btn sm" type="button" data-a="del">이 단계 삭제</button></div>`;
    prev.querySelector('[data-a="restore"]').addEventListener('click', () => restore(m.k));
    prev.querySelector('[data-a="rename"]').addEventListener('click', async () => {
      const n = prev.querySelector('[data-a="name"]').value.trim();
      if (!n) { ft('이름을 입력해 주십시오', true); return; }
      await rename(m.k, n);
      ft(`「${n}」 이름을 붙였습니다(이름 붙인 단계는 자동 정리에서 삭제하지 않습니다)`);
      drawWork();
    });
    twoStep(prev.querySelector('[data-a="del"]'), '한 번 더 누르면 삭제합니다', async () => { await delStage(m.k); selK = null; drawWork(); });
  }
  function twoStep(btn, ask, go) {
    let armed = 0;
    const txt = btn.textContent;
    btn.addEventListener('click', () => {
      if (armed) { clearTimeout(armed); armed = 0; go(); return; }
      btn.textContent = ask; btn.classList.add('warn');
      armed = setTimeout(() => { armed = 0; btn.textContent = txt; btn.classList.remove('warn'); }, 4000);
    });
  }
  async function drawAll() {
    const box = $('hWorks');
    box.innerHTML = '';
    const ws = await works();
    $('hAllN').textContent = ws.length ? `(${ws.length})` : '';
    if (!ws.length) { box.innerHTML = '<div class="hempty">저장된 작업이 없습니다.</div>'; return; }
    for (const x of ws) {
      const r = document.createElement('div');
      r.className = 'hwork';
      r.innerHTML = `${img(x.th)}<span><span class="t1"><b>${esc(x.name)}</b>${x.id === wid ? '<span class="tag cur">지금 작업</span>' : ''}</span><small>마지막 저장 ${fmt(x.updated)} · 단계 ${x.n || 0}개${x.dname ? ' · 도면 ' + esc(x.dname) : ''}</small><small>${cntTxt(x.cnt)}</small></span>
        <span class="acts">${x.id === wid ? '<button class="btn sm" type="button" data-a="steps">단계 보기</button>' : '<button class="btn sm pri" type="button" data-a="open">이어서 하기</button>'}<button class="btn sm" type="button" data-a="del">기록 삭제</button></span>`;
      const o = r.querySelector('[data-a="open"]');
      o && o.addEventListener('click', () => resume(x.id));
      const st = r.querySelector('[data-a="steps"]');
      st && st.addEventListener('click', () => show('work'));
      twoStep(r.querySelector('[data-a="del"]'), x.id === wid ? '한 번 더: 기록만 삭제(화면은 그대로)' : '한 번 더 누르면 삭제합니다', async () => { await delWork(x.id); drawAll(); paint(); });
      box.appendChild(r);
    }
  }
  // 첫 화면(어떤 도면으로 시작할까요?)의 '이어서 하기'
  async function welcome() {
    const box = $('wResume'), list = $('wResumeList');
    if (!box || !list || !ok) return;
    let ws = [];
    try { ws = (await works()).filter(x => x.cur); } catch (e) { ws = []; }
    if (!ws.length) { box.hidden = true; return; }
    list.innerHTML = '';
    for (const x of ws.slice(0, 4)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rcard';
      b.innerHTML = `${img(x.th)}<span><b>${esc(x.name)}</b><small>${x.id === wid ? '<span class="now">지금 작업 · </span>' : ''}${fmt(x.updated)} · 단계 ${x.n || 0}개</small><small>${cntTxt(x.cnt)}</small></span>`;
      b.addEventListener('click', () => resume(x.id));
      list.appendChild(b);
    }
    box.hidden = false;
  }
  function mark() {
    const inp = $('hMarkName'), n = inp.value.trim() || '이름 없는 단계';
    if (!wid && !mean()) { ft('아직 남길 내용이 없습니다', true); return; }
    save('mark', n).then(() => { inp.value = ''; selK = null; if (!err) ft(`「${n}」 단계로 남겼습니다`); drawWork(); });
  }

  // ── 시작 ──
  function init() {
    $('bHist') && $('bHist').addEventListener('click', () => open('work'));
    $('hClose') && $('hClose').addEventListener('click', () => $('histDlg').close());
    $('hMark') && $('hMark').addEventListener('click', mark);
    $('hMarkName') && $('hMarkName').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); mark(); } });
    document.querySelectorAll('#histDlg .htabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.ht)));
    $('wHist') && $('wHist').addEventListener('click', () => { $('welcome').close(); open('all'); });
    document.addEventListener('visibilitychange', () => { document.visibilityState === 'hidden' && ok && save('leave'); });
    window.addEventListener('pagehide', () => { ok && save('leave'); });
    if (!window.indexedDB) { db = false; paint(); return; }
    let r;
    try { r = indexedDB.open(DB, 1); } catch (e) { db = false; paint(); return; }
    r.onupgradeneeded = () => { const d = r.result; for (const n of [W, S, D, H]) d.objectStoreNames.contains(n) || d.createObjectStore(n, { keyPath: n === W ? 'id' : 'k' }); };
    r.onsuccess = () => {
      db = r.result;
      db.onversionchange = () => { db.close(); db = false; ok = false; paint(); };
      ok = true;
      if (base === undefined) base = Tn;
      seen = { tn: Tn, ls: lsig(), d: p.drawing };
      setInterval(tick, CFG.poll);
      paint();
      const w = $('welcome');
      w && w.open && welcome();
    };
    r.onerror = () => { db = false; paint(); };
  }
  NMC_SHOT || init();   // 그림만 넘기는 틀에서는 작업 기록을 쓰지 않음
  return { save, leave, safe, boundary, welcome, open, restore, resume, delStage, delWork, rename, works, smetas, prune: w => chain(() => prune(w)), cfg: CFG,
    flush: () => { save('auto'); return q; }, state: () => ({ ok, err, wid, busy, timer: !!timer, last: last && last.sig, lastSt: lastSt && lastSt.sig, n: wm && wm.n }) };
})();
