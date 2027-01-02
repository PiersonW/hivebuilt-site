// Course geometry. A Path is a centreline sampled every STEP metres; riders live in
// path coordinates (s along, d sideways, a heading offset) so walls and traffic stay simple.
const Track = (() => {
  const STEP = 4, START = 70, TAIL = 340;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  function rng(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }

  class Path {
    constructor() { this.x = []; this.y = []; this.z = []; this.h = []; this.k = []; this.fl = []; this.w = 9; this.side = 3; this.ramps = []; this.gaps = []; this.picks = []; }
    get n() { return this.x.length; }
    get len() { return (this.n - 1) * STEP; }
    at(s, o) {
      o = o || {};
      const f = clamp(s / STEP, 0, this.n - 1.001), i = f | 0, t = f - i, j = i + 1;
      o.x = lerp(this.x[i], this.x[j], t); o.y = lerp(this.y[i], this.y[j], t); o.z = lerp(this.z[i], this.z[j], t);
      o.h = this.h[i] + wrap(this.h[j] - this.h[i]) * t; o.k = lerp(this.k[i], this.k[j], t);
      o.g = (this.y[j] - this.y[i]) / STEP; o.fl = this.fl[i] || 0;
      return o;
    }
    // world position of (s, d)
    pos(s, d, o) { o = this.at(s, o); o.x += Math.cos(o.h) * d; o.z += Math.sin(o.h) * d; return o; }
    roadY(s) { const f = clamp(s / STEP, 0, this.n - 1.001), i = f | 0; return lerp(this.y[i], this.y[i + 1], f - i); }
    ground(s, d) {
      let y = this.roadY(s);
      for (const g of this.gaps) if (s > g.s && s < g.s + g.len) return y - 60;
      for (const r of this.ramps) if (s > r.s && s <= r.s + r.len && Math.abs(d - r.d) < r.w / 2 + .3) { const t = (s - r.s) / r.len; y += r.h * t * (.55 + .45 * t); }
      return y;
    }
    nearest(x, z, from, to) {
      let b = 1e18, bi = 0;
      const i0 = clamp((from / STEP | 0), 0, this.n - 1), i1 = clamp(Math.ceil(to / STEP), 0, this.n - 1);
      for (let i = i0; i <= i1; i++) { const dx = this.x[i] - x, dz = this.z[i] - z, q = dx * dx + dz * dz; if (q < b) { b = q; bi = i; } }
      const h = this.h[bi], dx = x - this.x[bi], dz = z - this.z[bi];
      return { s: bi * STEP + dx * Math.sin(h) - dz * Math.cos(h), d: dx * Math.cos(h) + dz * Math.sin(h), dist: Math.sqrt(b) };
    }
  }
  const TUN = 1, BRIDGE = 2;

  function build(def) {
    const p = new Path(); p.fl = [];
    let x = 0, y = 0, z = 0, h = 0, g = 0, s = 0;
    const put = (k, f) => { p.x.push(x); p.y.push(y); p.z.push(z); p.h.push(h); p.k.push(k); p.fl.push(f); };
    const secs = [[START, 0]].concat(def.secs, [[TAIL, 0]]), marks = [];
    put(0, 0);
    for (const [len, deg, o = {}] of secs) {
      const n = Math.round(len / STEP), A = deg * Math.PI / 180, e = .28, s0 = s;
      let sum = 0; const ks = [];
      for (let i = 0; i < n; i++) { const t = (i + .5) / n, k = Math.min(1, t / e, (1 - t) / e); const q = smooth(k); ks.push(q); sum += q * STEP; }
      for (let i = 0; i < n; i++) {
        const k = deg ? ks[i] / sum * A : 0;
        g += ((o.g || 0) / 100 - g) * .1;
        h += k * STEP / 2; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP; y += g * STEP; h += k * STEP / 2; s += STEP;
        put(k, (o.tun ? TUN : 0) | (o.br && i > 4 && i < n - 5 ? BRIDGE : 0));
      }
      marks.push({ s0, s1: s, o, deg });
    }
    // Long climbs never return to zero by themselves; that is fine, the base plane follows the lowest point.
    const T = { def, main: p, cuts: [], start: START, finish: s - TAIL, bolts: [], marks };
    for (const m of marks) {
      for (const [f, d] of m.o.ramp || []) p.ramps.push({ s: lerp(m.s0, m.s1, f), d, w: 6, len: 18, h: 3 });
      if (m.o.gap) { const a = lerp(m.s0, m.s1, m.o.gap); p.ramps.push({ s: a - 26, d: 0, w: 17.4, len: 26, h: 3.4, full: 1 }); p.gaps.push({ s: a, len: 30 }); }
    }
    for (const m of marks) if (m.o.cut) T.cuts.push(makeCut(T, m));
    placePickups(T);
    T.minY = Math.min(...p.y);
    // checkpoints, evenly spread, kept off gaps
    T.checks = []; const nC = Math.round((T.finish - START) / 950);
    for (let i = 1; i < nC; i++) { let c = START + (T.finish - START) * i / nC; for (const q of p.gaps) if (Math.abs(q.s - c) < 70) c = q.s + 110; T.checks.push(c); }
    T.checks.push(T.finish);
    return T;
  }

  function makeCut(T, m) {
    const M = T.main, s0 = m.s0 - 30, s1 = m.s1 + 30, side = Math.sign(m.deg), kind = m.o.cut, W = kind === 'dirt' ? 5.5 : 5;
    const a = M.at(s0), b = M.at(s1), D = Math.hypot(a.x - b.x, a.z - b.z), L = D * .36;
    const P = [[a.x, a.z], [a.x + Math.sin(a.h) * L, a.z - Math.cos(a.h) * L], [b.x - Math.sin(b.h) * L, b.z + Math.cos(b.h) * L], [b.x, b.z]];
    const bz = t => { const u = 1 - t, q = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map(i => P.reduce((v, c, j) => v + c[i] * q[j], 0)); };
    const pts = []; let prev = bz(0), acc = 0; pts.push(prev);
    for (let i = 1; i <= 2000; i++) { const c = bz(i / 2000); acc += Math.hypot(c[0] - prev[0], c[1] - prev[1]); prev = c; if (acc >= STEP) { acc -= STEP; pts.push(c); } }
    const p = new Path(); p.w = W; p.side = 1; p.kind = kind; const n = pts.length;
    for (let i = 0; i < n; i++) { const q = pts[Math.min(i + 1, n - 1)], r = pts[Math.max(i - 1, 0)]; p.x.push(pts[i][0]); p.z.push(pts[i][1]); p.h.push(Math.atan2(q[0] - r[0], -(q[1] - r[1]))); }
    const near = [];
    for (let i = 0; i < n; i++) { p.k.push(wrap(p.h[Math.min(i + 1, n - 1)] - p.h[Math.max(i - 1, 0)]) / (2 * STEP)); near.push(M.nearest(p.x[i], p.z[i], s0 - 8, s1 + 8)); }
    // where the branch has fully left, and where it starts to rejoin, the main road
    const clear = M.w + M.side + W + 1; let iS = 0, iM = n - 1;
    while (iS < n && Math.abs(near[iS].d) < clear) iS++;
    while (iM > 0 && Math.abs(near[iM].d) < clear) iM--;
    const up = kind === 'roof' ? 6.5 : kind === 'yard' ? 2.5 : 0;
    for (let i = 0; i < n; i++) {
      const u = (i - iS) / Math.max(1, iM - iS), r = up * smooth(u / .38) * (1 - smooth((u - .80) / .17));
      p.y.push(M.roadY(near[i].s) + r - .03); p.fl.push(u > .2 && u < .75 && kind === 'alley' ? TUN * 4 : 0);
    }
    const c = { path: p, kind, side, s0, s1, sSplit: near[iS].s, sMerge: near[iM].s, bSplit: iS * STEP, bMerge: iM * STEP, near };
    // offset of the branch's outer edge from the main centreline, for opening the wall
    c.edge = s => { let best = 0; if (s <= s0 || s >= s1) return 0; let lo = 1e9; for (let i = 0; i < n; i++) { const e = Math.abs(near[i].s - s); if (e < lo) { lo = e; best = Math.abs(near[i].d); } } return best + W; };
    c.map = b => lerp(s0, s1, clamp(b / p.len, 0, 1));
    p.cut = c; return c;
  }

  // Is the main road's wall open on this side here? Returns allowed |d|, or 0 for a normal wall.
  function opening(T, s, side) {
    for (const c of T.cuts) if (c.side === side && ((s > c.s0 && s < c.sSplit) || (s > c.sMerge && s < c.s1))) { const e = c.edge(s); if (e > T.main.w + T.main.side - 1) return e; }
    return 0;
  }

  function placePickups(T) {
    const M = T.main, R = rng(T.def.id.length * 977 + T.def.secs.length * 31 + T.def.id.charCodeAt(0));
    const add = (p, s, d, h, type) => p.picks.push({ s, d, h, type, id: p.picks.length });
    const busy = s => M.gaps.some(g => s > g.s - 60 && s < g.s + 50) || M.ramps.some(r => !r.full && s > r.s - 20 && s < r.s + 60);
    for (let s = T.start + 190; s < T.finish - 60; s += 150 + R() * 70) { if (busy(s)) continue; const d = [-6.5, -2.3, 2.3, 6.5][R() * 4 | 0]; add(M, s, d, .9, 'blue'); if (R() < .35) add(M, s + 16, d, .9, 'blue'); }
    M.ramps.filter(r => !r.full).forEach((r, i) => { add(M, r.s + r.len + 34, r.d, r.h + 1.9, i === 0 ? 'bolt' : 'red'); });
    M.gaps.forEach(g => { add(M, g.s + g.len + 60, -4, .9, 'blue'); add(M, g.s + g.len + 60, 4, .9, 'blue'); });
    T.cuts.forEach((c, i) => {
      const a = c.bSplit, b = c.bMerge;
      add(c.path, lerp(a, b, .3), 0, .9, 'red'); add(c.path, lerp(a, b, .7), i < 2 ? -1.8 : 0, .9, i < 2 ? 'bolt' : 'red');
      if (i < 2) add(c.path, lerp(a, b, .7), 2.2, .9, 'blue');
    });
    let n = 0; for (const p of [M, ...T.cuts.map(c => c.path)]) for (const k of p.picks) if (k.type === 'bolt') k.bolt = n++;
  }
  return { build, opening, rng, clamp, lerp, smooth, wrap, STEP, TUN, BRIDGE, ALLEY: 4 };
})();
if (typeof module !== 'undefined') module.exports = Track;
