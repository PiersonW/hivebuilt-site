// The Army Base (the countryside square north-east of town): a fenced base with a gate and guard booth,
// barracks, a flag, a motor pool full of tanks, jeeps and army trucks, a dirt tank course with
// obstacles, and a firing range with pop-up targets.
//
// Tank: drag the view (or the right stick) and the turret turns to aim where you're looking; F fires a
// shell. Knock the targets down at the range: they pop back up after a while.
import * as THREE from 'three';
import { addBox, addCircle, pushCircle } from './collide.js?v=20261226b';
import { groundHeight } from './layout.js?v=20261226b';
import { Geo, noiseTex, signMesh, canvasTex } from './kit.js?v=20261226b';

export class Military {
  /** hooks: { flash(text, t), boom(strength), fx } */
  constructor(scene, cell, hooks) {
    this.scene = scene; this.hooks = hooks;
    const x0 = cell.x0 + 16, x1 = cell.x1 - 20, z0 = cell.z0 + 30, z1 = cell.z1 - 16;
    const gz = (z0 + z1) / 2;
    // ground: dusty grass, a paved motor pool, a dirt tank course
    const g = new Geo(); g.flat(cell.x0, cell.z0, cell.x1, cell.z1, 0.02, 10);
    scene.add(g.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#8c9a5b', 0.22, 128, 601), roughness: 1, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), { cast: false }));
    const mp = { x0: x0 + 30, x1: x0 + 170, z0: gz - 60, z1: gz + 60 };
    const pave = new Geo(); pave.flat(mp.x0, mp.z0, mp.x1, mp.z1, 0.07, 6); pave.flat(x0 - 12, gz - 8, mp.x0, gz + 8, 0.07, 6);
    scene.add(pave.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#5c5f55', 0.15, 128, 602), roughness: 0.9 }), { cast: false }));
    const course = { x0: mp.x1 + 30, x1: x1 - 10, z0: z0 + 10, z1: gz - 70 };
    const dirt = new Geo(); dirt.flat(course.x0, course.z0, course.x1, course.z1, 0.06, 8);
    scene.add(dirt.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#8a6a48', 0.3, 128, 603), roughness: 1 }), { cast: false }));
    // fence all round with the gate on the west side (the road at x = 572)
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x7d8471, roughness: 0.7, metalness: 0.4 });
    const fence = (ax0, az0, ax1, az1) => { const f = new Geo(); f.box(ax0, 0, az0, ax1, 2.6, az1, 3); scene.add(f.mesh(fenceMat)); addBox(ax0, az0, ax1, az1, 2.6, 'fence'); };
    fence(x0, z0, x1, z0 + 0.3); fence(x0, z1 - 0.3, x1, z1); fence(x1 - 0.3, z0, x1, z1);
    fence(x0, z0, x0 + 0.3, gz - 9); fence(x0, gz + 9, x0 + 0.3, z1);
    const arch = signMesh('★ CAR WORLD ARMY BASE ★', { w: 20, h: 2.4, bg: '#3a4a2a', fg: '#ffd23f' });
    arch.position.set(x0 - 0.1, 6.5, gz); arch.rotation.y = -Math.PI / 2; scene.add(arch);
    const ab = arch.clone(); ab.rotation.y = Math.PI / 2; ab.position.x = x0 + 0.1; scene.add(ab);
    for (const dz of [-10, 10]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.8, 0.6), fenceMat); p.position.set(x0, 3.9, gz + dz); scene.add(p); addCircle(x0, gz + dz, 0.45, 7.8); }
    // guard booth with a striped barrier arm (always up: you're welcome)
    const booth = new Geo(); booth.box(x0 + 3, 0, gz + 11, x0 + 7, 3, gz + 15, 3);
    scene.add(booth.mesh(new THREE.MeshStandardMaterial({ color: 0xd9d4c4, roughness: 0.7 }))); addBox(x0 + 3, gz + 11, x0 + 7, gz + 15, 3, 'booth');
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 9), new THREE.MeshStandardMaterial({ map: canvasTex(64, 8, (c, W, H) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#d62828' : '#ffffff'; c.fillRect(k * 8, 0, 8, H); } }, { repeat: false }) }));
    arm.position.set(x0 + 5, 4.3, gz + 7); arm.rotation.x = Math.PI / 2 - 0.2; scene.add(arm);
    // barracks and a big garage
    const tan = new THREE.MeshStandardMaterial({ color: 0xc9b98f, roughness: 0.8 }), roofMat = new THREE.MeshStandardMaterial({ color: 0x4b5320, roughness: 0.8 });
    for (let k = 0; k < 3; k++) {
      const bz0 = z0 + 12 + k * 26, b = new Geo(); b.box(x0 + 20, 0, bz0, x0 + 80, 5, bz0 + 14, 4); scene.add(b.mesh(tan));
      const r = new Geo(); r.box(x0 + 19.5, 5, bz0 - 0.5, x0 + 80.5, 5.6, bz0 + 14.5, 4); scene.add(r.mesh(roofMat));
      addBox(x0 + 20, bz0, x0 + 80, bz0 + 14, 5.6, 'barracks');
    }
    const s = signMesh('BARRACKS', { w: 8, h: 1.2, bg: '#3a4a2a', fg: '#fff' }); s.position.set(x0 + 50, 3.8, z0 + 26.05); scene.add(s);
    // flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 14, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.8, roughness: 0.3 })); pole.position.set(x0 + 18, 7, gz - 16); scene.add(pole); addCircle(x0 + 18, gz - 16, 0.2, 14);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8), new THREE.MeshStandardMaterial({ map: canvasTex(96, 64, (c, W, H) => { c.fillStyle = '#3a4a2a'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffd23f'; c.font = '900 48px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', W / 2, H / 2 + 3); }, { repeat: false }), side: THREE.DoubleSide }));
    flag.position.set(x0 + 19.6, 13, gz - 16); scene.add(flag); this.flag = flag;
    // obstacles on the tank course: concrete blocks and tyre stacks
    const conc = new THREE.MeshStandardMaterial({ color: 0xa8a8a0, roughness: 0.9 });
    for (let k = 0; k < 14; k++) {
      const x = course.x0 + 20 + (k * 37) % (course.x1 - course.x0 - 40), z = course.z0 + 15 + ((k * 53) % (course.z1 - course.z0 - 30));
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.2, 2.5), conc); b.position.set(x, 0.6, z); b.rotation.y = k; b.castShadow = true; scene.add(b); addCircle(x, z, 1.4, 1.2);
    }
    // the firing range: a firing line, target boards, a dirt berm behind them
    const ry0 = gz - 50, ry1 = gz + 60, fireX = mp.x1 + 40, tx = x1 - 60;
    const line = new Geo(); line.flat(fireX - 0.3, ry0, fireX + 0.3, ry1, 0.08, 2);
    scene.add(line.mesh(new THREE.MeshStandardMaterial({ color: 0xffd23f }), { cast: false }));
    const rs = signMesh('🎯 FIRING RANGE', { w: 10, h: 1.4, bg: '#d62828', fg: '#fff' }); rs.position.set(fireX, 3, ry0 - 2); rs.rotation.y = -Math.PI / 2; scene.add(rs);
    const berm = new Geo(); berm.box(x1 - 25, 0, ry0, x1 - 12, 7, ry1, 6);
    scene.add(berm.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#7b5638', 0.3, 64, 604), roughness: 1 }))); addBox(x1 - 25, ry0, x1 - 12, ry1, 7, 'berm');
    const tTex = canvasTex(64, 64, (c, W, H) => { const cols = ['#ffffff', '#d62828']; for (let r = 5; r > 0; r--) { c.fillStyle = cols[r % 2]; c.beginPath(); c.arc(W / 2, H / 2, r * 6.2, 0, Math.PI * 2); c.fill(); } }, { repeat: false });
    const tMat = new THREE.MeshStandardMaterial({ map: tTex, side: THREE.DoubleSide, roughness: 0.7 }), wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48 });
    this.targets = [];
    for (let k = 0; k < 7; k++) {
      const x = tx - (k % 3) * 30, z = ry0 + 12 + k * 14;
      const g2 = new THREE.Group(); g2.position.set(x, 0, z); scene.add(g2);
      const hinge = new THREE.Group(); g2.add(hinge);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), tMat); board.position.y = 2.6; board.rotation.y = -Math.PI / 2; board.castShadow = true; hinge.add(board);
      for (const dz of [-1.2, 1.2]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.2, 0.15), wood); leg.position.set(0, 0.6, dz); g2.add(leg); }
      this.targets.push({ x, z, y: 2.6, hinge, down: 0, t: 0 });
    }
    this.hits = 0;
    this.shells = [];
    this.cool = 0;
    // where the vehicles park in the motor pool (all facing east, toward the range)
    const E = Math.PI / 2;
    this.spots = {
      tanks: [0, 1, 2].map((k) => ({ x: mp.x0 + 25 + k * 16, z: mp.z0 + 25, facing: E })),
      jeeps: [0, 1, 2].map((k) => ({ x: mp.x0 + 20 + k * 12, z: gz + 10, facing: E })),
      trucks: [0, 1].map((k) => ({ x: mp.x0 + 30 + k * 20, z: mp.z1 - 22, facing: E })),
    };
    this.place = { x: (x0 + x1) / 2, z: gz, color: '#3a4a2a', icon: '★', label: 'Army Base' };
  }

  get fx() { return this.hooks.fx; }      // (the effects are made after the base)

  /** F in a tank: fire a shell where the turret points. */
  fire(v) {
    if (this.cool > 0) return;
    this.cool = 1.2;
    const yaw = v.heading + v.parts.turret.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const mx = v.pos.x + fx * 5.2, mz = v.pos.z + fz * 5.2, my = v.pos.y + 2.3;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa040, emissiveIntensity: 2 }));
    shell.position.set(mx, my, mz); this.scene.add(shell);
    this.shells.push({ m: shell, vx: fx * 110, vy: 3, vz: fz * 110, t: 0, from: v });
    for (let k = 0; k < 6; k++) this.fx.fire(mx, my, mz, 0.9);
    for (let k = 0; k < 4; k++) this.fx.smoke(mx, my, mz, false, 1.2);
    this.hooks.boom(7);
    v.recoil = 1;
    // the tank rocks back a little
    v.vx -= fx * 1.5; v.vz -= fz * 1.5;
  }

  _explode(x, y, z, vehicles) {
    for (let k = 0; k < 10; k++) this.fx.fire(x, y, z, 1.6);
    for (let k = 0; k < 8; k++) this.fx.smoke(x, y + 1, z, true, 2);
    this.fx.bits(x, y + 0.5, z, 0x7b5638, 12);
    this.hooks.boom(10);
    // the targets near it fall down
    for (const t of this.targets) if (!t.down && Math.hypot(t.x - x, t.z - z) < 4) {
      t.down = 0.001; t.t = 0; this.hits++;
      this.hooks.flash(`🎯 Target down! ${this.hits} hit${this.hits === 1 ? '' : 's'}`, 1.8);
    }
    // and anything close gets a shove (and a dent)
    for (const o of vehicles) {
      const dx = o.pos.x - x, dz = o.pos.z - z, d = Math.hypot(dx, dz);
      if (d > 7 || o.remote || o.type === 'tank') continue;
      const k = (7 - d) / 7 * 10 * Math.min(1, 3000 / o.spec.mass);
      o.wake(); o.vx += (dx / (d || 1)) * k; o.vz += (dz / (d || 1)) * k; o.dent && o.dent(x, z, 0.2 * (7 - d) / 7);
    }
  }

  update(dt, vehicles, mine, aimYaw) {
    this.cool = Math.max(0, this.cool - dt);
    // your tank's turret turns to where you're looking
    for (const v of vehicles) {
      if (v.type !== 'tank') continue;
      if (v === mine && aimYaw !== null) {
        let rel = aimYaw - v.heading; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        let d = rel - v.parts.turret.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        v.parts.turret.rotation.y += Math.max(-dt * 1.6, Math.min(dt * 1.6, d));
      }
      if (v.recoil) { v.recoil = Math.max(0, v.recoil - dt * 3); v.parts.barrel.position.z = 1.4 - v.recoil * 0.6; }
    }
    // shells
    for (const s of [...this.shells]) {
      s.t += dt; s.vy -= 9.8 * dt * 0.3;
      const p = s.m.position;
      p.x += s.vx * dt; p.y += s.vy * dt; p.z += s.vz * dt;
      let hit = p.y <= groundHeight(p.x, p.z) + 0.1 || s.t > 4;
      if (!hit) { const [px, pz] = pushCircle(p.x, p.z, 0.3, p.y, 0); hit = !!(px || pz); }
      if (!hit) for (const t of this.targets) if (!t.down && Math.hypot(t.x - p.x, t.z - p.z) < 1.8 && Math.abs(p.y - t.y) < 2) hit = true;
      if (!hit && s.t > 0.1) for (const o of vehicles) if (o !== s.from && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < o.spec.width && p.y < o.pos.y + 3) { hit = true; break; }
      if (hit) { this._explode(p.x, Math.max(p.y, 0.3), p.z, vehicles); this.scene.remove(s.m); this.shells.splice(this.shells.indexOf(s), 1); }
    }
    // knocked-down targets fall, wait, then pop back up
    for (const t of this.targets) {
      if (!t.down) continue;
      t.t += dt;
      t.down = t.t < 0.4 ? t.t / 0.4 : t.t < 12 ? 1 : Math.max(0, 1 - (t.t - 12) / 0.6);
      t.hinge.rotation.x = 0; t.hinge.rotation.z = -t.down * Math.PI / 2 * 0.98;
      if (t.t > 12.6) { t.down = 0; t.hinge.rotation.z = 0; }
    }
    if (this.flag) this.flag.rotation.y = Math.sin(performance.now() / 700) * 0.15;
  }
}
