// Wanderwege Euregio · Datenaufbereitung aus DIGIWAY (FC2 Wanderrouten, FC1 Sperrungen)
// Wird im Browser (Test) und in Node (GitHub Action) gleich verwendet.
(function (root) {
  const RE = 6378137, R2D = 180 / Math.PI;
  const toLL = ([x, y]) => [+(x / RE * R2D).toFixed(6), +((2 * Math.atan(Math.exp(y / RE)) - Math.PI / 2) * R2D).toFixed(6)];
  const DORDER = ['T', 'E', 'EE', 'EEA_F', 'EEA_PD', 'EEA', 'EEA_D', 'EEA_MD', 'EEA_E'];
  const hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[1] - a[1]) * r / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin((b[0] - a[0]) * r / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(x)); };
  const lenOf = l => { let s = 0; for (let i = 1; i < l.length; i++) s += hav(l[i - 1], l[i]); return s; };
  function dp(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]], k = 111320;
    while (st.length) {
      const [a, b] = st.pop(); const cl = Math.cos(pts[a][1] * Math.PI / 180);
      const ax = pts[a][0] * k * cl, ay = pts[a][1] * k, bx = pts[b][0] * k * cl, by = pts[b][1] * k;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let md = 0, mi = -1;
      for (let i = a + 1; i < b; i++) {
        const px = pts[i][0] * k * cl, py = pts[i][1] * k;
        let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
        const ex = ax + t * dx - px, ey = ay + t * dy - py, d = ex * ex + ey * ey;
        if (d > md) { md = d; mi = i; }
      }
      if (md > tol * tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  function enc(pts) {
    let s = '', pa = 0, po = 0;
    const e = v => { v = v < 0 ? ~(v << 1) : (v << 1); let o = ''; while (v >= 0x20) { o += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return o + String.fromCharCode(v + 63); };
    for (const [lo, la] of pts) { const a = Math.round(la * 1e5), b = Math.round(lo * 1e5); s += e(a - pa) + e(b - po); pa = a; po = b; }
    return s;
  }
  const keyPt = p => p[0].toFixed(5) + ',' + p[1].toFixed(5);
  // Linienstücke mit gemeinsamen Endpunkten zu längeren Linien verketten
  function chain(lines) {
    const L = lines.map(l => l.slice()); const used = new Uint8Array(L.length); const ends = new Map();
    const add = (k, i) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); };
    L.forEach((l, i) => { add(keyPt(l[0]), i); add(keyPt(l[l.length - 1]), i); });
    const out = [];
    for (let i = 0; i < L.length; i++) {
      if (used[i]) continue; used[i] = 1; let cur = L[i];
      for (let dir = 0; dir < 2; dir++) {
        for (;;) {
          const k = keyPt(cur[cur.length - 1]); const c = (ends.get(k) || []).filter(j => !used[j]);
          if (c.length !== 1 || (ends.get(k) || []).length > 2) break;
          const j = c[0]; used[j] = 1; let n = L[j];
          if (keyPt(n[0]) !== k) n = n.slice().reverse();
          cur = cur.concat(n.slice(1));
        }
        cur = cur.slice().reverse();
      }
      out.push(cur);
    }
    return out;
  }
  const clean = s => (s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
  const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

  function createCore(opt = {}) {
    const TOL = opt.tol || 10, SNAP = opt.snap || 30;
    const groups = new Map(); const loose = []; const closSeg = new Map();
    let nFC2 = 0, nFC1 = 0;

    function addFC2(f) {
      const p = f.properties || {}; if (!f.geometry) return; nFC2++;
      const g = f.geometry; const parts = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
      const lines = parts.filter(l => l.length > 1).map(l => l.map(toLL)); if (!lines.length) return;
      const code = (p.PATH_CODE || '').trim(), name = (p.PATH_D || '').trim();
      const reg = p.RESPORGDIGIWAY_D || '';
      if (!code && !name) { lines.forEach(l => loose.push(l)); return; }
      const k = reg + '|' + code + '|' + name;
      if (!groups.has(k)) groups.set(k, { reg, code, name, nameI: (p.PATH_I || '').trim(), segs: [] });
      const dm = (p.DIFFCLASS_D || '').match(/^([A-Z_]+)\s*-/);
      groups.get(k).segs.push({ lines, d: dm ? dm[1] : '', dD: p.DIFFCLASS_D || '', resp: p.RESPORGPATH_D || '', muni: p.MUNICIPALITY_NAME || '', surf: p.SURFACE_D || '', len: lines.reduce((s, l) => s + lenOf(l), 0) });
    }

    function addFC1(f) {
      const p = f.properties || {}; if (!f.geometry) return; nFC1++;
      if (!p.TRAILCLOSURE_DESCRIPTION && !p.TRAILCLOSURE_MANDATOR && !p.TRAILCLOSURE_STARTDATE) return;
      const g = f.geometry; const parts = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
      const lines = parts.filter(l => l.length > 1).map(l => l.map(toLL)); if (!lines.length) return;
      const k = [p.TRAILCLOSURE_MANDATOR, p.TRAILCLOSURE_DESCRIPTION, p.TRAILCLOSURE_STARTDATE, p.TRAILCLOSURE_ENDDATE].join('|');
      if (!closSeg.has(k)) closSeg.set(k, { w: p.TRAILCLOSURE_MANDATOR || '', t: clean(p.TRAILCLOSURE_DESCRIPTION), from: (p.TRAILCLOSURE_STARTDATE || '').slice(0, 10), to: (p.TRAILCLOSURE_ENDDATE || '').slice(0, 10), munis: {}, cls: {}, lines: [] });
      const c = closSeg.get(k); lines.forEach(l => c.lines.push(l));
      if (p.MUNICIPALITY_NAME && p.MUNICIPALITY_NAME !== '-') c.munis[p.MUNICIPALITY_NAME] = 1;
      if (p.DRAWCLASS_D) c.cls[p.DRAWCLASS_D] = 1;
    }

    function cluster(segs) {
      const par = segs.map((_, i) => i); const fnd = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
      const grid = new Map(); const cell = (p) => { const x = p[0] * 111320 * Math.cos(p[1] * Math.PI / 180), y = p[1] * 111320; return [Math.floor(x / SNAP), Math.floor(y / SNAP)]; };
      segs.forEach((s, i) => s.lines.forEach(l => [l[0], l[l.length - 1]].forEach(pt => {
        const [cx, cy] = cell(pt);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const j = grid.get((cx + dx) + ':' + (cy + dy)); if (j !== undefined) par[fnd(i)] = fnd(j); }
        grid.set(cx + ':' + cy, i);
      })));
      const m = new Map(); segs.forEach((s, i) => { const r = fnd(i); if (!m.has(r)) m.set(r, []); m.get(r).push(s); });
      return [...m.values()];
    }

    function finish(meta = {}) {
      const routes = [];
      for (const gr of groups.values()) {
        for (const segs of cluster(gr.segs)) {
          let worst = -1, dD = '', len = 0; const resp = {}, muni = {}, surf = {};
          let lines = [];
          for (const s of segs) {
            const di = DORDER.indexOf(s.d); if (di > worst) { worst = di; dD = s.dD; }
            len += s.len; if (s.resp) resp[s.resp] = (resp[s.resp] || 0) + s.len; if (s.muni) muni[s.muni] = (muni[s.muni] || 0) + s.len;
            if (s.surf && s.surf !== 'Nicht erhoben') surf[s.surf] = (surf[s.surf] || 0) + s.len;
            lines = lines.concat(s.lines);
          }
          if (len < 30) continue;
          const ch = chain(lines).map(l => dp(l, TOL));
          let b = [180, 90, -180, -90]; ch.forEach(l => l.forEach(([x, y]) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }));
          const tot = Object.values(surf).reduce((a, v) => a + v, 0);
          routes.push({
            r: gr.reg === 'Trentino' ? 'TN' : gr.reg === 'Südtirol' ? 'ST' : gr.reg, c: gr.code, n: gr.name, ni: gr.nameI !== gr.name ? gr.nameI : '',
            d: worst >= 0 ? DORDER[worst] : '', dd: dD, h: top(resp, 1).map(e => e[0])[0] || '', m: top(muni, 6).map(e => e[0]),
            s: tot ? top(surf, 3).map(e => [e[0], Math.round(e[1] / tot * 100)]) : [], km: Math.round(len / 100) / 10,
            b: b.map(v => +v.toFixed(5)), _l: ch
          });
        }
      }
      routes.sort((a, b) => (a.r + a.c.padStart(6, '0') + a.n).localeCompare(b.r + b.c.padStart(6, '0') + b.n, 'de'));
      // Sperrungen
      const closures = [];
      for (const c of closSeg.values()) {
        const ch = chain(c.lines).map(l => dp(l, 5));
        let b = [180, 90, -180, -90]; ch.forEach(l => l.forEach(([x, y]) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }));
        const t = c.t; const i = t.indexOf(' - ');
        closures.push({ n: (i > 0 ? t.slice(0, i) : t.split('\n')[0]).slice(0, 140), t: i > 0 ? t.slice(i + 3) : t, w: c.w, from: c.from, to: c.to, m: Object.keys(c.munis), k: Object.keys(c.cls), b: b.map(v => +v.toFixed(5)), _l: ch, km: Math.round(c.lines.reduce((s, l) => s + lenOf(l), 0) / 100) / 10 });
      }
      closures.sort((a, b) => (a.to || '9999').localeCompare(b.to || '9999'));
      // Sperrungen den Routen zuordnen (Stützpunkte näher als 40 m)
      const G = 0.0005, cg = new Map();
      closures.forEach((c, ci) => c._l.forEach(l => { for (let i = 0; i < l.length; i++) { const a = l[i], z = l[Math.min(i + 1, l.length - 1)]; const n = Math.max(1, Math.ceil(hav(a, z) / 20)); for (let s = 0; s <= n; s++) { const x = a[0] + (z[0] - a[0]) * s / n, y = a[1] + (z[1] - a[1]) * s / n; const k = Math.floor(x / G) + ':' + Math.floor(y / G); if (!cg.has(k)) cg.set(k, []); cg.get(k).push([x, y, ci]); } } }));
      routes.forEach(r => {
        const hit = new Set();
        r._l.forEach(l => l.forEach(p => { const gx = Math.floor(p[0] / G), gy = Math.floor(p[1] / G); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) (cg.get((gx + dx) + ':' + (gy + dy)) || []).forEach(q => { if (!hit.has(q[2]) && hav(p, q) < 40) hit.add(q[2]); }); }));
        if (hit.size) r.cl = [...hit];
      });
      const out = {
        stand: meta.stand || '', erstellt: meta.erstellt || new Date().toISOString().slice(0, 10), quelle: 'DIGIWAY Euregio Tirol, Südtirol, Trentino',
        routes: routes.map(r => { const o = Object.assign({}, r); o.g = r._l.map(enc); delete o._l; return o; }),
        closures: closures.map(c => { const o = Object.assign({}, c); o.g = c._l.map(enc); delete o._l; return o; }),
        loose: chain(loose).map(l => enc(dp(l, TOL))),
        stats: { fc2: nFC2, fc1: nFC1 }
      };
      return out;
    }
    return { addFC2, addFC1, finish };
  }
  // schneller Vorfilter für FC1 Zeilen (nur Sperrungen interessieren)
  const fc1HasClosure = line => !(line.includes('"TRAILCLOSURE_DESCRIPTION": null') && line.includes('"TRAILCLOSURE_MANDATOR": null') && line.includes('"TRAILCLOSURE_STARTDATE": null'));
  const api = { createCore, fc1HasClosure };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WWCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
