// Planes at the airport (airport.js): a little propeller plane and a jet. Walk up and press E / Y.
//
//   On the ground: hold ↑ to throttle up and roll down the runway, ← → steer. Fast enough (the speed
//   turns green) and it lifts off.
//   Flying: ↑ climbs, ↓ dives, ← → bank and turn. Space / RT more throttle, Shift / LT less (stall if
//   you're too slow: the nose drops). Come down gently and level onto the ground to land.
//   E / Y: step out when stopped, or jump out in the wingsuit while flying (the plane goes home by itself).
//   Hit the ground hard or crash into a building and it's towed back to the airport.
import * as THREE from 'three';
import { groundHeight } from './layout.js?v=830becd';
import { pushCircle } from './collide.js?v=830becd';

const MPH = 0.44704;
const E = (idle, red, gears, cyl, tone) => ({ idle, red, gears, cyl, tone });
export const PLANES = {
  prop: { name: 'Propeller Plane', vrot: 27, vstall: 19, max: 72, thrust: 7, gear: 1.05, len: 8, span: 11, cam: { dist: 17, height: 4.5 }, engine: E(900, 3200, 1, 6, 'truck') },
  jet: { name: 'Jet', vrot: 48, vstall: 34, max: 150, thrust: 15, gear: 1.4, len: 15, span: 12, cam: { dist: 26, height: 6 }, engine: E(1800, 9000, 1, 12, 'sport') },
};
const G = 9.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

function planeModel(kind, color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.3, ...o });
  const paint = m(color), white = m(0xf4f4f4), dark = m(0x2b2d31), glass = m(0x1b2633, { roughness: 0.05, metalness: 0.5 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; body.add(o); return o; };
  const parts = { root: g, body, prop: null, wheels: [] };
  if (kind === 'prop') {
    add(new THREE.CylinderGeometry(0.62, 0.35, 7.2, 14), white, 0, 1.55, -0.3, Math.PI / 2);        // fuselage
    add(new THREE.SphereGeometry(0.62, 14, 10), paint, 0, 1.55, 3.3);                              // nose
    add(new THREE.BoxGeometry(11, 0.14, 1.6), paint, 0, 2.25, 0.8);                               // high wing
    add(new THREE.BoxGeometry(3.6, 0.1, 1.0), paint, 0, 1.75, -3.6);                              // tailplane
    add(new THREE.BoxGeometry(0.1, 1.5, 1.2), paint, 0, 2.4, -3.6);                               // fin
    add(new THREE.BoxGeometry(1.1, 0.55, 1.3), glass, 0, 2.0, 1.4);                               // windows
    for (const s of [1, -1]) add(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), dark, s * 1.6, 1.55, 1.0, 0, 0, s * 0.9);   // wing struts
    const prop = new THREE.Group(); prop.position.set(0, 1.55, 3.95); body.add(prop); parts.prop = prop;
    prop.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.06), dark));
    prop.add(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 10).rotateX(Math.PI / 2), paint));
    for (const [x, z, r] of [[0.9, 0.9, 0.3], [-0.9, 0.9, 0.3], [0, 3.0, 0.24]]) { add(new THREE.CylinderGeometry(r, r, 0.2, 12), dark, x, r, z, 0, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.06, 1.0, 0.06), dark, x, r + 0.5, z); }
  } else {
    add(new THREE.CylinderGeometry(0.95, 0.8, 13, 16), white, 0, 2.1, -0.5, Math.PI / 2);
    add(new THREE.ConeGeometry(0.95, 2.6, 16), white, 0, 2.1, 7.3, Math.PI / 2);
    add(new THREE.BoxGeometry(1.2, 0.6, 1.6), glass, 0, 2.75, 5.4);
    const wing = new THREE.Shape(); wing.moveTo(0, 2.6); wing.lineTo(6.2, -0.8); wing.lineTo(6.2, -1.8); wing.lineTo(0, -1.2); wing.closePath();
    const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.16, bevelEnabled: false }).rotateX(Math.PI / 2);
    for (const s of [1, -1]) { const w = add(wg, paint, 0, 1.75, 0); w.scale.x = s; }
    const tail = new THREE.Shape(); tail.moveTo(0, 0); tail.lineTo(-2.6, 3.2); tail.lineTo(-1.6, 3.2); tail.lineTo(0.9, 0); tail.closePath();
    add(new THREE.ExtrudeGeometry(tail, { depth: 0.14, bevelEnabled: false }).rotateY(Math.PI / 2), paint, -0.07, 2.6, -5.2);
    add(new THREE.BoxGeometry(4.6, 0.1, 1.3), paint, 0, 2.3, -6.0);
    for (const s of [1, -1]) { add(new THREE.CylinderGeometry(0.45, 0.45, 2.6, 12), dark, s * 1.25, 2.1, -4.0, Math.PI / 2); }
    const glow = new THREE.MeshStandardMaterial({ color: 0xff8a3d, emissive: 0xff6a00, emissiveIntensity: 0 });
    for (const s of [1, -1]) add(new THREE.CircleGeometry(0.38, 12), glow, s * 1.25, 2.1, -5.31, 0, Math.PI, 0);
    parts.glow = glow;
    for (const [x, z] of [[1.4, -0.4], [-1.4, -0.4], [0, 5.0]]) { add(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12), dark, x, 0.3, z, 0, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.08, 1.2, 0.08), dark, x, 0.9, z); }
  }
  return parts;
}

export class Plane {
  constructor(scene, kind, spot, color) {
    this.kind = kind; this.spec = PLANES[kind];
    this.parts = planeModel(kind, color ?? (kind === 'jet' ? 0x1d3557 : 0xe5383b));
    this.group = this.parts.root; scene.add(this.group);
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
