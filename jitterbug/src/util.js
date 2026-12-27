// Small maths helpers: seeded random numbers, noise, and building shapes.
import * as THREE from 'three';
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const TAU = Math.PI * 2;
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const P = new Uint8Array(512), V = new Float32Array(256);
{ const r = rng(1234); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) V[i] = r() * 2 - 1; }
// smooth random bumps, -1..1
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = P[(xi & 255) + P[zi & 255]], b = P[((xi + 1) & 255) + P[zi & 255]], c = P[(xi & 255) + P[(zi + 1) & 255]], d = P[((xi + 1) & 255) + P[(zi + 1) & 255]];
  const p = V[a], q = V[b], r = V[c], s = V[d];
  return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v;
}
export function fbm(x, z, o = 4) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, z); x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= 0.5; } return s; }
const V3 = new Float32Array(256); { const r = rng(77); for (let i = 0; i < 256; i++) V3[i] = r() * 2 - 1; }
export function noise3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); const f = (t) => t * t * (3 - 2 * t); const u = f(x - X), v = f(y - Y), w = f(z - Z);
  const h = (i, j, k) => V3[P[((X + i) & 255) + P[((Y + j) & 255) + P[(Z + k) & 255]]]];
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

// ---- shape building: everything ends up as one coloured geometry ----
export const C = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));
// give every point the same colour, or colour each by a function (x,y,z,i) => Color
export function paint(geo, col) {
  const p = geo.attributes.position, a = new Float32Array(p.count * 3), c = typeof col === 'function' ? null : C(col);
  for (let i = 0; i < p.count; i++) { const k = c || C(col(p.getX(i), p.getY(i), p.getZ(i), i)); a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
// join pieces; every attribute named in `want` is kept (missing ones become zeros, colour becomes white)
export function merge(list, want = ['position', 'normal', 'uv', 'color']) {
  list = list.filter(Boolean); const size = { position: 3, normal: 3, uv: 2, color: 3, sway: 1, skinIndex: 4, skinWeight: 4, part: 1 };
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  for (const n of want) { const s = size[n], a = n === 'skinIndex' ? new Uint16Array(nv * s) : new Float32Array(nv * s); let o = 0;
    for (const g of list) { const c = g.attributes.position.count, at = g.attributes[n]; if (at) { if (at.array.length === c * s && !at.isInterleavedBufferAttribute) a.set(at.array, o); else for (let i = 0; i < c; i++) for (let k = 0; k < s; k++) a[o + i * s + k] = at.getComponent(i, k); } else if (n === 'color') a.fill(1, o, o + c * s); o += c * s; }
    out.setAttribute(n, new THREE.BufferAttribute(a, s)); }
  let o = 0, b = 0; for (const g of list) { const c = g.attributes.position.count; if (g.index) { const x = g.index.array; for (let i = 0; i < x.length; i++) idx[o++] = x[i] + b; } else for (let i = 0; i < c; i++) idx[o++] = i + b; b += c; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function at(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
  return geo.applyMatrix4(_m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), sc));
}
// Skin a run of rings: rings = [[center xyz, right xyz, up xyz, rw, ru, rd, color?]], with rounded cross-sections.
// Used for limbs, fish, hulls. n = points round. pow <1 is boxier, 1 is an ellipse.
export function loft(rings, n = 12, { pow = 1, caps = true, uvs = true } = {}) {
  const pos = [], uv = [], col = [], idx = []; const m = rings.length;
  rings.forEach((r, i) => { for (let j = 0; j <= n; j++) { const a = j / n * TAU, c = Math.sin(a), s = Math.cos(a);
    const cx = Math.sign(c) * Math.abs(c) ** pow * r.w, cy = Math.sign(s) * Math.abs(s) ** pow * (s > 0 ? r.u : r.d);
    pos.push(r.c[0] + r.r[0] * cx + r.y[0] * cy, r.c[1] + r.r[1] * cx + r.y[1] * cy, r.c[2] + r.r[2] * cx + r.y[2] * cy);
    uv.push(r.t ?? i / (m - 1), j <= n / 2 ? j / n * 2 : 2 - j / n * 2); const k = r.k ? C(r.k) : null; col.push(k ? k.r : 1, k ? k.g : 1, k ? k.b : 1); } });
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  if (caps) for (const e of [0, m - 1]) { const r = rings[e], o = pos.length / 3; pos.push(...r.c); uv.push(r.t ?? e / (m - 1), 0.5); const k = r.k ? C(r.k) : null; col.push(k ? k.r : 1, k ? k.g : 1, k ? k.b : 1); for (let j = 0; j < n; j++) { const a = e * (n + 1) + j; e ? idx.push(a, a + 1, o) : idx.push(a + 1, a, o); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  // the seam: share the normals of the first and last point of each ring
  const N = g.attributes.normal; for (let i = 0; i < m; i++) { const a = i * (n + 1), b = a + n; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
// a round tube through points, with a radius for each
export function tube(pts, rad, n = 6, col = null) {
  const v = pts.map((p) => new THREE.Vector3(...p)), rings = []; let up = new THREE.Vector3(0, 0, 1);
  v.forEach((p, i) => { const d = (v[Math.min(i + 1, v.length - 1)].clone().sub(v[Math.max(i - 1, 0)])).normalize(); if (Math.abs(d.dot(up)) > 0.95) up = new THREE.Vector3(1, 0, 0.1).normalize();
    const r = new THREE.Vector3().crossVectors(up, d).normalize(), u = new THREE.Vector3().crossVectors(d, r).normalize(); up = u; const R = Array.isArray(rad) ? rad[i] : rad;
    rings.push({ c: p.toArray(), r: r.toArray(), y: u.toArray(), w: R, u: R, d: R, k: Array.isArray(col) ? col[i] : col }); });
  return loft(rings, n);
}
export const box = (w, h, d, col, ...a) => at(paint(new THREE.BoxGeometry(w, h, d), col), ...a);
export const cyl = (r1, r2, h, n, col, ...a) => at(paint(new THREE.CylinderGeometry(r1, r2, h, n), col), ...a);
export const ball = (r, n, col, ...a) => at(paint(new THREE.SphereGeometry(r, n, Math.max(4, n * 0.6 | 0)), col), ...a);
// smooth curve through [t, value] points
export function curve(pts) { return (t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 0; i < pts.length - 1; i++) { const [a, p] = pts[i], [b, q] = pts[i + 1]; if (t <= b) { const pm = pts[Math.max(0, i - 1)], qn = pts[Math.min(pts.length - 1, i + 2)], h = b - a, u = (t - a) / h; const m0 = i ? (q - pm[1]) / (b - pm[0]) * h : (q - p), m1 = i < pts.length - 2 ? (qn[1] - p) / (qn[0] - a) * h : (q - p); const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * q + (u3 - u2) * m1; } } return pts[pts.length - 1][1]; }; }
