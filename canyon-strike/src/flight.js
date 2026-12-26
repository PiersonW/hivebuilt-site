// How the jet flies. "Easy" points the nose where you steer; "Real" is roll and pull like a true jet.
import * as THREE from 'three';
import { clamp, damp, lerp, ss } from './util.js?v=5b3b5c8';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), ex = (v) => Math.sign(v) * Math.abs(v) ** 1.35;
export const TURN = .90;   // how hard the jet can turn at cruising speed (radians a second)
export const V_SLOW = 128, V_CRUISE = 222, V_BURN = 298;
export class Flight {
  constructor() { this.pos = V(); this.vel = V(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.f = V(0, 0, -1); this.u = V(0, 1, 0); this.r = V(1, 0, 0); this.pts = [V(0, -.6, -8), V(5.9, 0, 2.6), V(-5.9, 0, 2.6), V(0, -.9, 5), V(1.9, 3.2, 6), V(-1.9, 3.2, 6)]; }
  start(W, k, up = 42) { const T = W.T; this.W = W; W.at(k, 0, up, this.pos); this.h = -T.a[k]; this.p = Math.atan(T.g[k]); this.b = 0; this.yr = this.pr = this.rr = 0; this.v = 215; this.fuel = 1; this.hp = 100; this.G = 1; this.grey = 0; this.k = k; this.near = W.near(this.pos.x, this.pos.z, k); this.agl = up; this.side = 99; this.low = 0; this.scrape = 0; this.dead = null; this.thr = { burn: 0, brake: 0 }; this.stick = { x: 0, y: 0 }; this.q.setFromEuler(this.e.set(this.p, this.h, 0)); this.axes(); this.vel.copy(this.f).multiplyScalar(this.v); this.hit = 0; this.clip = 0; }
  axes() { this.f.set(0, 0, -1).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); this.r.set(1, 0, 0).applyQuaternion(this.q); }
  // c: { x, y (up is +), yaw, burn, brake }, o: { real, help 0..1, tough }
  update(dt, c, o) {
    const W = this.W, v = this.v, tr = clamp(1.36 - (v - 128) / 270, .70, 1.36), x = ex(clamp(c.x, -1, 1)), y = ex(clamp(c.y, -1, 1)); this.stick.x = c.x; this.stick.y = c.y; const burn = c.burn && this.fuel > .01 ? 1 : 0; this.thr.burn = burn; this.thr.brake = c.brake ? 1 : 0;
    const N = this.near; let hx = 0, hy = 0;
    if (o.help > 0 && N) { // gentle help: keep off the walls and the ground
      const look = 1.15, ax = this.pos.x + this.vel.x * look, az = this.pos.z + this.vel.z * look, ay = this.pos.y + this.vel.y * look, g = W.h(ax, az), A = W.near(ax, az, this.k, 90), gap = ay - g; const lid = N.floor + N.ceil * (o.lid || 1); hy = g > A.floor + 45 ? 0 : clamp((26 - gap) / 34) * o.help * 1.1; hy -= ss(lid - 26, lid + 14, ay) * o.help * .9; const e = A.off / Math.max(40, A.w); hx = -Math.sign(e) * ss(.36, .95, Math.abs(e)) * o.help * 1.25; if (W.pillars.some((p) => p.k > this.k - 6 && p.k < this.k + 95)) hx *= .15; }
    let w; if (!o.real) {
      const Wm = TURN * tr, k = 5.2; this.yr = damp(this.yr, clamp(x + hx, -1.1, 1.1) * Wm, k, dt); this.pr = damp(this.pr, clamp(y + hy, -1.1, 1.1) * Wm * .86, k, dt); this.h -= this.yr * dt; this.p = clamp(this.p + this.pr * dt, -1.05, 1.1); if (Math.abs(this.p) > .85) this.p = damp(this.p, Math.sign(this.p) * .85, 2, dt); if (Math.abs(y) < .05) this.p = damp(this.p, clamp(this.p, -.5, .5), .8, dt);
      const tb = -clamp(this.yr / Wm, -1, 1) * 1.28 * (1 - .35 * Math.abs(y)); this.b = damp(this.b, tb, 6.5, dt); this.q.setFromEuler(this.e.set(this.p, this.h, this.b)); w = Math.hypot(this.yr, this.pr);
    } else {
      this.rr = damp(this.rr, x * 4.1, 9, dt); this.pr = damp(this.pr, (y > 0 ? y * 1.12 : y * .6) * tr + hy * .5 * Math.max(0, this.u.y), 7, dt); this.yr = damp(this.yr, (c.yaw || 0) * .42, 5, dt);
      const d = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pr * dt, -this.yr * dt, -this.rr * dt, 'YXZ')); this.q.multiply(d); const sink = (1 - this.u.y) * .035 * dt; if (sink > 0) { const ax = V().crossVectors(this.f, UP); if (ax.lengthSq() > .01) this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(ax.normalize(), -sink)); } this.q.normalize(); this.e.setFromQuaternion(this.q); this.p = this.e.x; this.h = this.e.y; this.b = this.e.z; w = Math.abs(this.pr) + Math.abs(this.yr); }
    this.axes(); const load = clamp(w / (TURN * tr)), vt = burn ? V_BURN : c.brake ? V_SLOW : V_CRUISE; let a = (vt - v) * (burn ? .62 : c.brake ? .95 : v > vt ? .34 : .42); a -= load * load * (v / 222) * 17; a -= Math.sin(this.p) * 26; this.v = clamp(v + a * dt, 95, 345);
    this.G = damp(this.G, 1 + load * load * tr * 7.6 * (v / 222) * (this.pr < -.25 && Math.abs(this.yr) < .3 ? -.5 : 1), 8, dt); this.grey = damp(this.grey, ss(6.6, 9.5, this.G) * .75, this.G > 6.6 ? .55 : 1.8, dt);
    const dir = V().copy(this.vel).normalize().lerp(this.f, 1 - Math.exp(-dt * 8.5)).normalize(); this.vel.copy(dir).multiplyScalar(this.v); this.pos.addScaledVector(this.vel, dt);
    this.near = W.near(this.pos.x, this.pos.z, this.k); this.k = this.near.k; this.agl = this.pos.y - W.h(this.pos.x, this.pos.z);
    // close to the rock: that is how the burner fills up again
    let sd = 99; for (const s of [-1, 1]) for (const m of [12, 22, 34]) { const px = this.pos.x + Math.cos(this.h) * s * m, pz = this.pos.z - Math.sin(this.h) * s * m; if (W.h(px, pz) > this.pos.y - 4) { sd = Math.min(sd, m); break; } } this.side = sd; const close = Math.max(ss(38, 16, this.agl), ss(36, 14, sd)); this.low = damp(this.low, close, 6, dt); this.fuel = clamp(this.fuel + (burn ? -dt / 5.5 : dt * .03) + dt * .20 * close);
    this.hit = Math.max(0, this.hit - dt * 2); this.collide(dt, o); return this;
  }
  collide(dt, o) { const W = this.W, p = V(); let push = 0; this.scraped = null; this.clip = (this.clip || 0) - dt;
    for (let i = 0; i < this.pts.length; i++) { p.copy(this.pts[i]).applyQuaternion(this.q).add(this.pos); const g = W.h(p.x, p.z), dp = g - p.y; if (dp > 0) push = Math.max(push, dp); if (dp > 0) this.scraped = p.clone(); }
    if (push > 0) { const e = 3, nx = W.h(this.pos.x - e, this.pos.z) - W.h(this.pos.x + e, this.pos.z), nz = W.h(this.pos.x, this.pos.z - e) - W.h(this.pos.x, this.pos.z + e), n = V(nx, 2 * e, nz).normalize(), into = -this.vel.dot(n) / this.v; const deep = W.h(this.pos.x, this.pos.z) > this.pos.y - .3;
      if (into > (o.tough ? .85 : .34) || (deep && into > (o.tough ? .75 : .2))) { this.dead = 'crash'; return; } this.hp -= dt * (o.tough ? 22 : 110) + (this.hit <= 0 ? (o.tough ? 6 : 16) : 0); this.hit = 1; this.pos.addScaledVector(n, Math.min(push + .4, 4)); if (into > 0) { this.vel.addScaledVector(n, into * this.v * 1.25).setLength(this.v); const f = V().copy(this.vel).normalize(); if (this.h !== undefined) { this.h = lerp(this.h, this.h + Math.atan2(Math.sin(Math.atan2(-f.x, -f.z) - this.h), Math.cos(Math.atan2(-f.x, -f.z) - this.h)), .5); this.p = Math.max(this.p, Math.asin(clamp(f.y, -1, 1))); if (!o.real) this.q.setFromEuler(this.e.set(this.p, this.h, this.b)); else this.q.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.p, this.h, this.b, 'YXZ')), .5); this.axes(); } } if (this.hp <= 0) this.dead = 'crash'; }
    const t = this.props?.touch(this.pos, 3.2, this.k) || this.props?.touch(p.copy(this.pts[1]).applyQuaternion(this.q).add(this.pos), .4, this.k) || this.props?.touch(p.copy(this.pts[2]).applyQuaternion(this.q).add(this.pos), .4, this.k); if (o.tough && !(this.hit > 0)) this.hp = Math.min(100, this.hp + dt * 2.5); if (t && !o.tough) this.dead = t; else if (t && !(this.clip > 0)) { this.clip = 1.2; this.hp -= 20; this.hit = 1; this.scraped = this.pos.clone(); if (this.hp <= 0) this.dead = t; } }
}
// Flies the route by itself: behind the menu, and to check that every route can be done.
export class Bot {
  constructor(o = {}) { this.o = { up: 46, burn: true, ...o }; }
  read(J, W, props) {
    const T = W.T, v = J.v, la = clamp(v * .92 / 6, 24, 50), k = Math.min(T.n - 3, J.near.s + la); let off = 0, up = this.o.up; const climb = k > T.mark.climb - 20;
    for (const p of W.pillars) { const d = p.k - J.near.s; if (d > -6 && d < 85) off = p.off > 0 ? p.off - p.r - 34 : p.off < 0 ? p.off + p.r + 34 : p.r + 32; }
    if (climb && k < T.mark.target - 30) up = 62; if (k > T.mark.target - 45 && k < T.mark.target + 40) up = 72; const t = W.at(k, off, up); for (let i = 1; i <= 4; i++) { const q = V().lerpVectors(J.pos, t, i / 4), g = W.h(q.x, q.z) + 24; if (q.y < g) t.y += (g - q.y) * 1.2; }
    const d = t.sub(J.pos), h = Math.atan2(-d.x, -d.z), p = Math.atan2(d.y, Math.hypot(d.x, d.z)), dh = Math.atan2(Math.sin(h - J.h), Math.cos(h - J.h)), dp = p - J.p, root = (q) => Math.sign(q) * Math.min(1, Math.abs(q)) ** .74; let mk = 0; for (let i = 8; i < 90; i += 4) mk = Math.max(mk, Math.abs(T.k[Math.min(T.n - 1, J.k + i)]));
    const need = mk * v / (TURN * clamp(1.36 - (v - 128) / 270, .70, 1.36)); return { x: root(clamp(-dh * 2.9, -1, 1)), y: root(clamp(dp * 3.4, -1, 1)), yaw: 0, burn: this.o.burn && need < .62 && Math.abs(dh) < .22, brake: need > .93 && v > 150 };
  }
}
