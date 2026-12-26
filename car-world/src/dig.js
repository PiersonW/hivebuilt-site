// Digging: piles of dirt and rocks (at the construction site, and wherever you dump a load), the
// excavator's arm, and the dump trucks' loads.
//
//   Excavator, F: if the bucket's empty and there's a pile close by, the cab swings round, the arm reaches
//   down and scoops; F again with a full bucket: it swings to a dump truck parked beside it and drops the
//   scoop in (up to 5), or drops it on the ground (making a pile, or growing one).
//   Dump truck, F (tip the bed) with a load: it pours out behind the truck into a new pile.
import * as THREE from 'three';
import { addCircle } from './collide.js?v=20261226b';
import { groundHeight } from './layout.js?v=20261226b';

const FULL = 15;                       // scoops in a full-size pile
const MAXLOAD = 5;                     // scoops a dump truck holds
const KIND = { dirt: 0x7b5638, rock: 0x8d8f91 };
const ease = (t) => t * t * (3 - 2 * t);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Digging {
  /** hooks: { flash(text, t), clunk(), pour() } */
  constructor(scene, fx, hooks) {
    this.scene = scene; this.fx = fx; this.hooks = hooks;
    this.piles = [];
    const mk = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true });
    this.mats = { dirt: mk(0x8a6a48), rock: mk(0x8d8f91), rockB: mk(0x6c7075) };
    this.coneGeo = new THREE.ConeGeometry(4.7, 2.7, 10).translate(0, 1.35, 0);
    this.rockGeo = new THREE.IcosahedronGeometry(0.7, 0);
    this.loads = 0;
  }

  /** A pile of `amount` scoops at (x, z). */
  addPile(x, z, amount, kind = 'dirt') {
    const g = new THREE.Group(); g.position.set(x, groundHeight(x, z), z);
    const cone = new THREE.Mesh(this.coneGeo, this.mats[kind]); cone.castShadow = cone.receiveShadow = true; g.add(cone);
    if (kind === 'rock') for (let k = 0; k < 9; k++) {
      const r = new THREE.Mesh(this.rockGeo, this.mats.rockB), a = Math.random() * 6.28, d = Math.random() * 3.2;
      r.position.set(Math.cos(a) * d, 2.4 - d * 0.6, Math.sin(a) * d); r.rotation.set(Math.random() * 3, Math.random() * 3, 0); r.scale.setScalar(0.6 + Math.random() * 0.8); r.castShadow = true; g.add(r);
    }
    this.scene.add(g);
    const c = addCircle(x, z, 6, 4);       // (made big, then sized to the pile)
    const p = { x, z, amount, kind, g, c };
    this.piles.push(p); this._size(p);
    return p;
  }
  _size(p) {
    const k = Math.sqrt(Math.max(0, p.amount) / FULL);
    p.g.visible = p.amount > 0;
    p.g.scale.set(Math.max(0.3, k), Math.max(0.15, k), Math.max(0.3, k));
    p.c.r = 4.7 * k * 0.6; p.c.top = p.amount > 0 ? 2.7 * k : 0;
  }
  _near(x, z, r) { let best = null, bd = r; for (const p of this.piles) { if (p.amount <= 0) continue; const d = Math.hypot(p.x - x, p.z - z) - 4.7 * Math.sqrt(p.amount / FULL); if (d < bd) { bd = d; best = p; } } return best; }

  /** F in the excavator. trucks: the dump trucks round about. */
  action(v, vehicles) {
    if (v.dig && v.dig.phase !== 'idle') return;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    if (!v.loadKind) {
      const p = this._near(v.pos.x, v.pos.z, 6);
      if (!p) { this.hooks.flash('⛏️ Drive up to a dirt or rock pile first', 2); return; }
      v.dig = { phase: 'swing', t: 0, mode: 'dig', pile: p, yaw0: v.parts.cab.rotation.y, yaw1: wrap(Math.atan2(p.x - v.pos.x, p.z - v.pos.z) - v.heading) };
    } else {
      let truck = null, bd = 11;
      for (const o of vehicles) if (o.type === 'dump' && Math.abs(o.speed) < 0.5) { const d = Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z); if (d < bd) { bd = d; truck = o; } }
      if (truck && (truck.load || 0) >= MAXLOAD) { this.hooks.flash('🚛 That truck is full! Drive it away and tip the bed (F)', 2.5); truck = null; }
      const yaw1 = truck ? wrap(Math.atan2(truck.pos.x - v.pos.x, truck.pos.z - v.pos.z) - v.heading) : v.parts.cab.rotation.y;
      v.dig = { phase: 'swing', t: 0, mode: 'drop', truck, yaw0: v.parts.cab.rotation.y, yaw1 };
    }
    void fx; void fz;
  }

  // arm poses: [boom, stick, bucket]
  static REST = [-0.5, 1.2, 0.7];
  static DOWN = [0.05, 0.85, -0.2];
  static SCOOP = [0.0, 0.95, 1.3];
  static UP = [-0.6, 0.9, 1.3];
  static OPEN = [-0.45, 0.6, -0.6];
  _pose(v, a, b, t) {
    const P = v.parts, e = ease(Math.min(1, t));
    P.boom.rotation.x = a[0] + (b[0] - a[0]) * e; P.stick.rotation.x = a[1] + (b[1] - a[1]) * e; P.bucket.rotation.x = a[2] + (b[2] - a[2]) * e;
  }

  update(dt, vehicles, mine) {
    for (const v of vehicles) {
      if (v.type === 'excavator') this._excavator(v, dt, mine);
      else if (v.type === 'dump') this._dumpTruck(v, dt, mine);
    }
  }

  _excavator(v, dt, mine) {
    const D = v.dig, P = v.parts, R = Digging;
    if (!D || D.phase === 'idle') { if (!D) { v.dig = { phase: 'idle' }; this._pose(v, R.REST, R.REST, 1); } return; }
    D.t += dt;
    const step = (dur, next) => { if (D.t >= dur) { D.phase = next; D.t = 0; return true; } return false; };
    if (D.phase === 'swing') { P.cab.rotation.y = D.yaw0 + wrap(D.yaw1 - D.yaw0) * ease(Math.min(1, D.t / 0.9)); step(0.9, D.mode === 'dig' ? 'down' : 'over'); }
    else if (D.phase === 'down') { this._pose(v, R.REST, R.DOWN, D.t / 0.7); step(0.7, 'scoop'); }
    else if (D.phase === 'scoop') {
      this._pose(v, R.DOWN, R.SCOOP, D.t / 0.5);
      if (step(0.5, 'lift')) {
        const p = D.pile; p.amount -= 1; this._size(p);
        v.loadKind = p.kind; P.bucketLoad.visible = true; P.bucketLoad.material.color.set(KIND[p.kind]);
        this.hooks.clunk();
        const bx = v.pos.x + Math.sin(v.heading + P.cab.rotation.y) * 6, bz = v.pos.z + Math.cos(v.heading + P.cab.rotation.y) * 6;
        this.fx.smoke(bx, v.pos.y + 0.5, bz, false, 1.2);
      }
    }
    else if (D.phase === 'lift') { this._pose(v, R.SCOOP, R.UP, D.t / 0.7); if (step(0.7, 'idle') && v === mine) this.hooks.flash(`⛏️ Got a scoop of ${v.loadKind === 'rock' ? 'rocks' : 'dirt'}! F drops it in a dump truck (or on the ground)`, 2.5); }
    else if (D.phase === 'over') { this._pose(v, R.UP, R.UP, 1); step(0.1, 'drop'); }
    else if (D.phase === 'drop') {
      this._pose(v, R.UP, R.OPEN, D.t / 0.6);
      if (step(0.6, 'back')) {
        const kind = v.loadKind; v.loadKind = null; P.bucketLoad.visible = false;
        const yaw = v.heading + P.cab.rotation.y;
        const tx = v.pos.x + Math.sin(yaw) * 6.5, tz = v.pos.z + Math.cos(yaw) * 6.5;
        for (let k = 0; k < 8; k++) this.fx.bits(tx, v.pos.y + 3, tz, KIND[kind], 1);
        if (D.truck) {
          const T = D.truck; T.load = (T.load || 0) + 1; T.loadKind = kind;
          T.parts.load.visible = true; T.parts.load.scale.y = T.load / MAXLOAD; T.parts.load.material.color.set(KIND[kind]);
          if (v === mine) this.hooks.flash(T.load >= MAXLOAD ? '🚛 The truck is full! Hop in it and drive it somewhere, then press F to dump' : `🚛 ${T.load} of ${MAXLOAD} scoops in the truck`, 2.5);
          T.loadedAt = { x: T.pos.x, z: T.pos.z };
        } else {
          const p = this._near(tx, tz, 1) || this.piles.find((q) => q.amount <= 0 && Math.hypot(q.x - tx, q.z - tz) < 3);
          if (p && p.kind === kind) { p.amount += 1; this._size(p); } else this.addPile(tx, tz, 1, kind);
        }
        this.hooks.clunk();
      }
    }
    else if (D.phase === 'back') { this._pose(v, R.OPEN, R.REST, D.t / 0.6); step(0.6, 'idle'); }
  }

  _dumpTruck(v, dt, mine) {
    if (!v.load || v.actionT < 0.65) return;
    // pouring out the back
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), bx = v.pos.x - fx * (v.spec.length / 2 + 0.5), bz = v.pos.z - fz * (v.spec.length / 2 + 0.5);
    if (Math.random() < dt * 30) this.fx.bits(bx, v.pos.y + 1.2, bz, KIND[v.loadKind], 2);
    v.pourT = (v.pourT || 0) + dt;
    if (v.pourT > 1.2) {
      const tx = v.pos.x - fx * (v.spec.length / 2 + 3), tz = v.pos.z - fz * (v.spec.length / 2 + 3), n = v.load, kind = v.loadKind;
      const p = this._near(tx, tz, 1);
      if (p && p.kind === kind) { p.amount += n; this._size(p); } else this.addPile(tx, tz, n, kind);
      v.load = 0; v.pourT = 0; v.parts.load.visible = false;
      this.hooks.pour();
      if (v === mine) {
        const far = v.loadedAt && Math.hypot(v.loadedAt.x - v.pos.x, v.loadedAt.z - v.pos.z) > 100;
        if (far) this.loads++;
        this.hooks.flash(far ? `🚛 Delivered ${n} scoop${n === 1 ? '' : 's'} of ${kind === 'rock' ? 'rocks' : 'dirt'}! (${this.loads} load${this.loads === 1 ? '' : 's'} delivered)` : `🚛 Dumped ${n} scoop${n === 1 ? '' : 's'} of ${kind === 'rock' ? 'rocks' : 'dirt'}`, 3);
      }
    }
  }
}
