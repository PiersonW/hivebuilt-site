// Shapes the land for one route: a height for every 6 m square, plus where the walls block the sun.
import * as THREE from 'three';
import { clamp, lerp, ss, noise, fbm } from './util.js?v=5b3b5c8';
import { trace, frac, DS } from './routes.js?v=5b3b5c8';
import { G } from './shade.js?v=5b3b5c8';
export const CELL = 6;
export class World {
  constructor(R) { this.R = R; this.T = trace(R); }
  async build(tick) {
    const { R, T } = this, n = T.n, P = 780; let x0 = 1e9, x1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); }
    const CH = 48 * CELL; x0 = Math.floor((x0 - P) / CH) * CH; const nx = Math.ceil((x1 + P - x0) / CH) * 48 + 1; const z0 = Math.floor((T.z[n - 1] - 300) / CH) * CH, nz = Math.ceil((500 - z0) / CH) * 48 + 1;
    Object.assign(this, { x0, z0, nx, nz }); const D = new Float32Array(nx * nz).fill(1e6), K = new Uint16Array(nx * nz);
    // nearest point of the route for every square
    const Rr = 560, rc = Math.ceil(Rr / CELL); for (let k = 0; k < n; k += 2) { const px = T.x[k], pz = T.z[k], ci = Math.round((px - x0) / CELL), cj = Math.round((pz - z0) / CELL); for (let j = Math.max(0, cj - rc); j <= Math.min(nz - 1, cj + rc); j++) { const dz = z0 + j * CELL - pz, o = j * nx; for (let i = Math.max(0, ci - rc); i <= Math.min(nx - 1, ci + rc); i++) { const dx = x0 + i * CELL - px, d = dx * dx + dz * dz; if (d < D[o + i]) { D[o + i] = d; K[o + i] = k; } } } }
    await tick(.2);
    // smoothed height of the land along z, for everything far from the canyon
    const E = new Float32Array(nz); let k = n - 1; for (let j = 0; j < nz; j++) { const z = z0 + j * CELL; while (k > 0 && T.z[k] < z) k--; E[j] = T.y[k]; } const r = 55, E2 = new Float32Array(nz); for (let p = 0; p < 2; p++) { const s = p ? E2 : E, o = p ? E : E2; let a = 0; const at = (i) => s[clamp(i, 0, nz - 1)]; for (let i = -r; i <= r; i++) a += at(i); for (let i = 0; i < nz; i++) { o[i] = a / (2 * r + 1); a += at(i + r + 1) - at(i - r); } } this.E = E;
    this.pillars = R.haz.filter((h) => h[0] === 'pillar').map(([, f, off, rad]) => { const q = frac(T, f), a = T.a[q]; return { x: T.x[q] + Math.cos(a) * off, z: T.z[q] + Math.sin(a) * off, r: rad, y: T.y[q] + R.ceil * 1.25, k: q, off }; });
    const H = this.H = new Float32Array(nx * nz), F = this.F = new Float32Array(nx * nz), tk = T.mark.target, tx = T.x[tk], tz = T.z[tk], ty = T.y[tk]; this.target = new THREE.Vector3(tx, ty, tz);
    for (let j = 0; j < nz; j++) { const z = z0 + j * CELL, o = j * nx; for (let i = 0; i < nx; i++) { const x = x0 + i * CELL, d2 = D[o + i]; let fy = E[j], w = 100, d = 620, rv = 0, q = -1; if (d2 < Rr * Rr) { q = K[o + i]; const a = T.a[q], dx = x - T.x[q], dz = z - T.z[q], t = clamp(dx * Math.sin(a) - dz * Math.cos(a), -8, 8); fy = T.y[q] + T.g[q] * t; d = Math.sqrt(Math.max(0, d2 - t * t)); w = T.w[q]; rv = q < T.mark.climb - 30 ? R.river : R.river * clamp((T.mark.climb - q) / 30); }
      F[o + i] = fy; H[o + i] = this.shape(x, z, d, fy, w, E[j], rv, tx, tz, ty); }
      if (j % 220 === 0) await tick(.2 + .6 * j / nz); }
    await tick(.8); this.light(); await tick(1);
  }
  shape(x, z, d, F, w, E, rv, tx = 0, tz = 1e6, ty = 0) {
    const R = this.R, sd = R.seed * 17.3, X = x + sd * 9, Z = z - sd * 5, big = fbm(X * .0016, Z * .0016, 3);
    const warp = (fbm(X * .011, Z * .011, 3) * 46 + Math.abs(noise(X * .034, Z * .034)) * 16) - 12, dd = d + clamp(warp, -26, 60) * ss(20, 90, d), out = Math.max(0, dd - w);
    let u = clamp(out / (R.wallW * (1 + big * .8))); const st = R.steps + noise(X * .003, Z * .003) * 1.2, us = u * st, ff = us - Math.floor(us); u = lerp(u * u * (3 - 2 * u) * .4 + u * .6, (Math.floor(us) + ss(.12, .62, ff)) / st, R.step * ss(0, .1, u)); u = clamp(u);
    const base = E + (F - E) * (1 - ss(w + 120, w + 520, d)), far = ss(60, 460, out); let m = 0;
    if (R.mtn === 'peaks') { let a = .5, f = .00085; for (let i = 0; i < 6; i++) { const q = 1 - Math.abs(noise(X * f + i * 7, Z * f - i * 3)); m += a * q * q; a *= .5; f *= 2.05; } m = Math.pow(clamp((m - .28) * 1.45), 1.5) * R.mAmp; }
    else if (R.mtn === 'mesa') { const q = clamp(fbm(X * .0021, Z * .0021, 4) * 1.9 + .35), t = q * 4, tf = t - Math.floor(t); m = (Math.floor(t) + ss(.15, .5, tf)) / 4 * R.mAmp + fbm(X * .02, Z * .02, 3) * 9; }
    else { const q = noise(X * .0066, Z * .0066) * .7 + noise(X * .013, Z * .013) * .45; m = ss(.02, .42, q) * R.mAmp + fbm(X * .012, Z * .012, 3) * 34; }
    const top = base + R.depth * (1 + big * .45) + m * far + fbm(X * .013, Z * .013, 3) * 16 * ss(0, 60, out);
    const tal = Math.max(0, (dd - w * .55) / (w * .45)); let floor = F + Math.min(tal, 1.4) ** 2 * 15 + (fbm(X * .012, Z * .012, 4) * 9 + 2) * ss(8, 60, d);
    if (rv > 0) { const b = rv > 500 ? -13 : lerp(-7, 0, ss(rv * .72, rv * 1.12, d + noise(X * .02, Z * .02) * rv * .18)); floor = rv > 500 ? F + b + tal * tal * 11 : lerp(floor, F - 7, b / -7); if (rv <= 500) floor = Math.max(floor, F - 7); }
    const td = Math.hypot(x - tx, z - tz); floor = lerp(ty, floor, ss(130, 210, td));
    let h = lerp(floor, Math.max(top, floor), u);
    for (const p of this.pillars) { const e = Math.hypot(x - p.x, z - p.z); if (e < p.r * 2.6) { const rr = e * (1 + noise(x * .05, z * .05) * .22), k = 1 - ss(p.r * .72, p.r * 1.25, rr), f2 = ss(p.r * 2.4, p.r, rr) * 12; h = Math.max(h, h + f2 * (1 - k), lerp(h, p.y + noise(x * .06, z * .06) * 9, k)); } }
    return h;
  }
  // which height the sunlight reaches down to, how enclosed each spot is, and the canyon floor level
  light() {
    const { nx, nz, H, F, R } = this, S = new Float32Array(nx * nz), s = new THREE.Vector3(...R.look.sun).normalize(); this.sun = s; const hx = s.x, hz = s.z, major = Math.abs(hx) > Math.abs(hz) ? 0 : 1, m = Math.max(Math.abs(hx), Math.abs(hz)), sx = hx / m, sz = hz / m, drop = CELL * s.y / m;
    const get = (i, j) => { if (i < 0 || j < 0 || i > nx - 1.001 || j > nz - 1.001) return -4000; const a = i | 0, b = j | 0, u = i - a, w = j - b, o = b * nx + a, f = (k) => Math.max(H[k], S[k]); return major ? lerp(f(o), f(o + 1), u) : lerp(f(o), f(o + nx), w); };
    if (major) { const st = sz > 0 ? -1 : 1; for (let j = sz > 0 ? nz - 1 : 0; j >= 0 && j < nz; j += st) for (let i = 0; i < nx; i++) S[j * nx + i] = get(i + sx, j + sz) - drop; } else { const st = sx > 0 ? -1 : 1; for (let i = sx > 0 ? nx - 1 : 0; i >= 0 && i < nx; i += st) for (let j = 0; j < nz; j++) S[j * nx + i] = get(i + sx, j + sz) - drop; }
    const c = 8, bx = Math.ceil(nx / c) + 1, bz = Math.ceil(nz / c) + 1; let B = new Float32Array(bx * bz); for (let j = 0; j < bz; j++) for (let i = 0; i < bx; i++) B[j * bx + i] = H[Math.min(nz - 1, j * c) * nx + Math.min(nx - 1, i * c)]; for (let p = 0; p < 2; p++) { const o = new Float32Array(B.length); for (let j = 0; j < bz; j++) for (let i = 0; i < bx; i++) { let a = 0, q = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { a += B[clamp(j + y, 0, bz - 1) * bx + clamp(i + x, 0, bx - 1)]; q++; } o[j * bx + i] = a / q; } B = o; }
    const d = new Uint16Array(nx * nz * 4), hf = THREE.DataUtils.toHalfFloat; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, u = i / c, w = j / c, a = u | 0, b = w | 0, p = b * bx + a, q = lerp(lerp(B[p], B[p + 1], u - a), lerp(B[p + bx], B[p + bx + 1], u - a), w - b), ao = clamp(1 - (q - H[o]) / 150, .26, 1); d[o * 4] = hf(H[o]); d[o * 4 + 1] = hf(Math.max(S[o], H[o] - 90)); d[o * 4 + 2] = hf(ao); d[o * 4 + 3] = hf(F[o]); }
    const t = this.tex = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; G.uField.value = t; G.uFieldR.value.set(this.x0 - CELL / 2, this.z0 - CELL / 2, 1 / (nx * CELL), 1 / (nz * CELL)); this.S = S;
  }
  h(x, z) { const { nx, nz, H } = this, u = (x - this.x0) / CELL, w = (z - this.z0) / CELL; if (u < 0 || w < 0 || u >= nx - 1 || w >= nz - 1) return this.far(x, z); const i = u | 0, j = w | 0, o = j * nx + i, a = u - i, b = w - j; return lerp(lerp(H[o], H[o + 1], a), lerp(H[o + nx], H[o + nx + 1], a), b); }
  far(x, z) { const j = clamp(Math.round((z - this.z0) / CELL), 0, this.nz - 1); return this.shape(x, z, 620, this.E[j], 100, this.E[j], 0); }
  lit(x, y, z) { const i = clamp(Math.round((x - this.x0) / CELL), 0, this.nx - 1), j = clamp(Math.round((z - this.z0) / CELL), 0, this.nz - 1); return y > this.S[j * this.nx + i]; }
  // where along the route a point is; k0 is the last answer (keeps it quick)
  near(x, z, k0 = -1, span = 60) { const T = this.T, a = k0 < 0 ? 0 : Math.max(0, k0 - span), b = k0 < 0 ? T.n - 1 : Math.min(T.n - 1, k0 + span); let m = 1e18, q = a; for (let k = a; k <= b; k++) { const d = (T.x[k] - x) ** 2 + (T.z[k] - z) ** 2; if (d < m) { m = d; q = k; } } const A = T.a[q], dx = x - T.x[q], dz = z - T.z[q], t = clamp(dx * Math.sin(A) - dz * Math.cos(A), -9, 9); return { k: q, s: q + t / DS, off: dx * Math.cos(A) + dz * Math.sin(A), floor: T.y[q] + T.g[q] * t, w: T.w[q], ceil: T.c[q] }; }
  at(k, off = 0, up = 0, v = new THREE.Vector3()) { const T = this.T; k = clamp(k, 0, T.n - 1.01); const i = k | 0, f = k - i, a = lerp(T.a[i], T.a[i + 1], f); return v.set(lerp(T.x[i], T.x[i + 1], f) + Math.cos(a) * off, lerp(T.y[i], T.y[i + 1], f) + up, lerp(T.z[i], T.z[i + 1], f) + Math.sin(a) * off); }
  dispose() { this.tex.dispose(); }
}
