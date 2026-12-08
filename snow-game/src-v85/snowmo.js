// Snowmobiles: two parked at the bottom of every chairlift. Walk (or ride) up to one, hop on, and drive it
// anywhere on the mountain, including the backcountry east of the boundary ridge that you can't reach on
// skis or a board. Hop off and you're back on your skis or board; the snowmobile stays where you left it.
//
//   const fleet = new SnowmoFleet(scene, terrain, spots);   // spots: [{ x, z, yaw, color }]
//   fleet.nearest(pos, 4)                                    // a parked one within 4 m, or null
//   const ride = new SnowmoRide(terrain, rider);
//   ride.mount(sm); ride.step(dt, { steer, throttle, brake, hop }); ride.cameraTo(camera, dt); ride.dismount()
//
// The model is built from simple shapes (no art file needed). It faces -z, ground at y = 0, about 3.1 m long.
import * as THREE from 'three';
import { useSnowmoModel } from './snowmomodel.js';

const G = 9.81;
const VMAX = 31;            // m/s flat out on packed snow (~112 km/h)
const ENGINE = 10.5;        // m/s² of push at low speed
const REVERSE = 6;          // m/s top speed backing up
const UP = new THREE.Vector3(0, 1, 0);

// ---------------- the model ----------------
export function makeSnowmobile(color = 0xd22f27) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.4, metalness: 0.1 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7 });
  const seatM = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.55 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.35, metalness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9ec3e6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 0.8 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xa01010, emissive: 0x900000, emissiveIntensity: 0.6 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m;
  };
  // the hood: a smooth wedge from the nose (low, -z) up to the windshield, built as a lathe-like loft
  const hood = (() => {
    // cross-sections along the length: [z, half width, bottom y, top y]
    const S = [[-1.55, 0.18, 0.36, 0.46], [-1.4, 0.36, 0.3, 0.6], [-1.15, 0.47, 0.28, 0.74], [-0.85, 0.5, 0.3, 0.86], [-0.55, 0.49, 0.34, 0.94], [-0.38, 0.46, 0.38, 0.96]];
    const N = 10, pos = [], idx = [];
    for (const [z, hw, y0, y1] of S) for (let k = 0; k <= N; k++) {
      const a = Math.PI * k / N, x = -Math.cos(a) * hw, y = y0 + (y1 - y0) * Math.pow(Math.sin(a), 0.6);
      pos.push(x, y, z);
    }
    for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < N; k++) {
      const a = i * (N + 1) + k, b = a + 1, c = a + N + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    // nose cap
    const tip = pos.length / 3; pos.push(0, 0.4, -1.62);
    for (let k = 0; k < N; k++) idx.push(tip, k, k + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  })();
  add(hood, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide }), 0, 0, 0);
  // white racing stripes down the hood
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.07, 0.02, 0.95), white, s * 0.13, 0.86, -0.95, -0.36);
  // side panels under the hood, down to the belly pan
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.3, 1.15), paint, s * 0.49, 0.42, -0.95);
  add(new THREE.BoxGeometry(0.94, 0.08, 1.3), black, 0, 0.26, -0.95);            // belly pan
  // headlights and the bumper
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.2, 0.08, 0.04), lamp, s * 0.17, 0.55, -1.47, -0.5, s * 0.25);
  add(new THREE.TorusGeometry(0.28, 0.03, 6, 12, Math.PI), metal, 0, 0.36, -1.62, Math.PI / 2, 0, 0);
  // windshield
  add(new THREE.BoxGeometry(0.78, 0.36, 0.02), glass, 0, 1.1, -0.4, -0.55);
  // handlebars: riser, bar, grips
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), metal, 0, 1.03, -0.22, 0.4);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 6), metal, 0, 1.15, -0.17, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 6), black, s * 0.36, 1.15, -0.17, 0, 0, Math.PI / 2);
  // tunnel (the body over the track) and running boards
  add(new THREE.BoxGeometry(0.82, 0.14, 1.95), paint, 0, 0.6, 0.6);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.03, 0.3, 1.95), black, s * 0.41, 0.46, 0.6);
    add(new THREE.BoxGeometry(0.2, 0.03, 1.1), metal, s * 0.52, 0.36, 0.2);            // running board (feet go here)
    add(new THREE.BoxGeometry(0.2, 0.06, 0.04), metal, s * 0.52, 0.39, 0.76);
  }
  // seat
  add(new THREE.BoxGeometry(0.56, 0.18, 1.1), seatM, 0, 0.76, 0.35);
  add(new THREE.BoxGeometry(0.5, 0.06, 1.0), seatM, 0, 0.86, 0.38, 0.02);
  // rear: grab bar, tail light, snow flap
  add(new THREE.BoxGeometry(0.7, 0.05, 0.05), metal, 0, 0.78, 1.55);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.1, 0.25), metal, s * 0.33, 0.72, 1.45);
  add(new THREE.BoxGeometry(0.3, 0.06, 0.03), tail, 0, 0.62, 1.59);
  add(new THREE.BoxGeometry(0.8, 0.42, 0.02), black, 0, 0.32, 1.62, 0.1);
  // the track: a long rubber belt with lugs, and its wheels
  const track = new THREE.Group(); track.position.set(0, 0, 0.55); g.add(track);
  add(new THREE.BoxGeometry(0.62, 0.05, 2.0), black, 0, 0.04, 0, 0, 0, 0, track);
  add(new THREE.BoxGeometry(0.62, 0.05, 1.9), black, 0, 0.42, 0, 0, 0, 0, track);
  for (const z of [-1.0, 1.0]) add(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 10), black, 0, 0.22, z, 0, 0, Math.PI / 2, track);
  const lugs = new THREE.Group(); track.add(lugs);
  for (let i = 0; i < 14; i++) add(new THREE.BoxGeometry(0.62, 0.04, 0.05), black, 0, 0.0, -0.95 + i * 0.146, 0, 0, 0, lugs);
  // skis on their spindles (they steer)
  const skis = [];
  for (const s of [-1, 1]) {
    const sk = new THREE.Group(); sk.position.set(s * 0.5, 0, -1.05); g.add(sk);
    add(new THREE.BoxGeometry(0.15, 0.04, 1.05), black, 0, 0.03, 0.05, 0, 0, 0, sk);
    add(new THREE.BoxGeometry(0.15, 0.04, 0.3), black, 0, 0.12, -0.58, 0.7, 0, 0, sk);             // upturned tip
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 6), metal, 0, 0.22, 0, 0, 0, 0, sk);          // spindle
    skis.push(sk);
    // A-arms from the belly to the spindle and the shock
    add(new THREE.BoxGeometry(0.4, 0.03, 0.05), metal, s * 0.32, 0.3, -1.05, 0, 0, s * -0.25);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 6), new THREE.MeshStandardMaterial({ color: 0xffb21e, roughness: 0.4, metalness: 0.4 }), s * 0.38, 0.4, -1.0, 0, 0, s * 0.5);
  }
  g.userData = { skis, lugs, track };
  return g;
}

// ---------------- the parked fleet ----------------
export class SnowmoFleet {
  constructor(scene, terrain, spots) {
    this.T = terrain;
    this.list = spots.map((s, i) => {
      const mesh = makeSnowmobile(s.color);
      useSnowmoModel(mesh, s.color, i);       // the Meshy model replaces the built-in shapes once loaded
      scene.add(mesh);
      const sm = { id: i, mesh, home: { x: s.x, z: s.z, yaw: s.yaw }, pos: new THREE.Vector3(), yaw: s.yaw, busy: false, q: new THREE.Quaternion(), ver: 0, vt: 0, by: null };
      this.park(sm, s.x, s.z, s.yaw);
      return sm;
    });
  }
  // stand it on the snow at (x, z), facing yaw
  park(sm, x, z, yaw) {
    sm.pos.set(x, this.T.heightAt(x, z), z); sm.yaw = yaw;
    const n = this.T.normalAt(x, z, new THREE.Vector3());
    sm.q.copy(basisQ(yaw, n));
    sm.mesh.position.copy(sm.pos); sm.mesh.quaternion.copy(sm.q);
    sm.mesh.userData.skis.forEach(k => { k.rotation.y = 0; });
  }
  goHome(sm) { this.park(sm, sm.home.x, sm.home.z, sm.home.yaw); this.moved(sm); }
  // Sharing with friends: every game has the same fleet (same ids, same spots). Whenever one is left
  // somewhere new, its version goes up; everyone parks it where the newest version says.
  moved(sm) { sm.ver++; sm.vt = Date.now(); sm.mine = true; }
  snapshot() { return this.list.filter(sm => sm.ver > 0 && !sm.by).map(sm => [sm.id, sm.ver, sm.vt, +sm.pos.x.toFixed(2), +sm.pos.z.toFixed(2), +sm.yaw.toFixed(3)]); }
  apply(rows) {
    for (const [id, ver, vt, x, z, yaw] of rows || []) {
      const sm = this.list[id];
      if (!sm || sm.busy || ver < sm.ver || (ver === sm.ver && vt <= sm.vt)) continue;
      sm.ver = ver; sm.vt = vt; sm.mine = false;
      this.park(sm, x, z, yaw);
    }
  }
  // a parked one near p (in reach to hop on)
  nearest(p, maxD = 4) {
    let best = null, bd = maxD;
    for (const sm of this.list) {
      if (sm.busy) continue;
      const d = Math.hypot(sm.pos.x - p.x, sm.pos.z - p.z);
      if (d < bd && Math.abs(sm.pos.y - p.y) < 3) { bd = d; best = sm; }
    }
    return best;
  }
  // round them up: any we left out on the mountain go back to their lift (ones friends left stay put)
  recall(minD = 150) {
    for (const sm of this.list) if (!sm.busy && sm.mine && Math.hypot(sm.pos.x - sm.home.x, sm.pos.z - sm.home.z) > minD) this.goHome(sm);
  }
  // solid when parked: the rider bumps off them (returns the one you're touching, or null)
  hit(p) {
    for (const sm of this.list) {
      if (sm.busy) continue;
      const dx = p.x - sm.pos.x, dz = p.z - sm.pos.z;
      if (dx * dx + dz * dz > 9 || Math.abs(p.y - sm.pos.y) > 1.6) continue;
      const fx = Math.sin(sm.yaw), fz = -Math.cos(sm.yaw), u = dx * fx + dz * fz, v = dx * fz - dz * fx;
      if (Math.abs(u) < 1.75 && Math.abs(v) < 0.75) return { sm, u, v, fx, fz };
    }
    return null;
  }
}

// orientation: forward (yaw) laid onto the slope with normal n
function basisQ(yaw, n) {
  const F = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
  F.addScaledVector(n, -F.dot(n)).normalize();
  const R = new THREE.Vector3().crossVectors(F, n).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, n, F.clone().negate()));
}

// ---------------- riding one ----------------
// Your pose on the seat: feet on the running boards, hands on the grips; leaning into the turn (ln, -1..1),
// standing up a little off jumps (st, 0..1). Built in the snowmobile's frame (front is -z) and flipped into
// the rider's body frame (chest +z), with the root on the snow under the seat.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function seatPose(ln = 0, st = 0, sp = 0) {
  const hip = V(ln * 0.14, 0.88 + 0.22 * st, 0.42 - 0.1 * st), a = 0.32 + 0.15 * Math.min(1, sp / 25) + 0.1 * st;
  const neck = V(hip.x + ln * 0.16, hip.y + 0.58 * Math.cos(a), hip.z - 0.58 * Math.sin(a));
  const flip = (w) => V(-w.x, w.y, -w.z);
  return {
    hip: flip(hip), neck: flip(neck),
    feet: [flip(V(0.52, 0.39, 0.25)), flip(V(-0.52, 0.39, 0.25))],
    hands: [flip(V(0.36, 1.15, -0.17)), flip(V(-0.36, 1.15, -0.17))],
    kneePole: V(0, 0.6, 1),
  };
}

// Riding on the back behind the driver: the same seat, hands resting on the knees instead of on the bars.
export function passengerPose() {
  const p = seatPose(0, 0, 0);
  p.hands = [V(-0.26, 0.95, 0.22), V(0.26, 0.95, 0.22)];
  return p;
}

// Snowmobile tricks in the air: four body tricks (held on the grab buttons) plus flips and spins.
//   Superman: hands on the bars, body and legs stretched out flat behind the sled
//   Nac-Nac: one leg swung back over the seat to the other side
//   Can-Can: one leg kicked across over the hood
//   No Hander: stand up and let go of the bars, arms out wide
export const SLED_TRICKS = ['Superman', 'Nac-Nac', 'Can-Can', 'No Hander'];
const TRICK_POSE = [
  { hip: V(0, 1.3, 0.85), neck: V(0, 1.3, 0.25), feet: [V(0.16, 1.42, 1.72), V(-0.16, 1.42, 1.72)], hands: [V(0.36, 1.2, -0.17), V(-0.36, 1.2, -0.17)], kneePole: V(0, 1, 0) },
  { hip: V(-0.14, 1.05, 0.45), neck: V(-0.05, 1.6, 0.2), feet: [V(-0.88, 1.0, 1.05), V(-0.52, 0.39, 0.25)], hands: [V(0.36, 1.15, -0.17), V(-0.36, 1.15, -0.17)], kneePole: V(0, 0.3, 1) },
  { hip: V(0.05, 1.02, 0.42), neck: V(0.02, 1.6, 0.32), feet: [V(-0.7, 1.25, -0.6), V(-0.52, 0.39, 0.25)], hands: [V(0.36, 1.15, -0.17), V(-0.36, 1.15, -0.17)], kneePole: V(0, 0.6, -1) },
  { hip: V(0, 1.08, 0.38), neck: V(0, 1.66, 0.3), feet: [V(0.52, 0.39, 0.25), V(-0.52, 0.39, 0.25)], hands: [V(0.78, 1.78, 0.35), V(-0.78, 1.78, 0.35)], kneePole: V(0, 0.6, 1) },
];
// blend the seated pose (from seatPose) toward trick i by w (0..1)
export function trickPose(base, i, w) {
  const t = TRICK_POSE[i]; if (!t || !(w > 0)) return base;
  const flip = (v) => V(-v.x, v.y, -v.z), mix = (a, b) => a.clone().lerp(flip(b), w);
  return {
    hip: mix(base.hip, t.hip), neck: mix(base.neck, t.neck),
    feet: [mix(base.feet[0], t.feet[0]), mix(base.feet[1], t.feet[1])],
    hands: [mix(base.hands[0], t.hands[0]), mix(base.hands[1], t.hands[1])],
    kneePole: base.kneePole.clone().lerp(t.kneePole, w).normalize(),
  };
}
const wrapA = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;   // -π..π: how far from upright
const PIVOT = 0.8;          // flips and spins turn about this point above the skis (the sled's middle)

export class SnowmoRide {
  constructor(terrain, rider) {
    this.T = terrain; this.rider = rider;
    this.sm = null;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0;
    this.air = false; this.airT = 0; this.up = new THREE.Vector3(0, 1, 0);
    this.q = new THREE.Quaternion(); this.steerS = 0; this.lean = 0; this.trackPh = 0;
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camSnap = true;
    this.throttle = 0; this.events = [];
    this.pitchA = 0; this.pitchV = 0; this.spinA = 0; this.spinV = 0; this.trick = -1; this.trickW = 0; this.pitchLock = false;
    this._n = new THREE.Vector3(); this._n2 = new THREE.Vector3();
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z, this.vel.y); }
  get active() { return !!this.sm; }

  mount(sm) {
    this.sm = sm; sm.busy = true;
    this.pos.copy(sm.pos); this.yaw = sm.yaw; this.vel.set(0, 0, 0);
    this.air = false; this.airT = 0; this.steerS = 0; this.lean = 0; this.mountT = 0; this._clearTricks();
    this.T.normalAt(this.pos.x, this.pos.z, this.up);
    this.camSnap = true; this.topSpeed = 0;
  }

  _clearTricks() { this.pitchA = 0; this.pitchV = 0; this.spinA = 0; this.spinV = 0; this.trick = -1; this.trickW = 0; }
  _takeoff(inp) {
    this.air = true; this.airT = 0; this._clearTricks();
    this.pitchLock = Math.abs(inp.pitch || 0) > 0.3;      // (gas held off the lip doesn't start a front flip)
    this.events.push({ type: 'takeoff' });
  }
  // the trick you're in now, for friends to see: [index, weight] or null
  trickState() { return this.trickW > 0.03 && this.trick >= 0 ? [this.trick, +this.trickW.toFixed(2)] : null; }

  // off the snowmobile: it parks where it is. Returns where you land and how fast you're going.
  dismount() {
    const sm = this.sm; if (!sm) return null;
    sm.busy = false;
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const out = { pos: this.pos.clone().addScaledVector(right, 1.3), yaw: this.yaw, vel: this.vel.clone() };
    out.pos.y = this.T.heightAt(out.pos.x, out.pos.z);
    sm.pos.copy(this.pos); sm.yaw = this.yaw;
    if (this.air) sm.pos.y = this.T.heightAt(this.pos.x, this.pos.z);
    // (a moving one coasts to a stop: just park it a little further along)
    const v = Math.hypot(this.vel.x, this.vel.z);
    if (v > 1) { const k = Math.min(12, v * v / 16) / v; sm.pos.x += this.vel.x * k; sm.pos.z += this.vel.z * k; }
    const fleetPark = this.fleet;
    if (fleetPark) { fleetPark.park(sm, sm.pos.x, sm.pos.z, sm.yaw); fleetPark.moved(sm); }
    this.sm = null;
    this.rider.endSled();
    return out;
  }

  // one physics step. inp: steer (-1..1, + = right), throttle 0..1, brake 0..1, hop (pressed);
  // in the air: pitch (-1..1, + = back: backflip), trick (index into SLED_TRICKS, held; -1 for none)
  step(dt, inp) {
    const T = this.T, p = this.pos, v = this.vel;
    this.events.length = 0;
    this.steerS += ((inp.steer || 0) - this.steerS) * Math.min(1, dt * 7);
    this.throttle = inp.throttle || 0;
    const F = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    if (!this.air) {
      const n = this._normal(p.x, p.z);
      this.up.lerp(n, Math.min(1, dt * 10)).normalize();
      const Fp = F.clone().addScaledVector(n, -F.dot(n)).normalize();
      const Rp = new THREE.Vector3().crossVectors(Fp, n).normalize();
      // gravity along the slope
      v.x += 0; v.y -= G * dt; const vn0 = v.dot(n); v.addScaledVector(n, -vn0);
      let vf = v.dot(Fp), vl = v.dot(Rp);
      const powder = 1 - T.groomAt(p.x, p.z);
      const top = VMAX * (1 - 0.22 * powder);
      // engine and brake (the throttle is softer in deep powder and pulls less on a steep climb)
      if (this.throttle > 0 && vf > -0.5) vf += this.throttle * ENGINE * Math.max(0, 1 - Math.max(0, vf) / top) * dt;
      else if (this.throttle > 0) vf += this.throttle * 14 * dt;       // stopping a backwards roll
      if (inp.brake > 0) {
        if (vf > 0.4) vf -= inp.brake * 15 * dt;
        else vf = Math.max(-REVERSE, vf - inp.brake * 5 * dt);        // reverse
      }
      // drag: the track and skis on the snow, plus air
      const roll = (0.35 + 0.9 * powder) * (this.throttle > 0 ? 0.4 : 1);
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), (roll + 0.0021 * vf * vf) * dt);
      // grip: the skis and the track's lugs stop you sliding sideways (less when you're braking hard: you slide)
      vl *= Math.exp(-(inp.brake > 0.5 && vf > 8 ? 2.5 : 8) * dt);
      // steering: tighter at walking pace, a bit wider when flat out; backwards turns the other way
      const sp = Math.abs(vf), turn = this.steerS * Math.min(1.7, 0.2 + sp * 0.22) / (1 + sp * 0.018);
      this.yaw += turn * (vf < -0.2 ? -1 : 1) * dt;
      v.copy(Fp).multiplyScalar(vf).addScaledVector(Rp, vl);
      if (inp.hop) { v.addScaledVector(n, 4.6); this._takeoff(inp); this.events.push({ type: 'hop' }); }
    } else {
      // in the air: fall, steer a little, tip the nose toward where you're going
      v.y -= G * dt;
      this.yaw += this.steerS * 0.5 * dt;
      this.airT += dt;
      this._airTricks(dt, inp);
      const dir = v.clone().normalize();
      const want = new THREE.Vector3(0, 1, 0).addScaledVector(dir, -dir.y * 0.4).normalize();
      this.up.lerp(want, Math.min(1, dt * 1.6)).normalize();
    }
    p.addScaledVector(v, dt);
    // the snow under you
    const h = T.heightAt(p.x, p.z);
    if (p.y <= h) {
      if (this.air) {
        const n = this._normal(p.x, p.z), impact = -v.dot(n);
        this.air = false;
        v.addScaledVector(n, Math.max(0, impact));
        // how you came down: upright, nose first, upside down, sideways, or still mid-trick
        const pe = Math.abs(wrapA(this.pitchA)), se = Math.abs(wrapA(this.spinA));
        let bad = null, sketchy = null;
        if (impact > 17) bad = 'Landed too hard';
        else if (pe > 2.2) bad = 'Landed upside down';
        else if (pe > 1.0) bad = wrapA(this.pitchA) > 0 ? 'Landed on the tail' : 'Landed on the nose';
        else if (se > 2.3) this.yaw += Math.PI;                  // came round 180: riding away backwards
        else if (se > 1.0) bad = 'Landed sideways';
        if (!bad && this.trickW > 0.55) sketchy = `Still in the ${SLED_TRICKS[this.trick]}`;
        if (!bad && se <= 2.3) this.yaw += wrapA(this.spinA) * 0.5;
        this.events.push({ type: 'land', impact, airT: this.airT, bad, sketchy });
        if (bad) this.events.push({ type: 'crash', reason: bad });
        this._clearTricks();
      }
      p.y = h;
    } else if (!this.air && p.y > h + 0.12) {
      this._takeoff(inp);                      // off a lip, a kicker or a crest
    } else if (!this.air) p.y = h;
    // trees, rocks, towers and buildings
    const t = T.treeNear(p.x, p.z) || T.treeNear(p.x + F.x * 1.3, p.z + F.z * 1.3);
    if (t && p.y < (t.y || h) + (t.h || 3)) {
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
      const into = -(v.x * nx + v.z * nz);
      if (into > 10) this.events.push({ type: 'crash', reason: t.kind === 'prop' ? 'Crashed the snowmobile into the old mine gear!' : t.kind === 'pillar' ? 'Hit a stone pillar on the snowmobile!' : `Hit a ${t.kind === 'tree' ? 'tree' : t.kind || 'rock'} on the snowmobile` });
      else if (into > 0) { v.x += nx * into * 1.4; v.z += nz * into * 1.4; v.multiplyScalar(0.6); this.events.push({ type: 'bump' }); }
      p.x += nx * 0.15; p.z += nz * 0.15;
    }
    // the edge of the map
    const W = this.world;
    if (W) { const m = 6; if (p.x < W.x0 + m || p.x > W.x1 - m) { p.x = Math.max(W.x0 + m, Math.min(W.x1 - m, p.x)); v.x *= -0.3; } if (p.z > W.zTop - m || p.z < W.zBot + m) { p.z = Math.max(W.zBot + m, Math.min(W.zTop - m, p.z)); v.z *= -0.3; } }
    this.topSpeed = Math.max(this.topSpeed || 0, Math.hypot(v.x, v.z));
    return this.events;
  }

  // flips (pitch), spins (steer) and body tricks (held buttons), once you're clear of the lip. Let go and
  // the sled settles back toward upright, so a half-done flip or a tap of steer doesn't put you on your head.
  _airTricks(dt, inp) {
    if (this.airT < 0.12) return;
    let pitch = inp.pitch || 0;
    if (this.pitchLock) { if (Math.abs(pitch) < 0.3) this.pitchLock = false; pitch = 0; }
    const pv = Math.abs(pitch) > 0.3 ? pitch * 5.2 : -wrapA(this.pitchA) * 2.6;
    this.pitchV += (pv - this.pitchV) * Math.min(1, dt * 5);
    const steer = inp.steer || 0;
    const sv = Math.abs(steer) > 0.5 ? steer * 3.4 : -wrapA(this.spinA) * 2.6;
    this.spinV += (sv - this.spinV) * Math.min(1, dt * 5);
    const dp = this.pitchV * dt, ds = this.spinV * dt;
    this.pitchA += dp; this.spinA += ds;
    this.events.push({ type: 'rot', flip: -dp, spin: ds });
    const want = inp.trick ?? -1;
    if (want >= 0 && (want === this.trick || this.trickW < 0.05)) this.trick = want;
    const tw = want >= 0 && want === this.trick ? 1 : 0;
    this.trickW += (tw - this.trickW) * Math.min(1, dt * 8);
    if (this.trickW > 0.6 && this.trick >= 0) this.events.push({ type: 'grab', name: SLED_TRICKS[this.trick], dt });
  }

  // the slope under the snowmobile: averaged over its length so small bumps don't rock it about
  _normal(x, z) {
    const T = this.T, F = [Math.sin(this.yaw), -Math.cos(this.yaw)];
    const a = T.normalAt(x + F[0] * 1.1, z + F[1] * 1.1, this._n), b = T.normalAt(x - F[0] * 0.9, z - F[1] * 0.9, this._n2);
    return a.clone().add(b).normalize();
  }

  // place the snowmobile and you on it (every frame)
  updateVisual(dt) {
    const sm = this.sm; if (!sm) return;
    this.mountT += dt;
    const q = basisQ(this.yaw + this.spinA, this.up);
    // lean into turns (body roll)
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.lean += (-this.steerS * Math.min(1, sp / 12) * 0.12 - this.lean) * Math.min(1, dt * 5);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.lean));
    // flips turn about the sled's middle, not its skis
    if (this.pitchA) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.pitchA));
    const at = this.pos.clone().addScaledVector(this.up, PIVOT).sub(new THREE.Vector3(0, PIVOT, 0).applyQuaternion(q));
    sm.mesh.position.copy(at); sm.mesh.quaternion.copy(q);
    sm.pos.copy(this.pos); sm.yaw = this.yaw;
    const ud = sm.mesh.userData;
    ud.skis.forEach(k => { k.rotation.y = -this.steerS * 0.45; });
    const vf = this.vel.x * Math.sin(this.yaw) - this.vel.z * Math.cos(this.yaw);
    this.trackPh = (this.trackPh + vf * dt * (this.air ? 2.5 : 1) + this.throttle * dt * 3) % 0.146;
    ud.lugs.position.z = -this.trackPh;
    // the rider: seated, feet on the running boards, hands on the grips; leaning into the turn, and
    // standing up a little off jumps and on rough ground
    const r = this.rider, ln = this.steerS * Math.min(1, sp / 8); r.lean = ln; r.crouch = 0;
    const pose = trickPose(seatPose(ln, this.air ? Math.min(1, this.airT * 3) : 0, sp), this.trick, this.trickW);
    r.root.position.copy(at); r.root.quaternion.copy(q);
    r.pos.copy(this.pos); r.vel.copy(this.vel);
    r.sledPose(pose);
    this.worldQ = q;
  }

  // chase camera: behind and above, looking a little ahead
  cameraTo(cam, dt, look = { yaw: 0, pitch: 0 }) {
    const F = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw)).applyAxisAngle(UP, look.yaw || 0);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const back = 6.2 + Math.min(2.5, sp * 0.08), high = 2.6 + (look.pitch || 0) * 5;
    const want = this.pos.clone().addScaledVector(F, -back); want.y = Math.max(want.y, this.air ? -Infinity : this.T.heightAt(want.x, want.z)) + high;
    const g = this.T.heightAt(want.x, want.z) + 1.3; if (want.y < g) want.y = g;
    const at = this.pos.clone().addScaledVector(F, 5); at.y = Math.max(this.pos.y, this.air ? -Infinity : this.T.heightAt(at.x, at.z)) + 1.1;
    if (this.camSnap) { this.camPos.copy(want); this.camLook.copy(at); this.camSnap = false; }
    this.camPos.lerp(want, 1 - Math.exp(-5 * dt)); this.camLook.lerp(at, 1 - Math.exp(-9 * dt));
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    const fov = 64 + Math.min(12, sp * 0.3);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
  }
}
