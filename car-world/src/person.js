// You on foot: a simple low-poly person (built in code) who walks and runs around the map, climbs into
// any vehicle, sits on the motorcycle and tractor, and flies the wingsuit (with a parachute) after
// jumping out of a helicopter. Faces +z; the origin is between the feet.
import * as THREE from 'three';
import { groundHeight, EDGE } from './layout.js?v=e43dc6c';
import { pushCircle, floorUnder, topNear } from './collide.js?v=e43dc6c';

const G = 9.81;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Person {
  constructor(scene, { shirt = 0xe5383b, pants = 0x2b3a55, skin = 0xe0ac85, hair = 0x4a2f1b } = {}) {
    this.scene = scene;
    const m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
    const root = this.group = new THREE.Group();
    const g = this.body = new THREE.Group(); root.add(g);      // (tilted when flying)
    const part = (geo, mat, x, y, z, p = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    this.legs = [];
    for (const s of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.13, 0.86, 0); g.add(hip);
      part(new THREE.BoxGeometry(0.2, 0.8, 0.22), m(pants), 0, -0.4, 0, hip);
      part(new THREE.BoxGeometry(0.22, 0.12, 0.32), m(0x222222), 0, -0.82, 0.05, hip);
      this.legs.push(hip);
    }
    part(new THREE.BoxGeometry(0.5, 0.62, 0.3), m(shirt), 0, 1.18, 0);
    this.arms = [];
    for (const s of [1, -1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.33, 1.44, 0); g.add(sh);
      part(new THREE.BoxGeometry(0.15, 0.62, 0.17), m(shirt), 0, -0.28, 0, sh);
      part(new THREE.BoxGeometry(0.13, 0.14, 0.14), m(skin), 0, -0.64, 0, sh);
      this.arms.push(sh);
    }
    part(new THREE.BoxGeometry(0.14, 0.1, 0.14), m(skin), 0, 1.53, 0);
    part(new THREE.BoxGeometry(0.34, 0.36, 0.32), m(skin), 0, 1.76, 0);
    part(new THREE.BoxGeometry(0.36, 0.12, 0.34), m(hair), 0, 1.96, -0.01);
    part(new THREE.BoxGeometry(0.36, 0.22, 0.08), m(hair), 0, 1.86, -0.16);
    for (const s of [1, -1]) part(new THREE.BoxGeometry(0.05, 0.05, 0.02), m(0x111111), s * 0.08, 1.79, 0.165);
    // wingsuit fabric: between each arm and the body, and between the legs
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xff8a1f, side: THREE.DoubleSide, roughness: 0.6 });
    const wg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.25, 1.44, 0), new THREE.Vector3(0.95, 1.3, 0), new THREE.Vector3(0.2, 0.86, 0),
      new THREE.Vector3(-0.25, 1.44, 0), new THREE.Vector3(-0.2, 0.86, 0), new THREE.Vector3(-0.95, 1.3, 0),
      new THREE.Vector3(0.15, 0.86, 0), new THREE.Vector3(-0.15, 0.86, 0), new THREE.Vector3(0.34, 0.06, 0),
      new THREE.Vector3(-0.15, 0.86, 0), new THREE.Vector3(-0.34, 0.06, 0), new THREE.Vector3(0.34, 0.06, 0),
    ]);
    wg.computeVertexNormals();
    this.wings = new THREE.Mesh(wg, wingMat); this.wings.visible = false; g.add(this.wings);
    scene.add(root);
    this.pos = new THREE.Vector3();
    this.facing = 0; this.speed = 0; this.phase = 0; this.vy = 0;
    this.pose = 'walk';
    this.mode = 'walk';           // walk | ride (seated on a vehicle) | fly
  }

  place(x, z, facing, y) {
    this.pos.set(x, y ?? groundHeight(x, z), z); this.facing = facing; this.speed = 0; this.vy = 0;
    this.sync(0);
  }
  show(on) { this.group.visible = on; }

  /** Sit on a vehicle (motorcycle, tractor): the person rides along in the seat. */
  sitOn(vehicle) {
    const s = vehicle.parts.seat;
    this.mode = 'ride';
    vehicle.parts.body.add(this.group);
    this.group.position.set(s.x, s.y, s.z); this.group.rotation.set(0, 0, 0);
    this.setPose(s.pose);
    this.show(true);
  }
  /** Back in the world (after riding). */
  unseat() { this.scene.add(this.group); this.mode = 'walk'; this.setPose('walk'); }

  setPose(p) {
    if (this.model) { const mine = p === 'walk'; this.model.visible = mine; this.body.visible = !mine; }
    this.pose = p;
    const [l0, l1] = this.legs, [a0, a1] = this.arms;
    for (const o of [l0, l1, a0, a1]) o.rotation.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0);
    this.wings.visible = false;
    if (this.canopy) this.canopy.visible = false;
    if (p === 'sit') { l0.rotation.x = l1.rotation.x = -1.45; a0.rotation.x = a1.rotation.x = -0.9; }
    if (p === 'moto') { l0.rotation.x = l1.rotation.x = -1.2; l0.rotation.z = 0.25; l1.rotation.z = -0.25; a0.rotation.x = a1.rotation.x = -1.15; this.body.rotation.x = 0.35; }
    if (p === 'fly') { a0.rotation.z = 1.3; a1.rotation.z = -1.3; l0.rotation.z = 0.25; l1.rotation.z = -0.25; this.wings.visible = true; }
    if (p === 'chute') { a0.rotation.z = 2.7; a1.rotation.z = -2.7; this._canopy(true); }
  }

  // ---------------- walking (and falling off things)
  /** moveX / moveY from the stick (up = away from the camera); camYaw turns them into a world direction. */
  update(dt, moveX, moveY, run, camYaw) {
    const len = Math.min(1, Math.hypot(moveX, moveY));
    // as quick as the plaza characters: a run all the time (8.2 m/s), a sprint with Shift
    const want = len > 0.05 ? (run ? 10 : 8.2) * len : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 8);
    if (len > 0.05) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      const dx = fx * moveY + rx * moveX, dz = fz * moveY + rz * moveX;
      this.facing += wrap(Math.atan2(dx, dz) - this.facing) * Math.min(1, dt * 12);
    }
    this.pos.x += Math.sin(this.facing) * this.speed * dt;
    this.pos.z += Math.cos(this.facing) * this.speed * dt;
    const [px, pz] = pushCircle(this.pos.x, this.pos.z, 0.35, this.pos.y);
    this.pos.x += px; this.pos.z += pz;
    // stand on whatever is under you (the ground, a sidewalk, a roof); walk off an edge and you drop
    const floor = floorUnder(this.pos.x, this.pos.z, this.pos.y, groundHeight(this.pos.x, this.pos.z));
    if (this.pos.y > floor + 0.4 || this.vy > 0) {
      this.vy -= G * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= floor) { this.pos.y = floor; this.vy = 0; }
    } else { this.pos.y += (floor - this.pos.y) * Math.min(1, dt * 20); this.vy = 0; }
    this.sync(dt);
  }

  // ---------------- your plaza character
  /** Walk around as your own Avatar World character (a .glb with Idle / Walk / Run clips). The built-in
   *  figure still sits on motorcycles and tractors and flies the wingsuit (those poses need their own shapes). */
  async useModel(url) {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const g = await new GLTFLoader().loadAsync(url);
      const find = (n) => g.animations.find((a) => a.name.toLowerCase() === n) || g.animations.find((a) => a.name.toLowerCase().includes(n));
      if (!find('walk')) throw new Error('no walk animation');
      const model = g.scene;
      const box = new THREE.Box3().setFromObject(model), h = box.max.y - box.min.y || 1.8;
      const k = 1.8 / h; model.scale.setScalar(k); model.position.y = -box.min.y * k;
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const mixer = new THREE.AnimationMixer(model);
      const act = (n) => { const c = find(n); if (!c) return null; const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); return a; };
      this.moves = { idle: act('idle'), walk: act('walk'), run: act('run') };
      this.weights = { idle: 1, walk: 0, run: 0 };
      this.mixer = mixer; this.model = model;
      this.group.add(model);
      this.setPose(this.pose);
    } catch (e) { console.warn('Plaza character: using the built-in figure', e); }
  }

  sync(dt) {
    if (this.mode === 'ride') return;
    this.group.position.copy(this.pos);
    if (this.mode === 'fly') return;
    this.group.rotation.set(0, this.facing, 0);
    if (this.model && this.pose === 'walk') {
      // blend idle / walk / run by speed, like the plaza
      const want = this.speed < 0.25 ? 'idle' : this.speed < 6 ? 'walk' : 'run';
      for (const k of ['idle', 'walk', 'run']) {
        const a = this.moves[k]; if (!a) continue;
        this.weights[k] = k === want ? Math.min(1, this.weights[k] + dt * 5) : Math.max(0, this.weights[k] - dt * 5);
        a.setEffectiveWeight(this.weights[k]);
      }
      if (this.moves.walk) this.moves.walk.timeScale = Math.min(1.6, Math.max(0.8, this.speed / 5.3));
      if (this.moves.run) this.moves.run.timeScale = Math.min(1.5, Math.max(1, this.speed / 8.2));
      this.mixer.update(dt);
      return;
    }
    this.phase += dt * (2 + this.speed * 1.7);
    const swing = Math.min(0.9, this.speed * 0.17) * Math.sin(this.phase);
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.9; this.arms[1].rotation.x = swing * 0.9;
    this.group.position.y += Math.abs(Math.cos(this.phase)) * Math.min(0.08, this.speed * 0.012);
  }

  // ---------------- wingsuit and parachute
  /** Out of the helicopter door: start gliding. */
  startFlying(pos, heading, speed) {
    this.mode = 'fly';
    this.pos.copy(pos); this.flyYaw = heading; this.flySpeed = speed; this.flyGamma = 0.5; this.flyBank = 0;
    this.vel = new THREE.Vector3(Math.sin(heading) * speed, -speed * 0.3, Math.cos(heading) * speed);
    this.chute = false; this.flyDist = 0;
    this.setPose('fly');
  }

  /**
   * One step of flight. c: { pitch (+1 = dive, -1 = flare), steer (+1 = left), pull (pressed: open the
   * parachute) }. Returns an event: 'chute' when it opens, 'land' when you touch down, or null.
   */
  fly(dt, c) {
    const ground = () => floorUnder(this.pos.x, this.pos.z, this.pos.y, groundHeight(this.pos.x, this.pos.z));
    let ev = null;
    const alt = this.pos.y - ground();
    if (c.pull && !this.chute && alt > 1) { this._openChute(); ev = 'chute'; }
    if (!this.chute && alt < 15.24 && this.vel.y < 0) { this._openChute(); ev = 'chute'; }   // opens by itself at 50 ft
    if (this.chute) {
      // under the canopy: slow to a gentle glide, steer with ← →
      this.flyYaw += (c.steer || 0) * 0.9 * dt;
      this.flyBank = damp(this.flyBank, c.steer || 0, 3, dt);
      const h = damp(Math.hypot(this.vel.x, this.vel.z), 8, 1.8, dt);
      this.vel.set(Math.sin(this.flyYaw) * h, damp(this.vel.y, -4, 4, dt), Math.cos(this.flyYaw) * h);
      this.canopyT = Math.min(1, (this.canopyT || 0) + dt / 0.7);
      const e = this.canopyT * this.canopyT * (3 - 2 * this.canopyT);
      this.canopy.scale.set(0.15 + 0.85 * e, 0.3 + 0.7 * e, 0.3 + 0.7 * e);
    } else {
      const fast = Math.min(1, Math.max(0, (this.flySpeed - 18) / 14));
      let gWant = c.pitch > 0 ? 0.95 : c.pitch < 0 ? -0.28 * fast + 0.12 * (1 - fast) : 0.41;
      if (this.flySpeed < 13) gWant = Math.max(gWant, 0.55 + (13 - this.flySpeed) * 0.05);   // stalling: nose drops
      this.flyGamma = damp(this.flyGamma, gWant, 1.6, dt);
      this.flyBank = damp(this.flyBank, c.steer || 0, 3, dt);
      this.flyYaw += this.flyBank * 1.05 * dt;
      this.flySpeed += (G * Math.sin(this.flyGamma) - 0.0042 * this.flySpeed * this.flySpeed) * dt;
      this.flySpeed = Math.max(8, Math.min(48, this.flySpeed));
      const cg = Math.cos(this.flyGamma), sg = Math.sin(this.flyGamma);
      this.vel.set(Math.sin(this.flyYaw) * cg * this.flySpeed, -sg * this.flySpeed, Math.cos(this.flyYaw) * cg * this.flySpeed);
      // near the edge of the map, ease back toward the middle
      const M = EDGE - 80;
      if (Math.abs(this.pos.x) > M || Math.abs(this.pos.z) > M) this.flyYaw += wrap(Math.atan2(-this.pos.x, -this.pos.z) - this.flyYaw) * 1.2 * dt;
    }
    this.pos.addScaledVector(this.vel, dt);
    this.flyDist += Math.hypot(this.vel.x, this.vel.z) * dt;
    // buildings: no crashing in this game. Bump off the wall and the parachute opens.
    const [px, pz] = pushCircle(this.pos.x, this.pos.z, 0.6, this.pos.y, 0);
    if (px || pz) {
      this.pos.x += px * 1.5; this.pos.z += pz * 1.5;
      const n = Math.hypot(px, pz); const nx = px / n, nz = pz / n, vn = this.vel.x * nx + this.vel.z * nz;
      if (vn < 0) { this.vel.x -= 1.5 * vn * nx; this.vel.z -= 1.5 * vn * nz; }
      this.flyYaw = Math.atan2(this.vel.x, this.vel.z);
      if (!this.chute) { this._openChute(); ev = 'chute'; }
    }
    // touch down
    const f = ground();
    if (this.pos.y <= f + 0.05) {
      this.pos.y = f;
      this.mode = 'walk'; this.chute = false; this.setPose('walk');
      this.facing = this.flyYaw; this.speed = Math.min(4, Math.hypot(this.vel.x, this.vel.z)); this.vy = 0;
      this.sync(0);
      return 'land';
    }
    this._orient();
    return ev;
  }

  _orient() {
    const r = this.group;
    r.position.copy(this.pos);
    if (this.chute) {
      r.rotation.set(0, this.flyYaw, -this.flyBank * 0.25, 'YXZ');
      this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0);
    } else {
      // lying face down, head first, tipped down by the glide angle and banked into turns
      r.rotation.set(0, this.flyYaw, -this.flyBank * 0.6, 'YXZ');
      this.body.rotation.set(Math.PI / 2 + this.flyGamma * 0.6, 0, 0);
      this.body.position.set(0, 1.0, -0.9);
    }
  }

  _openChute() { this.chute = true; this.setPose('chute'); this.canopyT = 0; this.flySpeed = Math.hypot(this.vel.x, this.vel.z); }

  _canopy(on) {
    if (!this.canopy) {
      const g = new THREE.Group(), R = 4.2, n = 7;
      const cA = new THREE.MeshStandardMaterial({ color: 0xff8a1f, side: THREE.DoubleSide, flatShading: true, roughness: 0.6 });
      const cB = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, side: THREE.DoubleSide, flatShading: true, roughness: 0.6 });
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = -0.75 + 1.5 * i / (n - 1);
        // cells run across your shoulders (along x), so the canopy's wide side faces forward
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 2.3), i % 2 ? cB : cA);
        cell.position.set(R * Math.sin(a), R * Math.cos(a) - R, 0); cell.rotation.z = -a; cell.castShadow = true;
        g.add(cell);
        for (const z of [-0.9, 0.9]) pts.push(new THREE.Vector3(R * Math.sin(a), R * Math.cos(a) - R - 0.16, z), new THREE.Vector3(Math.sign(a || 0.001) * 0.22, -3.25, 0));
      }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x333333 })));
      g.position.set(0, 1.45 + 3.25, 0);
      this.body.add(g);
      this.canopy = g;
    }
    this.canopy.visible = on;
  }
}

/** How high the tallest thing is near (x, z) (for the minimap and the helicopter). */
export { topNear };
