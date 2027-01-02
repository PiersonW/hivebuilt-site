// The trail: an open ribbon down a mountain, from the start gate at the top to the finish at the bottom. Everything (riders,
// banks, rocks) lives in "trail space": s = distance down the trail, d = distance to the right of its middle. The race runs
// from s = s0 to s = s1. The world is drawn at three units to a real metre.
import { clamp, lerp, ss } from './util.js?v=11a8529';
export const DS = 2;                                 // distance between samples
export const HOVER = 0;                              // (wheels sit right on the ground)
export const TOPPAD = 150, RUNOUT = 330;             // room above the start line and below the finish line
export class Track {
  constructor(D) {
    // The trail is drawn like a turtle would walk it: go so far while turning so much. Steps of one unit, then sampled every DS
    this.D = D; const raw = []; let x = 0, z = 0, a = 0, y = 0; D.path.forEach(([L0, turn, grade, w, h], i) => { const L = Math.round(L0 * (Math.abs(turn) > 90 ? .74 : turn ? .70 : 1.10)); const n = D.path[i + 1] || D.path[i], p = D.path[i - 1] || D.path[i]; for (let q = 0; q < L; q++) { const t = q / L, e = Math.min(1, t / .25, (1 - t) / .25) / .75, m = ss(0, 1, t); a += turn * Math.PI / 180 * e / L; x += Math.cos(a); z += Math.sin(a); y -= lerp(grade, n[2], ss(.6, 1, t) * .5 ) * .5 + lerp(p[2], grade, .5 + ss(0, .4, t) * .5) * .5; raw.push({ x, z, y, w: lerp(w, n[3], m), h: lerp(h, n[4], m), u: i + t }); } });
    const end = y; for (const q of raw) q.y += -end + (D.base || 0);
    const N = this.N = Math.floor((raw.length - 1) / DS); this.len = (N - 1) * DS; const F = () => new Float32Array(N); for (const k of ['x', 'z', 'y', 'w', 'h', 'u', 'a', 'k', 'b', 'roof', 'tx', 'tz', 'r', 'g']) this[k] = F(); for (let i = 0; i < N; i++) for (const k of ['x', 'z', 'y', 'w', 'h', 'u']) this[k][i] = raw[i * DS][k];
    for (const [u, w, l] of D.narrow || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) this.w[i] = lerp(w, this.w[i], ss(l / 2, l / 2 + 60, Math.abs(i - k0) * DS)); }
    for (const [u, l, k] of D.rough || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) { const q = Math.abs(i - k0) * DS; if (q < l / 2 + 20) this.r[i] = Math.max(this.r[i], k * ss(l / 2 + 20, l / 2 - 20, q)); } }
    this.soft(this.x, 5, 2); this.soft(this.z, 5, 2); this.soft(this.y, 12, 2); this.y0 = this.y.slice();
    // jumps, shaped into the ground right across the trail. kick: a ramp with a drop behind it. table: a flat-topped mound.
    // drop: the ground runs level and then falls away. roll: a row of round bumps
    this.jumps = []; for (const [u, kind, H0, l] of D.jumps || []) { const H = kind === 'roll' ? H0 : H0 * 1.1; const k0 = this.find(u), s = k0 * DS, up = { kick: 24 + H * 1.5, table: 22 + H * 1.5, drop: 110, roll: 14 }[kind]; this.jumps.push({ s, kind, H, up, l, u });
      for (let i = Math.max(0, k0 - Math.ceil((up + 4) / DS)); i < N; i++) { const q = i * DS - s; if (kind === 'roll') { if (q > l) break; if (q > 0) this.y[i] += H * (.5 - .5 * Math.cos(q / l * Math.PI * 2 * Math.round(l / 34))); continue; } if (q > l + 60) break; const ramp = clamp((q + up) / up), r = kind === 'drop' ? ss(0, 1, ramp) : ramp ** 1.55; if (q <= 0) this.y[i] += H * r; else if (kind === 'table') this.y[i] += H * (1 - ss(l, l + 46, q)); else this.y[i] += H * (1 - clamp(q / 3)); } }
    for (let i = 0; i < N; i++) { const p = Math.min(N - 1, i + 1), q = Math.max(0, i - 1); this.a[i] = Math.atan2(this.z[p] - this.z[q], this.x[p] - this.x[q]); this.g[i] = (this.y0[p] - this.y0[q]) / ((p - q) * DS); }
    for (let i = 0; i < N; i++) { const p = Math.min(N - 1, i + 1), q = Math.max(0, i - 1); let d = this.a[p] - this.a[q]; d = Math.atan2(Math.sin(d), Math.cos(d)); this.k[i] = d / ((p - q) * DS); this.tx[i] = Math.cos(this.a[i]); this.tz[i] = Math.sin(this.a[i]); } this.soft(this.k, 6, 2);
    for (let i = 0; i < N; i++) this.b[i] = clamp(-this.k[i] * 19, -.27, .27); this.soft(this.b, 9, 2);   // banked bends
    this.s0 = TOPPAD; this.s1 = this.len - RUNOUT; this.run = this.s1 - this.s0; this.t = 0; this.obs = []; this.spans = []; this.buckets = []; this.logs = []; this.decks = [];
  }
  soft(a, r, times) { const N = a.length, t = new Float32Array(N), A = (i) => a[i < 0 ? 0 : i >= N ? N - 1 : i]; while (times--) { let s = 0; for (let i = -r; i <= r; i++) s += A(i); for (let i = 0; i < N; i++) { t[i] = s / (2 * r + 1); s += A(i + r + 1) - A(i - r); } a.set(t); } }
  find(u) { let lo = 0, hi = this.N - 1; while (lo < hi) { const m = (lo + hi) >> 1; this.u[m] < u ? (lo = m + 1) : (hi = m); } return lo; }
  sAt(u) { return this.find(u) * DS; }
  mod(s) { return clamp(s, 0, this.len); }
  idx(s) { return Math.floor(this.mod(s) / DS); }
  // a value part way between samples
  get(n, s) { const q = this.mod(s) / DS, i = q | 0, f = q - i, a = this[n]; return a[i] * (1 - f) + a[Math.min(this.N - 1, i + 1)] * f; }
  inSpan(s, pad = 0) { return this.spans.find((q) => s > q.s - pad && s < q.s + q.len + pad); }
  // bumps in the ground where it is rocky or full of roots
  wave(s, d) { const r = this.get('r', s); return r ? r * (.42 * Math.sin(s * .52 + 1.7 * Math.sin(d * .31)) + .30 * Math.sin(s * .87 + d * .74) + .22 * Math.sin(d * 1.13 - s * .33)) : 0; }
  floor(s, d) { return this.get('y', s) + this.get('b', s) * d + this.wave(s, d); }
  flow() { return 0; }
  // place in the world. o gets x, z and the direction of the river
  pos(s, d, o) { const m = this.mod(s), over = s - m, q = m / DS, i = q | 0, f = q - i, j = Math.min(this.N - 1, i + 1); let tx = lerp(this.tx[i], this.tx[j], f), tz = lerp(this.tz[i], this.tz[j], f); const l = Math.hypot(tx, tz); tx /= l; tz /= l; o.x = lerp(this.x[i], this.x[j], f) - tz * d + tx * over; o.z = lerp(this.z[i], this.z[j], f) + tx * d + tz * over; o.tx = tx; o.tz = tz; return o; }
  // obstacles: something round, or something long from s to s1. hi: how high it stands, so you can fly over it. out: which way is clear
  add(o) { o.s1 ??= o.s; o.hi ??= 99; this.obs.push(o); return o; }
  index() { const B = 40, n = this.bn = Math.ceil(this.len / B) + 1; this.buckets = Array.from({ length: n }, () => []); for (const o of this.obs) { const a = Math.max(0, Math.floor((o.s - o.r - 10) / B)), b = Math.min(n - 1, Math.floor((o.s1 + o.r + 12) / B)); for (let i = a; i <= b; i++) this.buckets[i].push(o); } }
  near(s) { return this.buckets[Math.min(this.bn - 1, Math.floor(this.mod(s) / 40))]; }
  diff(a, b) { return a - b; }
  // Safe racing lines for the computer racers: the cheapest way through everything in the way, then smoothed.
  lines(n, half = 2.8) {
    const H = 8, M = Math.floor(this.len / H) + 1, out = [], G = 1, W = (s) => Math.min(44, this.get('w', s)), C = (i) => (i < 0 ? 0 : i >= M ? M - 1 : i); this.LH = H; const free = [];
    for (let i = 0; i < M; i++) { const s = i * H, w = W(s) - half - 1, c = Math.max(0, Math.floor(w / G)), a = []; for (let j = -c; j <= c; j++) { const d = j * G; let ok = true; for (const o of this.near(s)) { let q = s - o.s; if (o.s1 > o.s && q > 0) q = Math.max(0, q - (o.s1 - o.s)); const r = o.r + half; if (q * q * .35 + (d - o.d) ** 2 < r * r && Math.abs(q) < r + 6) { ok = false; break; } } if (ok) a.push(d); } free.push(a.length ? a : [0]); }
    for (let L = 0; L < n; L++) {
      const lane = (n > 1 ? L / (n - 1) * 2 - 1 : 0), aim = new Float32Array(M); for (let i = 0; i < M; i++) { const s = i * H, w = W(s) - half; aim[i] = clamp(lane * .5 + clamp(this.get('k', s + 6) * 60, -1, 1) * .5, -.92, .92) * w; } this.soft(aim, 5, 2);
      const back = []; let prev = free[0].map(() => 0), pd = free[0];
      for (let i = 1; i < M; i++) { const c = free[i], cost = new Array(c.length), bk = new Int16Array(c.length); for (let j = 0; j < c.length; j++) { let b = 1e18, bi = 0; for (let k = 0; k < pd.length; k++) { const m = Math.abs(c[j] - pd[k]); const v = prev[k] + m * m * 5 + (m > 2.4 ? 4000 * (m - 2.4) : 0); if (v < b) { b = v; bi = k; } } cost[j] = b + (c[j] - aim[i]) ** 2 * .012; bk[j] = bi; } back.push(bk); prev = cost; pd = c; }
      let j = prev.indexOf(Math.min(...prev)); const d = new Float32Array(M); for (let i = M - 1; i > 0; i--) { d[i] = free[i][j]; j = back[i - 1][j]; } d[0] = free[0][j]; const hold = Float32Array.from(d);
      for (let q = 0; q < 70; q++) { const e = Float32Array.from(d); for (let i = 0; i < M; i++) { const v = (e[C(i + 1)] + e[C(i - 1)] + e[C(i + 2)] + e[C(i - 2)]) / 4; let nv = lerp(e[i], v, .6); if (!free[i].some((f) => Math.abs(f - nv) <= G * .75)) nv = lerp(hold[i], nv, .3); d[i] = nv; } }
      const kap = new Float32Array(M); for (let i = 0; i < M; i++) kap[i] = this.get('k', i * H) + (d[C(i + 2)] - 2 * d[i] + d[C(i - 2)]) / (4 * H * H); this.soft(kap, 2, 1); out.push({ d, k: kap });
    }
    return (this.L = out);
  }
  line(L, s, n = 'd') { const a = this.L[L][n], q = this.mod(s) / this.LH, i = Math.min(a.length - 1, Math.floor(q)), f = q - i; return a[i] * (1 - f) + a[Math.min(a.length - 1, i + 1)] * f; }
}
