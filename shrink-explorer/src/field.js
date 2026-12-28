// The shape of every place in the body: hollow tubes and bubbles that melt into each other.
// One description gives both the walls you see (a mesh) and the walls you bump into (a distance).
//   d(x,y,z) = how far a point is from the nearest wall: positive inside the hollow, negative in the flesh.
import * as THREE from 'three';
import { noise3 } from './util.js?v=09877a8';

const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

// smooth a handful of [x,y,z,r] points into a fine line
export function smooth(pts, step = 3) {
  if (pts.length < 2) return pts.map((p) => [...p]);
  const out = [], g = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / step));
    for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; out.push([0, 1, 2, 3].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); }
  }
  out.push([...pts[pts.length - 1]]); return out;
}

export class Field {
  // tubes: { name: { p: [[x,y,z,r]...], rib: [height, spacing] } }, solids: [{ c, r:[x,y,z] }] lumps that stick into the hollow
  constructor({ tubes, solids = [], melt = 5, rough = 0.5, grain = 0.16, fold = null }) {
    this.fold = fold; // long ridges in the wall: { a: height, f: how many, g: how long, z: [from, to] }
    this.k = melt; this.rough = rough; this.grain = grain; this.solids = solids; tubes = this.tubes = { ...tubes }; this.segs = []; this.B = 12; this.bins = new Map();
    let id = 0;
    for (const t of Object.values(tubes)) {
      const P = t.fine = smooth(t.p); let s = 0; const rib = t.rib || [0, 1];
      const add = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); this.segs.push({ id, ax: a[0], ay: a[1], az: a[2], r: a[3], dx: b[0] - a[0], dy: b[1] - a[1], dz: b[2] - a[2], dr: b[3] - a[3], L: l * l || 1, l, s, rh: rib[0], rf: Math.PI * 2 / rib[1] }); s += l; };
      if (P.length === 1) add(P[0], P[0]); else for (let i = 0; i < P.length - 1; i++) add(P[i], P[i + 1]);
      id++;
    }
    const B = this.B, m = melt + 14; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9];
    for (const q of this.segs) {
      const R = Math.max(q.r, q.r + q.dr) + m, a = [q.ax, q.ay, q.az], b = [q.ax + q.dx, q.ay + q.dy, q.az + q.dz], lo = a.map((v, i) => Math.min(v, b[i]) - R), hi = a.map((v, i) => Math.max(v, b[i]) + R);
      for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], lo[i] + m - 4); this.hi[i] = Math.max(this.hi[i], hi[i] - m + 4); }
      for (let x = Math.floor(lo[0] / B); x <= hi[0] / B; x++) for (let y = Math.floor(lo[1] / B); y <= hi[1] / B; y++) for (let z = Math.floor(lo[2] / B); z <= hi[2] / B; z++) { const K = this.key(x, y, z); let l = this.bins.get(K); if (!l) this.bins.set(K, l = []); l.push(q); }
    }
  }
  key(x, y, z) { return (x + 512) * 1048576 + (y + 512) * 1024 + z + 512; }
  d(x, y, z) {
    const B = this.B, l = this.bins.get(this.key(Math.floor(x / B), Math.floor(y / B), Math.floor(z / B))); if (!l) return -12;
    let v = -1e9, cur = -1e9, id = -1;
    for (let i = 0; i < l.length; i++) {
      const q = l[i], px = x - q.ax, py = y - q.ay, pz = z - q.az; let t = (px * q.dx + py * q.dy + pz * q.dz) / q.L; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - q.dx * t, ey = py - q.dy * t, ez = pz - q.dz * t; let r = q.r + q.dr * t; if (q.rh) { const c = Math.cos((q.s + q.l * t) * q.rf); r -= q.rh * (c > 0 ? Math.sqrt(c) : 0); }
      const e = r - Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (q.id !== id) { v = v < -1e8 ? cur : cur < -1e8 ? v : smax(v, cur, this.k); cur = -1e9; id = q.id; }
      if (e > cur) cur = e;
    }
    v = v < -1e8 ? cur : smax(v, cur, this.k);
    for (const s of this.solids) { const a = (x - s.c[0]) / s.r[0], b = (y - s.c[1]) / s.r[1], c = (z - s.c[2]) / s.r[2], k = Math.sqrt(a * a + b * b + c * c); if (k > 3) continue; const e = (k - 1) * Math.min(s.r[0], s.r[1], s.r[2]); v = -smax(-v, -e, 3); }
    if (this.rough && v > -4 && v < 6) v += noise3(x * this.grain, y * this.grain, z * this.grain) * this.rough;
    const F = this.fold; if (F && v > -7 && v < 9 && z > F.z[0] && z < F.z[1]) { const n = noise3(x * F.f, y * F.f, z * F.g), e = Math.min(1, (z - F.z[0]) / 14, (F.z[1] - z) / 14); v += F.a * e * (0.35 - Math.exp(-n * n * 14)); }
    return v;
  }
  // direction away from the wall
  n(x, y, z, o = new THREE.Vector3(), e = 0.35) { return o.set(this.d(x + e, y, z) - this.d(x - e, y, z), this.d(x, y + e, z) - this.d(x, y - e, z), this.d(x, y, z + e) - this.d(x, y, z - e)).normalize(); }
  // from p, straight along dir to the wall
  hit(p, dir, max = 90) { let t = 0; for (let i = 0; i < 80 && t < max; i++) { const v = this.d(p.x + dir.x * t, p.y + dir.y * t, p.z + dir.z * t); if (v < 0.05) break; t += Math.max(v * 0.7, 0.05); } const q = new THREE.Vector3().copy(p).addScaledVector(dir, t); return { p: q, n: this.n(q.x, q.y, q.z), t }; }

  // walls as triangles ("surface nets": one point per box the wall passes through, then join neighbours)
  mesh(h, paint) {
    const N = 8, blocks = new Map(), D = this, key = (x, y, z) => (x + 1024) * 4194304 + (y + 1024) * 2048 + z + 1024;
    const block = (x, y, z) => { const K = key(x, y, z); let b = blocks.get(K); if (!b) { b = new Float32Array(512); let i = 0; for (let c = 0; c < N; c++) for (let q = 0; q < N; q++) for (let a = 0; a < N; a++) b[i++] = D.d((x * N + a) * h, (y * N + q) * h, (z * N + c) * h); blocks.set(K, b); } return b; };
    const val = (x, y, z) => block(x >> 3, y >> 3, z >> 3)[((z & 7) << 6) | ((y & 7) << 3) | (x & 7)];
    const S = h * N, live = [], R = S * 0.87 + h * 2 + this.rough;
    for (let x = Math.floor(this.lo[0] / S); x <= this.hi[0] / S; x++) for (let y = Math.floor(this.lo[1] / S); y <= this.hi[1] / S; y++) for (let z = Math.floor(this.lo[2] / S); z <= this.hi[2] / S; z++) if (Math.abs(this.d((x + 0.5) * S, (y + 0.5) * S, (z + 0.5) * S)) < R + 1.5) live.push([x, y, z]);
    const pos = [], idx = [], vid = new Map(), ck = (x, y, z) => (x + 8192) * 268435456 + (y + 8192) * 16384 + z + 8192;
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
    const vert = (x, y, z) => {
      const K = ck(x, y, z), o = vid.get(K); if (o !== undefined) return o; let n = 0, a = 0, b = 0, g = 0;
      for (let i = 0; i < 8; i++) c[i] = val(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2));
      for (const [i, j] of E) if (c[i] > 0 !== c[j] > 0) { const t = c[i] / (c[i] - c[j]); a += (i & 1) + ((j & 1) - (i & 1)) * t; b += (i >> 1 & 1) + ((j >> 1 & 1) - (i >> 1 & 1)) * t; g += (i >> 2) + ((j >> 2) - (i >> 2)) * t; n++; }
      n ||= 1; const v = pos.length / 3; pos.push((x + a / n) * h, (y + b / n) * h, (z + g / n) * h); vid.set(K, v); return v;
    };
    const quad = (a, b, c2, d, flip) => flip ? idx.push(a, c2, b, a, d, c2) : idx.push(a, b, c2, a, c2, d);
    for (const [X, Y, Z] of live) for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = X * N + i, y = Y * N + j, z = Z * N + k, v = val(x, y, z) > 0;
      if (v !== val(x + 1, y, z) > 0) quad(vert(x, y - 1, z - 1), vert(x, y, z - 1), vert(x, y, z), vert(x, y - 1, z), !v);
      if (v !== val(x, y + 1, z) > 0) quad(vert(x - 1, y, z - 1), vert(x, y, z - 1), vert(x, y, z), vert(x - 1, y, z), v);
      if (v !== val(x, y, z + 1) > 0) quad(vert(x - 1, y - 1, z), vert(x, y - 1, z), vert(x, y, z), vert(x - 1, y, z), !v);
    }
    const nv = pos.length / 3, nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), t = new THREE.Vector3(), C = new THREE.Color();
    for (let i = 0; i < nv; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; this.n(x, y, z, t); nor[i * 3] = t.x; nor[i * 3 + 1] = t.y; nor[i * 3 + 2] = t.z; C.setRGB(1, 1, 1); paint?.(C, x, y, z, t); col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
    // make every triangle face the hollow
    const g = new THREE.BufferGeometry(), P = pos; let same = 0;
    for (let i = 0; i < Math.min(idx.length, 900); i += 3) { const [a, b, d] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[d] - P[a], wy = P[d + 1] - P[a + 1], wz = P[d + 2] - P[a + 2]; same += Math.sign((uy * wz - uz * wy) * nor[a] + (uz * wx - ux * wz) * nor[a + 1] + (ux * wy - uy * wx) * nor[a + 2]); }
    if (same < 0) for (let i = 0; i < idx.length; i += 3) { const q = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = q; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }
}

// A lane is the middle line through some tubes: currents, blood cells and the guide light follow it.
export class Lane {
  constructor(field, names) {
    let P = []; for (const n of names) { const f = field.tubes[n].fine; P.push(...(P.length ? f.slice(1) : f)); }
    P = smooth(P.filter((p, i) => i % 3 === 0 || i === P.length - 1), 1.5); this.names = names; this.p = P.map((p) => new THREE.Vector3(p[0], p[1], p[2])); this.r = P.map((p) => p[3]); this.t = []; this.n = []; this.b = []; this.s = [0];
    let up = new THREE.Vector3(0, 1, 0.01).normalize(); const m = P.length;
    for (let i = 0; i < m; i++) { const t = this.p[Math.min(i + 1, m - 1)].clone().sub(this.p[Math.max(i - 1, 0)]).normalize(), n = up.clone().addScaledVector(t, -up.dot(t)).normalize(), b = new THREE.Vector3().crossVectors(t, n); this.t.push(t); this.n.push(n); this.b.push(b); up = n; if (i) this.s.push(this.s[i - 1] + this.p[i].distanceTo(this.p[i - 1])); }
    this.len = this.s[m - 1]; this.m = m;
  }
  idx(s) { let i = Math.floor(s / this.len * (this.m - 1)); i = Math.max(0, Math.min(this.m - 2, i)); while (i < this.m - 2 && this.s[i + 1] < s) i++; while (i > 0 && this.s[i] > s) i--; return i; }
  at(s, u = 0, v = 0, o = new THREE.Vector3()) { s = Math.max(0, Math.min(this.len, s)); const i = this.idx(s), f = (s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1), r = this.r[i] + (this.r[i + 1] - this.r[i]) * f; o.lerpVectors(this.p[i], this.p[i + 1], f); if (u || v) o.addScaledVector(this.n[i], u * r).addScaledVector(this.b[i], v * r); return o; }
  dir(s) { return this.t[this.idx(s)]; }
  rad(s) { return this.r[this.idx(s)]; }
  near(p) { let b = 1e9, k = 0; for (let i = 0; i < this.m; i++) { const d = this.p[i].distanceToSquared(p); if (d < b) { b = d; k = i; } } return { s: this.s[k], d: Math.sqrt(b), i: k }; }
}
