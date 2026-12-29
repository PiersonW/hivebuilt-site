// Everything lying in the garden to pick through: where each thing is, who holds it, which one is right, what's already gone.
// The same rules for every season. How the things look comes from the season's kit (season-*.js); the words here say 'flake'.
// kit: { g, mesh, R size, hold size in the hands, count(size), shapes or assign(), stand (grows upright and springs back), draw, tick, mine }
import * as THREE from 'three';
import { rng, clamp, mix, ease, surf } from './util.js?v=325fde3';
const N = 2400;                                        // room for the biggest garden of any season
export const SIZES = { small: { n: 'Small', W: 8, D: 7 }, medium: { n: 'Medium', W: 11, D: 9 }, large: { n: 'Large', W: 15, D: 12 } };
const Q = new THREE.Quaternion(), E = new THREE.Euler();

export class Field {
  constructor(scene) {
    this.s = scene; this.kit = null; this.bent = new Set(); this.onGone = null;
    for (const k of ['x', 'y', 'z', 'yaw', 'tx', 'tz', 'off', 'hx', 'hz', 'fx', 'fy', 'fz', 'spin', 'bx', 'bz']) this[k] = new Float32Array(N);
    this.flip = new Uint8Array(N); this.sid = new Uint16Array(N); this.gone = new Uint8Array(N); this.was = new Uint8Array(N); this.goneN = 0; this.by = new Array(N).fill(null); this.n = 0; this.fly = []; this.hi = -1; this.gust = 0; this.hide = -1;
  }
  use(kit) { if (kit === this.kit) return; if (this.kit) { this.kit.mesh.visible = false; if (this.kit.mine) this.kit.mine.mesh.visible = false; } this.kit = kit; this.g = kit.g; kit.mesh.frustumCulled = false; kit.mesh.visible = true; if (!kit.mesh.parent) { this.s.add(kit.mesh); if (kit.mine) this.s.add(kit.mine.mesh); } this.fly = []; this.bent.clear(); }
  // which flakes are in this garden (stays the same for a whole game)
  setup(seed, size, obstacles) {
    const r = rng(seed), s = SIZES[size]; this.W = s.W; this.D = s.D; this.obs = obstacles; this.n = this.kit.count(s, size); this.g.instanceCount = this.n;
    if (!this.kit.shapes) { this.sid.fill(0); return; }
    const all = Array.from({ length: this.kit.shapes }, (_, i) => i); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } for (let i = 0; i < this.n; i++) this.sid[i] = all[i];
  }
  // where they lie this round, and which one is the match. Same seed, same answer for everybody.
  layout(seed, past = [], animate = true) {
    const r = rng(seed), n = this.n, W = this.W - .5, D = this.D - .5, slot = Array.from({ length: n }, (_, i) => i), ox = r(), oy = r();
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slot[i], slot[j]] = [slot[j], slot[i]]; }
    for (let i = 0; i < n; i++) {
      const k = slot[i]; let x = (((k + 1) * .7548776662 + ox) % 1 - .5) * W + (r() - .5) * .14, z = (((k + 1) * .5698402910 + oy) % 1 - .5) * D + (r() - .5) * .14;
      for (const o of this.obs) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || .01; if (d < o.r + .2) { x = o.x + dx / d * (o.r + .2); z = o.z + dz / d * (o.r + .2); } }
      const L = k % 3, t = L ? .42 : .26; this.fx[i] = this.x[i]; this.fy[i] = this.y[i]; this.fz[i] = this.z[i]; this.x[i] = this.hx[i] = clamp(x, -W / 2, W / 2); this.z[i] = this.hz[i] = clamp(z, -D / 2, D / 2);
      this.off[i] = -L * .095 + (r() - .5) * .035; this.yaw[i] = r() * 1.047; this.tx[i] = (r() + r() - 1) * t; this.tz[i] = (r() + r() - 1) * t; this.spin[i] = r(); this.by[i] = null; this.was[i] = this.gone[i]; this.gone[i] = 0;
      if (this.kit.stand) { this.off[i] = (this.spin[i] - .5) * .13; this.tx[i] *= .3; this.tz[i] *= .3; this.bx[i] = this.bz[i] = 0; }
    } this.goneN = 0; this.flip.fill(0);      // 1: lies face down until someone picks it up (assign decides)
    // the match: on top of the snow, away from the front door, and clearly different from every other flake here
    let best = -1, bs = -1; for (let tries = 0; tries < 60; tries++) {
      const i = Math.floor(r() * n); if ((this.kit.shapes && (slot[i] % 3 || past.includes(this.sid[i]))) || Math.hypot(this.x[i], this.z[i] + this.D / 2) < 2.6 || this.obs.some((o) => Math.hypot(this.x[i] - o.x, this.z[i] - o.z) < o.r + .45)) continue;
      let twins = 0; if (this.kit.shapes) for (let j = 0; j < n; j++) if (j !== i && this.kit.twins(this.sid[i], this.sid[j])) twins++;
      const sc = 10 - twins; if (sc > bs) { bs = sc; best = i; } if (!twins) break;
    }
    if (best < 0) best = slot.indexOf(0); this.target = best; if (this.kit.shapes) this.off[best] = .02; else this.kit.assign(this, r, past); const a = r() * 6.283, q = r() * .5; this.hint = [Math.cos(a) * q, Math.sin(a) * q];
    this.fly.length = 0; this.bent.clear(); this.hi = -1; this.hide = -1; this.gust = animate ? 1 : 0; if (!animate) for (let i = 0; i < n; i++) this.y[i] = this.rest(i); this.all = true; return best;
  }
  rest(i) { if (this.kit.stand) return surf(this.x[i], this.z[i]) - .5 + this.kit.stand + this.off[i]; return surf(this.x[i], this.z[i]) + this.off[i] - (this.dent ? this.dent(this.x[i], this.z[i]) * .5 : 0); }
  put(i, x, y, z, q, scale, st, dark, open = 0) {
    const p = this.g.attributes.aPos.array, a = this.g.attributes.aQ.array, s = this.g.attributes.aSt.array, j = i * 3, k = i * 4;
    p[j] = x; p[j + 1] = y; p[j + 2] = z; a[k] = q.x; a[k + 1] = q.y; a[k + 2] = q.z; a[k + 3] = q.w; s[k] = this.sid[i]; s[k + 1] = st; s[k + 2] = scale; s[k + 3] = this.kit.stand ? open : dark;
  }
  settle(i) { if (this.gone[i]) { this.put(i, 0, -9, 0, Q, 0, 0, 0); return; } if (this.kit.stand) { const bx = this.bx[i], bz = this.bz[i]; E.set(this.tx[i] + bz * 1.5, this.yaw[i], this.tz[i] - bx * 1.5, 'XZY'); Q.setFromEuler(E); this.y[i] = this.rest(i) - Math.hypot(bx, bz) * .35; this.put(i, this.x[i] + bx, this.y[i], this.z[i] + bz, Q, this.kit.R, this.hi === i ? 1 : 0, 0); return; }
    E.set(this.tx[i] + this.flip[i] * Math.PI, this.yaw[i], this.tz[i], 'XZY'); Q.setFromEuler(E); this.y[i] = this.rest(i); this.put(i, this.x[i], this.y[i], this.z[i], Q, this.kit.R, this.hi === i ? 1 : 0, clamp(-this.off[i] * 5.2, 0, 1)); }
  light(i) { if (i === this.hi) return; const o = this.hi; this.hi = i; if (o >= 0 && !this.by[o]) this.settle(o); if (i >= 0 && !this.by[i]) this.settle(i); this.dirty = true; }
  take(i, who) { this.by[i] = who; if (this.hi === i) this.hi = -1; this.fly = this.fly.filter((f) => f.i !== i); }
  // a looked-at flake that isn't the match melts away for the rest of the round. The match itself can never melt.
  // to: knocked out of someone's hands, so it flies there first and then melts
  melt(i, from, q, to) { this.by[i] = null; if (this.hi === i) this.hi = -1; if (i === this.target || this.gone[i]) return; this.gone[i] = 1; this.goneN++; const p = this.g.attributes.aPos.array; this.fly = this.fly.filter((f) => f.i !== i); this.fly.push({ i, t: 0, melt: 1, puff: !!from, to: to && [clamp(to.x, .3 - this.W / 2, this.W / 2 - .3), .75, clamp(to.z, .3 - this.D / 2, this.D / 2 - .3)], w: 0, q: q ? q.clone() : new THREE.Quaternion(), a: from ? [from.x, from.y, from.z] : [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] }); }
  // which flakes have melted, as a short piece of text (for friends who join late or miss a message)
  meltList() { let s = ''; for (let i = 0; i < this.n; i += 6) { let v = 0; for (let k = 0; k < 6; k++) if (this.gone[i + k]) v |= 1 << k; s += String.fromCharCode(48 + v); } return s; }
  meltFrom(s) { if (typeof s !== 'string') return; for (let i = 0; i < this.n; i++) if (((s.charCodeAt(Math.floor(i / 6)) - 48) >> (i % 6)) & 1 && !this.gone[i] && !this.by[i]) this.melt(i); }
  drop(i, x, z, from) { const p = this.g.attributes.aPos.array, W = this.W / 2 - .3, D = this.D / 2 - .3; for (const o of this.obs) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || .01; if (d < o.r + .4) { x = o.x + dx / d * (o.r + .4); z = o.z + dz / d * (o.r + .4); } } this.by[i] = null; this.flip[i] = 0; this.fly = this.fly.filter((f) => f.i !== i); this.x[i] = clamp(x, -W, W); this.z[i] = clamp(z, -D, D); this.off[i] = .015; this.fly.push({ i, t: 0, a: from ? [from.x, from.y, from.z] : [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] }); }
  // wading: flakes slide out of a fairy's way and pile up beside the path
  wade(x, z, dt) {
    if (this.kit.stand) { for (let i = 0; i < this.n; i++) { if (this.gone[i] || this.by[i]) continue; const dx = this.x[i] - x, dz = this.z[i] - z, d2 = dx * dx + dz * dz; if (d2 > .2) continue; const d = Math.sqrt(d2) || .01, m = (.45 - d) * .75; this.bx[i] = dx / d * m; this.bz[i] = dz / d * m; this.bent.add(i); } return; }      // growing things bend out of the way and spring back
    const W = this.W / 2 - .2, D = this.D / 2 - .2, k = Math.min(1, dt * 13); for (let i = 0; i < this.n; i++) { if (this.gone[i]) continue; const dx = this.x[i] - x, dz = this.z[i] - z, d2 = dx * dx + dz * dz; if (d2 > .1764 || this.by[i]) continue; const d = Math.sqrt(d2) || .01, m = (.42 - d) * k; this.x[i] = clamp(this.x[i] + dx / d * m, -W, W); this.z[i] = clamp(this.z[i] + dz / d * m, -D, D); this.yaw[i] += m * 2; this.tx[i] += dz / d * m * .5; this.tz[i] -= dx / d * m * .5; this.tx[i] = clamp(this.tx[i], -.5, .5); this.tz[i] = clamp(this.tz[i], -.5, .5); if (this.off[i] < 0) this.off[i] += m * .06; this.settle(i); } this.dirty = true;
  }
  update(dt, t) {
    this.kit.tick(t); const R = this.kit.R, H = this.kit.hold; for (const i of this.bent) { const k = Math.exp(-3.2 * dt); this.bx[i] *= k; this.bz[i] *= k; if (Math.hypot(this.bx[i], this.bz[i]) < .004 || this.by[i] || this.gone[i]) { this.bx[i] = this.bz[i] = 0; this.bent.delete(i); } if (!this.by[i] && !this.gone[i] && !this.gust && !this.fly.some((f) => f.i === i)) { this.settle(i); this.dirty = true; } }
    if (this.all && !this.gust) { this.all = false; for (let i = 0; i < this.n; i++) if (!this.by[i]) this.settle(i); this.dirty = true; }
    if (this.gust) {                                       // a big gust whirls everything up and lays it down somewhere new
      this.gust = Math.max(0, this.gust - dt / 2.1); const g = 1 - this.gust;
      if (this.kit.stand) for (let i = 0; i < this.n; i++) { const u = clamp(g * 1.35 - this.spin[i] * .35, 0, 1), a = u < .5, e = a ? (this.was[i] ? 0 : 1 - ease(u * 2)) : ease(u * 2 - 1); this.y[i] = this.rest(i); E.set(this.tx[i], this.yaw[i] + (1 - e) * 2, this.tz[i], 'XZY'); Q.setFromEuler(E); this.put(i, a ? this.fx[i] : this.x[i], (a ? this.fy[i] : this.y[i]) - (1 - e) * .3, a ? this.fz[i] : this.z[i], Q, R * e, 0, 0); }      // the old ones sink away and new ones sprout
      else for (let i = 0; i < this.n; i++) { const u = clamp(g * 1.35 - this.spin[i] * .35, 0, 1), e = ease(u), h = Math.sin(u * Math.PI), w = u * 7 + this.spin[i] * 6; const y1 = this.rest(i); E.set(this.tx[i] + this.flip[i] * Math.PI + h * 3 * (this.spin[i] - .5), this.yaw[i] + (1 - u) * 5, this.tz[i] + h * 2, 'XZY'); Q.setFromEuler(E); this.y[i] = mix(this.fy[i], y1, e) + h * (.6 + this.spin[i] * 2.2); this.put(i, mix(this.fx[i], this.x[i], e) + Math.cos(w) * h * 1.1, this.y[i], mix(this.fz[i], this.z[i], e) + Math.sin(w) * h * 1.1, Q, R, 0, clamp(-this.off[i] * 5.2, 0, 1) * (1 - h)); } if (!this.gust) this.all = true; this.dirty = true;
    }
    for (const f of this.fly) { if (f.melt) { if (f.to && f.w < 1) { f.w = Math.min(1, f.w + dt / .5); const e = f.w; this.put(f.i, mix(f.a[0], f.to[0], e), mix(f.a[1], f.to[1], e) + Math.sin(e * 3.14) * .6, mix(f.a[2], f.to[2], e), f.q, H, 0, 0, 1); if (f.w === 1) f.a = f.to; this.dirty = true; continue; } if (f.puff) { f.puff = false; this.onGone?.(...f.a); } f.t = Math.min(1, f.t + dt / .4); this.put(f.i, f.a[0], f.a[1] + f.t * .25, f.a[2], f.q, (H - .02) * (1 - f.t) ** .7, 0, 0, 1); this.dirty = true; continue; } f.t = Math.min(1, f.t + dt / .24); const i = f.i, e = ease(f.t); this.settle(i); if (f.t < 1) { E.set(this.tx[i] + (1 - e) * 1.2, this.yaw[i] + (1 - e) * 3, this.tz[i], 'XZY'); Q.setFromEuler(E); this.put(i, mix(f.a[0], this.x[i], e), mix(f.a[1], this.y[i], e) + Math.sin(f.t * 3.14) * .25, mix(f.a[2], this.z[i], e), Q, R, 0, 0, 1 - e); } this.dirty = true; } if (this.fly.length) this.fly = this.fly.filter((f) => f.t < 1);
    if (this.dirty) { this.dirty = false; for (const k of ['aPos', 'aQ', 'aSt']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
  }
  // the flake under the pointer: the first one the ray passes well inside of
  pick(o, d) {
    if (this.kit.stand) { let b = -1, bt = 1e9; for (let i = 0; i < this.n; i++) { if (this.by[i] || this.gone[i]) continue; const x = this.x[i] - o.x, y = this.y[i] + this.kit.R * .4 - o.y, z = this.z[i] - o.z, t = x * d.x + y * d.y + z * d.z; if (t <= 0 || t > bt) continue; if (x * x + y * y + z * z - t * t < .04) { bt = t; b = i; } } return b; }
    const R = this.kit.R; let bi = -1, bt = 1e9; for (let i = 0; i < this.n; i++) { if (this.by[i] || this.gone[i]) continue; const y = this.y[i], t = (y - o.y) / d.y; if (t <= 0 || t > bt) continue; const x = o.x + d.x * t - this.x[i], z = o.z + d.z * t - this.z[i]; if (x * x + z * z < R * R * .72) { bt = t; bi = i; } } return bi;
  }
  // the easiest flake to reach
  near(x, z, dx, dz, reach) { let b = -1, bs = 1e9; for (let i = 0; i < this.n; i++) { if (this.by[i] || this.gone[i]) continue; const ex = this.x[i] - x, ez = this.z[i] - z, d = Math.hypot(ex, ez); if (d > reach) continue; const s = d * (1.35 - .6 * (ex * dx + ez * dz) / (d || 1)) - (this.kit.stand ? 0 : this.off[i] * 4); if (s < bs) { bs = s; b = i; } } return b; }
}
