// Car bodies with real curves. A body is an outline seen from above (a rounded rectangle), walls that rise from
// the sill to the shoulder with the wheel arches cut out, a lid (bonnet, deck) that follows the side profile, and
// a cabin of glass with painted pillars and roof. Lights, grilles, doors and trim are patches laid on the walls,
// so they follow the curves. Everything is in metres, facing +z, and gets merged by material in models.js.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** A smooth curve through [x, y] points (never overshoots). */
export function curve(P) {
  const n = P.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) { const a = d[i - 1] ?? d[i], b = d[i] ?? d[i - 1]; m.push(a * b <= 0 ? 0 : 2 * a * b / (a + b)); }
  return (x) => { if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * P[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * P[i + 1][1] + (b - a) * h * m[i + 1]; };
}

/** A sheet from a grid of points [row][col] = [x, y, z]; faces away from the middle of the car. */
export function sheet(rows, mat, mid = 0.6, flip = 0) {
  const R = rows.length, C = rows[0].length, p = new Float32Array(R * C * 3), uv = new Float32Array(R * C * 2), ix = [];
  rows.forEach((r, i) => r.forEach((q, j) => { const k = i * C + j; p.set(q, k * 3); uv[k * 2] = j / (C - 1); uv[k * 2 + 1] = i / (R - 1); }));
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) { const a = i * C + j; ix.push(a, a + 1, a + C, a + 1, a + C + 1, a + C); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal.array; let s = 0; for (let k = 0; k < p.length; k += 3) s += N[k] * p[k] + N[k + 1] * (p[k + 1] - mid) + N[k + 2] * p[k + 2] * 0.5;
  if (flip ? flip < 0 : s < 0) { for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; g.setIndex(ix); for (let k = 0; k < N.length; k++) N[k] = -N[k]; }
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}

export class Shell {
  /** L, W: size. n: how square the corners are (4 round .. 10 boxy). top: [[z, y]..] the shoulder / bonnet line.
   *  bot: sill height. wheels: [[z, R]..]. z: where the middle is. */
  constructor({ L, W, n = 5, top, bot = 0.28, tuck = 0.06, crown = 0.04, inset = 0.09, wheels = [], z = 0, arch = 1.16, lift = 0.05, edge = 0.2, dome = 0 }) {
    Object.assign(this, { H: L / 2, W: W / 2, n, bot, tuck, crown, inset, wheels, z, arch, lift, edge, dome }); this.topAt = typeof top === 'number' ? () => top : curve(top);
    // the outline, from the middle of the nose round the left side to the middle of the tail
    const S = new Set(), E = this.H * 0.93; const side = []; const zs = 34;
    for (let i = 0; i <= zs; i++) side.push(E - 2 * E * i / zs);
    for (const [wz, R] of wheels) { const a = R * arch + 0.02, c = wz - z; for (let k = 0; k <= 14; k++) side.push(c + a * Math.cos(Math.PI * k / 14)); side.push(c + a + 0.0015, c - a - 0.0015); }
    side.sort((a, b) => b - a); const pts = [], xE = this.xAt(E);
    for (let i = 0; i < 12; i++) { const x = xE * i / 12; pts.push([x, this.zAt(x)]); }
    let last = 9; for (const q of side) { if (Math.abs(q) > E || (last - q < 0.0012)) continue; last = q; pts.push([this.xAt(q), q]); }
    for (let i = 11; i >= 0; i--) { const x = xE * i / 12; pts.push([x, -this.zAt(x)]); }
    let u = 0; this.O = pts.map(([x, q], i) => { if (i) u += Math.hypot(x - pts[i - 1][0], q - pts[i - 1][1]); return { x, z: q, u }; }); this.U = u;
  }
  xAt(q, d = 0) { const t = Math.min(1, Math.abs(q) / (this.H - d)); return (this.W - d) * (1 - t ** this.n) ** (1 / this.n); }
  zAt(x) { const t = Math.min(1, Math.abs(x) / this.W); return this.H * (1 - t ** this.n) ** (1 / this.n); }
  /** A place on the outline u metres round from the nose: [x, z, normal x, normal z] (left side). */
  at(u) {
    const O = this.O; let a = 0, b = O.length - 1; while (b - a > 1) { const m = (a + b) >> 1; O[m].u <= u ? a = m : b = m; }
    const t = clamp((u - O[a].u) / (O[b].u - O[a].u || 1), 0, 1), x = lerp(O[a].x, O[b].x, t), q = lerp(O[a].z, O[b].z, t);
    let nx = (Math.abs(x) / this.W) ** (this.n - 1) / this.W, nz = Math.sign(q) * (Math.abs(q) / this.H) ** (this.n - 1) / this.H; const l = Math.hypot(nx, nz) || 1; return [x, q, nx / l, nz / l];
  }
  uZ(q) { const O = this.O; for (let i = 0; i < O.length; i++) if (O[i].z <= q) { if (!i) return 0; const a = O[i - 1], b = O[i]; return lerp(a.u, b.u, (a.z - q) / (a.z - b.z || 1)); } return this.U; }
  off(t) { return -(t < 0.35 ? this.tuck * ((0.35 - t) / 0.35) ** 2 : t > 1 - this.edge ? this.inset * (1 - Math.sqrt(1 - ((t - 1 + this.edge) / this.edge) ** 2 * 0.999)) + 0.012 * (t - 0.35) : 0.012 * (t - 0.35)); }
  sill(q) { return this.bot + this.lift * ss(this.H * 0.75, this.H, Math.abs(q)); }
  /** A point on the wall: u round the outline, y up, out metres proud of it. sd: 1 left, -1 right. */
  wall(u, y, out = 0, sd = 1) { const [x, q, nx, nz] = this.at(u), T = this.topAt(q), t = clamp((y - this.bot) / (T - this.bot), 0, 1), o = this.off(t) + out; return [(x + nx * o) * sd, y, q + nz * o + this.z]; }

  body(paint, { lid = true, dark, liners = true } = {}) {
    const out = [], M = 13;
    for (const sd of [1, -1]) {
      const rows = this.O.map((o) => { let yb = this.sill(o.z); for (const [wz, R] of this.wheels) { const a = R * this.arch + 0.02, d = o.z + this.z - wz; if (Math.abs(d) <= a + 0.0005) yb = Math.max(yb, R + Math.sqrt(Math.max(0, a * a - d * d))); } const T = this.topAt(o.z), r = []; yb = Math.min(yb, T - 0.05); for (let j = 0; j < M; j++) { const k = j / (M - 1), y = lerp(yb, T, 1 - (1 - k) ** 1.5); r.push(this.wall(o.u, y, 0, sd)); } return r; });
      out.push(sheet(rows, paint, 0.6, 0));
      if (liners && dark) for (const [wz, R] of this.wheels) {       // the lip and the dark inside of each arch
        const a = R * this.arch + 0.02, lip = [], inn = []; for (let k = 0; k <= 18; k++) { const an = -0.2 + (Math.PI + 0.4) * k / 18, q = wz + a * Math.cos(an), y = Math.max(this.bot, R + a * Math.sin(an)), u = this.uZ(clamp(q - this.z, -this.H * 0.98, this.H * 0.98)), p = this.wall(u, y, 0, sd); lip.push([[p[0] + sd * 0.012, y, q], [p[0] - sd * 0.06, y, q]]); inn.push([[p[0] - sd * 0.055, y, q], [sd * 0.45, y, q]]); }
        out.push(sheet(lip, paint, R, 0), sheet(inn, dark, R, 0)); const L = out[out.length - 1]; L.geometry.scale(1, 1, 1); flip(L.geometry); flip(out[out.length - 2].geometry);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(a, 20, 0, Math.PI), dark); disc.rotation.y = sd * Math.PI / 2; disc.position.set(sd * 0.46, R, wz); out.push(disc); const lo = new THREE.Mesh(new THREE.PlaneGeometry(a * 2, Math.max(0.05, R - this.bot)), dark); lo.rotation.y = sd * Math.PI / 2; lo.position.set(sd * 0.46, (R + this.bot) / 2, wz); out.push(lo);
      }
    }
    if (lid) {        // spans from one wall's top edge to the other's, so there's never a gap
      const C = 13, rows = []; let last = null; this.O.forEach((o, i) => { const [x, , z] = this.wall(o.u, this.topAt(o.z)); if (last && i < this.O.length - 1 && Math.hypot(x - last[0], z - last[1]) < 0.045) return; last = [x, z]; const e = Math.min(1, x / (this.W - this.inset)) ** 2, y = this.topAt(o.z), q = z - this.z; rows.push(Array.from({ length: C }, (_, j) => { const t = -1 + 2 * j / (C - 1); return [x * t, y + this.crown * (1 - t * t) * e + this.dome * ss(0.62, 0.5, Math.abs(t)) * ss(0, 0.5, q) * ss(this.H, this.H * 0.8, q), z]; })); }); out.push(sheet(rows, paint, 0, 0)); }
    if (dark) { const f = []; for (let i = 0; i <= 12; i++) { const q = this.H * 0.97 * (1 - 2 * i / 12), w = this.wheels.some(([wz, R]) => Math.abs(q + this.z - wz) < R * this.arch + 0.05) ? 0.46 : Math.max(0.1, this.xAt(q) - this.tuck - 0.01); f.push([[-w, this.sill(q) + 0.02, q + this.z], [w, this.sill(q) + 0.02, q + this.z]]); } out.push(sheet(f, dark, 5)); }
    return out;
  }
  /** On the lid: q along the car, s across (-1..1). */
  lidP(q, s, up = 0) { const w = this.xAt(q, this.inset), x = w * s, e = 1 - ss(this.H * 0.8, this.H, Math.abs(q)); return [x, this.topAt(q) + this.crown * (1 - s * s) * (0.35 + 0.65 * e) + this.dome * ss(0.62, 0.5, Math.abs(s)) * ss(0, 0.5, q) * e + up, q + this.z]; }
  /** Lay a patch on the wall between u0..u1 and y0..y1 (both sides). y1 may be a function of k (0..1 along). */
  patch(mat, u0, u1, y0, y1, out = 0.008, { sides = [1, -1], nu = 10, nv = 4, round = 0 } = {}) {
    const f = (v, k) => typeof v === 'function' ? v(k) : v;
    return sides.map((sd) => { const rows = []; for (let i = 0; i <= nu; i++) { const k = i / nu, u = lerp(u0, u1, k), r = []; let a = f(y0, k), b = f(y1, k); if (round) { const e = Math.min(1, Math.min(k, 1 - k) * (u1 - u0) / round), s = (1 - Math.sqrt(1 - (1 - e) ** 2)) * Math.min(round, (b - a) / 2); a += s; b -= s; } for (let j = 0; j <= nv; j++) r.push(u < 0 ? mir(this.wall(-u, lerp(a, b, j / nv), out, sd)) : this.wall(u, lerp(a, b, j / nv), out, sd)); rows.push(r); } return sheet(rows, mat, this.bot + 0.3); });
  }
  /** A patch on the side by z (front first). */
  side(mat, za, zb, y0, y1, out, o) { return this.patch(mat, this.uZ(Math.max(za, zb) - this.z), this.uZ(Math.min(za, zb) - this.z), y0, y1, out, o); }
  /** Across the nose (or the tail), x from -w to w. */
  front(mat, w, y0, y1, out, o) { return this.patch(mat, -w, w, y0, y1, out, { ...o, sides: [1], nu: 14 }); }
  back(mat, w, y0, y1, out, o) { const m = this.patch(mat, 0, w, y0, y1, out, { ...o, nu: 7 }); for (const x of m) { const p = x.geometry.attributes.position, n = x.geometry.attributes.normal; } return this._rear(mat, 0, w, y0, y1, out, o); }
  rear(mat, u0, u1, y0, y1, out, o) { return this._rear(mat, u0, u1, y0, y1, out, o); }
  _rear(mat, u0, u1, y0, y1, out, o) { return this.patch(mat, this.U - u1, this.U - u0, y0, y1, out, o); }
  /** A door's outline and handle. */
  door(dark, trim, za, zb, y0 = this.bot + 0.06, y1 = null) {
    const w = 0.012, T = (q) => (y1 ?? this.topAt(q - this.z) - 0.03), o = { nu: 1, nv: 8 }, l = [];
    for (const q of [za, zb]) l.push(...this.side(dark, q + w / 2, q - w / 2, y0, T(q), 0.004, o)); l.push(...this.side(dark, za, zb, y0 - w / 2, y0 + w / 2, 0.004, { nu: 8, nv: 1 }));
    const h = T(zb) - 0.13; l.push(...this.side(trim, zb + 0.26, zb + 0.09, h - 0.016, h + 0.016, 0.03, { nu: 4, nv: 2, round: 0.016 })); return l;
  }
  /** Round lamp pointing out of the wall. */
  lamp(mat, u, y, r, out = 0.012) { return [1, -1].map((sd) => { const p = this.wall(u, y, out, sd), [, , nx, nz] = this.at(u), m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat); m.scale.y = 0.35; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx * sd, 0, nz)); m.position.set(...p); return m; }); }
}
const mir = (p) => { p[0] = -p[0]; return p; };
function flip(g) { const ix = [...g.index.array]; for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; g.setIndex(ix); const N = g.attributes.normal.array; for (let k = 0; k < N.length; k++) N[k] = -N[k]; }

/** The glasshouse: sits on the shell. roof: [[z, y]..] the line over the top from the back edge to the front. */
export class Canopy {
  constructor(shell, { roof, lean = 0.26, margin = 0.05, bow = 0.12, crown = 0.05, r = 0.1 }) { this.s = shell; this.roof = curve(roof); this.z0 = roof[0][0]; this.z1 = roof[roof.length - 1][0]; Object.assign(this, { lean, margin, bow, crown, r }); this.max = Math.max(...roof.map((p) => p[1])); }
  /** v: 0 the middle of the roof .. 0.5 its edge .. 0.7 the top of the side windows .. 1 their bottom. g: how proud. */
  P(z, v, g = 0) {
    const S = this.s, q = z - S.z, yb = S.topAt(q) - 0.01, hw = Math.max(0.2, S.xAt(q, S.inset) - this.margin), h = Math.max(yb + 0.004, this.roof(z)), cw = hw - (h - yb) * this.lean, r = Math.min(this.r, (h - yb) * 0.45), a = Math.abs(v), s = Math.sign(v) || 1; let x, y;
    if (a <= 0.5) { x = (cw - r) * a / 0.5; y = h + this.crown * (1 - (a / 0.5) ** 2) * Math.min(1, (h - yb) * 3); }
    else if (a <= 0.7) { const t = (a - 0.5) / 0.2 * Math.PI / 2; x = cw - r + r * Math.sin(t); y = h - r + r * Math.cos(t); }
    else { const t = (a - 0.7) / 0.3; y = lerp(h - r, yb, t); x = lerp(cw, hw, t) + 0.02 * Math.sin(Math.PI * t); }
    const k = clamp((z - (this.z0 + this.z1) / 2) / ((this.z1 - this.z0) / 2), -1, 1), l = Math.hypot(x, 0.35) || 1;
    return [(x + g * (a > 0.5 ? 1 : x / l)) * s, y + g * (a < 0.7 ? 1 : 0.15), z + this.bow * k * Math.abs(k) * (1 - Math.min(1, x / hw) ** 2)];
  }
  strip(mat, z0, z1, v0, v1, g = 0.01, nz = 10, nv = 6, both = true) { const f = (v, k) => typeof v === 'function' ? v(k) : v; return (both ? [1, -1] : [1]).map((s) => { const rows = []; for (let i = 0; i <= nz; i++) { const k = i / nz, z = lerp(z0, z1, k); rows.push(Array.from({ length: nv + 1 }, (_, j) => this.P(z, lerp(f(v0, k), f(v1, k), j / nv) * s, g))); } return sheet(rows, mat, this.s.topAt((z0 + z1) / 2 - this.s.z)); }); }
  /** zf / zr: where the roof's painted part starts (front) and ends (back); b: the door pillars; c: how wide the rear pillar is. */
  build(glass, paint, dark, { zf, zr, b = [], c = 0.12, a = 0.045, solid = 0 }) {
    const out = [], rows = []; const N = 40; for (let i = 0; i <= N; i++) { const z = lerp(this.z0, this.z1, i / N); rows.push(Array.from({ length: 29 }, (_, j) => this.P(z, -1 + 2 * j / 28))); } out.push(sheet(rows, glass, 0.8));
    out.push(...this.strip(paint, zr, zf, -0.66, 0.66, 0.012, 14, 22, false));                       // the roof
    out.push(...this.strip(paint, zf - 0.02, this.z1, 0.6 - a, 0.6 + a * 2, 0.012, 10, 3), ...this.strip(paint, this.z0, zr + 0.02, 0.6 - a, 0.6 + a * 2, 0.012, 10, 3));      // front and rear pillars
    out.push(...this.strip(dark, zr, zf, 0.655, 0.70, 0.014, 10, 1), ...this.strip(dark, this.z0, this.z1, 0.955, 1, 0.008, 20, 1));
    if (c) out.push(...this.strip(paint, zr - c, zr + c, 0.64, 1, 0.012, 4, 6)); if (solid) out.push(...this.strip(paint, this.z0, solid, 0.6, 1, 0.012, 10, 7));
    for (const z of b) out.push(...this.strip(dark, z - 0.045, z + 0.045, 0.66, 1, 0.011, 1, 6)); return out;
  }
}

/** Door mirrors. */
export function mirrors(paint, glass, x, y, z, k = 1) { const out = []; for (const s of [1, -1]) { const g = new THREE.SphereGeometry(0.115 * k, 16, 10); g.scale(1, 0.68, 0.62); const m = new THREE.Mesh(g, paint); m.position.set(s * (x + 0.1 * k), y, z); const c = new THREE.Mesh(new THREE.CircleGeometry(0.085 * k, 16).scale(1, 0.7, 1).rotateY(Math.PI), glass); c.position.set(s * (x + 0.1 * k), y, z - 0.072 * k); const a = new THREE.Mesh(new THREE.BoxGeometry(0.12 * k, 0.035, 0.06), paint); a.position.set(s * (x + 0.01), y - 0.05 * k, z); out.push(m, c, a); } return out; }

// ---------- wheels: a real tyre (rounded shoulders, tread), a spoked rim and a brake disc; shapes are shared
const CACHE = new Map();
const lathe = (pts, n = 32) => { const g = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), n); g.rotateZ(Math.PI / 2); return g; };
export function wheelGeo(R, W, style, merge) {
  const key = [R, W, style].join(); if (CACHE.has(key)) return CACHE.get(key);
  const h = W / 2, truck = style === 'truck', moto = style === 'moto', tractor = style === 'tractor', off = style === 'off', rr = R * (truck ? 0.56 : moto ? 0.72 : tractor ? 0.55 : off ? 0.52 : 0.69), b = Math.min(0.06, W * 0.18), strip = (g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
  // LatheGeometry wants the profile from one side to the other
  const T = [[rr, -h * 0.86], [rr + (R - rr) * 0.35, -h], [R - b * 1.2, -h * 0.99], [R - b * 0.35, -h * 0.9], [R, -h * 0.72]]; if (!moto) for (const x of [-0.42, 0, 0.42]) T.push([R, h * (x - 0.07)], [R - 0.014, h * (x - 0.055)], [R - 0.014, h * (x + 0.055)], [R, h * (x + 0.07)]); T.push([R, h * 0.72], [R - b * 0.35, h * 0.9], [R - b * 1.2, h * 0.99], [rr + (R - rr) * 0.35, h], [rr, h * 0.86]);
  const tyre = [strip(lathe(T, 40))]; if (off || tractor) { const n = tractor ? 20 : 22; for (let i = 0; i < n; i++) for (const s of [1, -1]) { const g = new THREE.BoxGeometry(W * 0.5, 0.05, R * (tractor ? 0.1 : 0.14)); g.rotateY(s * (tractor ? 0.5 : 0.25)); g.translate(s * W * 0.25, R + 0.005, 0); g.rotateX((i + (s > 0 ? 0 : 0.5)) / n * Math.PI * 2); tyre.push(strip(g)); } }
  const rim = [], dark = [];
  rim.push(strip(lathe([[rr * 0.93, -h * 0.8], [rr * 1.02, -h * 0.88], [rr * 1.02, -h * 0.84], [rr * 0.9, -h * 0.5], [rr * 0.88, 0], [rr * 0.9, h * 0.5], [rr * 1.02, h * 0.84], [rr * 1.02, h * 0.88], [rr * 0.93, h * 0.8], [rr * 0.86, h * 0.45], [rr * 0.84, 0], [rr * 0.86, -h * 0.45], [rr * 0.93, -h * 0.8]], 32)));
  for (const s of [1, -1]) {
    const F = h * (truck ? 0.45 : 0.72);
    if (truck || tractor) { rim.push(strip(lathe(s > 0 ? [[rr * 0.88, F * 0.6], [rr * 0.6, F], [rr * 0.34, F * 0.9], [rr * 0.3, F * 1.5], [0.001, F * 1.6]] : [[0.001, -F * 1.6], [rr * 0.3, -F * 1.5], [rr * 0.34, -F * 0.9], [rr * 0.6, -F], [rr * 0.88, -F * 0.6]], 28))); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, g = new THREE.CylinderGeometry(rr * 0.045, rr * 0.045, 0.05, 6); g.rotateZ(Math.PI / 2); g.translate(s * F * 1.0, Math.cos(a) * rr * 0.46, Math.sin(a) * rr * 0.46); rim.push(strip(g)); const o = new THREE.CylinderGeometry(rr * 0.09, rr * 0.09, 0.012, 12); o.rotateZ(Math.PI / 2); o.translate(s * (F * 0.86 + 0.012), Math.cos(a + 0.39) * rr * 0.73, Math.sin(a + 0.39) * rr * 0.73); dark.push(strip(o)); } }
    else { const n = moto ? 6 : off ? 6 : 5; for (let i = 0; i < n; i++) for (const t of moto || off ? [0] : [-0.13, 0.13]) { const g = new THREE.BoxGeometry(0.028, rr * 0.86, rr * (moto ? 0.1 : off ? 0.26 : 0.13)); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); if (y > 0) p.setX(k, p.getX(k) + s * 0.018); else p.setX(k, p.getX(k) - s * W * 0.07); if (y < 0) p.setZ(k, p.getZ(k) * 1.35); } g.computeVertexNormals(); g.translate(s * F, rr * 0.47, 0); g.rotateX(i / n * Math.PI * 2 + t); rim.push(strip(g)); } const c = new THREE.CylinderGeometry(rr * 0.2, rr * 0.24, 0.05, 18); c.rotateZ(-s * Math.PI / 2); c.translate(s * (F - W * 0.02), 0, 0); rim.push(strip(c)); const cap = new THREE.CylinderGeometry(rr * 0.11, rr * 0.11, 0.055, 14); cap.rotateZ(Math.PI / 2); cap.translate(s * (F - W * 0.015), 0, 0); dark.push(strip(cap)); }
    const d = new THREE.CylinderGeometry(rr * 0.68, rr * 0.68, 0.02, 26); d.rotateZ(Math.PI / 2); d.translate(s * h * 0.25, 0, 0); if (!truck && !tractor) dark.push(strip(d));
  }
  const o = { tyre: merge(tyre), rim: merge(rim), dark: merge(dark) }; for (const k in o) o[k].userData.keep = true; CACHE.set(key, o); return o;
}
