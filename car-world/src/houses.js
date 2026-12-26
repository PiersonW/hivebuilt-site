// The houses in the suburbs. Every house has a real floor plan (planHouse), worked out from where it stands,
// so everyone in a party sees the same one: which rooms it has, where the doors, windows and stairs are.
// This file builds the outside from that plan (walls with real openings, trim, porch, chimney, garage) and
// homes.js builds the inside when you walk up to one.
//
// A house is laid out in its own directions: u along the street, y up, v from the street wall into the block.
import * as THREE from 'three';
import { rng } from './kit.js?v=20261226b';
import { CURB } from './layout.js?v=20261226b';

/** A growing mesh: quads and boxes in a house's own directions, stored compactly (there are 1,300 houses). */
export class QB {
  constructor(cap = 4096) { this.cap = cap; this.nv = 0; this.p = new Float32Array(cap * 3); this.n = new Int8Array(cap * 4); this.uv = new Float32Array(cap * 2); this.c = new Uint16Array(cap * 4); this.ix = []; this.col = [65535, 65535, 65535]; this.f = null; }
  frame(f) { this.f = f; return this; }
  color(hex, k = 1) { const c = _c.set(hex); this.col = [Math.min(65535, c.r * k * 65535), Math.min(65535, c.g * k * 65535), Math.min(65535, c.b * k * 65535)]; return this; }
  _grow(m) {
    if (this.nv + m <= this.cap) return;
    while (this.nv + m > this.cap) this.cap *= 2;
    for (const [k, T, s] of [['p', Float32Array, 3], ['n', Int8Array, 4], ['uv', Float32Array, 2], ['c', Uint16Array, 4]]) { const a = new T(this.cap * s); a.set(this[k]); this[k] = a; }
  }
  _v(a, nx, ny, nz, s, t) {
    const i = this.nv++, f = this.f; let x = a[0], z = a[2];
    if (f) { x = f.ox + a[0] * f.ux + a[2] * f.vx; z = f.oz + a[0] * f.uz + a[2] * f.vz; }
    this.p[i * 3] = x; this.p[i * 3 + 1] = a[1] + (f ? f.oy : 0); this.p[i * 3 + 2] = z;
    this.n[i * 4] = nx * 127; this.n[i * 4 + 1] = ny * 127; this.n[i * 4 + 2] = nz * 127;
    this.uv[i * 2] = s; this.uv[i * 2 + 1] = t;
    this.c[i * 4] = this.col[0]; this.c[i * 4 + 1] = this.col[1]; this.c[i * 4 + 2] = this.col[2]; this.c[i * 4 + 3] = 65535;
  }
  _nor(a, b, c) {
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = c[0] - a[0], by = c[1] - a[1], bz = c[2] - a[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const f = this.f; return f ? [nx * f.ux + nz * f.vx, ny, nx * f.uz + nz * f.vz] : [nx, ny, nz];
  }
  /** Four corners, counter-clockwise from the side you see; s0, t0 .. s1, t1: texture position (in metres). */
  quad(a, b, c, d, s0 = 0, t0 = 0, s1 = 1, t1 = 1) {
    this._grow(4); let n = this._nor(a, b, c); const k = this.nv, z = this.up && n[1] < 0; if (z) n = n.map((x) => -x);
    this._v(a, ...n, s0, t0); this._v(b, ...n, s1, t0); this._v(c, ...n, s1, t1); this._v(d, ...n, s0, t1);
    if (z) this.ix.push(k, k + 2, k + 1, k, k + 3, k + 2); else this.ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, uv = [0, 0, 1, 0, 0.5, 1]) {
    this._grow(3); let n = this._nor(a, b, c); const k = this.nv, z = this.up && n[1] < 0; if (z) n = n.map((x) => -x);
    this._v(a, ...n, uv[0], uv[1]); this._v(b, ...n, uv[2], uv[3]); this._v(c, ...n, uv[4], uv[5]); if (z) this.ix.push(k, k + 2, k + 1); else this.ix.push(k, k + 1, k + 2);
  }
  /** no: faces to leave out: t(op) b(ottom) f(ront, -v) k (back, +v) l (-u) r (+u) */
  box(u0, y0, v0, u1, y1, v1, no = 'b') {
    const w = u1 - u0, h = y1 - y0, d = v1 - v0;
    if (!no.includes('k')) this.quad([u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1], u0, y0, u1, y1);
    if (!no.includes('f')) this.quad([u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0], u0, y0, u1, y1);
    if (!no.includes('r')) this.quad([u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1], v0, y0, v1, y1);
    if (!no.includes('l')) this.quad([u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0], v0, y0, v1, y1);
    if (!no.includes('t')) this.quad([u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0], 0, 0, w, d);
    if (!no.includes('b')) this.quad([u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1], 0, 0, w, d);
    return h;
  }
  /** Any three.js shape, placed with a matrix (in the house's directions). */
  add(geo, m4) {
    const g = geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, k = this.nv; this._grow(P.count);
    nm.getNormalMatrix(m4);
    for (let i = 0; i < P.count; i++) {
      v1.fromBufferAttribute(P, i).applyMatrix4(m4); v2.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      let nx = v2.x, nz = v2.z; const f = this.f; if (f) { nx = v2.x * f.ux + v2.z * f.vx; nz = v2.x * f.uz + v2.z * f.vz; }
      this._v([v1.x, v1.y, v1.z], nx, v2.y, nz, U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(k + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.ix.push(k + i);
  }
  build() {
    const g = new THREE.BufferGeometry(), n = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.ix), 1) : new THREE.BufferAttribute(new Uint16Array(this.ix), 1));
    g.computeBoundingSphere(); return g;
  }
  mesh(mat, cast = true, receive = true) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = receive; return m; }
}
const _c = new THREE.Color(), nm = new THREE.Matrix3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

/** Which way a house faces, as numbers: world x = ox + u ux + v vx, world z = oz + u uz + v vz. */
export function frameOf(r) {
  const { x0, z0, x1, z1, side } = r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, oy = CURB;
  if (side === 'n') return { ox: cx, oz: z0, oy, ux: 1, uz: 0, vx: 0, vz: 1 };
  if (side === 's') return { ox: cx, oz: z1, oy, ux: -1, uz: 0, vx: 0, vz: -1 };
  if (side === 'w') return { ox: x0, oz: cz, oy, ux: 0, uz: -1, vx: 1, vz: 0 };
  return { ox: x1, oz: cz, oy, ux: 0, uz: 1, vx: -1, vz: 0 };
}
export const toWorld = (f, u, v) => [f.ox + u * f.ux + v * f.vx, f.oz + u * f.uz + v * f.vz];
export const toLocal = (f, x, z) => [(x - f.ox) * f.ux + (z - f.oz) * f.uz, (x - f.ox) * f.vx + (z - f.oz) * f.vz];

export const DOOR_W = 1.05, DOOR_H = 2.12, WALL = 0.16;
const TRIMS = ['#f4f2ec', '#f4f2ec', '#e9e4d8', '#3a3d40', '#f7f7f4'];
const DOORS = ['#7a1f1c', '#1f3b57', '#2c4a34', '#5b3a22', '#e0b12f', '#2b2d30', '#7a3f1d', '#0f6b6b'];
const BRICKS = ['#8e4b39', '#9c5a44', '#7b4335', '#a26a50', '#6e4a40'];
const SHUT = ['#24364a', '#2e4033', '#4a2320', '#2a2c2f', '#59656e'];

/** The floor plan. r: { x0, z0, x1, z1, side, h, gs (the garage's side in u: -1, 0, 1) } */
export function planHouse(r) {
  if (r.plan) return r.plan;
  const alongX = r.side === 'n' || r.side === 's', w = alongX ? r.x1 - r.x0 : r.z1 - r.z0, d = alongX ? r.z1 - r.z0 : r.x1 - r.x0;
  const R = rng(Math.round(r.x0 * 13.7) * 7919 + Math.round(r.z0 * 11.3)); for (let i = 0; i < 3; i++) R();
  const two = r.h > 5, m = r.gs || (R() < 0.5 ? 1 : -1), H = w / 2;
  const pick = (a) => a[Math.floor(R() * a.length)];
  const rooms = [], walls = [], wins = [];
  const room = (type, a, b, v0, v1, fl = 0) => { const o = { type, u0: Math.min(m * a, m * b), u1: Math.max(m * a, m * b), v0, v1, fl }; rooms.push(o); return o; };
  // partitions: along 'v' (at one u) or along 'u' (at one v), each with its doorways
  const lineV = (u, v0, v1, fl, doors = []) => walls.push({ axis: 'v', at: m * u, a: v0, b: v1, fl, doors });
  const lineU = (v, a, b, fl, doors = []) => walls.push({ axis: 'u', at: v, a: Math.min(m * a, m * b), b: Math.max(m * a, m * b), fl, doors: doors.map((o) => ({ ...o, c: m * o.c })) });
  const D = (c, w = 0.95, h = 2.08) => ({ c, w, h });
  const P = r.plan = { w, d, m, two, h: r.h, ceil: two ? [2.72, 5.72] : [2.86], floor: [0.03, 3.0], rooms, walls, wins, stairs: null, R };
  const a = 0.17 * w, c = 0.27 * w;
  if (!two) {
    const vm = P.vm = 0.54 * d, b = -0.1 * w;
    room('living', -H, a, 0, vm); room('kitchen', a, H, 0, vm); room('kid', -H, b, vm, d); room('bed', b, c, vm, d); room('bath', c, H, vm, d);
    lineV(a, 0, vm, 0, [D(vm * 0.58, 2.0, 2.3)]);
    lineU(vm, -H, H, 0, [D(b - 0.85), D(b + 0.8), D((c + H) / 2, 0.85)]);
    lineV(b, vm, d, 0); lineV(c, vm, d, 0);
  } else {
    const vm = P.vm = 0.6 * d, h0 = vm - 1.02, h1 = h0 - 1.05, e = 0.1 * w, g = 0.08 * w, run = 3.5;
    P.stairs = { u0: 0, u1: -run * m, v0: h0, v1: vm, rise: 3.0 }; P.hall = [h1, h0];
    room('living', -H, a, 0, vm); room('kitchen', a, H, 0, vm); room('game', -H, c, vm, d); room('bath', c, H, vm, d);
    lineV(a, 0, vm, 0, [D(vm * 0.42, 2.0, 2.3)]);
    lineU(vm, -H, H, 0, [D(a - 0.75), D((c + H) / 2, 0.85)]); lineV(c, vm, d, 0);
    room('bed2', -H, e, 0, h1, 1); room('bath', e, H, 0, h1, 1); room('kid', -H, g, vm, d, 1); room('bed', g, H, vm, d, 1); room('hall', -H, H, h1, vm, 1);
    lineU(h1, -H, H, 1, [D(-0.2 * w), D(e + 0.95, 0.85)]); lineV(e, 0, h1, 1);
    lineU(vm, -H, H, 1, [D((-H - run) / 2, 0.88), D(Math.max(g + 0.75, H * 0.55))]); lineV(g, vm, d, 1);
  }
  // ---- windows: each room gets them on its outside walls
  const win = (wall, c0, ww, hh, sill, o) => wins.push({ wall, c: c0, w: ww, h: hh, y: P.floor[o.fl] + sill, fl: o.fl, room: o });
  for (const o of rooms) {
    const small = o.type === 'bath', sides = [];
    if (o.v0 === 0) sides.push(['f', o.u0, o.u1]); if (o.v1 === d) sides.push(['b', o.u0, o.u1]);
    if (o.u0 <= -H + 0.01) sides.push(['l', o.v0, o.v1]); if (o.u1 >= H - 0.01) sides.push(['r', o.v0, o.v1]);
    for (let [wall, s0, s1] of sides) {
      if (o.fl === 0 && r.gs && wall === (r.gs > 0 ? 'r' : 'l') && s1 > 1.2 && s0 < 8.8) continue;       // (the garage is there)
      if (o.fl === 0 && wall === 'f' && s0 < 0 && s1 > 0) { if (m > 0) s1 = -0.85; else s0 = 0.85; }          // (the front door)
      if (P.stairs && o.type === 'living' && (wall === 'l' || wall === 'r')) s1 = P.stairs.v0;
      const L = s1 - s0; if (L < 1.5) continue;
      if (small) { win(wall, (s0 + s1) / 2, 0.62, 0.62, 1.5, o); if (o.fl === 0 || wall !== 'f') continue; continue; }
      if (o.type === 'hall') { win(wall, (s0 + s1) / 2, 0.8, 1.2, 0.95, o); continue; }
      if (o.type === 'living' && wall === 'f') { win(wall, (s0 + s1) / 2, Math.min(2.1, L - 0.7), 1.45, 0.72, o); continue; }
      const n = L > 5 ? 2 : 1, hh = o.type === 'kitchen' ? 1.05 : 1.28, sl = o.type === 'kitchen' ? 1.12 : 0.88, ww = Math.min(1.25, L - 0.8);
      if ((o.type === 'kid' || o.type === 'bed') && (wall === 'l' || wall === 'r') && R() < 0.35) continue;
      for (let i = 0; i < n; i++) win(wall, s0 + L * (i + 0.5) / n, ww, hh, sl, o);
    }
  }
  // ---- the look
  const clad = R() < 0.24 ? 1 : R() < 0.22 ? 2 : 0;
  P.look = { clad, brick: pick(BRICKS), trim: pick(TRIMS), door: pick(DOORS), shut: R() < 0.5 ? pick(SHUT) : null, skirt: clad !== 1 && R() < 0.35, porch: R() < 0.62, chimney: R() < 0.55, gable: R() < 0.6, dormer: R() < 0.35, seed: Math.floor(R() * 1e6), n: r.n || 0 };
  P.pet = R() < 0.65 ? (R() < 0.6 ? 'dog' : 'cat') : null;
  P.paint = Math.floor(R() * 1000);
  return P;
}

/** One of the four outside walls: P(s, y, out) → a point, ts: which way s runs, seen from outside. */
export function wallOf(P, k) {
  const H = P.w / 2, d = P.d;
  return k === 'f' ? { p: (s, y, o = 0) => [s, y, -o], ts: -1, s0: -H, s1: H } : k === 'b' ? { p: (s, y, o = 0) => [s, y, d + o], ts: 1, s0: -H, s1: H }
    : k === 'l' ? { p: (s, y, o = 0) => [-H - o, y, s], ts: 1, s0: 0, s1: d } : { p: (s, y, o = 0) => [H + o, y, s], ts: -1, s0: 0, s1: d };
}
/** A flat piece of that wall seen from outside (or from inside: inn). */
export function face(q, W, s0, s1, y0, y1, o = 0, inn = false, uv = null) {
  const fwd = (W.ts > 0) !== inn, a = fwd ? s0 : s1, b = fwd ? s1 : s0;
  if (uv) q.quad(W.p(a, y0, o), W.p(b, y0, o), W.p(b, y1, o), W.p(a, y1, o), ...uv);
  else q.quad(W.p(a, y0, o), W.p(b, y0, o), W.p(b, y1, o), W.p(a, y1, o), a, y0, b, y1);
}
/** A wall with holes in it: calls put(s0, s1, y0, y1) for each solid piece. holes: { s0, s1, y0, y1 } */
export function pieces(s0, s1, y0, y1, holes, put) {
  const xs = [...new Set([s0, s1, ...holes.flatMap((h) => [h.s0, h.s1])].filter((x) => x >= s0 && x <= s1))].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1]; if (b - a < 1e-4) continue; const mid = (a + b) / 2;
    let y = y0; for (const h of holes.filter((h) => h.s0 < mid && h.s1 > mid && h.y1 > y0 && h.y0 < y1).sort((p, q) => p.y0 - q.y0)) { if (h.y0 > y + 1e-4) put(a, b, y, h.y0); y = Math.max(y, h.y1); }
    if (y < y1 - 1e-4) put(a, b, y, y1);
  }
}
export const holesOf = (P, k) => { const o = P.wins.filter((x) => x.wall === k).map((x) => ({ s0: x.c - x.w / 2, s1: x.c + x.w / 2, y0: x.y, y1: x.y + x.h })); if (k === 'f') o.push({ s0: -DOOR_W / 2, s1: DOOR_W / 2, y0: 0, y1: DOOR_H }); return o; };

/** The outside of a house. q: { w walls, rf roofs, t trim, g glass, c concrete }; wallC, roofC: its colours. */
export function buildHouse(q, r, wallC, roofC, low = false) {
  const P = planHouse(r), f = frameOf(r), L = P.look, H = P.w / 2, d = P.d, h = r.h, S = 0.7;     // (S: how steep the roof is)
  for (const k in q) q[k].frame(f);
  const wc = L.clad === 1 ? L.brick : wallC, K = L.clad * 1000 + 500;
  let id = (r.n || 0) * 31;
  // ---- walls
  for (const k of ['f', 'b', 'l', 'r']) {
    const W = wallOf(P, k), sk = L.skirt && k === 'f' ? 0.95 : 0;
    q.w.color(wc);
    pieces(W.s0, W.s1, 0, h, holesOf(P, k), (a, b, y0, y1) => {
      const put = (ya, yb, kk, o) => { const fwd = W.ts > 0; face(q.w, W, a, b, ya, yb, o, false, fwd ? [kk + a, ya, kk + b, yb] : [kk - b, ya, kk - a, yb]); };
      if (sk && y0 < sk) { q.w.color('#ffffff'); put(y0, Math.min(sk, y1), 3500, 0.05); q.w.color(wc); if (y1 > sk) put(sk, y1, K, 0); } else put(y0, y1, K, 0);
    });
    if (!low && sk) { q.t.color(L.trim); for (const [a, b] of [[-H, -DOOR_W / 2 - 0.12], [DOOR_W / 2 + 0.12, H]]) q.t.box(a, sk, -0.09, b, sk + 0.06, 0, 'bk'); }
  }
  // gable ends
  const rise = d / 2 * S, yR = h + rise, dc = d / 2;
  q.w.color(wc);
  q.w.tri([-H, h, 0], [-H, h, d], [-H, yR, dc], [K, h, K + d, h, K + dc, yR]);
  q.w.tri([H, h, d], [H, h, 0], [H, yR, dc], [K, h, K + d, h, K + dc, yR]);
  // ---- the roof: two slopes with an overhang, boards along the edges
  const o = 0.42, e = h - o * S, up = 0.14, sl = Math.hypot(d / 2 + o, rise + o * S);
  q.rf.up = true; q.rf.color(roofC);      // (roofs: every face looks up)
  const slope = (qq, a, b) => {
    qq.quad([b, e + up, -o], [a, e + up, -o], [a, yR + up, dc], [b, yR + up, dc], b, 0, a, sl);
    qq.quad([a, e + up, d + o], [b, e + up, d + o], [b, yR + up, dc], [a, yR + up, dc], a, 0, b, sl);
  };
  slope(q.rf, -H - o, H + o);
  q.t.color(L.trim);
  if (low) { q.t.quad([H + o, e - 0.06, -o], [-H - o, e - 0.06, -o], [-H - o, e + up, -o], [H + o, e + up, -o]); q.t.quad([-H - o, e - 0.06, d + o], [H + o, e - 0.06, d + o], [H + o, e + up, d + o], [-H - o, e + up, d + o]); }
  else {
    // gutters, and the boards under the overhang
    q.t.box(-H - o, e - 0.04, -o - 0.1, H + o, e + up - 0.02, -o, 'k'); q.t.box(-H - o, e - 0.04, d + o, H + o, e + up - 0.02, d + o + 0.1, 'f');
    q.t.quad([-H - o, e - 0.04, -o], [H + o, e - 0.04, -o], [H + o, h - 0.02, 0.02], [-H - o, h - 0.02, 0.02]); q.t.quad([-H - o, h - 0.02, d - 0.02], [H + o, h - 0.02, d - 0.02], [H + o, e - 0.04, d + o], [-H - o, e - 0.04, d + o]);
    // downpipes at the corners
    q.t.box(-H - 0.09, 0.1, -0.09, -H, e, 0.0, 'btk'); q.t.box(H, 0.1, d, H + 0.09, e, d + 0.09, 'btf');
    // corner boards
    if (L.clad === 0) for (const [cu, cv] of [[-H, 0], [H, 0], [-H, d], [H, d]]) q.t.box(cu - (cu < 0 ? 0.03 : 0.1), 0, cv - (cv ? 0.1 : 0.03), cu + (cu < 0 ? 0.1 : 0.03), h, cv + (cv ? 0.03 : 0.1), 'tb');
  }
  for (const s of [-1, 1]) {      // the slanted boards on the gable ends
    const u1 = s * (H + o), u0 = u1 - s * o, qd = (a, b, c2, d2) => (s > 0 ? q.t.quad(a, b, c2, d2) : q.t.quad(b, a, d2, c2));
    qd([u1, yR - 0.1, dc], [u1, e - 0.08, -o], [u1, e + up, -o], [u1, yR + up, dc]); qd([u1, e - 0.08, d + o], [u1, yR - 0.1, dc], [u1, yR + up, dc], [u1, e + up, d + o]);
    if (!low) { qd([u1, e - 0.08, -o], [u1, yR - 0.1, dc], [u0, yR - 0.1, dc], [u0, e - 0.08, -o]); qd([u1, yR - 0.1, dc], [u1, e - 0.08, d + o], [u0, e - 0.08, d + o], [u0, yR - 0.1, dc]); }
  }
  // a gable over the front windows
  const front = P.wins.find((x) => x.wall === 'f' && x.fl === (P.two ? 1 : 0) && x.w > 1);
  if (L.gable && front && front.c - 2 > -H - 0.3 && front.c + 2 < H + 0.3 && dc > 2.2) {
    const c = front.c, g = 2.0, yg = h + g * S, v0 = -o - 0.12, ga = g + 0.35, ea = h - 0.35 * S;
    q.w.color(L.clad === 1 ? wallC : wc).quad([c + g, h - 0.3, -0.03], [c - g, h - 0.3, -0.03], [c, yg, -0.03], [c, yg, -0.03], 500 - c - g, h - 0.3, 500 - c + g, yg);
    q.w.quad([c - g, h - 0.3, -0.03], [c - g, h, 0], [c - g, h, 0], [c - g, h - 0.3, 0]);
    q.rf.color(roofC); const L2 = Math.hypot(ga, yg - ea);
    q.rf.tri([c - ga, ea + up, v0], [c, yg + up, v0], [c, yg + up, g + 0.2], [0, 0, 0, L2, g + 0.5, L2]); q.rf.tri([c + ga, ea + up, v0], [c, yg + up, g + 0.2], [c, yg + up, v0], [0, 0, g + 0.5, L2, 0, L2]);
    q.rf.tri([c - ga, ea + up, v0], [c, yg + up, g + 0.2], [c - ga, ea + up, 0.3], [0, 0, g, L2, g, 0]); q.rf.tri([c + ga, ea + up, v0], [c + ga, ea + up, 0.3], [c, yg + up, g + 0.2], [0, 0, g, 0, g, L2]);
    q.t.color(L.trim); q.t.quad([c, yg - 0.1, v0], [c - ga, ea - 0.1, v0], [c - ga, ea + up, v0], [c, yg + up, v0]); q.t.quad([c + ga, ea - 0.1, v0], [c, yg - 0.1, v0], [c, yg + up, v0], [c + ga, ea + up, v0]);
    if (!low) { q.t.quad([c - ga, ea - 0.1, v0], [c, yg - 0.1, v0], [c, yg - 0.1, 0], [c - ga, ea - 0.1, 0]); q.t.quad([c, yg - 0.1, v0], [c + ga, ea - 0.1, v0], [c + ga, ea - 0.1, 0], [c, yg - 0.1, 0]);
      // a little round-ish vent up in the point
      q.t.color('#2f3338').box(c - 0.22, yg - 0.95, -0.07, c + 0.22, yg - 0.45, -0.03, 'k'); q.t.color(L.trim); q.t.box(c - 0.3, yg - 1.0, -0.06, c + 0.3, yg - 0.95, -0.03, 'k'); }
  }
  // chimney
  if (L.chimney) { const cu = -P.m * (H - 1.2), cv = d * 0.68, y0 = h + (d - cv) * S - 0.5; q.w.color(L.brick).box(cu - 0.42, y0, cv - 0.36, cu + 0.42, yR + 0.75, cv + 0.36, 'tb'); q.t.color('#8a867e').box(cu - 0.5, yR + 0.75, cv - 0.44, cu + 0.5, yR + 0.87, cv + 0.44, ''); q.t.color('#5a2f22').box(cu - 0.16, yR + 0.87, cv - 0.16, cu + 0.16, yR + 1.15, cv + 0.16); }
  // ---- windows
  for (const x of P.wins) {
    const W = wallOf(P, x.wall), a = x.c - x.w / 2, b = x.c + x.w / 2, y0 = x.y, y1 = x.y + x.h, n = id++, iu = n % 199, iv = Math.floor(n / 199);
    face(q.g, W, a, b, y0, y1, -0.07, false, [iu, iv, iu + 1, iv + 1]);
    q.t.color(L.trim);
    const T = 0.1, out = 0.045;
    face(q.t, W, a - T, a, y0 - T, y1 + T, out); face(q.t, W, b, b + T, y0 - T, y1 + T, out); face(q.t, W, a, b, y1, y1 + T, out); face(q.t, W, a, b, y0 - T, y0, out);
    if (low) continue;
    // the frame's edges (inward and outward), the sill, the bars
    const edge = (s, s2, dir) => { const A = W.p(s, y0, out), B = W.p(s, y0, -0.07), C = W.p(s, y1, -0.07), D = W.p(s, y1, out); if ((W.ts > 0) === (dir > 0)) q.t.quad(A, B, C, D); else q.t.quad(B, A, D, C); };
    edge(a, 0, 1); edge(b, 0, -1);
    const top = (y, dn) => { const A = W.p(a, y, out), B = W.p(b, y, out), C = W.p(b, y, -0.07), D = W.p(a, y, -0.07); if ((W.ts > 0) !== dn) q.t.quad(A, B, C, D); else q.t.quad(B, A, D, C); };
    top(y0, false); top(y1, true);
    const oa = a - T - 0.05, ob = b + T + 0.05, sy = y0 - T - 0.05;
    face(q.t, W, oa, ob, sy, sy + 0.07, 0.13); { const A = W.p(oa, sy + 0.07, 0.13), B = W.p(ob, sy + 0.07, 0.13), C = W.p(ob, sy + 0.07, 0), D = W.p(oa, sy + 0.07, 0); if (W.ts > 0) q.t.quad(A, B, C, D); else q.t.quad(B, A, D, C); }
    face(q.t, W, a, b, y0 + x.h * 0.5 - 0.022, y0 + x.h * 0.5 + 0.022, -0.05); if (x.w > 1) face(q.t, W, x.c - 0.018, x.c + 0.018, y0, y1, -0.052);
    if (x.w > 1.6) for (const s of [-1, 1]) face(q.t, W, x.c + s * x.w * 0.27 - 0.03, x.c + s * x.w * 0.27 + 0.03, y0, y1, -0.048);
    if (L.shut && x.w > 0.9 && x.w < 1.6 && x.wall === 'f') { q.t.color(L.shut); for (const s of [-1, 1]) { const c = x.c + s * (x.w / 2 + T + 0.21); face(q.t, W, c - 0.18, c + 0.18, y0 - 0.04, y1 + 0.04, 0.05); for (let k = 0; k < 7; k++) { const yy = y0 + 0.08 + k * (x.h - 0.1) / 7; q.t.color(L.shut, 0.62); face(q.t, W, c - 0.13, c + 0.13, yy, yy + 0.05, 0.056); q.t.color(L.shut); } } }
  }
  // ---- the front door (its own little piece, so it can swing open: homes.js), its frame, step and porch light
  {
    const dw = DOOR_W / 2, T = 0.12; q.t.color(L.trim);
    q.t.box(-dw - T, 0, -0.05, -dw, DOOR_H + T, 0.02, 'bk'); q.t.box(dw, 0, -0.05, dw + T, DOOR_H + T, 0.02, 'bk'); q.t.box(-dw, DOOR_H, -0.05, dw, DOOR_H + T, 0.02, 'k');
    r.door = [q.t.nv]; doorLeaf(q.t, L, -dw, 0.05, 0.05); r.door.push(q.t.nv);
    q.c.color('#c9c6be').box(-0.95, 0, -1.25, 0.95, 0.045, 0, 'bk');
    if (r.back) q.c.quad([-0.6, 0.03, -1.25], [0.6, 0.03, -1.25], [0.6, 0.03, -r.back], [-0.6, 0.03, -r.back].slice(), 0, 0, 1.2, r.back); 
    if (!low) { q.t.color('#22252a').box(dw + 0.24, 1.78, -0.12, dw + 0.36, 2.02, 0, 'k'); q.t.color('#c9a24b').box(dw + 0.26, 1.45, -0.02, dw + 0.34, 1.6, 0, 'k'); }
  }
  if (L.porch) {
    const pw = 1.7, pd = 1.55, py = 2.52, pr = 0.75; q.c.color('#bdb9b0').box(-pw, 0, -pd, pw, 0.05, 0, 'bk');
    q.t.color(L.trim); for (const s of [-1, 1]) { q.t.box(s * (pw - 0.14) - 0.075, 0.05, -pd + 0.07, s * (pw - 0.14) + 0.075, py, -pd + 0.22, 'tb'); if (!low) { q.t.box(s * (pw - 0.14) - 0.12, 0.05, -pd + 0.025, s * (pw - 0.14) + 0.12, 0.25, -pd + 0.265, 'b'); q.t.box(s * (pw - 0.14) - 0.12, py - 0.12, -pd + 0.025, s * (pw - 0.14) + 0.12, py, -pd + 0.265, 'tb'); } }
    q.t.box(-pw - 0.1, py, -pd - 0.05, pw + 0.1, py + 0.2, 0.0, 'tk');
    const yy = py + 0.2, ov = pw + 0.25, fr = -pd - 0.2, sl2 = Math.hypot(ov, pr); q.rf.color(roofC);
    q.rf.quad([-ov, yy, 0], [-ov, yy, fr], [0, yy + pr, fr], [0, yy + pr, 0], 0, 0, pd, sl2); q.rf.quad([ov, yy, fr], [ov, yy, 0], [0, yy + pr, 0], [0, yy + pr, fr], 0, 0, pd, sl2);
    q.w.color(L.clad === 1 ? wallC : wc).tri([pw + 0.1, yy, -pd], [-pw - 0.1, yy, -pd], [0, yy + pr - 0.06, -pd], [500 - pw, yy, 500 + pw, yy, 500, yy + pr]);
    q.t.color(L.trim); q.t.quad([0, yy + pr - 0.14, fr], [-ov, yy - 0.14, fr], [-ov, yy + 0.02, fr], [0, yy + pr + 0.02, fr]); q.t.quad([ov, yy - 0.14, fr], [0, yy + pr - 0.14, fr], [0, yy + pr + 0.02, fr], [ov, yy + 0.02, fr]);
  }
  // ---- the garage: its own gable roof, a panelled door
  if (r.gs) {
    const s = r.gs, a = s > 0 ? H : -H - 6, b = a + 6, c = (a + b) / 2, v0 = 1.5, v1 = 8.5, gh = 2.9, gr = 1.35, dw = 2.4, dh = 2.35;
    q.w.color(wc); const put = (qa, qb, ya, yb) => q.w.quad([qb, ya, v0], [qa, ya, v0], [qa, yb, v0], [qb, yb, v0], K - qb, ya, K - qa, yb);
    pieces(a, b, 0, gh, [{ s0: c - dw, s1: c + dw, y0: 0, y1: dh }], put);
    q.w.quad([a, 0, v1], [b, 0, v1], [b, gh, v1], [a, gh, v1], K + a, 0, K + b, gh);
    if (s > 0) q.w.quad([b, 0, v1], [b, 0, v0], [b, gh, v0], [b, gh, v1], K, 0, K + 7, gh); else q.w.quad([a, 0, v0], [a, 0, v1], [a, gh, v1], [a, gh, v0], K, 0, K + 7, gh);
    q.w.tri([b, gh, v0], [a, gh, v0], [c, gh + gr, v0], [K - b, gh, K - a, gh, K - c, gh + gr]); q.w.tri([a, gh, v1], [b, gh, v1], [c, gh + gr, v1], [K + a, gh, K + b, gh, K + c, gh + gr]);
    const ov = 0.3, ly = gh - ov * gr / 3, sg = Math.hypot(3 + ov, gr + ov * gr / 3); q.rf.color(roofC);
    q.rf.quad([a - (s < 0 ? ov : 0), s < 0 ? ly + up : gh + up, v1 + ov], [a - (s < 0 ? ov : 0), s < 0 ? ly + up : gh + up, v0 - ov], [c, gh + gr + up, v0 - ov], [c, gh + gr + up, v1 + ov], 0, 0, 7.6, sg);
    q.rf.quad([b + (s > 0 ? ov : 0), s > 0 ? ly + up : gh + up, v0 - ov], [b + (s > 0 ? ov : 0), s > 0 ? ly + up : gh + up, v1 + ov], [c, gh + gr + up, v1 + ov], [c, gh + gr + up, v0 - ov], 0, 0, 7.6, sg);
    q.t.color(L.trim); const gl = a - (s < 0 ? ov : 0), yl = s < 0 ? ly : gh, gR = b + (s > 0 ? ov : 0), yr = s > 0 ? ly : gh, fv = v0 - ov;
    q.t.quad([c, gh + gr - 0.06, fv], [gl, yl - 0.06, fv], [gl, yl + up, fv], [c, gh + gr + up, fv]); q.t.quad([gR, yr - 0.06, fv], [c, gh + gr - 0.06, fv], [c, gh + gr + up, fv], [gR, yr + up, fv]);
    if (s > 0) q.t.quad([gR, yr - 0.02, v1 + ov], [gR, yr - 0.02, fv], [gR, yr + up, fv], [gR, yr + up, v1 + ov]); else q.t.quad([gl, yl - 0.02, fv], [gl, yl - 0.02, v1 + ov], [gl, yl + up, v1 + ov], [gl, yl + up, fv]);
    q.t.quad([gl, yl - 0.06, fv], [c, gh + gr - 0.06, fv], [c, gh + gr - 0.06, v0], [gl, yl - 0.06, v0]); q.t.quad([c, gh + gr - 0.06, fv], [gR, yr - 0.06, fv], [gR, yr - 0.06, v0], [c, gh + gr - 0.06, v0]);
    // door panels
    const gd = L.seed % 3 === 0 ? '#5b4a3a' : '#eceae4', dv = v0 + 0.1;
    q.t.color(L.trim); q.t.box(c - dw - 0.12, 0, v0 - 0.04, c - dw, dh + 0.12, v0 + 0.1, 'bk'); q.t.box(c + dw, 0, v0 - 0.04, c + dw + 0.12, dh + 0.12, v0 + 0.1, 'bk'); q.t.box(c - dw, dh, v0 - 0.04, c + dw, dh + 0.12, v0 + 0.1, 'k');
    q.t.color(gd, 0.62).quad([c + dw, 0, dv + 0.02], [c - dw, 0, dv + 0.02], [c - dw, dh, dv + 0.02], [c + dw, dh, dv + 0.02]); q.t.color(gd);
    const rows = 4, cols = 4, rh = dh / rows, cw = dw * 2 / cols;
    for (let i = 0; i < rows; i++) {
      q.t.color(gd).quad([c + dw, i * rh + 0.012, dv], [c - dw, i * rh + 0.012, dv], [c - dw, (i + 1) * rh - 0.012, dv], [c + dw, (i + 1) * rh - 0.012, dv]);
      if (!low) for (let k = 0; k < cols; k++) { const pa = c - dw + k * cw + 0.12, pb = pa + cw - 0.24, ya = i * rh + 0.1, yb = (i + 1) * rh - 0.1; if (i === rows - 1 && L.seed % 2) q.t.color('#20262c'); else q.t.color(gd, 0.86); q.t.quad([pb, ya, dv - 0.012], [pa, ya, dv - 0.012], [pa, yb, dv - 0.012], [pb, yb, dv - 0.012]); q.t.color(gd, 1.04); if (!(i === rows - 1 && L.seed % 2)) q.t.quad([pb - 0.05, ya + 0.05, dv - 0.018], [pa + 0.05, ya + 0.05, dv - 0.018], [pa + 0.05, yb - 0.05, dv - 0.018], [pb - 0.05, yb - 0.05, dv - 0.018]); }
    }
  }
  for (const k in q) q[k].frame(null);
}

/** The front door leaf, hinged at (hu, v), running to +u. */
export function doorLeaf(q, L, hu, v, th) {
  const w = DOOR_W, h = DOOR_H; q.color(L.door).box(hu, 0.02, v - th / 2, hu + w, h, v + th / 2, 'b');
  for (const s of [-1, 1]) {
    const y = v + s * (th / 2 + 0.006), put = (a, b, y0, y1) => (s < 0 ? q.quad([b, y0, y], [a, y0, y], [a, y1, y], [b, y1, y]) : q.quad([a, y0, y], [b, y0, y], [b, y1, y], [a, y1, y]));
    for (const [a, b, y0, y1, gl] of [[0.14, 0.48, 0.22, 0.95], [0.57, 0.91, 0.22, 0.95], [0.14, 0.48, 1.08, 1.6], [0.57, 0.91, 1.08, 1.6], [0.14, 0.91, 1.7, 1.98, 1]]) { q.color(gl ? '#26323c' : L.door, gl ? 1 : 0.72); put(hu + a, hu + b, y0, y1); }
    q.color('#c9a24b').box(hu + w - 0.13, 1.0, v + s * 0.055 - 0.025, hu + w - 0.06, 1.07, v + s * 0.055 + 0.025, '');
  }
}
