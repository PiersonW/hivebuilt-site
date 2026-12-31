// The river: an open ribbon through the world, from one lake up to the next. Everything (jets, banks, rocks) lives in
// "river space": s = metres up the river, d = metres to the right of its middle. The race runs from s = s0 to s = s1.
// The world is drawn at three units to a real metre, so "metres" here are really game units.
import { clamp, lerp, ss } from './util.js?v=af11144';
export const DS = 2;                                 // metres between samples
export const HOVER = .9;
const SIZE = 1.3;                                     // stretches the maps in tracks.js to a race of about two minutes
export const LAKE = 560;                             // how far the start and finish lines are from the ends of the lakes
const cat = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); };
export class Track {
  constructor(D) {
    this.D = D; const P = D.path.map((q) => [q[0] * SIZE, q[1] * SIZE, ...q.slice(2)]), n = P.length, raw = [], at = (i) => (i < 0 ? P[0].map((v, k) => (k < 2 ? 2 * v - P[1][k] : v)) : i >= n ? P[n - 1].map((v, k) => (k < 2 ? 2 * v - P[n - 2][k] : v)) : P[i]);
    for (let i = 0; i < n - 1; i++) for (let q = 0; q < 60; q++) { const t = q / 60, u = (k) => cat(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], t), e = t * t * (3 - 2 * t); raw.push({ x: u(0), z: u(1), y: lerp(at(i)[2], at(i + 1)[2], t), w: lerp(at(i)[3], at(i + 1)[3], e), h: lerp(at(i)[4], at(i + 1)[4], e), u: i + t }); }
    const cum = [0]; let len = 0; for (let i = 0; i < raw.length - 1; i++) { len += Math.hypot(raw[i + 1].x - raw[i].x, raw[i + 1].z - raw[i].z); cum.push(len); }
    const N = this.N = Math.floor(len / DS); this.len = (N - 1) * DS; const F = () => new Float32Array(N); for (const k of ['x', 'z', 'y', 'w', 'h', 'u', 'a', 'k', 'b', 'roof', 'tx', 'tz', 'r', 'g']) this[k] = F();
    let j = 0; for (let i = 0; i < N; i++) { const s = i * DS; while (j < raw.length - 2 && cum[j + 1] < s) j++; const t = clamp((s - cum[j]) / (cum[j + 1] - cum[j])), a = raw[j], b = raw[j + 1]; for (const k of ['x', 'z', 'y', 'w', 'h', 'u']) this[k][i] = lerp(a[k], b[k], t); }
    // a chute: the water steps up, and the crest throws you into the air. The river below it runs lower for a while
    for (const [u, up, l] of D.chutes || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) { const q = (i - k0) * DS; if (q < 0) this.y[i] -= up * ss(-700, 0, q); else if (q < l) this.y[i] -= up * (1 - ss(0, l, q)); } }
    for (const [u, w, l] of D.narrow || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) this.w[i] = lerp(w, this.w[i], ss(l / 2, l / 2 + 130, Math.abs(i - k0) * DS)); }
    for (const [u, l, k] of D.rapids || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) { const q = Math.abs(i - k0) * DS; if (q < l / 2 + 60) this.r[i] = Math.max(this.r[i], k * ss(l / 2 + 60, l / 2 - 60, q)); } }
    this.soft(this.x, 6, 2); this.soft(this.z, 6, 2); this.soft(this.y, 6, 2); for (let i = 0; i < N; i++) { const e = Math.min(i, N - 1 - i) * DS; if (e < 190) this.w[i] = Math.max(3, this.w[i] * Math.sqrt(1 - ((190 - e) / 190) ** 2)); }      // round ends to the lakes
    for (let i = 0; i < N; i++) { const p = Math.min(N - 1, i + 1), q = Math.max(0, i - 1); this.a[i] = Math.atan2(this.z[p] - this.z[q], this.x[p] - this.x[q]); this.g[i] = (this.y[p] - this.y[q]) / ((p - q) * DS); }
    for (let i = 0; i < N; i++) { const p = Math.min(N - 1, i + 1), q = Math.max(0, i - 1); let d = this.a[p] - this.a[q]; d = Math.atan2(Math.sin(d), Math.cos(d)); this.k[i] = d / ((p - q) * DS); this.tx[i] = Math.cos(this.a[i]); this.tz[i] = Math.sin(this.a[i]); } this.soft(this.k, 10, 2);
    for (let i = 0; i < N; i++) this.b[i] = clamp(-this.k[i] * 26, -.09, .09); this.soft(this.b, 14, 2);
    this.s0 = LAKE; this.s1 = this.len - LAKE; this.run = this.s1 - this.s0; this.t = 0; this.obs = []; this.spans = []; this.buckets = [];
  }
  soft(a, r, times) { const N = a.length, t = new Float32Array(N), A = (i) => a[i < 0 ? 0 : i >= N ? N - 1 : i]; while (times--) { let s = 0; for (let i = -r; i <= r; i++) s += A(i); for (let i = 0; i < N; i++) { t[i] = s / (2 * r + 1); s += A(i + r + 1) - A(i - r); } a.set(t); } }
  find(u) { let lo = 0, hi = this.N - 1; while (lo < hi) { const m = (lo + hi) >> 1; this.u[m] < u ? (lo = m + 1) : (hi = m); } return lo; }
  sAt(u) { return this.find(u) * DS; }
  mod(s) { return clamp(s, 0, this.len); }
  idx(s) { return Math.floor(this.mod(s) / DS); }
  // a value part way between samples
  get(n, s) { const q = this.mod(s) / DS, i = q | 0, f = q - i, a = this[n]; return a[i] * (1 - f) + a[Math.min(this.N - 1, i + 1)] * f; }
  inSpan(s, pad = 0) { return this.spans.find((q) => s > q.s - pad && s < q.s + q.len + pad); }
  // waves on top of the water. river.js has the same sums for the picture: change both together. They depend only on place
  // and race time, so everybody online meets the same waves
  wave(s, d, t = this.t) { const r = this.get('r', s), w = this.get('w', s), e = 1 - .65 * Math.min(1, (d / w) ** 4); return e * (r * (1.25 * Math.sin(s * .082 + 1.4 * Math.sin(d * .055)) + .62 * Math.sin(s * .173 + d * .105 + t * 1.3) + .5 * Math.sin(s * .121 - d * .16 + t * 1.7)) + .20 * Math.sin(s * .05 + d * .09 + t * 1.1) + .13 * Math.sin(s * .12 - d * .06 + t * 1.6)); }
  floor(s, d) { return this.get('y', s) + this.get('b', s) * d + this.wave(s, d); }
  still(s, d) { return this.get('y', s) + this.get('b', s) * d; }
  bed(s, d) { const q = d / this.get('w', s); return this.still(s, d) - 2.4 - 6 * Math.max(0, 1 - q * q); }
  // how hard the river pushes back: strongest in the rapids and along the outside of bends, weakest near the inside bank
  flow(s, d) { const q = clamp(d / this.get('w', s), -1, 1), c = clamp(-this.get('k', s) * 130, -.55, .55), lake = clamp(Math.min(s - this.s0, this.s1 - s) / 400 + .1); return (this.D.look.flow + 13 * this.get('r', s)) * (1 - .72 * Math.min(1, (q - c) ** 2)) * lake; }
  // place in the world. o gets x, z and the direction of the river
  pos(s, d, o) { const m = this.mod(s), over = s - m, q = m / DS, i = q | 0, f = q - i, j = Math.min(this.N - 1, i + 1); let tx = lerp(this.tx[i], this.tx[j], f), tz = lerp(this.tz[i], this.tz[j], f); const l = Math.hypot(tx, tz); tx /= l; tz /= l; o.x = lerp(this.x[i], this.x[j], f) - tz * d + tx * over; o.z = lerp(this.z[i], this.z[j], f) + tx * d + tz * over; o.tx = tx; o.tz = tz; return o; }
  // obstacles: something round, or something long from s to s1. hi: how high it stands out of the water. out: which way is clear
  add(o) { o.s1 ??= o.s; o.hi ??= 99; this.obs.push(o); return o; }
  index() { const B = 40, n = this.bn = Math.ceil(this.len / B) + 1; this.buckets = Array.from({ length: n }, () => []); for (const o of this.obs) { const a = Math.max(0, Math.floor((o.s - o.r - 12) / B)), b = Math.min(n - 1, Math.floor((o.s1 + o.r + 12) / B)); for (let i = a; i <= b; i++) this.buckets[i].push(o); } }
  near(s) { return this.buckets[Math.min(this.bn - 1, Math.floor(this.mod(s) / 40))]; }
  diff(a, b) { return a - b; }
  // Safe racing lines for the computer racers: the cheapest way through everything in the way, then smoothed.
  lines(n, half = 5) {
    const H = 8, M = Math.floor(this.len / H) + 1, out = [], G = 1.5, W = (s) => Math.min(44, this.get('w', s)), C = (i) => (i < 0 ? 0 : i >= M ? M - 1 : i); this.LH = H; const free = [];
    for (let i = 0; i < M; i++) { const s = i * H, w = W(s) - half - 1, c = Math.max(0, Math.floor(w / G)), a = []; for (let j = -c; j <= c; j++) { const d = j * G; let ok = true; for (const o of this.near(s)) { let q = s - o.s; if (o.s1 > o.s && q > 0) q = Math.max(0, q - (o.s1 - o.s)); const r = o.r + half; if (q * q * .35 + (d - o.d) ** 2 < r * r && Math.abs(q) < r + 8) { ok = false; break; } } if (ok) a.push(d); } free.push(a.length ? a : [0]); }
    for (let L = 0; L < n; L++) {
      const lane = (n > 1 ? L / (n - 1) * 2 - 1 : 0), aim = new Float32Array(M); for (let i = 0; i < M; i++) { const s = i * H, w = W(s) - half; aim[i] = clamp(lane * .42 + clamp(this.get('k', s + 10) * 170, -1, 1) * .6, -.92, .92) * w; } this.soft(aim, 5, 2);
      const back = []; let prev = free[0].map(() => 0), pd = free[0];
      for (let i = 1; i < M; i++) { const c = free[i], cost = new Array(c.length), bk = new Int16Array(c.length); for (let j = 0; j < c.length; j++) { let b = 1e18, bi = 0; for (let k = 0; k < pd.length; k++) { const m = Math.abs(c[j] - pd[k]); const v = prev[k] + m * m * 5 + (m > 3.2 ? 4000 * (m - 3.2) : 0); if (v < b) { b = v; bi = k; } } cost[j] = b + (c[j] - aim[i]) ** 2 * .012; bk[j] = bi; } back.push(bk); prev = cost; pd = c; }
      let j = prev.indexOf(Math.min(...prev)); const d = new Float32Array(M); for (let i = M - 1; i > 0; i--) { d[i] = free[i][j]; j = back[i - 1][j]; } d[0] = free[0][j]; const hold = Float32Array.from(d);
      for (let q = 0; q < 140; q++) { const e = Float32Array.from(d); for (let i = 0; i < M; i++) { const v = (e[C(i + 1)] + e[C(i - 1)] + e[C(i + 2)] + e[C(i - 2)]) / 4; let nv = lerp(e[i], v, .6); if (!free[i].some((f) => Math.abs(f - nv) <= G * .75)) nv = lerp(hold[i], nv, .3); d[i] = nv; } }
      const kap = new Float32Array(M); for (let i = 0; i < M; i++) kap[i] = this.get('k', i * H) + (d[C(i + 2)] - 2 * d[i] + d[C(i - 2)]) / (4 * H * H); this.soft(kap, 2, 1); out.push({ d, k: kap });
    }
    return (this.L = out);
  }
  line(L, s, n = 'd') { const a = this.L[L][n], q = this.mod(s) / this.LH, i = Math.min(a.length - 1, Math.floor(q)), f = q - i; return a[i] * (1 - f) + a[Math.min(a.length - 1, i + 1)] * f; }
}
