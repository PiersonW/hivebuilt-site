// Helicopters you fly yourself (the Snow Game's helicopter model). Walk up to one on its helipad and
// press E / Y to climb in. ↑ ↓ fly forward and back, ← → turn, Space / RT climbs, Shift / LT comes
// down. Come down slowly onto the ground, a helipad or a flat roof and it lands; E / Y steps out when
// landed, or jumps out in the wingsuit when you're flying. After you jump, it flies itself home.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groundHeight, EDGE } from './layout.js?v=20261226b';
import { floorUnder, pushCircle, topNear } from './collide.js?v=20261226b';

const SKID = 1.81;                   // cabin centre to the bottom of the skids
const PILOT = { fwd: 40, back: 12, climb: 11, turn: 1.15, ceiling: 450 };

// ---- the model (made in Meshy for the Snow Game): main and tail rotors cut out by position so they spin
const S = 6.6, DY = 0.394, DZ = 1.9;
let loading = null;
function loadModel() {
  if (!loading) loading = new GLTFLoader().loadAsync('assets/heli/helicopter.glb').then((gltf) => {
    let mesh = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    // cut into body / rotor / tail in the Snow Game's frame first, then turn round
    const snowFrame = new THREE.Matrix4().makeTranslation(0, DY, DZ).multiply(new THREE.Matrix4().makeScale(S, S, S)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(snowFrame);
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    const pos = geo.attributes.position, idx = geo.index.array;
    const hub = new THREE.Vector3(); let n = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 2.37) { hub.x += pos.getX(i); hub.z += pos.getZ(i); n++; }
    hub.divideScalar(Math.max(1, n)); hub.y = 2.2;
    const isBlade = (i) => pos.getY(i) > 2.0 && pos.getZ(i) < 7.0 && Math.hypot(pos.getX(i) - hub.x, pos.getZ(i) - hub.z) > 0.4;
    const isTail = (i) => pos.getX(i) < -0.28 && pos.getZ(i) > 6.2 && pos.getZ(i) < 8.4 && pos.getY(i) > -0.7 && pos.getY(i) < 1.5;
    const body = [], blades = [], tail = []; const tb = new THREE.Box3();
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (isBlade(a) && isBlade(b) && isBlade(c)) blades.push(a, b, c);
      else if (isTail(a) && isTail(b) && isTail(c)) { tail.push(a, b, c); for (const v of [a, b, c]) tb.expandByPoint(new THREE.Vector3(pos.getX(v), pos.getY(v), pos.getZ(v))); }
      else body.push(a, b, c);
    }
    const tailHub = tb.getCenter(new THREE.Vector3());
    const part = (list, pivot) => { const g = geo.clone(); g.setIndex(list); if (pivot) g.translate(-pivot.x, -pivot.y, -pivot.z); g.computeBoundingSphere(); return g; };
    return { material: mesh.material, body: part(body), rotor: part(blades, hub), tail: part(tail, tailHub), hub, tailHub };
  });
  return loading;
}

export class Helicopter {
  constructor(scene, pad, heading = 0) {
    this.pad = pad; this.homeHeading = heading;
    const g = this.group = new THREE.Group();
    this.model = new THREE.Group(); this.model.rotation.y = Math.PI; g.add(this.model);    // (Snow Game frame inside)
    // block helicopter until the model loads
    const paint = new THREE.MeshStandardMaterial({ color: 0xd8362b, roughness: 0.45, metalness: 0.2, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.6 });
    const add = (geo, mat, x, y, z, p = this.model) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
    add(new THREE.BoxGeometry(2.4, 2.2, 4.6), paint, 0, 0, 0);
    add(new THREE.BoxGeometry(0.55, 0.6, 6.5), paint, 0, 0.45, 5.4);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.12, 4.6), dark, s * 1.15, -1.75, 0.1);
    this.rotor = new THREE.Group(); this.rotor.position.set(0, 1.7, 0); this.model.add(this.rotor);
    for (const a of [0, Math.PI / 2]) { const b = add(new THREE.BoxGeometry(11, 0.06, 0.4), dark, 0, 0, 0, this.rotor); b.rotation.y = a; }
    this.tailRotor = add(new THREE.BoxGeometry(0.06, 1.6, 0.2), dark, 0.25, 1.2, 8.4);
    loadModel().then((m) => {
      for (const c of [...this.model.children]) this.model.remove(c);
      const mk = (geo) => { const o = new THREE.Mesh(geo, m.material); o.castShadow = true; return o; };
      this.model.add(mk(m.body));
      const rotor = new THREE.Group(); rotor.position.copy(m.hub); rotor.add(mk(m.rotor)); this.model.add(rotor);
      const tail = new THREE.Group(); tail.position.copy(m.tailHub); tail.add(mk(m.tail)); this.model.add(tail);
      this.rotor = rotor; this.tailRotor = tail;
    }).catch((e) => console.warn('helicopter model not loaded, keeping the block one', e));
    scene.add(g); g.userData.mover = true;
    this.pos = new THREE.Vector3(pad.x, pad.y + SKID, pad.z);
    this.heading = heading;
    this.speed = 0; this.vy = 0; this.bank = 0; this.pitch = 0;
    this.state = 'parked';        // parked | pilot | auto
    this.landed = true;
    this.rpm = 0;                 // rotor speed 0..1 (for the look and the sound)
    this.ctl = { fwd: 0, turn: 0, lift: 0 };
    this.sync(0);
  }

  get on() { return this.rpm > 0.02; }

  /** The ground (or roof) under the skids. */
  floor(x = this.pos.x, z = this.pos.z) {
    let f = -Infinity;
    for (const [ox, oz] of [[0, 0], [1.2, 2], [-1.2, 2], [1.2, -2], [-1.2, -2]]) f = Math.max(f, floorUnder(x + ox, z + oz, this.pos.y - SKID, groundHeight(x + ox, z + oz)));
    return f;
  }

  /** Climb in: rotors start. */
  board() { this.state = 'pilot'; }

  /** You jumped out: it flies itself back to its helipad. */
  release() { this.state = this.landed ? 'parked' : 'auto'; this.ctl = { fwd: 0, turn: 0, lift: 0 }; }

  /** Where you stand to climb in / step out (left side, by the doorway). */
  doorPoint() {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    return new THREE.Vector3(this.pos.x + lx * 2.6, this.pos.y - SKID, this.pos.z + lz * 2.6);
  }

  update(dt) {
    const wantRpm = this.state === 'parked' ? 0 : 1;
    this.rpm += (wantRpm - this.rpm) * Math.min(1, dt * (wantRpm ? 0.8 : 0.35));
    if (this.state === 'pilot') this._fly(dt, this.ctl);
    else if (this.state === 'auto') this._auto(dt);
    this.sync(dt);
  }

  _fly(dt, c) {
    const p = this.pos;
    if (this.landed) {
      this.speed = 0; this.vy = 0;
      if (c.lift > 0.2 && this.rpm > 0.6) { this.landed = false; this.vy = 2; }
      else return;
    }
    this.heading += (c.turn || 0) * PILOT.turn * dt;
    const wantV = c.fwd >= 0 ? c.fwd * PILOT.fwd : c.fwd * PILOT.back;
    this.speed += (wantV - this.speed) * Math.min(1, dt * 0.9);
    this.vy += ((c.lift || 0) * PILOT.climb - this.vy) * Math.min(1, dt * 2.2);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    p.x += fx * this.speed * dt; p.z += fz * this.speed * dt; p.y += this.vy * dt;
    this._limits(dt, c.lift || 0);
    this.bank += ((c.turn || 0) * 0.35 * Math.min(1, Math.abs(this.speed) / 20) - this.bank) * Math.min(1, dt * 2.5);
    this.pitch = Math.max(-0.12, Math.min(0.25, this.speed * 0.006));
  }

  /** Stay on the map, under the ceiling, out of buildings; touch down when slow and coming down. */
  _limits(dt, lift) {
    const p = this.pos, M = EDGE - 30;
    p.x = Math.max(-M, Math.min(M, p.x)); p.z = Math.max(-M, Math.min(M, p.z));
    const floor = this.floor();
    if (p.y > floor + PILOT.ceiling) { p.y = floor + PILOT.ceiling; this.vy = Math.min(this.vy, 0); }
    // tall buildings: bump back out sideways (rotor-sized circle)
    const [px, pz] = pushCircle(p.x, p.z, 5, p.y - SKID, 0.5);
    if (px || pz) { p.x += px; p.z += pz; this.speed *= 0.5; }
    if (p.y < floor + SKID) {
      p.y = floor + SKID;
      if (this.vy <= 0.5 && Math.abs(this.speed) < 7 && lift <= 0) { this.landed = true; this.speed = 0; this.vy = 0; }
      else this.vy = Math.max(this.vy, 0);
    }
  }

  /** Autopilot home: climb clear of the buildings, fly to the pad, come down and land. */
  _auto(dt) {
    const p = this.pos, pad = this.pad;
    this.landed = false;
    const dx = pad.x - p.x, dz = pad.z - p.z, d = Math.hypot(dx, dz);
    const want = d > 6 ? Math.atan2(dx, dz) : this.homeHeading;
    let dh = want - this.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const turn = Math.max(-1, Math.min(1, dh * 2));
    this.heading += turn * dt;
    this.bank += (turn * 0.3 - this.bank) * Math.min(1, dt * 2);
    const sp = Math.min(38, d * 0.6) * Math.max(0.15, Math.cos(Math.min(1.5, Math.abs(dh))));
    this.speed += (sp - this.speed) * Math.min(1, dt * 1.2);
    if (d > 0.4) { const k = Math.min(d, this.speed * dt) / d; p.x += dx * k; p.z += dz * k; }
    // cruise well above the rooftops, then down onto the pad
    const clear = Math.max(topNear(p.x + Math.sin(this.heading) * 30, p.z + Math.cos(this.heading) * 30, 25), topNear(p.x, p.z, 12));
    const alt = d > 40 ? Math.max(60, clear + 30) : d > 3 ? pad.y + SKID + 4 + (d - 3) * 0.8 : pad.y + SKID;
    p.y += Math.max(-6 * dt, Math.min(9 * dt, (alt - p.y) * Math.min(1, dt * 1.2)));
    this.pitch = Math.min(0.2, this.speed * 0.005);
    if (d < 0.8 && p.y - (pad.y + SKID) < 0.3) {
      p.set(pad.x, pad.y + SKID, pad.z); this.heading = this.homeHeading;
      this.speed = 0; this.vy = 0; this.bank = 0; this.pitch = 0; this.landed = true; this.state = 'parked';
    }
  }

  sync(dt) {
    this.group.position.copy(this.pos);
    if (this.landed && this.state !== 'auto') this.pitch = this.bank = 0;
    this.group.rotation.set(this.pitch, this.heading, -this.bank, 'YXZ');
    this.rotor.rotation.y += dt * 28 * this.rpm;
    this.tailRotor.rotation.x += dt * 40 * this.rpm;
  }
}
