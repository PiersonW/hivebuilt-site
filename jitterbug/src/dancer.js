// One dancer: real footsteps that stay planted, legs and arms that reach where they should, skirts that swing.
import * as THREE from 'three'; import { B } from './body.js?v=0aaa0da'; import { clamp, lerp, ss, TAU, damp } from './util.js?v=0aaa0da';
const S45 = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i / 8 * TAU), Math.sin(i / 8 * TAU)]);
// 3x3 rotations as [X, Y, Z] columns in one array of nine
export const rot = (yaw, pitch = 0, roll = 0, o = new Float64Array(9)) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll); // Ry * Rx * Rz
  o[0] = cy * cr + sy * sp * sr; o[1] = cp * sr; o[2] = -sy * cr + cy * sp * sr; o[3] = -cy * sr + sy * sp * cr; o[4] = cp * cr; o[5] = sy * sr + cy * sp * cr; o[6] = sy * cp; o[7] = -sp; o[8] = cy * cp; return o; };
export const mul = (R, x, y, z, p, s = 1) => [p[0] + (R[0] * x + R[3] * y + R[6] * z) * s, p[1] + (R[1] * x + R[4] * y + R[7] * z) * s, p[2] + (R[2] * x + R[5] * y + R[8] * z) * s];
const Q = 0.4226, W = 0.9063, tmp = new Float64Array(9);
// aim a bone from a to b with its front towards `pole`. bind: 0 hangs straight down, +1/-1 the left/right arm's rest slant
function aim(a, b, pole, bind, o) {
  let yx = a[0] - b[0], yy = a[1] - b[1], yz = a[2] - b[2], l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; const d = pole[0] * yx + pole[1] * yy + pole[2] * yz; let zx = pole[0] - yx * d, zy = pole[1] - yy * d, zz = pole[2] - yz * d; l = Math.hypot(zx, zy, zz); if (l < 1e-5) { zx = 0; zy = 0; zz = 1; l = 1; } zx /= l; zy /= l; zz /= l;
  const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx; if (!bind) { o[0] = xx; o[1] = xy; o[2] = xz; o[3] = yx; o[4] = yy; o[5] = yz; } else { const q = bind; o[0] = xx * W - yx * Q * q; o[1] = xy * W - yy * Q * q; o[2] = xz * W - yz * Q * q; o[3] = xx * Q * q + yx * W; o[4] = xy * Q * q + yy * W; o[5] = xz * Q * q + yz * W; } o[6] = zx; o[7] = zy; o[8] = zz; return o;
}
// where the knee or elbow goes
function bendAt(a, t, l1, l2, pole) { let dx = t[0] - a[0], dy = t[1] - a[1], dz = t[2] - a[2], d = Math.hypot(dx, dy, dz) || 1e-4; const m = (l1 + l2) * .9995; if (d > m) { const k = m / d; t[0] = a[0] + dx * k; t[1] = a[1] + dy * k; t[2] = a[2] + dz * k; dx *= k; dy *= k; dz *= k; d = m; } const u = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)); dx /= d; dy /= d; dz /= d; const k = pole[0] * dx + pole[1] * dy + pole[2] * dz; let px = pole[0] - dx * k, py = pole[1] - dy * k, pz = pole[2] - dz * k; const l = Math.hypot(px, py, pz) || 1; return [a[0] + dx * u + px / l * h, a[1] + dy * u + py / l * h, a[2] + dz * u + pz / l * h]; }

const sphere = () => new THREE.Sphere(new THREE.Vector3(), 1.3);
export class Dancer {
  // fit: { hi, lo, pal(rnd) } from outfits.js
  constructor(fit, mat, rnd, { scale = 1, dance, kid = false } = {}) {
    this.fit = fit; this.rnd = rnd; this.kid = kid; this.s = scale * (fit.hi.userData.f ? .955 : 1); this.headS = kid ? 1.42 : 1; this.info = fit.hi.userData; this.dance = dance; this.seed = rnd() * 1000; this.ph = rnd() * TAU; this.late = (rnd() - .5) * .05; this.partner = null; this.lead = null;
    const n = 16; this.m = new Float32Array(n * n * 4); const sk = new THREE.Skeleton([new THREE.Bone()], [new THREE.Matrix4()]); sk.boneMatrices = this.m; sk.boneTexture = new THREE.DataTexture(this.m, n, n, THREE.RGBAFormat, THREE.FloatType); sk.update = () => {}; this.sk = sk;
    const o = this.mesh = new THREE.SkinnedMesh(fit.lo, mat); o.bindMode = 'detached'; o.bindMatrix.identity(); o.bindMatrixInverse.identity(); o.skeleton = sk; o.boundingSphere = sphere(); o.castShadow = true; o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrixWorld = () => {};
    this.setPal(fit.pal(rnd)); this.foot = [0, 1].map((i) => ({ i, q: i ? -1 : 1, x: 0, z: 0, y: 0, yaw: 0, pitch: 0, b0: -9, b1: -9, on: false, vy: 0, tx: 0, tz: 0, tyaw: 0, land: 0 })); this.queue = []; this.cyc = null;
    this.r = { x: 0, z: 0, yaw: 0 }; this.r2 = { x: 0, z: 0, yaw: 0 }; this.P = {}; this.sw1 = new Float32Array(8); this.sv1 = new Float32Array(8); this.sw2 = new Float32Array(8); this.sv2 = new Float32Array(8); this.R = Array.from({ length: B.N }, () => new Float64Array(9)); this.p = Array.from({ length: B.N }, () => [0, 0, 0]); this.tl = 0; this.fp = [{}, {}]; this.py = 0; this.lastYaw = 0; this.spin = 0; this.vx = this.vz = 0; this.blink = 0;
  }
  setPal(c) { for (let i = 0; i < 12; i++) { const k = new THREE.Color(c[i] ?? '#888'); this.m.set([k.r, k.g, k.b, 1], (B.PAL * 4 + i) * 4); } this.pal = c; }
  // ---- feet
  root(b, o) { this.dance.root(this, b, o); const g = this.ofs; if (g) { o.x += g.x; o.z += g.z; } return o; }
  begin(b) { this.queue.length = 0; this.cyc = null; const r = this.root(b, this.r), c = Math.cos(r.yaw), s = Math.sin(r.yaw); for (const f of this.foot) { const x = f.q * .10 * this.s; f.x = f.tx = r.x + c * x; f.z = f.tz = r.z - s * x; f.yaw = f.tyaw = r.yaw; f.on = false; f.y = 0; f.pitch = 0; } this.lastYaw = r.yaw; this.px = r.x; this.pz = r.z; this.py = 0; }
  steps(b, W) {
    const D = this.dance, L = D.len(this); let c = Math.floor((b + 1.7) / L); if (this.cyc === null) this.cyc = c - 1; while (this.cyc < c) { this.cyc++; for (const q of D.cycle(this, this.cyc)) { const t = q.b + this.cyc * L + this.late; if (t + q.d > b) this.queue.push({ ...q, b: t }); } }
    // pick the landing spot early, so the floor can show where the shoe will come down
    const early = W?.early || 0; for (const q of this.queue) if (q.tx === undefined && b >= q.b - early) this.spot(q, W);
    for (let i = 0; i < this.queue.length; i++) { const q = this.queue[i]; if (b < q.b) continue; this.queue.splice(i--, 1); const f = this.foot[q.f]; f.on = true; f.b0 = q.b; f.b1 = q.b + q.d; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fyaw = f.yaw; f.fp = f.pitch; f.lift = (q.h ?? .06) * this.s; f.kind = q.k || 0; f.q0 = q; f.hold = q.up || 0; f.tp = q.p || 0;
      f.tx = q.tx; f.tz = q.tz; let dy = q.tyaw - f.yaw; dy -= Math.round(dy / TAU) * TAU; f.tyaw = f.yaw + dy; f.aimed = q.aimed; if (q.aimed) f.lift = Math.max(f.lift, .11 * this.s); }
    for (const f of this.foot) { const oy = f.y; if (f.on) { const u = clamp((b - f.b0) / (f.b1 - f.b0)), e = ss(0, 1, u * 1.04), up = f.hold; f.x = lerp(f.fx, f.tx, e); f.z = lerp(f.fz, f.tz, e); f.yaw = lerp(f.fyaw, f.tyaw, e); const arc = Math.sin(Math.PI * u ** (f.kind === 'stomp' ? 1.5 : 1.1)); f.y = lerp(f.fy, up, e) + f.lift * arc; const tp = f.tp; f.pitch = lerp(f.fp, tp, e) + (f.kind === 'flat' ? 0 : tp > .8 ? .1 * arc : .55 * Math.sin(Math.PI * Math.min(1, u * 1.9)) * Math.min(1, f.lift * 9) * (u < .53 ? 1 : 0) - (this.info.shoe.hh > .05 ? -.12 : .22) * ss(.45, .8, u) * ss(1, .88, u) * Math.min(1, f.lift * 9)); if (u >= 1) { f.on = false; f.y = up; f.pitch = tp; f.land = f.kind === 'tap' || up > .02 ? 0 : 1; } }
      f.vy = f.y - oy; }
  }
  spot(q, W) {
    const f = this.foot[q.f], r = this.root(q.b + q.d, this.r2), cy = Math.cos(r.yaw), sy = Math.sin(r.yaw), x = (f.q * (q.w ?? .10) + (q.x || 0)) * this.s, z = (q.z || 0) * this.s; q.tx = r.x + cy * x + sy * z; q.tz = r.z - sy * x + cy * z; q.tyaw = r.yaw + (q.yaw ?? f.q * .16);
    W?.aim?.(this, f, q, r); if (W) for (const a of W.avoid) { const dx = q.tx + Math.sin(q.tyaw) * .05 - a.x, dz = q.tz + Math.cos(q.tyaw) * .05 - a.z, d = Math.hypot(dx, dz), R = a.r + .15 * this.s; if (d < R) { const k = (R - d) / (d || 1); q.tx += (d ? dx : 1) * k; q.tz += dz * k; } }
  }
  // ---- body: hips, spine, head and legs
  core(b, dt, W) {
    const s = this.s, r = this.root(b, this.r), P = this.P; P.x = P.y = P.z = P.hy = P.hr = P.hp = P.sp = P.sr = P.cy = P.cr = P.cp = P.ny = P.np = 0; P.L = null; P.Rr = null; P.shr = 0; this.dance.pose(this, b, P); this.steps(b, W);
    let dy = r.yaw - this.lastYaw; dy -= Math.round(dy / TAU) * TAU; this.lastYaw = r.yaw; if (dt > 0) { this.spin = damp(this.spin, clamp(dy / dt, -9, 9), 9, dt); this.vx = damp(this.vx, clamp((r.x - this.px) / dt, -3, 3), 8, dt); this.vz = damp(this.vz, clamp((r.z - this.pz) / dt, -3, 3), 8, dt); } this.px = r.x; this.pz = r.z;
    const AH = this.info.ankle, R = this.R, p = this.p, Rh = rot(r.yaw + P.hy, P.hp, P.hr, R[0]), cy = Math.cos(r.yaw), sy = Math.sin(r.yaw), hx = r.x + (cy * P.x + sy * P.z) * s, hz = r.z + (-sy * P.x + cy * P.z) * s; let top = (AH + .845 * (1 - .012) + .03 + P.y) * s;
    const an = [];
    for (const f of this.foot) { const k = f.q, F = this.fp[f.i]; let pit = f.pitch; const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), behind = ((hx - f.x) * fx + (hz - f.z) * fz) / s; if (f.y < .02 * s && pit < .8) pit = Math.max(pit, clamp((behind - .10) * 2.6, 0, .85)); if (P.toe && pit < .8) pit = Math.max(pit, P.toe); f.pit = pit;
      const Rf = rot(f.yaw, pit, 0, R[k > 0 ? B.ftL : B.ftR]), pv = pit > .95 ? .188 : pit > 0 ? .115 : -.055, sole = pit > .95 ? .012 : 0, base = [f.x + fx * pv * s, f.y + sole * s, f.z + fz * pv * s], A = mul(Rf, 0, AH, -pv, base, s); an.push(A); p[k > 0 ? B.ftL : B.ftR] = A;
      const tb = pit > .95 ? pit : pit > 0 ? lerp(0, pit * .4, clamp(f.y * 25)) : pit; rot(f.yaw, tb, 0, R[k > 0 ? B.toL : B.toR]); p[k > 0 ? B.toL : B.toR] = mul(Rf, 0, .010 - AH, .115, A, s); F.fx = fx; F.fz = fz;
      const jx = hx + Rh[0] * .088 * k * s, jz = hz + Rh[2] * .088 * k * s, h = Math.hypot(jx - A[0], jz - A[2]), L = .842 * s; if (!f.hold) top = Math.min(top, A[1] + Math.sqrt(Math.max(.05, L * L - h * h)) + .03 * s + (P.hop || 0) * s * 0); }
    if (P.hop) top += P.hop * s; this.py = dt > 0 && Math.abs(top - this.py) < .3 ? damp(this.py, top, 26, dt) : top; const H = p[0] = [hx, this.py, hz];
    for (let i = 0; i < 2; i++) { const k = i ? -1 : 1, j = mul(Rh, .088 * k, -.03, 0, H, s), F = this.fp[i], pole = [F.fx * .75 + Rh[6] * .5 + Rh[0] * k * .12, .25, F.fz * .75 + Rh[8] * .5 + Rh[2] * k * .12], A = an[i], t = [A[0], A[1], A[2]], kn = bendAt(j, t, .43 * s, .415 * s, pole), a = k > 0 ? B.thL : B.thR; p[a] = j; p[a + 1] = kn; aim(j, kn, pole, 0, R[a]); aim(kn, t, pole, 0, R[a + 1]); if (Math.hypot(t[0] - A[0], t[1] - A[1], t[2] - A[2]) > .002) { p[a + 2] = t; } }
    p[1] = mul(Rh, 0, .10, 0, H, s); rot(r.yaw + P.hy * .4 + P.cy * .4, P.sp * .6 + P.hp * .5, P.sr * .6 + P.hr * .1, R[1]); p[2] = mul(R[1], 0, .18, 0, p[1], s); rot(r.yaw + P.cy, P.sp + P.cp, P.sr + P.cr, R[2]); p[3] = mul(R[2], 0, .25, -.008, p[2], s); rot(r.yaw + P.cy * .5 + P.ny * .5, (P.sp + P.cp) * .5 + P.np * .5, (P.sr + P.cr) * .4, R[3]); p[4] = mul(R[3], 0, .070, .008, p[3], s); rot(r.yaw + P.cy * .3 + P.ny, P.np + (P.sp + P.cp) * .15, (P.nr || 0) + (P.sr + P.cr) * .25, R[4]);
    this.tl = damp(this.tl, clamp(Math.hypot(this.vx, this.vz) * .5 + Math.abs(this.spin) * .09, 0, .9), 6, dt || 1); p[B.tail] = mul(R[4], 0, .125 * this.headS, -.085 * this.headS, p[4], s); rot(r.yaw + P.ny - this.spin * .05, this.tl + .08 * Math.sin(b * Math.PI), 0, R[B.tail]);
  }
  // ---- arms: P.L / P.Rr are hand goals [out, up, front] from the chest, or world points {w:[x,y,z]}
  arms() {
    const { s, p, R, P } = this, Rc = R[2], f = this.info.f, sx = f ? .152 : .178; for (const k of [1, -1]) { const g = (k > 0 ? P.L : P.Rr) || [.25, -.28, .05], a = k > 0 ? B.uaL : B.uaR; const sh = mul(Rc, sx * k, .185 + P.shr, -.005, p[2], s), t = g.w ? [...g.w] : mul(Rc, g[0] * k, g[1], g[2], p[2], s), hi = clamp((t[1] - sh[1]) / (.3 * s), 0, 1); const e = g.e || [.55, -.7 + hi * .4, -.55 + hi * .35], pole = [Rc[0] * e[0] * k + Rc[3] * e[1] + Rc[6] * e[2], Rc[1] * e[0] * k + Rc[4] * e[1] + Rc[7] * e[2], Rc[2] * e[0] * k + Rc[5] * e[1] + Rc[8] * e[2]];
      const el = bendAt(sh, t, .275 * s, .25 * s, pole), front = [-pole[0] + Rc[6] * .4, -pole[1] + Rc[7] * .4, -pole[2] + Rc[8] * .4]; p[a] = sh; p[a + 1] = el; p[a + 2] = t; aim(sh, el, front, k, R[a]); aim(el, t, front, k, R[a + 1]); const q = [t[0] * 2 - el[0], t[1] * 2 - el[1], t[2] * 2 - el[2]]; if (g.d) { q[0] = t[0] + g.d[0]; q[1] = t[1] + g.d[1]; q[2] = t[2] + g.d[2]; } aim(t, q, front, k, R[a + 2]); }
  }
  skirt(dt) {
    const K = this.info.skirt, { p, R, s } = this, Rh = R[0]; if (!K && !this.fit.swing) return; const { r0, y0, len, slope } = K || { r0: .15, y0: 1.0, len: .35, slope: .4 }, half = len * .52, sp = this.spin * this.spin, vx = this.vx, vz = this.vz, vy = this.vyb || 0; dt = Math.min(dt, .033);
    for (let i = 0; i < 8; i++) { const [c, n] = S45[i], wx = Rh[0] * c + Rh[6] * n, wz = Rh[2] * c + Rh[8] * n; let need1 = 0, need2 = 0; const kn2 = clamp((.48 - half) / .08); if (K) for (const a of [B.thL, B.thR]) { const kn = p[a + 1], an = p[a + 2], hx = kn[0] - p[0][0], hz = kn[2] - p[0][2], out = (hx * wx + hz * wz) / s, side = Math.abs(hx * wz - hz * wx) / s, fall = Math.exp(-((side / .25) ** 2)), dep = Math.max(.12, y0 + 0 - (kn[1] - p[0][1]) / s - .96); need1 = Math.max(need1, Math.atan2(out + .095 - r0, dep) * fall); const o2 = ((an[0] - p[0][0]) * wx + (an[2] - p[0][2]) * wz) / s, s2 = Math.abs((an[0] - p[0][0]) * wz - (an[2] - p[0][2]) * wx) / s; if (len > .6) need2 = Math.max(need2, Math.atan2(o2 + .06 - r0, .9) * Math.exp(-((s2 / .25) ** 2))); }
      const rest = Math.atan(slope), flare = Math.min(1.05 - len * .35, sp * .022), lag = clamp(-(vx * wx + vz * wz) * .28, -.12, .5), t1 = Math.max(flare + lag, need1 - rest, -rest * .2), t2 = Math.max(flare * 1.15 + lag * 1.5 - Math.max(0, need1 - rest) * .55 * (1 - kn2), need2 - rest, (need1 - rest) * kn2, -rest);
      const st = (x, v, t, k, d) => { v[i] += ((t - x[i]) * k - v[i] * d) * dt; x[i] += v[i] * dt; }; st(this.sw1, this.sv1, t1, 190, 15); if (this.sw1[i] < need1 - rest) this.sw1[i] = need1 - rest; st(this.sw2, this.sv2, t2, 110, 9); if (kn2 && this.sw2[i] < (need1 - rest) * kn2) this.sw2[i] = (need1 - rest) * kn2;
      // turn about the edge direction
      for (const [n0, ang, piv] of [[B.sk1, this.sw1[i], null], [B.sk2, this.sw2[i], 1]]) { const o = R[n0 + i], ca = Math.cos(ang), sa = Math.sin(ang); // local rotation: down swings outwards along (c,n)
        const ux = c, uz = n, tx = -n, tz = c; for (let j = 0; j < 3; j++) { const e = [j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0], u = e[0] * ux + e[2] * uz, t = e[0] * tx + e[2] * tz, y = e[1], u2 = u * ca - y * sa, y2 = u * sa + y * ca, lx = u2 * ux + t * tx, lz = u2 * uz + t * tz; o[j * 3] = Rh[0] * lx + Rh[3] * y2 + Rh[6] * lz; o[j * 3 + 1] = Rh[1] * lx + Rh[4] * y2 + Rh[7] * lz; o[j * 3 + 2] = Rh[2] * lx + Rh[5] * y2 + Rh[8] * lz; }
        const rr = K ? r0 : .15; if (!piv) p[n0 + i] = mul(Rh, c * rr, y0 - .96, n * rr, p[0], s); else { const o1 = R[B.sk1 + i]; p[n0 + i] = mul(o1, c * half * slope, -half, n * half * slope, p[B.sk1 + i], s); } } }
  }
  pack() {
    const { m, p, R, s } = this, J = this.info.J, K = this.info.skirt || { r0: .15, y0: 1.0, len: .35, slope: .4 }, half = K.len * .52; for (let b = 0; b < B.N; b++) { const q = R[b], k = b === B.head || b === B.tail ? s * this.headS : s, t = p[b], o = b * 16; let jx, jy, jz; if (b >= B.sk1 && b < B.tail) { const i = (b - B.sk1) % 8, d = b >= B.sk2 ? 1 : 0, r = K.r0 + d * half * K.slope; jx = S45[i][0] * r; jz = S45[i][1] * r; jy = K.y0 - d * half; } else { const j = J[b]; jx = j[0]; jy = j[1]; jz = j[2]; if (b === B.toL || b === B.toR) jy = .095 - this.info.ankle; }
      for (let c = 0; c < 3; c++) { m[o + c * 4] = q[c * 3] * k; m[o + c * 4 + 1] = q[c * 3 + 1] * k; m[o + c * 4 + 2] = q[c * 3 + 2] * k; m[o + c * 4 + 3] = 0; }
      m[o + 12] = t[0] - (q[0] * jx + q[3] * jy + q[6] * jz) * k; m[o + 13] = t[1] - (q[1] * jx + q[4] * jy + q[7] * jz) * k; m[o + 14] = t[2] - (q[2] * jx + q[5] * jy + q[8] * jz) * k; m[o + 15] = 1; }
    this.sk.boneTexture.needsUpdate = true; this.mesh.boundingSphere.center.set(p[0][0], .95 * s, p[0][2]);
  }
  // the parts of a shoe that can squash or bump a bug: heel, arch, ball-to-toe. Each is a fat line [ax,ay,az,bx,by,bz,r,name]
  contacts(i, out) {
    const k = i ? 'R' : 'L', S = this.info.shoe, s = this.s, AH = this.info.ankle, A = this.p[B['ft' + k]], Rf = this.R[B['ft' + k]], T = this.p[B['to' + k]], Rt = this.R[B['to' + k]], w = S.w; const c0 = mul(Rt, 0, -.010, -.02, T, s), c1 = mul(Rt, 0, -.010, .05, T, s); out.push([...c0, ...c1, .045 * w * s, 1]);
    const st = S.heel === 'stiletto', hz = S.heel === 'cuban' ? -.034 : st ? -.054 : -.036, h0 = mul(Rf, 0, -AH, hz - (st ? 0 : .012), A, s), h1 = mul(Rf, 0, -AH, hz + (st ? 0 : .016), A, s); out.push([...h0, ...h1, (st ? .008 : S.heel === 'flare' ? .013 : .032 * w) * s, 2]); const g = S.heel === 'flat' ? 0 : S.hh * .55, a0 = mul(Rf, 0, g - AH, .0, A, s), a1 = mul(Rf, 0, g * .7 - AH, .075, A, s); out.push([...a0, ...a1, .033 * w * s, 3]); return out;
  }
  free() { this.sk.boneTexture.dispose(); this.mesh.removeFromParent(); }
}
