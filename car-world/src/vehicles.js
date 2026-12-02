// The vehicles: low-poly models built in code (no downloads) and simple arcade driving physics.
//
// Every vehicle uses the same driving code; the numbers in SPECS give each one its feel: a sports car
// that launches hard, grips and tops out around 130 mph, a pickup that's quick but floaty, a police
// car in between, and a heavy fire truck that pulls away slowly, needs room to stop and turns wide.
//
// Models face +z with the origin on the ground between the axles. heading 0 = facing +z; left is +x.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { colliders, groundHeight } from './city.js';

const MPH = 0.44704;

export const SPECS = {
  sports: {
    name: 'Sports Car', note: 'Fast! Hold Space to drift.',
    max: 130 * MPH, accel: 10, brake: 15, rev: 9 * MPH * 2, grip: 9, lat: 13, steerMax: 0.62, wheelbase: 2.6,
    mass: 1300, length: 4.4, width: 1.95, cam: { dist: 7.2, height: 2.4 },
    engine: { idle: 950, red: 7800, gears: 6, cyl: 8, tone: 'sport' }, horn: 'car',
  },
  pickup: {
    name: 'Pickup Truck', note: 'Big tires, big fun.',
    max: 100 * MPH, accel: 6.2, brake: 11, rev: 10, grip: 6.5, lat: 9, steerMax: 0.58, wheelbase: 3.6,
    mass: 2400, length: 5.7, width: 2.1, cam: { dist: 8.5, height: 3.0 },
    engine: { idle: 700, red: 5200, gears: 5, cyl: 8, tone: 'truck' }, horn: 'truck',
  },
  police: {
    name: 'Police Car', note: 'Q for lights and siren.',
    max: 118 * MPH, accel: 8, brake: 14, rev: 10, grip: 8, lat: 11.5, steerMax: 0.6, wheelbase: 2.9,
    mass: 1800, length: 4.95, width: 1.98, cam: { dist: 7.8, height: 2.6 },
    engine: { idle: 800, red: 6500, gears: 6, cyl: 8, tone: 'sedan' }, horn: 'car', siren: 'police',
  },
  fire: {
    name: 'Fire Truck', note: 'Heavy! Brake early, turn wide. Q for the siren, H for the air horn.',
    max: 68 * MPH, accel: 3.0, brake: 6.5, rev: 5, grip: 5.5, lat: 5.5, steerMax: 0.55, wheelbase: 5.4,
    mass: 15000, length: 9.6, width: 2.5, cam: { dist: 15, height: 5.2 },
    engine: { idle: 600, red: 2300, gears: 6, cyl: 6, tone: 'diesel' }, horn: 'air', siren: 'fire',
  },
};

// ---------- models
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...o });
const paintMat = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });
const GLASS = new THREE.MeshPhysicalMaterial({ color: 0x1b2633, roughness: 0.05, metalness: 0.4, clearcoat: 1 });
const BLACK = mat(0x17191c, { roughness: 0.7, metalness: 0.1 });
const CHROME = mat(0xd9dde2, { roughness: 0.15, metalness: 0.95 });
const TIRE = mat(0x161616, { roughness: 0.9, metalness: 0 });
const RIM = mat(0xb9bec4, { roughness: 0.25, metalness: 0.9 });

function rbox(w, h, d, r, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function bx(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function textPanel(text, w, h, fg, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = fg; g.font = `900 ${Math.round(c.height * 0.72)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4 }));
}
/** Put a text panel on both sides of a vehicle at (z, y). */
function sideText(group, text, halfW, y, z, w, h, fg, bg) {
  const l = textPanel(text, w, h, fg, bg); l.position.set(halfW + 0.01, y, z); l.rotation.y = Math.PI / 2; group.add(l);
  const r = textPanel(text, w, h, fg, bg); r.position.set(-halfW - 0.01, y, z); r.rotation.y = -Math.PI / 2; group.add(r);
}

function wheel(R, W, x, z, front) {
  const pivot = new THREE.Group(); pivot.position.set(x, R, z);
  const spin = new THREE.Group(); pivot.add(spin);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(R, R, W, 18), TIRE); tire.rotation.z = Math.PI / 2; tire.castShadow = true; spin.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.62, R * 0.62, W + 0.02, 10), RIM); rim.rotation.z = Math.PI / 2; spin.add(rim);
  // a spoke bar so you can see it turning
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, R * 1.1, R * 0.18), RIM); spin.add(spoke);
  return { pivot, spin, R, front };
}

function lightsFront(group, halfW, y, z, size = 0.32) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.2 });
  for (const s of [1, -1]) group.add(bx(size, size * 0.55, 0.08, m, s * (halfW - size * 0.9), y, z));
  return m;
}
function lightsRear(group, halfW, y, z, size = 0.36) {
  const m = new THREE.MeshStandardMaterial({ color: 0x7a0b0b, emissive: 0xff1a1a, emissiveIntensity: 0.35 });
  for (const s of [1, -1]) group.add(bx(size, size * 0.5, 0.08, m, s * (halfW - size * 0.8), y, z));
  return m;
}
/** Red/blue light bar on a roof; returns the two light materials for flashing. */
function lightBar(group, w, y, z, colors = [0xff2020, 0x2050ff]) {
  group.add(bx(w, 0.1, 0.36, BLACK, 0, y, z));
  const a = new THREE.MeshStandardMaterial({ color: colors[0], emissive: colors[0], emissiveIntensity: 0.15, roughness: 0.2 });
  const b = new THREE.MeshStandardMaterial({ color: colors[1], emissive: colors[1], emissiveIntensity: 0.15, roughness: 0.2 });
  group.add(rbox(w / 2 - 0.05, 0.18, 0.3, 0.06, a, w / 4, y + 0.13, z));
  group.add(rbox(w / 2 - 0.05, 0.18, 0.3, 0.06, b, -w / 4, y + 0.13, z));
  return [a, b];
}

function buildModel(type, color) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const wheels = [];
  const parts = { root, body, wheels, bar: null, brake: null };

  if (type === 'sports') {
    const p = paintMat(color ?? 0xffc300);
    body.add(rbox(1.95, 0.5, 4.4, 0.2, p, 0, 0.6, 0));
    body.add(rbox(1.9, 0.18, 1.5, 0.08, p, 0, 0.88, 1.3));                  // hood bulge
    body.add(rbox(1.55, 0.42, 1.9, 0.22, GLASS, 0, 1.05, -0.35));           // cabin glass
    body.add(rbox(1.5, 0.08, 1.4, 0.04, p, 0, 1.27, -0.45));                // roof
    body.add(bx(1.7, 0.06, 0.3, BLACK, 0, 1.12, -2.1));                     // spoiler wing
    for (const s of [0.7, -0.7]) body.add(bx(0.06, 0.28, 0.12, BLACK, s, 0.95, -2.05));
    body.add(bx(1.4, 0.18, 0.08, BLACK, 0, 0.5, 2.2));                      // grille
    for (const s of [1, -1]) body.add(bx(0.06, 0.18, 0.9, BLACK, s * 0.98, 0.6, 0.9)); // side vents
    lightsFront(body, 0.98, 0.72, 2.2, 0.36);
    parts.brake = lightsRear(body, 0.98, 0.72, -2.2, 0.42);
    for (const s of [0.42, -0.42]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.15, 10).rotateX(Math.PI / 2), CHROME); ex.position.set(s, 0.42, -2.22); body.add(ex); }
    for (const [x, z] of [[0.92, 1.38], [-0.92, 1.38], [0.92, -1.3], [-0.92, -1.3]]) wheels.push(wheel(0.36, 0.3, x, z, z > 0));
  } else if (type === 'pickup') {
    const p = paintMat(color ?? 0x2f6db5);
    body.add(rbox(2.05, 0.75, 5.7, 0.14, p, 0, 1.05, 0));                   // lower body
    body.add(rbox(1.98, 0.85, 2.1, 0.16, p, 0, 1.85, 0.55));                // cab
    body.add(rbox(2.0, 0.6, 1.9, 0.12, GLASS, 0, 1.92, 0.58));              // windows band
    body.add(rbox(1.9, 0.08, 1.9, 0.05, p, 0, 2.29, 0.55));                 // roof
    body.add(bx(2.06, 0.5, 0.1, CHROME, 0, 1.0, 2.86));                     // grille / bumper
    body.add(bx(2.1, 0.22, 0.25, CHROME, 0, 0.65, 2.9));
    body.add(bx(2.1, 0.22, 0.25, CHROME, 0, 0.65, -2.9));
    // bed: floor and side walls
    for (const s of [1, -1]) body.add(bx(0.1, 0.5, 2.6, p, s * 0.98, 1.65, -1.55));
    body.add(bx(2.0, 0.5, 0.1, p, 0, 1.65, -2.82));
    body.add(bx(1.86, 0.06, 2.6, BLACK, 0, 1.43, -1.55));
    lightsFront(body, 1.0, 1.25, 2.87, 0.36);
    parts.brake = lightsRear(body, 1.0, 1.55, -2.88, 0.26);
    for (const [x, z] of [[1.0, 1.85], [-1.0, 1.85], [1.0, -1.75], [-1.0, -1.75]]) wheels.push(wheel(0.48, 0.38, x, z, z > 0));
  } else if (type === 'police') {
    const white = paintMat(0xf4f5f7), black = paintMat(0x121417);
    body.add(rbox(1.98, 0.62, 4.95, 0.18, black, 0, 0.72, 0));
    body.add(rbox(2.0, 0.5, 2.1, 0.1, white, 0, 0.78, -0.15));               // white doors
    body.add(rbox(1.76, 0.55, 2.4, 0.2, GLASS, 0, 1.26, -0.25));
    body.add(rbox(1.7, 0.08, 1.9, 0.04, white, 0, 1.53, -0.3));              // roof
    parts.bar = lightBar(body, 1.3, 1.6, -0.2);
    body.add(bx(1.6, 0.42, 0.14, BLACK, 0, 0.62, 2.55));                     // push bumper
    for (const s of [0.55, -0.55]) body.add(bx(0.1, 0.55, 0.12, BLACK, s, 0.75, 2.5));
    sideText(body, 'POLICE', 1.01, 0.8, -0.15, 1.7, 0.36, '#14213d', null);
    lightsFront(body, 0.99, 0.82, 2.48, 0.34);
    parts.brake = lightsRear(body, 0.99, 0.85, -2.48, 0.4);
    for (const [x, z] of [[0.93, 1.5], [-0.93, 1.5], [0.93, -1.4], [-0.93, -1.4]]) wheels.push(wheel(0.37, 0.3, x, z, z > 0));
  } else if (type === 'fire') {
    const red = paintMat(0xc1121f), white = paintMat(0xf2f2f2);
    // cab
    body.add(rbox(2.5, 2.1, 2.5, 0.2, red, 0, 1.95, 3.45));
    body.add(rbox(2.52, 0.9, 1.6, 0.12, GLASS, 0, 2.35, 3.7));
    body.add(bx(2.3, 0.9, 0.08, GLASS, 0, 2.4, 4.72));                       // windshield
    body.add(bx(2.52, 0.18, 2.52, white, 0, 3.05, 3.45));                    // white cab roof
    body.add(bx(2.4, 0.7, 0.12, CHROME, 0, 1.2, 4.72));                      // grille
    body.add(bx(2.6, 0.3, 0.3, CHROME, 0, 0.75, 4.8));                       // bumper
    parts.bar = lightBar(body, 2.0, 3.16, 3.5);
    // body with equipment lockers
    body.add(rbox(2.5, 1.9, 6.4, 0.12, red, 0, 1.9, -1.0));
    for (const s of [1, -1]) {
      for (let k = 0; k < 4; k++) body.add(bx(0.04, 1.3, 1.35, CHROME, s * 1.26, 1.95, 1.25 - k * 1.5));
      body.add(bx(0.03, 0.14, 6.4, white, s * 1.27, 1.05, -1.0));          // white stripe
    }
    // ladder on top
    const ladder = new THREE.Group(); ladder.position.set(0, 3.0, -1.0); body.add(ladder);
    for (const s of [0.45, -0.45]) ladder.add(bx(0.08, 0.14, 7.2, CHROME, s, 0, 0.4));
    for (let k = 0; k < 17; k++) ladder.add(bx(0.9, 0.05, 0.06, CHROME, 0, 0, -3.0 + k * 0.42));
    ladder.add(bx(0.4, 0.4, 0.4, CHROME, 0, -0.1, -3.6));
    // hose reel at the back
    { const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 16).rotateZ(Math.PI / 2), mat(0xf1c40f)); reel.position.set(0, 2.2, -4.25); body.add(reel); }
    sideText(body, 'FIRE DEPT', 1.28, 2.35, -1.0, 3.2, 0.5, '#f1c40f', null);
    lightsFront(body, 1.15, 1.6, 4.73, 0.36);
    parts.brake = lightsRear(body, 1.15, 1.25, -4.21, 0.36);
    for (const [x, z] of [[1.08, 3.2], [-1.08, 3.2], [1.08, -1.6], [-1.08, -1.6], [1.08, -2.75], [-1.08, -2.75]]) wheels.push(wheel(0.56, 0.48, x, z, z > 0));
  }
  for (const w of wheels) root.add(w.pivot);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return parts;
}

// ---------- physics
const tmpF = new THREE.Vector2(), tmpL = new THREE.Vector2();

export class Vehicle {
  constructor(type, scene, { x = 0, z = 0, heading = 0, color } = {}) {
    this.type = type;
    this.spec = SPECS[type];
    this.parts = buildModel(type, color);
    this.group = this.parts.root;
    scene.add(this.group);
    this.pos = new THREE.Vector3(x, groundHeight(x, z), z);
    this.heading = heading;
    this.vx = 0; this.vz = 0; this.yaw = 0; this.steer = 0;
    this.speed = 0;            // forward speed (m/s, negative = reversing)
    this.slip = 0;             // sideways speed (for tire squeal)
    this.throttle = 0; this.braking = false;
    this.pitch = 0; this.roll = 0; this.accelPrev = 0;
    this.siren = 0;            // 0 off, 1 lights only, 2 wail, 3 yelp
    this.flash = 0;
    this.lastHit = 0;          // strength of the last bump (for the crash sound), cleared by main.js
    this.driven = false;
    // collision circles along the length
    const n = Math.max(2, Math.round(this.spec.length / this.spec.width) + 1);
    this.circles = [];
    const r = this.spec.width / 2;
    for (let k = 0; k < n; k++) this.circles.push(-this.spec.length / 2 + r + (k / (n - 1)) * (this.spec.length - 2 * r));
    this.radius = r;
    this.sync();
  }

  forward() { return tmpF.set(Math.sin(this.heading), Math.cos(this.heading)); }

  /** ctl: { throttle 0..1, brake 0..1, steer -1..1 (+ = left), handbrake } */
  update(dt, ctl) {
    const S = this.spec;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    let vF = this.vx * fx + this.vz * fz;
    let vL = this.vx * lx + this.vz * lz;
    const th = ctl ? ctl.throttle : 0, br = ctl ? ctl.brake : 0, hb = ctl ? ctl.handbrake : false;
    const before = vF;

    if (th > 0) {
      if (vF < -0.5) vF = Math.min(0, vF + S.brake * th * dt);                     // braking out of reverse
      else { const k = Math.max(0, 1 - (vF / S.max) ** 2); vF += S.accel * th * k * dt; }
    }
    if (br > 0) {
      if (vF > 0.5) vF = Math.max(0, vF - S.brake * br * dt);
      else if (th === 0) vF = Math.max(-S.rev, vF - S.accel * 0.6 * br * dt);       // reverse
    }
    if (!ctl) vF *= Math.exp(-2.5 * dt);                                            // parked: hand brake on
    if (hb) vF -= Math.sign(vF) * Math.min(Math.abs(vF), S.brake * 0.35 * dt);
    // rolling resistance and air drag
    vF -= Math.sign(vF) * Math.min(Math.abs(vF), (0.35 + 0.0009 * vF * vF * (S.mass < 3000 ? 1 : 0.6)) * dt * (th > 0 ? 0.4 : 1));

    // steering: wheels turn toward the stick, less at speed
    const spd = Math.abs(vF);
    const want = (ctl ? ctl.steer : 0) * S.steerMax / (1 + spd * 0.035);
    this.steer += (want - this.steer) * Math.min(1, dt * (S.mass > 5000 ? 4 : 8));
    let yawT = (vF * Math.tan(this.steer)) / S.wheelbase;
    const latMax = S.lat * (hb ? 1.7 : 1);
    const yawMax = latMax / Math.max(spd, 1.5);
    yawT = Math.max(-yawMax, Math.min(yawMax, yawT));
    if (hb && spd > 6) yawT *= 1.35;
    this.yaw += (yawT - this.yaw) * Math.min(1, dt * (hb ? 4 : 9));

    // sideways grip (low on the handbrake: drift)
    const grip = hb ? S.grip * 0.12 : S.grip;
    vL *= Math.exp(-grip * dt);
    this.slip = Math.abs(vL);

    this.vx = fx * vF + lx * vL; this.vz = fz * vF + lz * vL;
    this.heading += this.yaw * dt;
    this.pos.x += this.vx * dt; this.pos.z += this.vz * dt;
    this.speed = vF;
    this.throttle = th; this.braking = br > 0 && vF > 0.5 || hb;

    // body lean: nose dives under braking, squats when accelerating, leans out in turns
    const acc = (vF - before) / Math.max(dt, 1e-4);
    const soft = S.mass > 5000 ? 0.004 : 0.008;
    this.pitch += (Math.max(-0.07, Math.min(0.07, acc * soft)) - this.pitch) * Math.min(1, dt * 6);
    this.roll += (Math.max(-0.08, Math.min(0.08, -this.yaw * vF * soft * 0.9)) - this.roll) * Math.min(1, dt * 6);
  }

  /** Wheels, lights and the model's place in the world. */
  sync(dt = 0) {
    const P = this.parts;
    const gy = groundHeight(this.pos.x, this.pos.z);
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 14 || 1);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    P.body.rotation.x = -this.pitch; P.body.rotation.z = this.roll;
    for (const w of P.wheels) {
      w.spin.rotation.x += (this.speed * dt) / w.R;
      if (w.front) w.pivot.rotation.y = this.steer * 1.2;
    }
    if (P.brake) P.brake.emissiveIntensity = this.braking ? 2.4 : this.speed < -0.3 ? 1.2 : 0.35;
    if (P.bar) {
      this.flash += dt;
      const on = this.siren > 0;
      const ph = Math.floor(this.flash * 7) % 4;
      P.bar[0].emissiveIntensity = on && (ph === 0 || ph === 1) ? 6 : 0.15;
      P.bar[1].emissiveIntensity = on && (ph === 2 || ph === 3) ? 6 : 0.15;
    }
  }

  /** World position of the driver's door (left side), for hopping in and out. */
  doorPoint(side = 1) {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const out = this.spec.width / 2 + 0.9, fwd = this.type === 'fire' ? 3.4 : this.spec.length * 0.08;
    return new THREE.Vector3(this.pos.x + lx * out * side + fx * fwd, 0, this.pos.z + lz * out * side + fz * fwd);
  }

  /** Put it back on the road, stopped, at the nearest road (R). */
  resetTo(x, z, heading) { this.pos.set(x, groundHeight(x, z), z); this.heading = heading; this.vx = this.vz = this.yaw = this.steer = 0; this.speed = 0; }
}

// ---------- collisions: vehicles against the city and each other
function pushCircle(cx, cz, r) {
  // returns the total push-out { x, z } for a circle against all static colliders
  let px = 0, pz = 0;
  for (const b of colliders.boxes) {
    if (cx + r < b.x0 || cx - r > b.x1 || cz + r < b.z0 || cz - r > b.z1) continue;
    const qx = Math.max(b.x0, Math.min(b.x1, cx)), qz = Math.max(b.z0, Math.min(b.z1, cz));
    let dx = cx - qx, dz = cz - qz; const d = Math.hypot(dx, dz);
    if (d > 1e-4) { if (d < r) { px += (dx / d) * (r - d); pz += (dz / d) * (r - d); } }
    else {
      // centre inside the box: out the nearest side
      const e = [cx - b.x0, b.x1 - cx, cz - b.z0, b.z1 - cz]; const m = Math.min(...e);
      if (m === e[0]) px -= m + r; else if (m === e[1]) px += m + r; else if (m === e[2]) pz -= m + r; else pz += m + r;
    }
  }
  for (const c of colliders.circles) {
    const dx = cx - c.x, dz = cz - c.z, d = Math.hypot(dx, dz), rr = r + c.r;
    if (d < rr && d > 1e-4) { px += (dx / d) * (rr - d); pz += (dz / d) * (rr - d); }
  }
  return [px, pz];
}

export function collideStatic(v) {
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  let tx = 0, tz = 0, hits = 0;
  for (const off of v.circles) {
    const [px, pz] = pushCircle(v.pos.x + fx * off, v.pos.z + fz * off, v.radius);
    if (px || pz) {
      tx += px; tz += pz; hits++;
      // a hit off the centre line turns the vehicle a little
      v.yaw += (off * (fx * pz - fz * px)) * -0.6;
    }
  }
  if (!hits) return;
  tx /= hits; tz /= hits;
  v.pos.x += tx; v.pos.z += tz;
  const d = Math.hypot(tx, tz); const nx = tx / d, nz = tz / d;
  const vn = v.vx * nx + v.vz * nz;
  if (vn < 0) {
    v.vx -= 1.25 * vn * nx; v.vz -= 1.25 * vn * nz;
    v.vx *= 0.85; v.vz *= 0.85;
    v.lastHit = Math.max(v.lastHit, -vn);
  }
}

/** Person (a circle) against the city: returns the pushed position. */
export function collidePoint(x, z, r) {
  const [px, pz] = pushCircle(x, z, r);
  return [x + px, z + pz];
}

export function collideVehicles(list) {
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const A = list[a], B = list[b];
    const reach = (A.spec.length + B.spec.length) / 2;
    if (Math.abs(A.pos.x - B.pos.x) > reach || Math.abs(A.pos.z - B.pos.z) > reach) continue;
    const afx = Math.sin(A.heading), afz = Math.cos(A.heading), bfx = Math.sin(B.heading), bfz = Math.cos(B.heading);
    let best = null;
    for (const oa of A.circles) for (const ob of B.circles) {
      const ax = A.pos.x + afx * oa, az = A.pos.z + afz * oa, bx2 = B.pos.x + bfx * ob, bz = B.pos.z + bfz * ob;
      const dx = ax - bx2, dz = az - bz, d = Math.hypot(dx, dz), rr = A.radius + B.radius;
      if (d < rr && d > 1e-4 && (!best || rr - d > best.p)) best = { p: rr - d, nx: dx / d, nz: dz / d };
    }
    if (!best) continue;
    const { p, nx, nz } = best;
    const ma = A.spec.mass, mb = B.spec.mass, ka = mb / (ma + mb), kb = ma / (ma + mb);
    A.pos.x += nx * p * ka; A.pos.z += nz * p * ka;
    B.pos.x -= nx * p * kb; B.pos.z -= nz * p * kb;
    const rv = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
    if (rv < 0) {
      const j = -(1 + 0.3) * rv / (1 / ma + 1 / mb);
      A.vx += (j / ma) * nx; A.vz += (j / ma) * nz;
      B.vx -= (j / mb) * nx; B.vz -= (j / mb) * nz;
      A.lastHit = Math.max(A.lastHit, -rv); B.lastHit = Math.max(B.lastHit, -rv);
      // spin a bit when hit
      B.yaw += (Math.random() - 0.5) * Math.min(2, -rv * 0.08) * (ma / (ma + mb));
      A.yaw += (Math.random() - 0.5) * Math.min(2, -rv * 0.08) * (mb / (ma + mb));
    }
  }
}
