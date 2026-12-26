// The Junkyard (the strip of countryside south of town, between the Speedway and the Monster Arena): a
// fenced yard of stacked junk cars and the CAR CRUSHER. Leave any vehicle in the crusher's bay (drive it
// in and hop out, or tow one in) and the press comes down: CRUNCH, it's a cube. Crushed vehicles turn up
// back where they came from a minute and a half later, good as new.
import * as THREE from 'three';
import { addBox } from './collide.js?v=20261226b';
import { Geo, noiseTex, signMesh } from './kit.js?v=20261226b';

export class Junkyard {
  constructor(scene, cell, hooks) {
    this.hooks = hooks;
    const x0 = cell.x0 + 2, x1 = cell.x1 - 2, z0 = cell.z0 + 4, z1 = z0 + 175, cx = (x0 + x1) / 2;
    this.area = { x0, x1, z0, z1 };
    const ground = new Geo(); ground.flat(x0, z0, x1, z1, 0.04, 6);
    scene.add(ground.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#7d7468', 0.3, 128, 401), roughness: 1 }), { cast: false }));
    // corrugated fence, a gate in the north side
    const fenceMat = new THREE.MeshStandardMaterial({ map: (() => { const t = noiseTex('#8a8f94', 0.1, 64, 402); return t; })(), roughness: 0.6, metalness: 0.5 });
    const fence = (ax0, az0, ax1, az1) => { const g = new Geo(); g.box(ax0, 0, az0, ax1, 3, az1, 3); scene.add(g.mesh(fenceMat)); addBox(ax0, az0, ax1, az1, 3, 'fence'); };
    fence(x0, z0, cx - 7, z0 + 0.3); fence(cx + 7, z0, x1, z0 + 0.3); fence(x0, z1 - 0.3, x1, z1); fence(x0, z0, x0 + 0.3, z1); fence(x1 - 0.3, z0, x1, z1);
    const sign = signMesh('🔧 JUNKYARD · CAR CRUSHER', { w: 14, h: 1.8, bg: '#6c584c', fg: '#ffd23f' }); sign.position.set(cx, 4.4, z0 - 0.05); sign.rotation.y = Math.PI; scene.add(sign);
    const sb = sign.clone(); sb.rotation.y = 0; sb.position.z = z0 + 0.4; scene.add(sb);
    for (const dx of [-7.4, 7.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 0.5), new THREE.MeshStandardMaterial({ color: 0x555a60 })); p.position.set(cx + dx, 2.7, z0); scene.add(p); }
    // stacks of junk cars down both sides
    const rust = [0x7a4b2a, 0x5b6770, 0x8c2f39, 0x3d5a40, 0x9c7a3c, 0x4a4e69, 0x6b705c, 0x9a8c98];
    const g = new Geo();
    let k = 0;
    for (const side of [-1, 1]) for (let z = z0 + 14; z < z1 - 50; z += 5.5) {
      const x = side < 0 ? x0 + 4 : x1 - 4, n = 1 + ((k * 7) % 3);
      for (let h = 0; h < n; h++) {
        const y = h * 1.35, c = rust[(k + h * 3) % rust.length];
        g.color(c).box(x - 2.1, y + 0.05, z - 0.95, x + 2.1, y + 0.75, z + 0.95, 2);
        g.color(rust[(k + h + 2) % rust.length]).box(x - 1.0, y + 0.75, z - 0.85, x + 0.9, y + 1.3, z + 0.85, 2);
      }
      addBox(x - 2.1, z - 1, x + 2.1, z + 1, n * 1.35, 'junk');
      k++;
    }
    scene.add(g.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.2 })));
    // the crusher at the far end: a heavy frame over a bay, the press that comes down
    const bz = z1 - 26, bay = { x0: cx - 2.6, x1: cx + 2.6, z0: bz - 4.5, z1: bz + 4.5 };
    this.bay = bay;
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.5, metalness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.6, metalness: 0.6 });
    const fr = new Geo();
    fr.box(bay.x0 - 1.2, 0, bay.z0, bay.x0, 7, bay.z1, 3); fr.box(bay.x1, 0, bay.z0, bay.x1 + 1.2, 7, bay.z1, 3);
    fr.box(bay.x0 - 1.2, 0, bay.z1, bay.x1 + 1.2, 7, bay.z1 + 1.5, 3); fr.box(bay.x0 - 1.2, 7, bay.z0, bay.x1 + 1.2, 8.2, bay.z1 + 1.5, 3);
    scene.add(fr.mesh(steel));
    addBox(bay.x0 - 1.2, bay.z0, bay.x0, bay.z1, 8.2, 'crusher'); addBox(bay.x1, bay.z0, bay.x1 + 1.2, bay.z1, 8.2, 'crusher'); addBox(bay.x0 - 1.2, bay.z1, bay.x1 + 1.2, bay.z1 + 1.5, 8.2, 'crusher');
    const floor = new Geo(); floor.flat(bay.x0, bay.z0, bay.x1, bay.z1, 0.06, 2);
    scene.add(floor.mesh(new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.6, metalness: 0.4 }), { cast: false }));
    this.press = new THREE.Mesh(new THREE.BoxGeometry(bay.x1 - bay.x0 - 0.2, 1.6, bay.z1 - bay.z0 - 0.2), dark);
    this.press.position.set(cx, 6.2, bz); this.press.castShadow = true; scene.add(this.press);
    const cs = signMesh('⚠️ CAR CRUSHER', { w: 6, h: 1.1, bg: '#ffd23f', fg: '#111' }); cs.position.set(cx, 8.9, bay.z0 - 0.05); cs.rotation.y = Math.PI; scene.add(cs);
    // a pile of crushed cubes beside it
    this.cubeSpot = { x: x0 + 8, z: bz };
    this.cycle = null; this.crushed = [];
    this.place = { x: cx, z: (z0 + z1) / 2, color: '#6c584c', icon: '🔧', label: 'Junkyard' };
  }

  inBay(v) { const b = this.bay; return v.pos.x > b.x0 && v.pos.x < b.x1 && v.pos.z > b.z0 && v.pos.z < b.z1; }

  /** vehicles: the shared list; mine: what you're driving (it waits for you to hop out). */
  update(dt, vehicles, mine) {
    const c = this.cycle;
    if (!c) {
      const v = vehicles.find((o) => this.inBay(o) && !o.driven && !o.remote && !o.crushed && !o.towedBy && Math.abs(o.speed) < 0.5);
      if (v) this.cycle = { v, t: 0, hit: false };
      else if (mine && this.inBay(mine) && !this.told) { this.told = true; this.hooks.flash('⚠️ Hop out (E) and step away to crush it!', 3); }
      if (!mine || !this.inBay(mine)) this.told = false;
    } else {
      c.t += dt;
      const v = c.v, B = this.bay, cx = (B.x0 + B.x1) / 2;
      // down (1.6 s), crunch, hold, up
      const down = c.t < 1.6 ? c.t / 1.6 : c.t < 2.4 ? 1 : Math.max(0, 1 - (c.t - 2.4) / 1.4);
      this.press.position.y = 6.2 - down * 5.0;
      if (!c.hit && c.t >= 1.6) {
        c.hit = true;
        v.group.scale.set(0.95, 0.28, 0.75); v.crushed = true; v.asleep = true; v.vx = v.vz = 0; v.speed = 0;
        this.hooks.crunch(); this.hooks.bits(v.pos.x, 1, v.pos.z);
        this.hooks.event?.('crush');
        this.hooks.flash(`💥 CRUNCH! The ${v.spec.name} is a cube!`, 2.5);
      }
      if (c.t > 4.2) {
        // push the cube out to the pile; it comes back home later
        const n = this.crushed.length;
        v.resetTo(this.cubeSpot.x + (n % 2) * 3, this.cubeSpot.z - Math.floor(n / 2) * 3 % 30, 0);
        this.crushed.push({ v, t: 0 });
        this.cycle = null;
        void cx;
      }
    }
    for (const q of [...this.crushed]) {
      q.t += dt;
      if (q.t > 90) {
        const v = q.v, h = v.home;
        if (h) v.resetTo(h.x, h.z, h.heading);
        v.group.scale.set(1, 1, 1); v.crushed = false; v.repair && v.repair();
        this.hooks.parked(v);
        this.crushed.splice(this.crushed.indexOf(q), 1);
      }
    }
  }
}
