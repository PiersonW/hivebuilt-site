// The other jet ski racers: five riders with names who really drive (same waves, bumps and turns as you), hurry
// when they're behind and ease off when they're far ahead, so there is always somebody near you.
import * as THREE from 'three';
import { clamp, damp, wrap } from './util.js?v=8a46a8f';
import { CRAFT, Wake, skiGeo } from './craft.js?v=8a46a8f'; import { Diver } from './diver.js?v=8a46a8f'; import { waveAt } from './ocean.js?v=8a46a8f';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V();
// name, ski colours, suit, skin, long hair, usual speed, where on the start line [across, back]
const CAST = [['Marlin', 0x7a40d0, 0xf0c020, 2, 0xe0ac85, false, 26.2, [3.8, -4]], ['Coral', 0xff5a9c, 0xffffff, 3, 0x8a5a3c, true, 24.2, [-3.8, -4]], ['Finn', 0x18b890, 0x14181c, 4, 0xf0c4a0, false, 22, [7.4, -5]], ['Pearl', 0xf4f4f4, 0x40c8e0, 0, 0xc89060, true, 19.4, [-7.4, -5]], ['Turbo Tim', 0xf07818, 0x16181c, 1, 0x6a4430, false, 17, [11, -5]]];
export function tag(name, col) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '800 38px ui-rounded, system-ui, sans-serif'; const w = Math.min(244, x.measureText(name).width + 34); x.fillStyle = 'rgba(3,36,52,.72)'; x.beginPath(); x.roundRect(128 - w / 2, 6, w, 52, 18); x.fill(); x.fillStyle = '#' + new THREE.Color(col).lerp(new THREE.Color(0xffffff), .45).getHexString(); x.textAlign = 'center'; x.fillText(name, 128, 45);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, toneMapped: false, depthWrite: false })); s.scale.set(2.6, .65, 1); s.renderOrder = 12; return s;
}
export class Rivals {
  constructor(g, n = 5) {
    this.g = g; this.r = null; this.me = { i: 0, s: 0 }; this.place = 1; this.linger = 0; this.said = 0;
    this.l = CAST.slice(0, n).map(([name, a, b, suit, skin, lady, pace, grid], k) => {
      const o = { k: 'ski', K: CRAFT.ski, bot: true, live: false, name, col: a, pace, grid, seed: k * 1.7, lane: [3, -3, 6, -6, 0][k], pos: V(), vel: V(), yaw: 0, sp: 0, pitch: 0, roll: 0, air: 0, thr: 0, tr: 0, m: new THREE.Group(), inp: { fwd: 0, turn: 0, boost: 0, top: 20 }, i: 0, s: 0 };
      o.m.rotation.order = 'YXZ'; const s = new THREE.Mesh(skiGeo(a, b), g.fleet.mat); s.castShadow = s.receiveShadow = true; o.m.add(s); o.tag = tag(name, a); o.tag.position.y = 2.15; o.m.add(o.tag); g.scene.add(o.m); o.d = new Diver(g.scene, { suit, skin, lady }); o.wake = new Wake(g.scene); this.show(o, false); return o; });
    g.fleet.bots = this.l;
  }
  show(o, b) { o.live = b; o.m.visible = o.d.root.visible = b; if (!b) { o.wake.l.length = 0; o.wake.m.visible = false; } }
  // course: the points to follow, starting at the start line
  begin(r) {
    this.r = r; this.linger = 0; this.done = 0; this.time = 0; const c = [V(r.start.x, 0, r.start.z), ...r.line], cum = [0]; for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + Math.hypot(c[i].x - c[i - 1].x, c[i].z - c[i - 1].z)); this.c = c; this.cum = cum; this.len = cum[cum.length - 1]; this.me = { i: 0, s: 0 }; this.place = this.l.length + 1; this.said = 0; this.ahead = null;
    const s = Math.sin(r.yaw), k = Math.cos(r.yaw); for (const o of this.l) { const [x, b] = o.grid; o.g0 = [r.start.x + k * x - s * b, r.start.z - s * x - k * b]; o.pos.set(o.g0[0], waveAt(...o.g0), o.g0[1]); o.vel.set(0, 0, 0); o.yaw = r.yaw; o.tr = o.sp = o.air = 0; o.i = 0; o.s = -b; o.fin = 0; o.lh = undefined; Object.assign(o.inp, { fwd: 0, turn: 0, boost: 0 }); this.show(o, true); }
  }
  end(finished) { this.r = null; if (finished) this.linger = 9; else for (const o of this.l) this.show(o, false); }
  // how far along the course is somebody at p? (q remembers the nearest point so far)
  along(q, p) { const c = this.c; let b = 1e9, j = q.i; for (let i = Math.max(0, q.i - 6); i < Math.min(c.length, q.i + 14); i++) { const d = (c[i].x - p.x) ** 2 + (c[i].z - p.z) ** 2; if (d < b) { b = d; j = i; } } q.i = j; const A = c[Math.max(0, j - 1)], B = c[Math.min(c.length - 1, j + 1)], l = Math.hypot(B.x - A.x, B.z - A.z) || 1; q.s = this.cum[j] + clamp(((p.x - c[j].x) * (B.x - A.x) + (p.z - c[j].z) * (B.z - A.z)) / l, -12, 12); }
  update(dt, t, hold) {
    const g = this.g, P = g.p, r = this.r; if (!r && this.linger > 0) { this.linger -= dt; if (this.linger <= 0) for (const o of this.l) this.show(o, false); } if (!r && this.linger <= 0) return;
    if (r && !hold) { this.time += dt; this.along(this.me, P.pos); }
    for (const o of this.l) {
      const I = o.inp; if (hold) { o.pos.x = o.g0[0]; o.pos.z = o.g0[1]; o.vel.x = o.vel.z = 0; I.fwd = 0; }
      else if (r) {
        this.along(o, o.pos); if (!o.fin && o.s > this.len - 5) o.fin = ++this.done; const c = this.c, j = Math.min(c.length - 1, o.i + 2), A = c[Math.max(0, j - 1)], B = c[Math.min(c.length - 1, j + 1)], l = Math.hypot(B.x - A.x, B.z - A.z) || 1, off = o.lane + Math.sin(t * .35 + o.seed * 3) * 2.2, x = c[j].x + (B.z - A.z) / l * off, z = c[j].z - (B.x - A.x) / l * off;
        const e = wrap(Math.atan2(x - o.pos.x, z - o.pos.z) - o.yaw); I.turn = o.fin ? .25 : clamp(-e * 2.4, -1, 1); const gap = this.me.s - o.s, slow = 1 - clamp(Math.abs(e) - .5, 0, .5); I.top = clamp(o.pace + (gap > 0 ? Math.min(10, gap * .09) : -Math.min(9, -gap * .11)), 13, 28.4) * slow; if (this.time < 2.5) I.top = Math.min(I.top, 23); I.boost = I.top > 21 ? 1 : 0; I.fwd = o.fin ? .35 : 1;
      } else { I.fwd = .2; I.top = 9; I.boost = 0; I.turn = .25; }
      // skis knock into each other
      for (const q of [g.fleet.who, ...this.l]) { if (!q || q === o || q.bot && q.seed <= o.seed) continue; const dx = o.pos.x - q.pos.x, dz = o.pos.z - q.pos.z, d = Math.hypot(dx, dz) || .01; if (d > 1.75 || Math.abs(o.pos.y - q.pos.y) > 1.6) continue; const nx = dx / d, nz = dz / d, k = (1.75 - d) / 2, v = (o.vel.x - q.vel.x) * nx + (o.vel.z - q.vel.z) * nz; o.pos.x += nx * k; o.pos.z += nz * k; q.pos.x -= nx * k; q.pos.z -= nz * k; if (v < 0) { const j = -v * .75; o.vel.x += nx * j; o.vel.z += nz * j; q.vel.x -= nx * j; q.vel.z -= nz * j; if (!q.bot && j > 1 && !(this.bt > t - .5)) { this.bt = t; g.au.bump(); P.shake = Math.min(.5, .15 + j * .06); g.fx.splash(_a.copy(o.pos).add(q.pos).multiplyScalar(.5), .7); } } }
      const d = o.pos.distanceTo(g.cam.position), near = d < 170; o.wake.update(dt, o, near && o.sp > 2.5); o.d.root.visible = d < 260; o.tag.visible = d > 5 && d < 190; const s = clamp(d / 22, .75, 4.2); o.tag.scale.set(2.6 * s, .65 * s, 1); o.tag.position.y = 1.75 + .4 * s;
      const F = g.fleet; if (d < 260) { F.local(o, o.K.seat, o.d.root.position); o.d.root.quaternion.copy(o.m.quaternion); if (near || !o.posed) { o.posed = 1; o.d.ride(dt, { lean: clamp((o.tr || 0) * .5, -1, 1), duck: clamp(o.sp / 26), hands: o.K.hands.map((h) => F.local(o, h, V())), feet: o.K.feet.map((h) => F.local(o, h, V())) }); } }
    }
    if (r && !hold) { // who is in front of you now
      const up = this.l.filter((o) => o.fin || o.s > this.me.s); this.place = 1 + up.length; if (this.ahead && this.time > 4 && t - this.said > 1.6) { const won = this.ahead.find((o) => !up.includes(o)), lost = up.find((o) => !this.ahead.includes(o)); if (won) g.hud.pop(`You passed ${won.name}!`); else if (lost) g.hud.pop(`${lost.name} passed you!`, 1); if (won || lost) { this.said = t; this.ahead = up; if (won) g.au.pop(); } } else if (!this.ahead) this.ahead = up;
    }
  }
}
export const nth = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
