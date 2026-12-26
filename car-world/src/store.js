// Big Box Hardware (a suburb block just east of downtown, on the main road): a warehouse store you can
// drive into, with tall shelves of pallets, two forklifts, and a SHIPPING corner.
//
// Forklift, F: the forks go up (or down). Slide the forks under a pallet and lift: it rides on the forks.
// Lower it onto the floor (or a shelf) and it stays there. Bring pallets to SHIPPING to deliver them; they
// come back to their shelves after a while.
import * as THREE from 'three';
import { CURB, blockAt } from './layout.js?v=20261226b';
import { addBox } from './collide.js?v=20261226b';
import { Geo, canvasTex, noiseTex, signMesh } from './kit.js?v=20261226b';

export const STORE_BLOCK = [9, 6];
const SHELF = 2.3;            // height of the shelf level
const FORKUP = 2.3;

export class Store {
  constructor(group, hooks) {
    this.hooks = hooks;
    const b = blockAt(...STORE_BLOCK);
    const x0 = b.x0 + 5, x1 = b.x1 - 5, z0 = -28, z1 = 28, H = 9, y0 = CURB;
    this.y0 = y0;
    this.box = { x0, x1, z0, z1 };
    // floor and parking
    const lot = new Geo(); lot.flat(b.x0 + 3, b.z0 + 3, b.x1 - 3, b.z1 - 3, y0 + 0.02, 6);
    group.add(lot.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#4a4d52', 0.18, 128, 301), roughness: 0.9 }), { cast: false }));
    const floor = new Geo(); floor.flat(x0, z0, x1, z1, y0 + 0.04, 6);
    group.add(floor.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#b9b6ae', 0.08, 128, 302), roughness: 0.6 }), { cast: false }));
    // walls (a big door in the west wall, facing the main road) and a roof that lets the light in
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.7 });
    const wall = (ax0, az0, ax1, az1) => { const g = new Geo(); g.box(ax0, y0, az0, ax1, y0 + H, az1, 6); group.add(g.mesh(wallMat)); addBox(ax0, az0, ax1, az1, y0 + H, 'store'); };
    const D = 7;
    wall(x0, z0, x1, z0 + 0.4); wall(x0, z1 - 0.4, x1, z1); wall(x1 - 0.4, z0, x1, z1);
    wall(x0, z0, x0 + 0.4, -D); wall(x0, D, x0 + 0.4, z1);
    const over = new Geo(); over.box(x0, y0 + 5.5, -D, x0 + 0.4, y0 + H, D, 6); group.add(over.mesh(wallMat));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 1, 0.4, z1 - z0 + 1), new THREE.MeshStandardMaterial({ color: 0xdad7cd, roughness: 0.8 }));
    roof.position.set((x0 + x1) / 2, y0 + H + 0.2, 0); roof.receiveShadow = true; group.add(roof);
    const sign = signMesh('🔨 BIG BOX HARDWARE', { w: 22, h: 2.6, bg: '#264653', fg: '#ffd23f' }); sign.position.set(x0 - 0.05, y0 + 7.3, 0); sign.rotation.y = -Math.PI / 2; group.add(sign);
    // the shipping corner (yellow lines)
    this.ship = { x0: x0 + 2, x1: x0 + 14, z0: z0 + 2, z1: z0 + 12 };
    const S = this.ship, paint = new Geo();
    for (const [a, b2, c, d] of [[S.x0, S.z0, S.x1, S.z0 + 0.2], [S.x0, S.z1 - 0.2, S.x1, S.z1], [S.x0, S.z0, S.x0 + 0.2, S.z1], [S.x1 - 0.2, S.z0, S.x1, S.z1]]) paint.flat(a, b2, c, d, y0 + 0.06, 2);
    group.add(paint.mesh(new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.6 }), { cast: false }));
    const ss = signMesh('📦 SHIPPING', { w: 6, h: 1.1, bg: '#ffd23f', fg: '#111' }); ss.position.set((S.x0 + S.x1) / 2, y0 + 3.2, z0 + 0.45); group.add(ss);
    // the racks: blue uprights, orange beams, a shelf at 2.3 m
    const blue = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.5, metalness: 0.4 }), orange = new THREE.MeshStandardMaterial({ color: 0xf77f00, roughness: 0.5 });
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x9c8b74, roughness: 0.9 });
    const ug = new Geo(), bg = new Geo(), sg = new Geo();
    this.racks = [];
    const rx0 = x0 + 16, rx1 = x1 - 4;
    for (const [zc, face] of [[-22, 1], [-12, 1], [12, -1], [22, -1]]) {
      const rz0 = zc - 1.2, rz1 = zc + 1.2;
      for (let x = rx0; x <= rx1 + 0.01; x += (rx1 - rx0) / 4) for (const z of [rz0, rz1]) ug.box(x - 0.1, y0, z - 0.1, x + 0.1, y0 + 5, z + 0.1, 2);
      for (const y of [SHELF, SHELF * 2]) { bg.box(rx0, y0 + y - 0.15, rz0 - 0.1, rx1, y0 + y, rz0 + 0.1, 2); bg.box(rx0, y0 + y - 0.15, rz1 - 0.1, rx1, y0 + y, rz1 + 0.1, 2); sg.box(rx0, y0 + y - 0.1, rz0, rx1, y0 + y - 0.05, rz1, 2); }
      // (solid only below the first shelf's beams and above: the forks reach in under the beams)
      for (let x = rx0; x <= rx1 + 0.01; x += (rx1 - rx0) / 4) addBox(x - 0.15, rz0 - 0.15, x + 0.15, rz1 + 0.15, y0 + 5, 'rack');
      addBox(rx0, zc - 0.3, rx1, zc + 0.3, y0 + 5, 'rack');
      this.racks.push({ x0: rx0, x1: rx1, z0: rz0, z1: rz1, face, zc });
    }
    group.add(ug.mesh(blue), bg.mesh(orange), sg.mesh(shelfMat));
    // pallets of boxes on the racks (on the floor and on the shelf)
    const crates = [0xc9a66b, 0x8ecae6, 0xe63946, 0x2a9d8f, 0xffb703];
    this.pallets = [];
    const step = (rx1 - rx0) / 4;
    let k = 0;
    for (const r of this.racks) for (let i = 0; i < 4; i++) {
      const x = rx0 + step * (i + 0.5), z = r.zc - r.face * 0.65, level = k % 3 === 1 ? SHELF : 0;
      const m = this._pallet(crates[(i + k) % crates.length]); group.add(m);
      const p = { m, x, z, y: level, heading: 0, home: { x, z, y: level }, on: null, backT: 0 };
      this.pallets.push(p); this._place(p);
      k++;
    }
    this.delivered = 0;
    this.spots = { forklifts: [{ x: x0 + 8, z: 3.5, facing: Math.PI / 2 }, { x: x0 + 8, z: -3.5, facing: Math.PI / 2 }] };
    this.place = { x: (x0 + x1) / 2, z: 0, color: '#264653', icon: '🔨', label: 'Hardware Store' };
  }

  _pallet(color) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.9 });
    const base = new Geo(); base.box(-0.6, 0, -0.5, 0.6, 0.04, 0.5, 1); base.box(-0.6, 0.11, -0.5, 0.6, 0.15, 0.5, 1);
    for (const x of [-0.55, 0, 0.55]) base.box(x - 0.05, 0.04, -0.5, x + 0.05, 0.11, 0.5, 1);
    g.add(base.mesh(wood));
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.95), new THREE.MeshStandardMaterial({ map: canvasTex(64, 64, (c, W, H) => { c.fillStyle = '#' + new THREE.Color(color).getHexString(); c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.strokeRect(2, 2, W - 4, H - 4); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, H / 2 - 3, W, 6); }, { repeat: false }), roughness: 0.8 }));
    box.position.y = 0.6; box.castShadow = true; g.add(box);
    return g;
  }
  _place(p) { p.m.position.set(p.x, this.y0 + p.y, p.z); p.m.rotation.y = p.heading; }

  /** The forks' height in the world (on the forklift v). */
  _forkY(v) { return v.pos.y + v.actionT * FORKUP - this.y0; }      // (where a pallet on the forks sits: 0 = on the floor)

  update(dt, vehicles, mine) {
    for (const v of vehicles) {
      if (v.type !== 'forklift') continue;
      const fy = this._forkY(v), fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      const carried = this.pallets.find((p) => p.on === v);
      const rising = v.actionT > (v.lastAT ?? v.actionT) + 1e-4, lowering = v.actionT < (v.lastAT ?? v.actionT) - 1e-4;
      v.lastAT = v.actionT;
      if (carried) {
        carried.x = v.pos.x + fx * 1.65; carried.z = v.pos.z + fz * 1.65; carried.heading = v.heading;
        // lowering onto the floor or a shelf: it stays there
        const support = this._support(carried.x, carried.z, fy);
        carried.y = Math.max(fy, support);
        if (lowering && fy <= support + 0.05) {
          carried.on = null; carried.y = support;
          if (v === mine) this._dropped(carried);
        }
        this._place(carried);
      } else if (rising) {
        // slide the forks under a pallet and lift
        for (const p of this.pallets) {
          if (p.on) continue;
          const dx = p.x - v.pos.x, dz = p.z - v.pos.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
          if (along > 1.1 && along < 2.3 && side < 0.6 && Math.abs(p.y - fy) < 0.25) { p.on = v; p.backT = 0; if (v === mine) this.hooks.flash('📦 Got it! Drive it to SHIPPING, then F to lower it', 2.5); break; }
        }
      }
    }
    // delivered pallets go back to their shelves after a while
    for (const p of this.pallets) {
      if (p.on || !p.shipped) continue;
      p.backT += dt;
      if (p.backT > 30) { p.shipped = false; p.x = p.home.x; p.z = p.home.z; p.y = p.home.y; p.heading = 0; this._place(p); }
    }
  }

  /** What's under a pallet at (x, z) for something at height y: the floor, or a shelf it's above. */
  _support(x, z, y) {
    for (const r of this.racks) if (x > r.x0 && x < r.x1 && z > r.z0 - 0.3 && z < r.z1 + 0.3 && y >= SHELF - 0.05) return SHELF;
    return 0;
  }
  _dropped(p) {
    const S = this.ship;
    if (p.y === 0 && p.x > S.x0 && p.x < S.x1 && p.z > S.z0 && p.z < S.z1 && !p.shipped) {
      p.shipped = true; p.backT = 0; this.delivered++;
      this.hooks.event?.('pallet');
      this.hooks.flash(`📦 Delivered! ${this.delivered} pallet${this.delivered === 1 ? '' : 's'} shipped`, 2.5);
    } else this.hooks.flash('📦 Set it down', 1);
  }
}
