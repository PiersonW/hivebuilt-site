// The race course: a closed ribbon through the world. Everything (pods, walls, obstacles) lives in "track space":
// s = metres along the course, d = metres to the right of its middle. That makes hits exact and the racing smooth.
import { clamp, lerp, ss, noise, fbm, rng } from './util.js?v=21a5f73';
export const DS = 2;                                 // metres between samples
export const HOVER = 1.7;
const cat = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); };
export class Track {
  constructor(D) {
    this.D = D; const P = D.path, n = P.length, at = (i) => P[(i + n) % n], raw = [];
    for (let i = 0; i < n; i++) for (let q = 0; q < 60; q++) { const t = q / 60, u = (k) => cat(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], t), e = t * t * (3 - 2 * t); raw.push({ x: u(0), z: u(1), y: lerp(at(i)[2], at(i + 1)[2], e), w: lerp(at(i)[3], at(i + 1)[3], e), h: lerp(at(i)[4], at(i + 1)[4], e), u: i + t }); }
    let len = 0; const cum = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; len += Math.hypot(b.x - a.x, b.z - a.z); cum.push(len); }
    const N = this.N = Math.round(len / DS); this.len = N * DS; const F = () => new Float32Array(N); for (const k of ['x', 'z', 'y', 'w', 'h', 'u', 'a', 'k', 'b', 'roof', 'tx', 'tz']) this[k] = F();
    let j = 0; for (let i = 0; i < N; i++) { const s = i / N * len; while (cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % raw.length]; for (const k of ['x', 'z', 'y', 'w', 'h']) this[k][i] = lerp(a[k], b[k], t); this.u[i] = a.u + t / 60; }
    // drops and ramps: [where, height, metres long]. Above 0 is a step down as you ride
    for (const [u, hgt, l] of D.drops || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) { const q = ((i - k0 + N) % N) * DS, back = 700; this.y[i] += q < l ? hgt * (1 - ss(0, l, q)) - 0 : 0; const r = ((k0 - i + N) % N) * DS; if (r > 0 && r < back) this.y[i] += hgt * ss(back, 0, r); } }
    for (const [u, w, l] of D.narrow || []) { const k0 = this.find(u); for (let i = 0; i < N; i++) { const q = Math.min((i - k0 + N) % N, (k0 - i + N) % N) * DS; this.w[i] = lerp(w, this.w[i], ss(l / 2, l / 2 + 130, q)); } }
    this.soft(this.x, 6, 2); this.soft(this.z, 6, 2); this.soft(this.y, 8, 2);
    for (let i = 0; i < N; i++) { const p = (i + 1) % N, q = (i - 1 + N) % N; this.a[i] = Math.atan2(this.z[p] - this.z[q], this.x[p] - this.x[q]); }
    for (let i = 0; i < N; i++) { let d = this.a[(i + 1) % N] - this.a[(i - 1 + N) % N]; d = Math.atan2(Math.sin(d), Math.cos(d)); this.k[i] = d / (2 * DS); this.tx[i] = Math.cos(this.a[i]); this.tz[i] = Math.sin(this.a[i]); } this.soft(this.k, 10, 2);
    for (let i = 0; i < N; i++) this.b[i] = clamp(-this.k[i] * 62, -.36, .36); for (const [a, b] of D.flat || []) for (let i = 0; i < N; i++) this.b[i] *= clamp(Math.max(a - this.u[i], this.u[i] - b) / .25); this.soft(this.b, 14, 2);
    this.obs = []; this.spans = []; this.solid = []; this.buckets = [];
  }
  soft(a, r, times) { const N = a.length, t = new Float32Array(N); while (times--) { let s = 0; for (let i = -r; i <= r; i++) s += a[(i + N) % N]; for (let i = 0; i < N; i++) { t[i] = s / (2 * r + 1); s += a[(i + r + 1) % N] - a[(i - r + N) % N]; } a.set(t); } }
  find(u) { const n = this.D.path.length; u = (u + n) % n; let lo = 0, hi = this.N - 1; while (lo < hi) { const m = (lo + hi) >> 1; this.u[m] < u ? (lo = m + 1) : (hi = m); } return lo; }
  sAt(u) { return this.find(u) * DS; }
  mod(s) { return ((s % this.len) + this.len) % this.len; }
  // a value part way between samples
  get(n, s) { const q = this.mod(s) / DS, i = q | 0, f = q - i, a = this[n]; return a[i % this.N] * (1 - f) + a[(i + 1) % this.N] * f; }
  floor(s, d) { const w = this.get('w', s), q = Math.abs(d) / w; return this.get('y', s) + this.get('b', s) * d + (q > .5 ? 2.6 * ((q - .5) * 2) ** 3 : 0) + noise(this.mod(s) * .021, d * .03) * .35; }
  // place in the world. o gets x, z and the direction of the course
  pos(s, d, o) { const q = this.mod(s) / DS, i = (q | 0) % this.N, f = q - (q | 0), j = (i + 1) % this.N; let tx = lerp(this.tx[i], this.tx[j], f), tz = lerp(this.tz[i], this.tz[j], f); const l = Math.hypot(tx, tz); tx /= l; tz /= l; o.x = lerp(this.x[i], this.x[j], f) - tz * d; o.z = lerp(this.z[i], this.z[j], f) + tx * d; o.tx = tx; o.tz = tz; return o; }
  // obstacles: a round pillar, or a long fin from s to s1
  add(o) { o.s1 ??= o.s; this.obs.push(o); return o; }
  index() { const B = 40, n = this.bn = Math.ceil(this.len / B); this.buckets = Array.from({ length: n }, () => []); for (const o of this.obs) { const a = Math.floor((o.s - o.r - 12) / B), b = Math.floor((o.s1 + o.r + 12) / B); for (let i = a; i <= b; i++) this.buckets[((i % n) + n) % n].push(o); } }
  near(s) { return this.buckets[Math.min(this.bn - 1, Math.floor(this.mod(s) / 40))]; }
  // signed distance along the course from b to a, the short way round
  diff(a, b) { let d = this.mod(a - b); return d > this.len / 2 ? d - this.len : d; }
  // Safe racing lines for the computer pods: the cheapest way through everything in the way, then smoothed.
  lines(n, half = 5) {
    const H = 8, M = Math.round(this.len / H), out = [], G = 1.5; this.LH = this.len / M; const free = [];
    for (let i = 0; i < M; i++) { const s = i * this.LH, w = this.get('w', s) - half - 1, c = Math.floor(w / G), a = []; for (let j = -c; j <= c; j++) { const d = j * G; let ok = true; for (const o of this.near(s)) { let q = this.diff(s, o.s); if (o.s1 > o.s && q > 0) q = Math.max(0, q - (o.s1 - o.s)); const r = o.r + half; if (q * q * .35 + (d - o.d) ** 2 < r * r && Math.abs(q) < r + 8) { ok = false; break; } } if (ok) a.push(d); } free.push(a.length ? a : [0]); }
    for (let L = 0; L < n; L++) {
      const lane = (n > 1 ? L / (n - 1) * 2 - 1 : 0), aim = new Float32Array(M); for (let i = 0; i < M; i++) { const s = i * this.LH, w = this.get('w', s) - half; aim[i] = clamp(lane * .42 + clamp(this.get('k', s + 10) * 170, -1, 1) * .6, -.92, .92) * w; } this.soft(aim, 5, 2);
      const T = M + 120, back = []; let prev = free[0].map(() => 0), pd = free[0];
      for (let i = 1; i < T; i++) { const c = free[i % M], cost = new Array(c.length), bk = new Int16Array(c.length); for (let j = 0; j < c.length; j++) { let b = 1e18, bi = 0; for (let k = 0; k < pd.length; k++) { const m = Math.abs(c[j] - pd[k]); const v = prev[k] + m * m * 5 + (m > 3.2 ? 4000 * (m - 3.2) : 0); if (v < b) { b = v; bi = k; } } cost[j] = b + (c[j] - aim[i % M]) ** 2 * .012; bk[j] = bi; } back.push(bk); prev = cost; pd = c; }
      let j = prev.indexOf(Math.min(...prev)); const d = new Float32Array(M); for (let i = T - 1; i > 0; i--) { d[i % M] = free[i % M][j]; j = back[i - 1][j]; } const hold = Float32Array.from(d);
      for (let q = 0; q < 140; q++) { const e = Float32Array.from(d); for (let i = 0; i < M; i++) { const v = (e[(i + 1) % M] + e[(i - 1 + M) % M] + e[(i + 2) % M] + e[(i - 2 + M) % M]) / 4; let nv = lerp(e[i], v, .6); if (!free[i].some((f) => Math.abs(f - nv) <= G * .75)) nv = lerp(hold[i], nv, .3); d[i] = nv; } }
      const kap = new Float32Array(M); for (let i = 0; i < M; i++) kap[i] = this.get('k', i * this.LH) + (d[(i + 2) % M] - 2 * d[i] + d[(i - 2 + M) % M]) / (4 * this.LH * this.LH); this.soft(kap, 2, 1); out.push({ d, k: kap });
    }
    return (this.L = out);
  }
  line(L, s, n = 'd') { const a = this.L[L][n], M = a.length, q = this.mod(s) / this.LH, i = Math.floor(q), f = q - i; return a[i % M] * (1 - f) + a[(i + 1) % M] * f; }
}
