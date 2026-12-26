// Fires in the city: every few minutes a house somewhere catches fire (flames on the roof, a column of
// black smoke, an orange glow at night, 🔥 on the map). Take a fire truck there, press F: the ladder goes
// up and it sprays water where you're pointing. Keep the water on the flames until the fire's out.
import * as THREE from 'three';
import { boxes } from './collide.js?v=20261226b';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Fires {
  /** hooks: { flash(text, t), alarm() } */
  constructor(scene, fx, hooks) {
    this.scene = scene; this.fx = fx; this.hooks = hooks;
    this.list = []; this.nextT = 45; this.out = 0;
    try { this.out = +localStorage.getItem('carworld:firesOut') || 0; } catch {}
    this.light = new THREE.PointLight(0xff7a1a, 0, 45, 1.6); scene.add(this.light);
    this.houses = boxes.filter((b) => b.tag === 'house');
  }

  /** Start a fire (near `focus` if given). */
  start(focus) {
    const cand = this.houses.filter((b) => { const d = Math.hypot((b.x0 + b.x1) / 2 - focus.x, (b.z0 + b.z1) / 2 - focus.z); return d > 120 && d < 420; });
    const b = (cand.length ? cand : this.houses)[Math.floor(Math.random() * (cand.length || this.houses.length))];
    if (!b) return;
    const f = { b, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, top: b.top, hp: 100, t: 0, puffT: 0, doneT: 0 };
    this.list.push(f);
    this.hooks.alarm();
    this.hooks.flash('🔥 FIRE! A house is burning. Grab a fire truck (🔥 on the map)', 5);
  }

  /** focus: where the camera is; trucks: every vehicle (the fire trucks with their ladders up spray). */
  update(dt, focus, vehicles, started) {
    if (started && !this.list.some((f) => f.hp > 0)) { this.nextT -= dt; if (this.nextT <= 0) { this.nextT = 120 + Math.random() * 90; this.start(focus); } }
    // water from every fire truck with its ladder up
    for (const v of vehicles) {
      if (v.type !== 'fire' || v.actionT < 0.6) continue;
      if (Math.abs(v.pos.x - focus.x) > 200 || Math.abs(v.pos.z - focus.z) > 200) continue;
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      // the nozzle at the top of the ladder (over the cab), aiming forward and a little up
      const nx = v.pos.x + fx * 4, nz = v.pos.z + fz * 4, ny = v.pos.y + 6.5;
      for (let k = 0; k < 3; k++) this.fx.water(nx, ny, nz, fx * 16, 3, fz * 16);
      for (const f of this.list) {
        if (f.hp <= 0) continue;
        const dx = f.x - v.pos.x, dz = f.z - v.pos.z, d = Math.hypot(dx, dz);
        const ang = Math.abs(Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz));
        if (d < 34 && ang < 0.5) {
          f.hp -= dt * 13;
          if (Math.random() < dt * 8) this.fx.smoke(f.x + (Math.random() - 0.5) * 4, f.top, f.z + (Math.random() - 0.5) * 4, false, 1.4);   // steam
          if (f.hp <= 0) {
            this.out++; try { localStorage.setItem('carworld:firesOut', String(this.out)); } catch {}
            this.hooks.event?.('fire');
            this.hooks.flash(`🚒 The fire's out! Great job, firefighter! (${this.out} put out)`, 5);
          }
        }
      }
    }
    // flames and smoke
    let near = null, nd = Infinity;
    for (const f of [...this.list]) {
      f.t += dt;
      const d = Math.hypot(f.x - focus.x, f.z - focus.z);
      if (f.hp <= 0) { f.doneT += dt; if (f.doneT > 8) { this.list.splice(this.list.indexOf(f), 1); continue; } }
      if (d < 420) {
        const k = clamp(f.hp / 100, 0, 1), b = f.b;
        f.puffT -= dt;
        if (f.puffT <= 0) {
          f.puffT = 0.05;
          for (let n = 0; n < Math.ceil(4 * k); n++) this.fx.fire(b.x0 + Math.random() * (b.x1 - b.x0), f.top - 1.5 + Math.random() * 1.5, b.z0 + Math.random() * (b.z1 - b.z0), 1.8 + k * 1.4);
          if (Math.random() < 0.6) this.fx.smoke(f.x + (Math.random() - 0.5) * 3, f.top + 1, f.z + (Math.random() - 0.5) * 3, true, 2 + k * 1.5);
        }
      }
      if (f.hp > 0 && d < nd) { nd = d; near = f; }
    }
    if (near) { this.light.position.set(near.x, near.top + 2, near.z); this.light.intensity = (40 + Math.random() * 25) * clamp(near.hp / 100, 0.2, 1); }
    else this.light.intensity = 0;
  }

  /** For the map: the fires that are burning. */
  markers() { return this.list.filter((f) => f.hp > 0).map((f) => ({ x: f.x, z: f.z })); }
  status(v) {
    const f = this.list.find((q) => q.hp > 0); if (!f || !v || v.type !== 'fire') return null;
    const d = Math.hypot(f.x - v.pos.x, f.z - v.pos.z);
    return { title: `🔥 Fire! ${Math.round(d * 3.28084)} ft away`, sub: d < 40 ? (v.actionT > 0.6 ? `Keep spraying! ${Math.ceil(f.hp)}% left` : 'Press F to raise the ladder and spray') : 'Follow 🔥 on the map', role: 'it' };
  }
}
