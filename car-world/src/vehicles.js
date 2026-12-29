// Vehicles: settings for each type (SPECS), and simple arcade driving physics shared by all of them.
//
// The numbers give each one its feel: a sports car that launches hard, grips and tops out around
// 130 mph; a motorcycle that's even quicker; a pickup that's quick but floaty; a heavy fire truck,
// dump truck, school bus and semi that pull away slowly, need room to stop and turn wide; a tractor
// that tops out at 25 mph. The semi pulls a trailer that swings round behind it (and jackknifes if you
// reverse carelessly).
//
// heading 0 = facing +z; left is +x. Models are in models.js.
import * as THREE from 'three';
import { buildModel } from './models.js?v=569453b';
import { groundHeight } from './layout.js?v=569453b';
import { pushCircle } from './collide.js?v=569453b';
import { inArena, dirtAt } from './arenamap.js?v=569453b';

const G = 9.8;

const MPH = 0.44704;
const E = (idle, red, gears, cyl, tone) => ({ idle, red, gears, cyl, tone });

export const SPECS = {
  sports: { name: 'Sports Car', note: 'Fast! Hold Shift to skid.', max: 130 * MPH, accel: 10, brake: 15, rev: 9, grip: 9, lat: 13, steerMax: 0.62, wheelbase: 2.6, mass: 1300, length: 4.4, width: 1.95, cam: { dist: 7.2, height: 2.4 }, engine: E(950, 7800, 6, 8, 'sport'), horn: 'car' },
  pickup: { name: 'Pickup Truck', note: 'Big tires, big fun.', max: 100 * MPH, accel: 6.2, brake: 11, rev: 10, grip: 6.5, lat: 9, steerMax: 0.58, wheelbase: 3.6, mass: 2400, length: 5.7, width: 2.1, cam: { dist: 8.5, height: 3.0 }, engine: E(700, 5200, 5, 8, 'truck'), horn: 'truck' },
  police: { name: 'Police Car', note: 'Q for lights and siren.', max: 118 * MPH, accel: 8, brake: 14, rev: 10, grip: 8, lat: 11.5, steerMax: 0.6, wheelbase: 2.9, mass: 1800, length: 4.95, width: 1.98, cam: { dist: 7.8, height: 2.6 }, engine: E(800, 6500, 6, 8, 'sedan'), horn: 'car', siren: 'police' },
  fire: { name: 'Fire Truck', note: 'Q siren · H air horn · F ladder & water hose. Heavy: brake early!', max: 68 * MPH, accel: 3.0, brake: 6.5, rev: 5, grip: 5.5, lat: 5.5, steerMax: 0.55, wheelbase: 5.4, mass: 15000, length: 9.6, width: 2.5, cam: { dist: 15, height: 5.2 }, engine: E(600, 2300, 6, 6, 'diesel'), horn: 'air', siren: 'fire', beeper: true, air: true, action: 'Ladder & water' },
  ambulance: { name: 'Ambulance', note: 'Q for lights and siren (wail, then hi-lo).', max: 95 * MPH, accel: 5.8, brake: 11, rev: 8, grip: 7, lat: 9, steerMax: 0.58, wheelbase: 3.9, mass: 4200, length: 6.5, width: 2.35, cam: { dist: 10, height: 3.8 }, engine: E(700, 4200, 6, 8, 'truck'), horn: 'truck', siren: 'ambulance', beeper: true },
  semi: { name: 'Semi Truck', note: 'Huge and heavy. Take it slow and swing wide on corners.', max: 70 * MPH, accel: 1.9, brake: 5, rev: 4, grip: 6, lat: 4.5, steerMax: 0.6, wheelbase: 4.4, mass: 20000, length: 7.0, width: 2.5, cam: { dist: 24, height: 7.5 }, engine: E(600, 2100, 10, 6, 'diesel'), horn: 'air', beeper: true, air: true },
  dump: { name: 'Dump Truck', note: 'F tips the bed. Heavy, so brake early.', max: 62 * MPH, accel: 2.5, brake: 6, rev: 4.5, grip: 6, lat: 5, steerMax: 0.56, wheelbase: 4.9, mass: 16000, length: 8.1, width: 2.6, cam: { dist: 14, height: 5.2 }, engine: E(600, 2200, 8, 6, 'diesel'), horn: 'air', beeper: true, air: true, action: 'Tip the bed' },
  van: { name: 'Van', note: 'Room for everybody.', max: 90 * MPH, accel: 5.6, brake: 11, rev: 8, grip: 7, lat: 9, steerMax: 0.58, wheelbase: 3.4, mass: 2500, length: 5.3, width: 2.0, cam: { dist: 9, height: 3.2 }, engine: E(750, 5500, 6, 6, 'sedan'), horn: 'car' },
  suv: { name: 'SUV', note: 'Ready for the dirt roads.', max: 110 * MPH, accel: 7, brake: 12, rev: 9, grip: 7.5, lat: 10, steerMax: 0.6, wheelbase: 3.0, mass: 2200, length: 4.9, width: 2.0, cam: { dist: 8.5, height: 2.9 }, engine: E(750, 6000, 6, 6, 'truck'), horn: 'car' },
  moto: { name: 'Motorcycle', note: 'Super quick. Lean into the corners!', max: 140 * MPH, accel: 12, brake: 14, rev: 4, grip: 10, lat: 12.5, steerMax: 0.5, wheelbase: 1.47, mass: 260, length: 2.2, width: 0.8, cam: { dist: 5.5, height: 1.9 }, engine: E(1300, 11500, 6, 2, 'moto'), horn: 'moto' },
  bus: { name: 'School Bus', note: 'Q flashing lights · F stop sign. Long! Turn late and wide.', siren: 'lights', max: 60 * MPH, accel: 2.3, brake: 6, rev: 4, grip: 6, lat: 4.5, steerMax: 0.62, wheelbase: 6.4, mass: 12000, length: 11.2, width: 2.5, cam: { dist: 18, height: 6 }, engine: E(600, 2400, 6, 6, 'diesel'), horn: 'truck', beeper: true, air: true, action: 'Stop sign' },
  monster: { name: 'Monster Truck', note: 'Giant tires! Jump the ramps and crush cars. F hops.', max: 72 * MPH, accel: 8.5, brake: 11, rev: 8, grip: 6.5, lat: 8.5, steerMax: 0.6, wheelbase: 3.5, mass: 5500, length: 5.6, width: 3.4, cam: { dist: 12.5, height: 4.6 }, engine: E(650, 5000, 4, 8, 'truck'), horn: 'air', action: 'Hop', climb: 3 },
  derby: { name: 'Derby Car', note: 'Bash the others! Hit them with your back end to save your engine.', max: 92 * MPH, accel: 7, brake: 12, rev: 9, grip: 7, lat: 10, steerMax: 0.62, wheelbase: 2.9, mass: 1700, length: 5.0, width: 2.0, cam: { dist: 8, height: 2.7 }, engine: E(750, 5800, 5, 8, 'sedan'), horn: 'car' },
  tank: { name: 'Tank', note: 'Drag (or the right stick) to aim the turret · F fires · go to the range and knock the targets down!', max: 38 * MPH, accel: 3.2, brake: 8, rev: 4, grip: 10, lat: 5, steerMax: 0.95, wheelbase: 2.4, mass: 50000, length: 7.2, width: 3.4, cam: { dist: 15, height: 6 }, engine: E(500, 2200, 5, 12, 'diesel'), horn: 'air', action: 'Fire' },
  jeep: { name: 'Army Jeep', note: 'Tough and quick, great on the dirt.', max: 85 * MPH, accel: 7, brake: 12, rev: 9, grip: 8, lat: 10, steerMax: 0.62, wheelbase: 2.95, mass: 2000, length: 4.6, width: 2.1, cam: { dist: 8.5, height: 3 }, engine: E(750, 5200, 5, 6, 'truck'), horn: 'car' },
  armytruck: { name: 'Army Truck', note: 'Big, slow and strong.', max: 60 * MPH, accel: 2.8, brake: 6.5, rev: 4.5, grip: 6, lat: 5, steerMax: 0.58, wheelbase: 5.2, mass: 12000, length: 8.4, width: 2.5, cam: { dist: 14, height: 5.2 }, engine: E(600, 2300, 6, 6, 'diesel'), horn: 'air', beeper: true, air: true },
  excavator: { name: 'Excavator', note: 'F digs from a dirt or rock pile, then F again drops it into a dump truck (or on the ground).', max: 8 * MPH, accel: 2, brake: 6, rev: 3, grip: 10, lat: 4, steerMax: 0.95, wheelbase: 1.8, mass: 20000, length: 4.4, width: 3.3, cam: { dist: 13, height: 6 }, engine: E(600, 2000, 3, 6, 'diesel'), horn: 'air', beeper: true, action: 'Dig / drop' },
  forklift: { name: 'Forklift', note: 'F lifts the forks up or down. Slide them under a pallet and lift!', max: 12 * MPH, accel: 3.5, brake: 9, rev: 4, grip: 9, lat: 6, steerMax: 0.8, wheelbase: 1.45, mass: 3000, length: 2.6, width: 1.3, cam: { dist: 6.5, height: 3.2 }, engine: E(900, 3500, 2, 4, 'sedan'), horn: 'car', beeper: true, action: 'Forks' },
  tow: { name: 'Tow Truck', note: 'Back up to a car and press F to hook it · F again lets go · Q lights.', max: 90 * MPH, accel: 6, brake: 11, rev: 9, grip: 7, lat: 8.5, steerMax: 0.58, wheelbase: 3.9, mass: 4000, length: 6.6, width: 2.2, cam: { dist: 10, height: 3.4 }, engine: E(700, 5000, 6, 8, 'truck'), horn: 'truck', siren: 'lights', beeper: true, action: 'Hook' },
  garbage: { name: 'Garbage Truck', note: 'Stop beside a green trash can and press F to grab it!', max: 58 * MPH, accel: 2.6, brake: 6.5, rev: 4.5, grip: 6, lat: 5, steerMax: 0.58, wheelbase: 5.4, mass: 14000, length: 8.6, width: 2.5, cam: { dist: 14, height: 5.2 }, engine: E(600, 2300, 6, 6, 'diesel'), horn: 'air', beeper: true, air: true, action: 'Grab a can' },
  mixer: { name: 'Cement Mixer', note: 'The drum keeps turning! F pours the cement.', max: 60 * MPH, accel: 2.4, brake: 6, rev: 4.5, grip: 6, lat: 5, steerMax: 0.56, wheelbase: 5.2, mass: 16000, length: 8.4, width: 2.5, cam: { dist: 14, height: 5.2 }, engine: E(600, 2200, 8, 6, 'diesel'), horn: 'air', beeper: true, air: true, action: 'Pour cement' },
  race: { name: 'Race Car', note: 'The fastest thing on wheels! Try it on the Speedway.', max: 170 * MPH, accel: 13, brake: 18, rev: 6, grip: 12, lat: 16, steerMax: 0.5, wheelbase: 3.0, mass: 750, length: 4.8, width: 1.9, cam: { dist: 6.8, height: 1.9 }, engine: E(1500, 12500, 7, 10, 'sport'), horn: 'car' },
  icecream: { name: 'Ice Cream Truck', note: 'F plays the ice cream song!', max: 70 * MPH, accel: 4.5, brake: 10, rev: 7, grip: 7, lat: 8, steerMax: 0.58, wheelbase: 4.0, mass: 3500, length: 6.2, width: 2.3, cam: { dist: 9.5, height: 3.4 }, engine: E(700, 4800, 5, 6, 'truck'), horn: 'truck', action: 'Music' },
  tractor: { name: 'Tractor', note: 'Slow and steady. Great on the farm roads.', max: 25 * MPH, accel: 3.2, brake: 8, rev: 4, grip: 8, lat: 6, steerMax: 0.65, wheelbase: 2.35, mass: 4500, length: 4.2, width: 2.3, cam: { dist: 8, height: 3.4 }, engine: E(700, 2300, 4, 4, 'diesel'), horn: 'car' },
};

/** A number 0..1 that depends only on where the point is. */
const rough = (x, y, z, s) => { const q = Math.sin(Math.round(x * 500) * 0.129 + Math.round(y * 500) * 0.782 + Math.round(z * 500) * 0.377 + s) * 43758.5453; return q - Math.floor(q); };
/** The same for a finely detailed body: long bends and creases instead of a different push for every point (that looks like tinfoil). */
const buckle = (x, y, z, s) => { const a = Math.sin(x * 7 + y * 9 + s + 1.3 * Math.sin(z * 5 + s)), b = Math.sin(z * 8 - y * 11 + s * 2 + 1.1 * Math.sin(x * 6)); return 0.5 + 0.9 * (Math.abs(a) - 0.6) + 0.55 * b; };
/** After a dent: points that shared a smooth edge when new share it again. */
function soften(g) {
  const O = g.userData.orig, o = g.userData.origN, N = g.attributes.normal; if (!o) return;
  if (!g.userData.weld) { const m = new Map(); for (let i = 0; i < O.length; i += 3) { const k = [O[i], O[i + 1], O[i + 2], o[i] * 0.02, o[i + 1] * 0.02, o[i + 2] * 0.02].map((x) => Math.round(x * 400)).join(); const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); } g.userData.weld = [...m.values()].filter((l) => l.length > 1); }
  const n = N.array; for (const l of g.userData.weld) { let x = 0, y = 0, z = 0; for (const i of l) { x += n[i]; y += n[i + 1]; z += n[i + 2]; } const d = Math.hypot(x, y, z) || 1; for (const i of l) { n[i] = x / d; n[i + 1] = y / d; n[i + 2] = z / d; } } N.needsUpdate = true;
}

export class Vehicle {
  constructor(type, scene, { x = 0, z = 0, heading = 0, color, num } = {}) {
    this.type = type;
    this.spec = SPECS[type];
    this.parts = buildModel(type, color, num);
    this.group = this.parts.root;
    // small trim, lamps and bolts don't need to cast a shadow of their own (saves hundreds of draws a frame)
    this.group.traverse((o) => { if (!o.isMesh || !o.castShadow) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((x, y) => y - x); if (d[0] < 0.62 && d[1] < 0.5 || d[1] < 0.07 || (o.parent !== this.parts.body && d[2] < 0.03)) o.castShadow = false; });
    scene.add(this.group); this.group.userData.mover = true;
    this.pos = new THREE.Vector3(x, groundHeight(x, z), z);
    this.heading = heading;
    this.vx = 0; this.vz = 0; this.yaw = 0; this.steer = 0;
    this.speed = 0; this.slip = 0; this.throttle = 0; this.braking = false;
    this.pitch = 0; this.roll = 0;
    this.siren = 0;            // 0 off, 1 lights only, 2 siren, 3 second siren tone
    this.flash = 0;
    this.signal = 0; this.sigT = 0; this.sigTurn = 0;   // turn signals: 0 off, 1 left, 2 right, 3 both (hazards)
    this.action = false; this.actionT = 0;   // dump bed up / ladder up / stop arm out
    this.lastHit = 0;
    this.driven = false; this.asleep = true;
    // jumps (only in the Monster Arena, where the ground has hills): up/down speed, in the air, how the body tilts
    this.vy = 0; this.air = false; this.airT = 0; this.airTop = 0; this.landed = 0; this.tiltX = 0; this.tiltZ = 0; this.squash = 0;
    this.flipX = 0; this.spun = 0;
    this.hp = 100; this.dead = false;   // the demolition derby
    this.fuel = 1; this.dirt = 0; this.dentT = 0;
    this.boost = 1; this.boosting = false;      // the booster: a tank that burns in ~3 s and refills in ~8 s
    const n = Math.max(2, Math.round(this.spec.length / this.spec.width) + 1);
    const r = this.spec.width / 2;
    this.offsets = [];
    for (let k = 0; k < n; k++) this.offsets.push(-this.spec.length / 2 + r + (k / (n - 1)) * (this.spec.length - 2 * r));
    this.radius = r;
    // the semi's trailer: its back axle trails the hitch (on the cab's fifth wheel) at a fixed distance
    if (this.parts.trailer) {
      const T = this.parts.trailer;
      scene.add(T.group); T.group.userData.mover = true;
      this.trailer = { ...T, x: 0, z: 0, heading, len: T.hitch, offsets: [] };
      for (let k = 0; k < 7; k++) this.trailer.offsets.push(-1.6 + k * 2.15);
    }
    this.resetTo(x, z, heading);
    this.sync();
  }

  hitch() { return { x: this.pos.x - Math.sin(this.heading) * 2.0, z: this.pos.z - Math.cos(this.heading) * 2.0 }; }

  /** World positions of the collision circles (pass an array to fill, or get a shared one). */
  circles(out = this._circ || (this._circ = [])) {
    out.length = 0;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    for (const o of this.offsets) out.push({ x: this.pos.x + fx * o, z: this.pos.z + fz * o, r: this.radius, off: o, trailer: false });
    if (this.trailer) {
      const t = this.trailer, tx = Math.sin(t.heading), tz = Math.cos(t.heading);
      for (const o of t.offsets) out.push({ x: t.x + tx * o, z: t.z + tz * o, r: 1.27, off: o, trailer: true });
    }
    return out;
  }

  wake() { this.asleep = false; }

  /** Turn signal on (1 left, 2 right, 3 hazards); the same one again turns it off. */
  setSignal(k) { this.signal = this.signal === k ? 0 : k; this.sigT = 0; this.sigTurn = 0; }
  /** Are the lamps lit right now? */
  get sigLit() { return this.signal > 0 && (this.sigT * 1.5) % 1 < 0.5; }

  /** ctl: { throttle 0..1, brake 0..1, steer -1..1 (+ = left), handbrake } or null (parked). */
  update(dt, ctl) {
    if (!ctl && this.asleep) return;
    if (ctl) this.asleep = false;
    if (this.dead) ctl = null;               // knocked out of the derby: it just rolls to a stop
    if (ctl && this.fuel <= 0 && ctl.throttle > 0 && this.speed > 6) ctl = { ...ctl, throttle: 0 };   // out of gas: just a crawl
    if (ctl && this.driven && !this.ai) this.fuel = Math.max(0, this.fuel - dt * ctl.throttle / 720);   // a tank lasts about 12 minutes of gas
    const S = this.spec;
    this.px = this.pos.x; this.pz = this.pos.z;
    if (this.air) {
      // flying: no grip and no steering, just a little air drag
      this.pos.x += this.vx * dt; this.pos.z += this.vz * dt;
      this.vx *= 1 - 0.05 * dt; this.vz *= 1 - 0.05 * dt;
      // tricks: hold ↓ to backflip, ↑ to front flip, ← → to spin (only off a real jump)
      if (ctl && this.lip) {
        const fin = (ctl.brake || 0) - (ctl.throttle || 0);
        if (Math.abs(fin) > 0.1) this.flipX += fin * 5.2 * dt;
        else {
          // let go: it finishes the flip it's on by itself (so you land on your wheels)
          const T = Math.PI * 2, goal = Math.abs(this.flipX) < 0.5 ? 0 : (this.flipX > 0 ? Math.ceil(this.flipX / T - 0.15) : Math.floor(this.flipX / T + 0.15)) * T;
          this.flipX += Math.max(-5.2 * dt, Math.min(5.2 * dt, goal - this.flipX));
        }
        if (Math.abs(ctl.steer || 0) > 0.2) this.yaw = ctl.steer * 4.2;
      }
      this.heading += this.yaw * dt; this.spun += Math.abs(this.yaw * dt); this.yaw *= 1 - 0.5 * dt;
      this.throttle = ctl ? ctl.throttle : 0;
      this._vertical(dt);
      return;
    }
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    let vF = this.vx * fx + this.vz * fz;
    let vL = this.vx * lx + this.vz * lz;
    const th = ctl ? ctl.throttle : 0, br = ctl ? ctl.brake : 0, hb = ctl ? ctl.handbrake : false;
    const before = vF;
    const heavy = this.trailer ? 0.75 : 1;     // the trailer makes the semi slower to start and stop

    // the booster: a big shove and a higher top speed while it lasts
    this.boosting = !!(ctl && ctl.boost && this.boost > 0.02 && vF > -0.5 && !this.dead);
    if (this.boosting) { this.boost = Math.max(0, this.boost - dt / 3); }
    else this.boost = Math.min(1, this.boost + dt / 8);
    const bth = this.boosting ? 1 : th, bmax = this.boosting ? S.max * 1.6 : S.max;
    if (bth > 0) {
      if (vF < -0.5) vF = Math.min(0, vF + S.brake * bth * dt);
      else { const k = Math.max(0, 1 - (vF / bmax) ** 2); vF += (S.accel * heavy + (this.boosting ? 12 : 0)) * bth * k * dt; }
    }
    if (br > 0) {
      if (vF > 0.5) vF = Math.max(0, vF - S.brake * heavy * br * dt);
      else if (th === 0) vF = Math.max(-S.rev, vF - S.accel * 0.6 * br * dt);
    }
    if (!ctl) vF *= Math.exp(-2.5 * dt);                        // parked: hand brake on
    if (hb) vF -= Math.sign(vF) * Math.min(Math.abs(vF), S.brake * 0.35 * dt);
    vF -= Math.sign(vF) * Math.min(Math.abs(vF), (0.35 + 0.0009 * vF * vF * (S.mass < 3000 ? 1 : 0.6)) * dt * (th > 0 ? 0.4 : 1));

    const spd = Math.abs(vF);
    const want = (ctl ? ctl.steer : 0) * S.steerMax / (1 + spd * 0.035);
    this.steer += (want - this.steer) * Math.min(1, dt * (S.mass > 5000 ? 4 : 8));
    let yawT = (vF * Math.tan(this.steer)) / S.wheelbase;
    const latMax = S.lat * (hb ? 1.7 : 1);
    const yawMax = latMax / Math.max(spd, 1.5);
    yawT = Math.max(-yawMax, Math.min(yawMax, yawT));
    if (hb && spd > 6) yawT *= 1.35;
    this.yaw += (yawT - this.yaw) * Math.min(1, dt * (hb ? 4 : 9));

    const grip = hb ? S.grip * 0.12 : S.grip;
    vL *= Math.exp(-grip * dt);
    this.slip = Math.abs(vL);

    this.vx = fx * vF + lx * vL; this.vz = fz * vF + lz * vL;
    this.heading += this.yaw * dt;
    this.pos.x += this.vx * dt; this.pos.z += this.vz * dt;
    this.speed = vF;
    this.throttle = th; this.braking = (br > 0 && vF > 0.5) || hb;

    const acc = (vF - before) / Math.max(dt, 1e-4);
    const soft = S.mass > 5000 ? 0.004 : 0.008;
    this.pitch += (Math.max(-0.07, Math.min(0.07, acc * soft)) - this.pitch) * Math.min(1, dt * 6);
    // bikes lean into turns; everything else leans out a little
    const rollT = this.type === 'moto' ? Math.max(-0.75, Math.min(0.75, this.yaw * vF * 0.06)) : Math.max(-0.08, Math.min(0.08, -this.yaw * vF * soft * 0.9));
    this.roll += (rollT - this.roll) * Math.min(1, dt * 6);

    if (this.trailer) this._pullTrailer();
    if (this.towing) this._pullTow();
    if (inArena(this.pos.x, this.pos.z)) this._vertical(dt);
    else if (this.vy) { this.vy = 0; this.tiltX = this.tiltZ = 0; }
    // parked and still: fall asleep (saves work with dozens of vehicles about)
    if (!ctl && Math.abs(vF) < 0.05 && Math.abs(vL) < 0.05 && Math.abs(this.yaw) < 0.01) { this.vx = this.vz = this.yaw = 0; this.speed = 0; this.asleep = true; }
  }

  /** Up and down over the arena's hills: follow the ground, fly off the lips, land (with a thump). */
  _vertical(dt) {
    const S = this.spec, g = groundHeight(this.pos.x, this.pos.z);
    const moved = Math.hypot(this.pos.x - this.px, this.pos.z - this.pz);
    if (this.air) {
      this.vy -= G * dt; this.pos.y += this.vy * dt; this.airT += dt;
      this.airTop = Math.max(this.airTop, this.pos.y);
      if (this.pos.y <= g) {
        if (g - this.pos.y > 0.7 && moved > 1e-4) { this._bounceBack(); return; }     // flew into the side of a ramp
        this.landed = Math.max(0, -this.vy);
        this.lastHit = Math.max(this.lastHit, this.landed * 0.55);
        this.squash = Math.min(0.55, this.landed * 0.045);
        this.pos.y = g; this.air = false; this.vy = 0; this.gs = dirtAt(this.pos.x, this.pos.z);
        // how did the tricks go? (on your wheels counts; on your roof is a crash landing)
        const off = Math.atan2(Math.sin(this.flipX), Math.cos(this.flipX));
        this.lastFlips = Math.abs(off) < 0.8 ? Math.round(this.flipX / (Math.PI * 2)) : 0;
        this.lastSpins = Math.floor((this.spun + 0.6) / (Math.PI * 2));
        this.crashLanded = Math.abs(off) >= 0.8;
        if (this.crashLanded) { this.vx *= 0.15; this.vz *= 0.15; this.lastHit = Math.max(this.lastHit, 9); }
        this.flipX = 0; this.spun = 0; this.tiltX = 0;
        // keep going the way you're pointing
        const fx = Math.sin(this.heading), fz = Math.cos(this.heading), sp = this.vx * fx + this.vz * fz;
        this.vx = fx * sp * 0.93; this.vz = fz * sp * 0.93;
      }
      return;
    }
    const rise = g - this.pos.y;
    // too steep to drive up (a junk car or the back of a ramp, unless you're a monster truck): it's a wall
    if (moved > 1e-3 && rise / moved > (S.climb || 1.2) && rise > 0.12) { this._bounceBack(); return; }
    // only the smooth dirt can throw you in the air (the junk cars' sharp edges just lift you up)
    const gs = dirtAt(this.pos.x, this.pos.z), prev = this.gs ?? gs;
    this.gs = gs;
    const vyG = Math.max(-25, Math.min(Math.abs(this.speed) * 0.8, (gs - prev) / Math.max(dt, 1e-4)));
    if ((vyG < this.vy - G * dt - 0.4 && this.vy > 0.8) || rise < -0.3) {
      // the ground drops away faster than you'd fall (off a lip, or off the end of a junk car): you're flying
      this.air = true; this.airT = 0; this.airTop = this.pos.y; this.launchY = this.pos.y; this.flipX = 0; this.spun = 0;
      this.lip = this.vy > 0.8;           // (a real jump, not just dropping off a junk car)
      if (!this.lip) this.vy = 0;
      this.vy -= G * dt; this.pos.y += this.vy * dt;
      return;
    }
    this.pos.y = g;
    this.vy = vyG;
  }
  _bounceBack() {
    this.pos.x = this.px; this.pos.z = this.pz;
    const hit = Math.hypot(this.vx, this.vz);
    this.vx *= -0.3; this.vz *= -0.3; this.speed *= -0.3;
    this.lastHit = Math.max(this.lastHit, hit);
  }
  // ---------------- crunching (dents), paint and mud
  /** The paint materials (the car's colour). */
  paints() {
    if (!this._paints) { const s = new Set(); this.parts.body.traverse((o) => { if (o.isMesh && o.material && o.material.userData && o.material.userData.paint) s.add(o.material); }); this._paints = [...s]; this._paints.forEach((m) => { m.userData.base = m.color.clone(); }); }
    return this._paints;
  }
  /** A new colour (the paint shop). */
  setPaint(hex) { for (const m of this.paints()) m.userData.base.set(hex); this.dirt = 0; this.showDirt(); this.paintHex = hex; }
  /** Mud (from the arena and the fields) darkens the paint; the car wash takes it off. */
  showDirt() { const mud = new THREE.Color(0x5a4630); for (const m of this.paints()) m.color.copy(m.userData.base).lerp(mud, Math.min(1, this.dirt) * 0.7); }

  /** Crunch: push the body in where it was hit (world x, z), by up to `amount` metres. */
  dent(wx, wz, amount) {
    if (this.dentT > 0 || amount <= 0.01) return;
    this.dentT = 0.12;
    const c = Math.cos(this.heading), s = Math.sin(this.heading), dx = wx - this.pos.x, dz = wz - this.pos.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const len = Math.hypot(lx, lz) || 1, ix = -lx / len, iz = -lz / len, R = 1.3, seed = Math.random() * 10, bend = this.detailed ? buckle : rough;
    this.parts.body.traverse((o) => {
      if (!o.isMesh || o.isSprite || o.geometry.userData.solid || o.rotation.x || o.rotation.y || o.rotation.z || o.scale.x !== 1) return;
      let g = o.geometry; if (!g.attributes.position) return;
      if (g.userData.shared) {          // (still the shape every car of this kind uses: only take a copy if the hit reaches it)
        const b = g.boundingBox, qx = lx - o.position.x, qz = lz - o.position.z;
        if (Math.hypot(Math.max(b.min.x - qx, 0, qx - b.max.x), Math.max(b.min.z - qz, 0, qz - b.max.z)) > R) return;
        g = o.geometry = g.clone(); g.userData = {};
      }
      const P = g.attributes.position;
      if (!g.userData.orig) { g.userData.orig = P.array.slice(); g.userData.origN = g.attributes.normal ? g.attributes.normal.array.slice() : null; }
      const O = g.userData.orig, a = P.array, ox = o.position.x, oz = o.position.z;
      let moved = false;
      for (let i = 0; i < a.length; i += 3) {
        const d = Math.hypot(a[i] + ox - lx, a[i + 2] + oz - lz);
        if (d > R) continue;
        const f = (1 - d / R) ** 2 * amount;
        const h1 = bend(O[i], O[i + 1], O[i + 2], seed), h2 = bend(O[i + 2], O[i], O[i + 1], seed);      // (the same for points that touch, so panels don't come apart)
        a[i] += ix * f + (h1 - 0.5) * f * 0.4; a[i + 1] -= f * 0.25 * h2; a[i + 2] += iz * f + (h2 - 0.5) * f * 0.4;
        // never more than 40 cm in from new
        const ex = a[i] - O[i], ey = a[i + 1] - O[i + 1], ez = a[i + 2] - O[i + 2], e = Math.hypot(ex, ey, ez);
        if (e > 0.4) { a[i] = O[i] + ex / e * 0.4; a[i + 1] = O[i + 1] + ey / e * 0.4; a[i + 2] = O[i + 2] + ez / e * 0.4; }
        moved = true;
      }
      if (moved) { P.needsUpdate = true; g.computeVertexNormals(); soften(g); }
    });
    this.dented = true;
  }
  /** Good as new (the paint and body shop). */
  repair() {
    this.parts.body.traverse((o) => {
      const g = o.geometry; if (!o.isMesh || !g || !g.userData.orig) return;
      g.attributes.position.array.set(g.userData.orig); g.attributes.position.needsUpdate = true;
      if (g.userData.origN) { g.attributes.normal.array.set(g.userData.origN); g.attributes.normal.needsUpdate = true; }
    });
    this.dented = false; this.hp = 100;
  }

  /** Monster trucks: a hop. */
  hop() { if (!this.air && !this.dead) { this.lip = true; this.air = true; this.flipX = 0; this.spun = 0; this.airT = 0; this.vy = 6.5; this.airTop = this.launchY = this.pos.y; this.pos.y += 0.05; } }

  /** The tow truck drags whatever's on its hook: that car's hooked end follows the hook, the rest trails. */
  _pullTow() {
    const t = this.towing, fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hx = this.pos.x - fx * (this.spec.length / 2 + 0.5), hz = this.pos.z - fz * (this.spec.length / 2 + 0.5);
    const dx = hx - t.pos.x, dz = hz - t.pos.z, d = Math.hypot(dx, dz) || 1, L = t.spec.length / 2 + 0.2;
    t.heading = Math.atan2(dx, dz) + (t.towRear ? Math.PI : 0);
    t.pos.x = hx - (dx / d) * L; t.pos.z = hz - (dz / d) * L;
    t.vx = this.vx; t.vz = this.vz; t.speed = this.speed * (t.towRear ? -1 : 1); t.yaw = 0; t.asleep = false;
  }

  _pullTrailer() {
    const t = this.trailer, h = this.hitch();
    // the trailer's axle follows the hitch at a fixed distance
    let dx = h.x - t.x, dz = h.z - t.z;
    const d = Math.hypot(dx, dz) || 1;
    t.heading = Math.atan2(dx, dz);
    // jackknife limit: it can't fold more than ~80° from the cab
    let rel = t.heading - this.heading; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (Math.abs(rel) > 1.4) { t.heading = this.heading + Math.sign(rel) * 1.4; dx = Math.sin(t.heading); dz = Math.cos(t.heading); }
    else { dx /= d; dz /= d; }
    t.x = h.x - dx * t.len; t.z = h.z - dz * t.len;
  }

  sync(dt = 0) {
    const P = this.parts;
    this.dentT = Math.max(0, this.dentT - dt);
    const arena = inArena(this.pos.x, this.pos.z);
    if (!arena && !this.remote && !this.air) { const gy = groundHeight(this.pos.x, this.pos.z); this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 14 || 1); }
    this.group.position.copy(this.pos);
    // tilt with the ground (in the arena); in the air, nose follows the way you're flying
    let tx = 0, tz = 0;
    if (arena) {
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading), lx = fz, lz = -fx, hb = this.spec.wheelbase / 2, hw = this.spec.width / 2;
      if (this.air) { tx = Math.atan2(this.vy, Math.max(4, Math.abs(this.speed))) * 0.7 + this.flipX; tz = this.tiltZ * 0.98; }
      else {
        const gF = groundHeight(this.pos.x + fx * hb, this.pos.z + fz * hb), gR = groundHeight(this.pos.x - fx * hb, this.pos.z - fz * hb);
        const gL = groundHeight(this.pos.x + lx * hw, this.pos.z + lz * hw), gRt = groundHeight(this.pos.x - lx * hw, this.pos.z - lz * hw);
        tx = Math.atan2(gF - gR, hb * 2); tz = Math.atan2(gL - gRt, hw * 2);
        if (this.remote) { const g = groundHeight(this.pos.x, this.pos.z); if (this.pos.y > g + 0.5) tx = this.tiltX; }
      }
    }
    if (this.towedBy) tx = this.towRear ? -0.09 : 0.09;       // (the hooked end lifted off the ground)
    const k = this.air && this.flipX ? 1 : Math.min(1, dt * (this.air ? 3 : 14) || 1);
    this.tiltX += (tx - this.tiltX) * k; this.tiltZ += (tz - this.tiltZ) * k;
    this.group.rotation.set(-this.tiltX, this.heading, this.tiltZ, 'YXZ');
    // landing squash, springing back
    this.squash *= Math.exp(-dt * 6);
    P.body.position.y = -this.squash;
    P.body.rotation.x = -this.pitch;
    P.body.rotation.z = this.type === 'moto' ? -this.roll : this.roll;
    if (this.type === 'moto') for (const w of P.wheels) w.pivot.rotation.z = -this.roll;
    for (const w of P.wheels) {
      w.spin.rotation.x += (this.speed * dt) / w.R;
      if (w.front) w.pivot.rotation.y = this.steer * 1.2;
    }
    if (P.brake) P.brake.emissiveIntensity = this.braking ? 2.4 : this.speed < -0.3 ? 1.2 : 0.35;
    this.flash += dt;
    if (P.sig) {
      if (this.signal) this.sigT += dt;
      const lit = this.sigLit; for (const k of [0, 1]) { const on = lit && !!(this.signal & (k + 1)); P.sig[k].visible = on; if (this.trailer?.sig) this.trailer.sig[k].visible = on; }
    }
    if (P.bar) {
      const on = this.siren > 0, ph = Math.floor(this.flash * 7) % 4;
      P.bar.forEach((m, i) => { m.emissiveIntensity = on && ((i % 2 === 0) === (ph < 2)) ? 6 : 0.15; });
    }
    // the action button: tip the dump bed, raise the ladder, swing out the stop arm
    this.actionT += ((this.action ? 1 : 0) - this.actionT) * Math.min(1, dt * (this.type === 'bus' || this.type === 'garbage' ? 6 : this.type === 'forklift' ? 1.6 : 0.9));
    if (P.bed) P.bed.rotation.x = -this.actionT * 0.85;
    if (P.ladder) P.ladder.rotation.x = -this.actionT * 0.75;
    if (P.stopArm) P.stopArm.rotation.y = this.actionT * Math.PI / 2;
    if (P.drum) P.drum.rotation.z += dt * (this.action ? -4 : 1.6);            // (pouring: it turns the other way)
    if (P.arm) P.arm.rotation.z = -this.actionT * 2.3;                        // the garbage truck's arm swings the can up
    if (P.forks) P.forks.position.y = 0.12 + this.actionT * 2.3;              // forklift: forks up / down
    if (P.flashers) { const on = this.actionT > 0.5 || this.siren > 0, ph = Math.floor(this.flash * 3) % 2; P.flashers[0].emissiveIntensity = on && ph ? 5 : 0.1; P.flashers[1].emissiveIntensity = on && !ph ? 5 : 0.1; }
    if (this.trailer) {
      const t = this.trailer;
      t.group.position.set(t.x, arena ? this.pos.y : groundHeight(t.x, t.z), t.z);
      t.group.rotation.y = t.heading;
      for (const w of t.wheels) w.spin.rotation.x += (this.speed * dt) / w.R;
      t.brake.emissiveIntensity = P.brake.emissiveIntensity;
    }
  }

  /** Where you stand to get in and where you step out: beside the driver's door (left side). */
  doorPoint(side = 1) {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const fwd = { fire: 3.4, semi: 0.6, dump: 2.7, bus: 3.6, ambulance: 2.2 }[this.type] ?? this.spec.length * 0.08;
    const out = this.spec.width / 2 + 0.9;
    return new THREE.Vector3(this.pos.x + lx * out * side + fx * fwd, 0, this.pos.z + lz * out * side + fz * fwd);
  }

  resetTo(x, z, heading) {
    this.pos.set(x, groundHeight(x, z), z); this.heading = heading;
    this.vx = this.vz = this.yaw = this.steer = 0; this.speed = 0;
    this.vy = 0; this.air = false; this.tiltX = this.tiltZ = 0; this.squash = 0; this.gs = undefined;
    if (this.trailer) { const h = this.hitch(); this.trailer.heading = heading; this.trailer.x = h.x - Math.sin(heading) * this.trailer.len; this.trailer.z = h.z - Math.cos(heading) * this.trailer.len; }
  }
}

// ---------- collisions
export function collideStatic(v) {
  if (v.asleep || v.remote) return;
  let tx = 0, tz = 0, hits = 0;
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  let hp = 0, hx = 0, hz = 0;       // where it hit hardest (for the dent)
  for (const c of v.circles()) {
    const [px, pz] = pushCircle(c.x, c.z, c.r, v.air ? v.pos.y : 0);
    if (!px && !pz) continue;
    const pl = Math.hypot(px, pz);
    if (pl > hp) { hp = pl; hx = c.x - (px / pl) * c.r; hz = c.z - (pz / pl) * c.r; }
    if (c.trailer) {
      // the trailer got pushed: move it, and drag the cab back a little
      v.trailer.x += px; v.trailer.z += pz;
      tx += px * 0.3; tz += pz * 0.3; hits++;
    } else {
      tx += px; tz += pz; hits++;
      v.yaw += (c.off * (fx * pz - fz * px)) * -0.6;
    }
  }
  if (!hits) return;
  tx /= hits; tz /= hits;
  v.pos.x += tx; v.pos.z += tz;
  const d = Math.hypot(tx, tz); if (d < 1e-6) return;
  const nx = tx / d, nz = tz / d;
  const vn = v.vx * nx + v.vz * nz;
  if (vn < 0) {
    v.vx -= 1.25 * vn * nx; v.vz -= 1.25 * vn * nz;
    v.vx *= 0.85; v.vz *= 0.85;
    v.lastHit = Math.max(v.lastHit, -vn);
    if (-vn > 5) for (const h of impacts.wall) h(v, hx, hz, -vn);
  }
}

const ca0 = [], cb0 = [];
/** Called on every bump between two vehicles: (A, B, speed of the hit, where on A, where on B (+ = front)). */
export const impacts = { hooks: [], wall: [] };
export function collideVehicles(list) {
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const A = list[a], B = list[b];
    if (A.asleep && B.asleep) continue;
    if (Math.abs(A.pos.y - B.pos.y) > 2.2) continue;   // one flying over the other
    if (A.towing === B || B.towing === A) continue;     // (a tow truck and the car on its hook)
    if (A.remote && B.remote) continue;          // two friends' vehicles: their own games handle it
    const reach = (A.spec.length + B.spec.length) / 2 + (A.trailer || B.trailer ? 16 : 0);
    if (Math.abs(A.pos.x - B.pos.x) > reach || Math.abs(A.pos.z - B.pos.z) > reach) continue;
    let best = null;
    for (const ca of A.circles(ca0)) for (const cb of B.circles(cb0)) {
      const dx = ca.x - cb.x, dz = ca.z - cb.z, d = Math.hypot(dx, dz), rr = ca.r + cb.r;
      if (d < rr && d > 1e-4 && (!best || rr - d > best.p)) best = { p: rr - d, nx: dx / d, nz: dz / d, oa: ca.off, ob: cb.off, cx: cb.x + (dx / d) * cb.r, cz: cb.z + (dz / d) * cb.r };
    }
    if (!best) continue;
    if (!A.remote) A.wake(); if (!B.remote) B.wake();
    const { p, nx, nz } = best;
    // a friend's vehicle is moved by their game, not ours: it acts like it's immovable here
    const ma = A.remote ? 1e9 : A.spec.mass * (A.trailer ? 1.6 : 1), mb = B.remote ? 1e9 : B.spec.mass * (B.trailer ? 1.6 : 1);
    const ka = A.remote ? 0 : B.remote ? 1 : mb / (ma + mb), kb = B.remote ? 0 : A.remote ? 1 : ma / (ma + mb);
    A.pos.x += nx * p * ka; A.pos.z += nz * p * ka;
    B.pos.x -= nx * p * kb; B.pos.z -= nz * p * kb;
    const rv = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
    if (rv < 0) {
      const j = -(1 + 0.3) * rv / (1 / ma + 1 / mb);
      if (!A.remote) { A.vx += (j / ma) * nx; A.vz += (j / ma) * nz; }
      if (!B.remote) { B.vx -= (j / mb) * nx; B.vz -= (j / mb) * nz; }
      A.lastHit = Math.max(A.lastHit, -rv); B.lastHit = Math.max(B.lastHit, -rv);
      for (const h of impacts.hooks) h(A, B, -rv, best.oa, best.ob, best.cx, best.cz);
      B.yaw += (Math.random() - 0.5) * Math.min(2, -rv * 0.08) * (ma / (ma + mb));
      A.yaw += (Math.random() - 0.5) * Math.min(2, -rv * 0.08) * (mb / (ma + mb));
    }
  }
}
