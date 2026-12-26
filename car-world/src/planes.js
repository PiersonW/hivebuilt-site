// Planes at the airport (airport.js): a little propeller plane and a jet. Walk up and press E / Y.
//
//   On the ground: hold ↑ to throttle up and roll down the runway, ← → steer. Fast enough (the speed
//   turns green) and it lifts off.
//   Flying: ↑ climbs, ↓ dives, ← → bank and turn. Space / RT more throttle, Shift / LT less (stall if
//   you're too slow: the nose drops). Come down gently and level onto the ground to land.
//   E / Y: step out when stopped, or jump out in the wingsuit while flying (the plane goes home by itself).
//   Hit the ground hard or crash into a building and it's towed back to the airport.
import * as THREE from 'three';
import { groundHeight } from './layout.js?v=20261226b';
import { pushCircle } from './collide.js?v=20261226b';
import { bar, disc, join, loft, mesh, plate, rb } from './machines.js?v=20261226b';

const MPH = 0.44704;
const E = (idle, red, gears, cyl, tone) => ({ idle, red, gears, cyl, tone });
export const PLANES = {
  prop: { name: 'Propeller Plane', vrot: 27, vstall: 19, max: 72, thrust: 7, gear: 1.05, len: 8, span: 11, cam: { dist: 17, height: 4.5 }, engine: E(900, 3200, 1, 6, 'truck') },
  jet: { name: 'Jet', vrot: 48, vstall: 34, max: 150, thrust: 15, gear: 1.4, len: 15, span: 12, cam: { dist: 26, height: 6 }, engine: E(1800, 9000, 1, 12, 'sport') },
};
const G = 9.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** A wing (or tail): an aerofoil from root to tip. s: which side; R / T: [z at the front, chord, y, thickness]. up: a fin. */
export function wing(s, x0, x1, R, T, up = false) {
  const F = [[0, 0], [0.04, 0.5], [0.14, 0.85], [0.3, 1], [0.55, 0.8], [0.8, 0.4], [1, 0.05], [0.8, -0.25], [0.5, -0.45], [0.25, -0.5], [0.08, -0.38]], n = F.length, P = [], ix = [], K = 10;
  const row = (t, sh = 1) => { const q = R.map((v, i) => v + (T[i] - v) * t), x = x0 + (x1 - x0) * t; for (const [c, h] of F) { const z = q[0] - q[1] * (0.5 + (c - 0.5) * sh), y = h * q[3] * sh; if (up) P.push(y, x + (sh < 1 ? 0.05 : 0), z); else P.push(s * (x + (sh < 1 ? 0.1 : 0)), q[2] + y, z); } };
  for (let i = 0; i <= K; i++) row(i / K); row(1, 0.72); row(1, 0.02);
  const f = up ? 1 : s; for (let i = 0; i < K + 2; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; if (f < 0) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function planeModel(kind, color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.3, ...o }), gloss = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 });
  const paint = gloss(color), white = gloss(0xf2f3f4), dark = m(0x1d1f22, { roughness: 0.75 }), steel = m(0xaab0b6, { metalness: 0.95, roughness: 0.25 }), glass = new THREE.MeshPhysicalMaterial({ color: 0x0d151d, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02 });
  const parts = { root: g, body, prop: null, wheels: [] }, put = (...l) => { for (const o of l) body.add(o); };
  const wheel = (x, z, r, w) => [new THREE.TorusGeometry(r - w * 0.5, w * 0.5, 12, 26).rotateY(Math.PI / 2).translate(x, r, z), disc(r * 0.72, w * 0.5, x, r, z)], hub = (x, z, r, w) => disc(r * 0.48, w * 0.8, x, r, z);
  if (kind === 'prop') {
    put(mesh(loft([[-4.05, 1.86, 0.06, 0.16], [-3.4, 1.8, 0.16, 0.26], [-2.0, 1.7, 0.36, 0.4], [-0.6, 1.66, 0.56, 0.58, 3.2], [0.8, 1.64, 0.62, 0.66, 3.6], [1.9, 1.5, 0.6, 0.53, 3.2], [3.0, 1.5, 0.53, 0.46, 3], [3.6, 1.52, 0.42, 0.38, 2.6], [3.72, 1.53, 0.3, 0.28]], 36), white));
    put(mesh(loft([[2.05, 1.5, 0.615, 0.535, 3.2], [3.0, 1.5, 0.545, 0.475, 3], [3.6, 1.52, 0.435, 0.395, 2.6], [3.74, 1.53, 0.31, 0.29]], 36), paint));                                      // cowling
    put(mesh(loft([[-1.0, 2.05, 0.34, 0.2, 3], [-0.7, 2.06, 0.47, 0.23, 3.4], [0.8, 2.05, 0.56, 0.25, 4], [1.35, 1.98, 0.56, 0.24, 3.4], [1.98, 1.84, 0.48, 0.17, 2.8]], 32), glass));            // windows all round
    const post = []; for (const s of [1, -1]) for (const [z0, z1] of [[1.4, 1.15], [0.35, 0.35], [-0.45, -0.5]]) post.push(bar([s * 0.6, 1.82, z0], [s * 0.5, 2.28, z1], 0.028)); put(join(post, white));
    for (const s of [1, -1]) { put(mesh(wing(s, 0, 5.5, [1.62, 1.65, 2.3, 0.13], [1.45, 1.15, 2.46, 0.08]), white), mesh(wing(s, 4.3, 5.52, [1.5, 1.28, 2.425, 0.1], [1.46, 1.16, 2.463, 0.085]), paint), mesh(wing(s, 0.05, 1.85, [-3.0, 0.95, 1.86, 0.06], [-3.2, 0.62, 1.86, 0.04]), paint)); put(mesh(loft([[-1.9, 1.62, 0.02, 0.05], [0, 1.52, 0.02, 0.06], [2.0, 1.5, 0.02, 0.06]], 8).translate(s * 0.6, 0, 0).scale(1, 1, 1), paint)); }
    put(mesh(wing(1, 1.9, 3.35, [-2.75, 1.25, 0, 0.07], [-3.45, 0.7, 0, 0.045], true), paint), mesh(wing(1, 1.95, 2.35, [-1.5, 2.3, 0, 0.05], [-2.9, 1.0, 0, 0.05], true), paint));
    put(join([...[1, -1].flatMap((s) => [bar([s * 0.55, 1.2, 0.85], [s * 2.6, 2.33, 0.95], 0.035), bar([s * 0.4, 1.1, 0.75], [s * 0.95, 0.32, 0.85], 0.045, 0.035)]), bar([0, 1.15, 2.95], [0, 0.28, 3.0], 0.045), bar([0.2, 1.15, 3.3], [0.24, 0.98, 3.12], 0.035)], steel));
    put(join([...wheel(0.95, 0.85, 0.3, 0.17), ...wheel(-0.95, 0.85, 0.3, 0.17), ...wheel(0, 3.0, 0.24, 0.14), rb(0.34, 0.13, 0.05, 0.03, 0.24, 1.44, 3.7), rb(0.34, 0.13, 0.05, 0.03, -0.24, 1.44, 3.7)], dark), join([hub(0.95, 0.85, 0.3, 0.17), hub(-0.95, 0.85, 0.3, 0.17), hub(0, 3.0, 0.24, 0.14)], steel));
    const prop = new THREE.Group(); prop.position.set(0, 1.53, 3.86); body.add(prop); parts.prop = prop;
    const bl = []; for (const s of [1, -1]) { const b = loft([[0.1, 0, 0.07, 0.035], [0.45, 0, 0.11, 0.026], [0.85, 0, 0.09, 0.016], [1.12, 0, 0.03, 0.008]], 14); const p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = 0.75 - z * 0.45; p.setXYZ(i, s * (x * Math.cos(a) - y * Math.sin(a)), s * z, x * Math.sin(a) + y * Math.cos(a)); } b.computeVertexNormals(); bl.push(b); } const D = dark.clone(); D.side = THREE.DoubleSide;
    prop.add(join(bl, D), mesh(loft([[-0.12, 0, 0.19, 0.19, 2], [0.05, 0, 0.17, 0.17, 2], [0.25, 0, 0.09, 0.09, 2], [0.34, 0, 0.01, 0.01, 2]], 22), steel));
  } else {
    put(mesh(loft([[-6.9, 2.45, 0.2, 0.2], [-5.6, 2.36, 0.5, 0.5], [-3.5, 2.22, 0.8, 0.8], [-1, 2.12, 0.93, 0.93, 2.1], [3.5, 2.12, 0.95, 0.95, 2.1], [5.6, 2.04, 0.84, 0.84], [7.2, 1.9, 0.5, 0.5], [8.2, 1.78, 0.18, 0.18], [8.45, 1.76, 0.03, 0.03]], 40), white));
    put(mesh(loft([[4.6, 2.86, 0.3, 0.2], [5.1, 2.72, 0.7, 0.36, 2.4], [5.8, 2.44, 0.76, 0.43, 2.4], [6.5, 2.14, 0.62, 0.38], [6.95, 2.0, 0.4, 0.26]], 30), glass));
    const win = []; for (const s of [1, -1]) { for (let k = 0; k < 7; k++) win.push(new THREE.SphereGeometry(0.17, 14, 10).scale(0.25, 1.2, 0.9).translate(s * 0.925, 2.36, 3.3 - k * 0.85)); } put(join(win, glass));
    for (const s of [1, -1]) {
      put(mesh(wing(s, 0.3, 6.1, [2.5, 3.5, 1.62, 0.17], [-0.9, 1.2, 1.95, 0.07]), white), mesh(wing(s, 0.25, 2.4, [-5.55, 1.35, 4.95, 0.06], [-6.4, 0.75, 5.0, 0.04]), paint));
      put(mesh(wing(1, 1.93, 2.9, [-0.95, 1.1, 0, 0.05], [-1.6, 0.5, 0, 0.03], true).translate(s * 6.13, 0, 0), paint));
      put(mesh(loft([[-5.2, 2.5, 0.3, 0.3, 2], [-4.6, 2.5, 0.46, 0.46, 2], [-3.4, 2.5, 0.52, 0.52, 2], [-2.6, 2.5, 0.47, 0.47, 2]], 28).translate(s * 1.38, 0, 0), white), mesh(new THREE.TorusGeometry(0.44, 0.055, 12, 30).translate(s * 1.38, 2.5, -2.6), steel), mesh(new THREE.CircleGeometry(0.42, 26).translate(s * 1.38, 2.5, -2.585), dark), mesh(rb(0.7, 0.13, 1.4, 0.05, s * 0.9, 2.5, -3.8), white));
      put(mesh(loft([[-5.4, 2.18, 0.02, 0.05], [-1, 1.95, 0.02, 0.09], [5.4, 1.95, 0.02, 0.05]], 8).translate(s * 0.93, 0, 0), paint));
    }
    put(mesh(wing(1, 2.7, 5.05, [-3.9, 2.9, 0, 0.1], [-5.5, 1.5, 0, 0.07], true), paint));
    const fan = []; for (const s of [1, -1]) { for (let k = 0; k < 14; k++) fan.push(new THREE.BoxGeometry(0.03, 0.38, 0.02).translate(0, 0.21, 0).rotateZ(k / 14 * 6.283).translate(s * 1.38, 2.5, -2.57)); fan.push(new THREE.ConeGeometry(0.1, 0.22, 16).rotateX(Math.PI / 2).translate(s * 1.38, 2.5, -2.48)); } put(join(fan, steel));
    const glow = new THREE.MeshStandardMaterial({ color: 0x241a16, emissive: 0xff6a00, emissiveIntensity: 0 }); parts.glow = glow; put(join([1, -1].map((s) => new THREE.CircleGeometry(0.28, 24).rotateY(Math.PI).translate(s * 1.38, 2.5, -5.21)), glow));
    const leg = [], ty = [], hb = []; for (const [x, z] of [[1.4, -0.4], [-1.4, -0.4], [0, 5.0]]) { leg.push(bar([x, 0.3, z], [x * 0.95, 1.55, z], 0.055, 0.075)); for (const s of [1, -1]) { ty.push(...wheel(x + s * 0.15, z, 0.3, 0.17)); hb.push(hub(x + s * 0.15, z, 0.3, 0.17)); } } put(join(leg.concat(hb), steel), join(ty, dark));
  }
  return parts;
}

/** The big airliner at the gate. */
export function airliner() {
  const g = new THREE.Group(), gloss = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1 }), white = gloss(0xf3f4f5), blue = gloss(0x1d4ed8), grey = gloss(0xb8bec4), dark = new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.6 }), steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.95, roughness: 0.25 }), glass = new THREE.MeshPhysicalMaterial({ color: 0x0d151d, roughness: 0.04, clearcoat: 1 }), put = (...l) => g.add(...l);
  put(mesh(loft([[-19, 5.3, 0.25, 0.3, 2], [-16, 4.95, 1.0, 1.05, 2], [-11, 4.45, 1.95, 1.95, 2], [-6, 4.2, 2.25, 2.25, 2], [11, 4.2, 2.25, 2.25, 2], [15, 4.1, 2.05, 2.05, 2], [18, 3.75, 1.3, 1.3, 2], [19.6, 3.45, 0.45, 0.45, 2], [19.9, 3.4, 0.08, 0.08, 2]], 44), white));
  const w = [], c = []; for (const s of [1, -1]) { for (let k = 0; k < 34; k++) w.push(rb(0.06, 0.42, 0.28, 0.028, s * 2.215, 4.7, 11.6 - k * 0.66)); put(mesh(loft([[-14, 4.7, 0.05, 0.08], [-6, 4.12, 0.05, 0.16], [12, 4.12, 0.05, 0.16], [14.4, 4.05, 0.05, 0.05]], 8).translate(s * 2.22, 0, 0), blue)); for (const z of [12.9, -8.6]) c.push(...[-0.55, 0.55].map((q) => rb(0.03, 1.9, 0.04, 0.012, s * 2.2, 4.2, z + q)), rb(0.03, 0.04, 1.1, 0.012, s * 2.1, 5.13, z)); } put(join(w, glass), join(c, grey));
  put(mesh(loft([[16.2, 5.0, 1.15, 0.36, 2.6], [17.0, 4.7, 1.12, 0.36, 2.6], [17.8, 4.35, 0.92, 0.3, 2.6]], 26), glass));
  for (const s of [1, -1]) { put(mesh(wing(s, 1, 17, [6.2, 7.2, 3.1, 0.42], [-3.0, 1.7, 4.3, 0.12]), grey), mesh(wing(1, 4.25, 6.2, [-3.1, 1.6, 0, 0.09], [-4.3, 0.7, 0, 0.05], true).translate(s * 17.05, 0, 0), blue), mesh(wing(s, 0.3, 6.2, [-14.2, 3.2, 5.2, 0.17], [-17.0, 1.3, 5.6, 0.08]), grey));
    put(mesh(loft([[0.6, 2.2, 0.55, 0.55, 2], [2.0, 2.15, 1.0, 1.0, 2], [4, 2.1, 1.22, 1.22, 2], [5.8, 2.1, 1.12, 1.12, 2]], 32).translate(s * 7, 0, 0), white), mesh(new THREE.TorusGeometry(1.06, 0.12, 14, 40).translate(s * 7, 2.1, 5.8), steel), mesh(new THREE.CircleGeometry(1.0, 32).translate(s * 7, 2.1, 5.82), dark), mesh(plate([[4.6, 2.9], [0.6, 2.5], [-0.6, 3.5], [3.6, 3.7]], 0.3, s * 7, 0.06), grey)); const f = []; for (let k = 0; k < 20; k++) f.push(new THREE.BoxGeometry(0.06, 0.8, 0.03).translate(0, 0.52, 0).rotateZ(k / 20 * 6.283).translate(s * 7, 2.1, 5.86)); f.push(new THREE.ConeGeometry(0.25, 0.5, 20).rotateX(Math.PI / 2).translate(s * 7, 2.1, 6.05)); put(join(f, steel)); }
  put(mesh(wing(1, 5.6, 12.2, [-11.6, 6.2, 0, 0.3], [-16.6, 2.4, 0, 0.14], true), blue));
  const l = [], t = []; for (const [x, z, r] of [[2.6, 0, 0.62], [-2.6, 0, 0.62], [0, 14, 0.45]]) { l.push(bar([x, r, z], [x * 0.9, 2.8, z], 0.14, 0.18)); for (const s of [1, -1]) t.push(new THREE.TorusGeometry(r - 0.17, 0.17, 12, 26).rotateY(Math.PI / 2).translate(x + s * 0.3, r, z), disc(r * 0.7, 0.2, x + s * 0.3, r, z)); } put(join(l, steel), join(t, dark));
  return g;
}

export class Plane {
  constructor(scene, kind, spot, color) {
    this.kind = kind; this.spec = PLANES[kind];
    this.parts = planeModel(kind, color ?? (kind === 'jet' ? 0x1d3557 : 0xe5383b));
    this.group = this.parts.root; scene.add(this.group); this.group.userData.mover = true;
    this.home = { ...spot };
    this.ctl = { pitch: 0, turn: 0, up: 0, down: 0 };
    this._reset();
  }
  _reset() {
    const s = this.home;
    this.pos = new THREE.Vector3(s.x, groundHeight(s.x, s.z), s.z);
    this.heading = s.heading; this.pitch = 0; this.bank = 0; this.speed = 0; this.vy = 0;
    this.throttle = 0; this.landed = true; this.state = 'parked'; this.awayT = 0; this.group.visible = true;
    this.sync(0);
  }
  get flying() { return !this.landed; }
  board() { this.state = 'pilot'; }
  /** Out you get: stopped on the ground you just step out; in the air, it flies home by itself. */
  release() { if (this.landed) { this.state = 'parked'; this.throttle = 0; } else { this.state = 'away'; this.awayT = 0; } }
  doorPoint() {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    return new THREE.Vector3(this.pos.x + lx * 2.2, this.pos.y, this.pos.z + lz * 2.2);
  }

  /** Returns 'crash' if it crashed this frame. */
  update(dt) {
    if (this.state === 'parked') { this.sync(dt); return null; }
    if (this.state === 'away') {
      // pilot gone: it climbs away, and after a while it's back on its spot at the airport
      this.awayT += dt; this.throttle = 1; this.ctl.pitch = 0.4; this.ctl.turn = 0;
      if (this.awayT > 12) { this._reset(); return null; }
    }
    const S = this.spec, c = this.ctl;
    const ground = groundHeight(this.pos.x, this.pos.z);
    if (this.landed) {
      // taxi and take-off roll: ↑ throttles up, ↓ throttles down and brakes, ← → steer
      this.throttle = clamp(this.throttle + ((c.pitch > 0.2 || c.up > 0.2 ? 0.7 : 0) - (c.pitch < -0.2 || c.down > 0.2 ? 1.2 : 0)) * dt, 0, 1);
      const thrust = S.thrust * this.throttle - (S.thrust / (S.max * S.max)) * this.speed * this.speed;
      this.speed = Math.max(0, this.speed + thrust * dt - (c.pitch < -0.2 ? 8 : 0.6) * dt * (this.speed > 0 ? 1 : 0));
      this.heading += c.turn * dt * (this.speed < 15 ? 0.9 : 0.35) * Math.min(1, this.speed / 3 + 0.2);
      this.bank = damp(this.bank, 0, 6, dt);
      this.pitch = damp(this.pitch, this.speed > S.vrot && c.pitch > 0.2 ? 0.16 : 0, 3, dt);
      this.pos.x += Math.sin(this.heading) * this.speed * dt; this.pos.z += Math.cos(this.heading) * this.speed * dt;
      this.pos.y = ground;
      if (this.speed > S.vrot && this.pitch > 0.12) { this.landed = false; this.pos.y = ground + 0.3; }
    } else {
      this.throttle = clamp(this.throttle + (c.up - c.down) * 0.6 * dt, 0, 1);
      const thrust = S.thrust * this.throttle - (S.thrust / (S.max * S.max)) * this.speed * this.speed;
      this.speed = clamp(this.speed + (thrust - G * Math.sin(this.pitch)) * dt, 0, S.max * 1.2);
      // stick: pitch and bank (the nose drops on its own when it's too slow)
      const slow = clamp((S.vstall * 1.25 - this.speed) / (S.vstall * 0.5), 0, 1);
      // near the ground it flattens out and levels its wings by itself, so coming down gently lands
      const alt = this.pos.y - ground, low = alt < 9 && this.vy < 0;
      let pt = clamp(c.pitch * 0.4, -0.55, 0.36) * (1 - slow) - 0.35 * slow;
      if (low) pt = Math.max(pt, -0.05);
      this.pitch = damp(this.pitch, pt, low ? 3 : 1.6, dt);
      this.bank = damp(this.bank, c.turn * (alt < 12 ? 0.35 : 0.8), 2, dt);
      this.heading += (G * Math.tan(this.bank) / Math.max(this.speed, 12)) * dt;
      const fx = Math.sin(this.heading) * Math.cos(this.pitch), fz = Math.cos(this.heading) * Math.cos(this.pitch);
      this.vy = this.speed * Math.sin(this.pitch) - slow * 6;
      this.pos.x += fx * this.speed * dt; this.pos.z += fz * this.speed * dt; this.pos.y += this.vy * dt;
      this.pos.y = Math.min(this.pos.y, 1500);
      // buildings
      const [px, pz] = pushCircle(this.pos.x, this.pos.z, this.spec.len * 0.3, this.pos.y - 1, 0);
      if (px || pz) return this._crash('building');
      // down on the ground: a landing if it's gentle and level, otherwise a crash
      if (this.pos.y <= ground) {
        if (this.vy > -7 && Math.abs(this.bank) < 0.6 && this.pitch > -0.3) { this.landed = true; this.pos.y = ground; this.pitch = 0; this.bank = 0; return 'landed'; }
        return this._crash('ground');
      }
    }
    this.sync(dt);
    return null;
  }
  _crash() { this.crashed = true; this.state = 'parked'; const was = this.pos.clone(); this._reset(); this.crashedAt = was; return 'crash'; }

  sync(dt) {
    const P = this.parts;
    this.group.position.copy(this.pos);
    this.group.rotation.set(-this.pitch, this.heading, -this.bank, 'YXZ');
    if (P.prop) P.prop.rotation.z += dt * (this.state === 'parked' ? 0 : 10 + this.throttle * 50);
    if (P.glow) P.glow.emissiveIntensity = this.state === 'parked' ? 0 : 0.5 + this.throttle * 3;
  }
}
