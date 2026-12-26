// You on foot: a person (built in code) who walks and runs around the map, climbs into
// any vehicle, sits on the motorcycle and tractor, and flies the wingsuit (with a parachute) after
// jumping out of a helicopter. Faces +z; the origin is between the feet.
import * as THREE from 'three';
import { groundHeight, EDGE } from './layout.js?v=3cf7831';
import { pushCircle, floorUnder, topNear } from './collide.js?v=3cf7831';

const G = 9.81;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Rounded shapes for the figure, made once and shared. Each row: [y, half width, half depth, z, x]. */
let SH = null;
function shapes() {
  if (SH) return SH;
  const loft = (rows, { e = 1, n = 18 } = {}) => {
    const P = [], I = [], R = [], C = new THREE.CatmullRomCurve3(rows.map((r) => new THREE.Vector3(r[0], r[1], r[2])), false, 'centripetal'), C2 = new THREE.CatmullRomCurve3(rows.map((r) => new THREE.Vector3(r[0], r[3] || 0, r[4] || 0)), false, 'centripetal'), K = rows.length * 3;
    for (let k = 0; k <= K; k++) { const a = C.getPoint(k / K), b = C2.getPoint(k / K); R.push([a.x, Math.max(0.001, a.y), Math.max(0.001, a.z), b.y, b.z]); }
    for (const [y, w, d, z, x] of R) for (let j = 0; j <= n; j++) { const t = j / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); P.push(x + w * Math.sign(c) * Math.abs(c) ** e, y, z + d * Math.sign(s) * Math.abs(s) ** e); }
    for (let k = 0; k < K; k++) for (let j = 0; j < n; j++) { const a = k * (n + 1) + j, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    if (rows[0][0] > rows[rows.length - 1][0]) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const N = g.attributes.normal; for (let k = 0; k <= K; k++) { const a = k * (n + 1), b = a + n, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
    return g;
  };
  const ball = (x, y, z, X = 0, Y = 0, Z = 0) => new THREE.SphereGeometry(1, 20, 14).scale(x, y, z).translate(X, Y, Z);
  const headRows = [[-0.005, 0.02, 0.02, 0.04], [0.004, 0.045, 0.05, 0.032], [0.035, 0.066, 0.078, 0.014], [0.08, 0.084, 0.092, 0.003], [0.13, 0.095, 0.1, -0.002], [0.18, 0.096, 0.101, -0.006], [0.225, 0.078, 0.084, -0.008], [0.25, 0.04, 0.045, -0.008], [0.256, 0.002, 0.002, -0.008]];
  const hair = new THREE.SphereGeometry(1, 36, 24), p = hair.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const front = Math.max(0, z), line = z > 0.15 ? 0.36 + 0.08 * Math.sin(x * 9) : z > -0.25 ? 0.02 : -0.55, k = Math.max(0, Math.min(1, (y - line) * 7)), tuft = 1 + 0.035 * Math.sin(x * 17 + z * 5) + 0.02 * Math.sin(z * 23 + x * 9), r = (0.86 + 0.26 * k) * (k > 0 ? tuft : 1); p.setXYZ(i, x * 0.099 * r, 0.147 + y * 0.114 * r + 0.012 * k * front, -0.008 + z * 0.104 * r); }
  hair.computeVertexNormals();
  SH = {
    torso: loft([[0.93, 0.158, 0.105], [1.02, 0.155, 0.104], [1.14, 0.162, 0.108], [1.26, 0.188, 0.118, 0.004], [1.35, 0.208, 0.112, 0.002], [1.42, 0.192, 0.092, -0.004], [1.475, 0.1, 0.072, -0.004], [1.49, 0.062, 0.06, 0]], { e: 0.86, n: 26 }),
    hips: loft([[0.8, 0.1, 0.075], [0.84, 0.152, 0.1], [0.92, 0.163, 0.108], [0.97, 0.156, 0.103]], { e: 0.85, n: 24 }), belt: loft([[0.945, 0.161, 0.108], [0.95, 0.164, 0.111], [0.975, 0.163, 0.11], [0.98, 0.158, 0.106]], { e: 0.86, n: 24 }),
    collar: new THREE.TorusGeometry(0.064, 0.0095, 8, 28).rotateX(Math.PI / 2 + 0.12).translate(0, 1.487, 0.002), neck: loft([[1.42, 0.06, 0.06], [1.5, 0.05, 0.052], [1.6, 0.049, 0.055, 0.004]]),
    thigh: loft([[0.05, 0.06, 0.07], [0, 0.088, 0.098], [-0.1, 0.09, 0.098], [-0.28, 0.074, 0.078], [-0.41, 0.064, 0.068], [-0.45, 0.045, 0.05]]), shin: loft([[0.05, 0.045, 0.05], [0.01, 0.064, 0.067, 0.002], [-0.1, 0.064, 0.07, -0.008], [-0.25, 0.057, 0.06, -0.004], [-0.4, 0.06, 0.068, 0.004], [-0.415, 0.054, 0.06, 0.004]]),
    shoe: loft([[-0.455, 0.05, 0.13, 0.05], [-0.44, 0.053, 0.134, 0.052], [-0.415, 0.05, 0.12, 0.042], [-0.39, 0.047, 0.085, 0.016], [-0.36, 0.042, 0.052, -0.004]], { e: 0.8 }), sole: loft([[-0.47, 0.05, 0.13, 0.05], [-0.468, 0.056, 0.14, 0.052], [-0.445, 0.057, 0.141, 0.052], [-0.44, 0.05, 0.13, 0.052]], { e: 0.8 }),
    sleeve: loft([[0.066, 0.004, 0.004, 0, 0], [0.056, 0.034, 0.036], [0.03, 0.058, 0.062], [-0.02, 0.068, 0.071], [-0.12, 0.066, 0.068], [-0.19, 0.066, 0.068], [-0.192, 0.05, 0.05]]), cuff: loft([[-0.176, 0.067, 0.069], [-0.18, 0.069, 0.071], [-0.195, 0.069, 0.071], [-0.2, 0.064, 0.066]]), upper: loft([[-0.1, 0.045, 0.048], [-0.2, 0.043, 0.046], [-0.3, 0.038, 0.04, 0, 0.01], [-0.32, 0.02, 0.02, 0, 0.01]]),
    fore: loft([[0.03, 0.03, 0.03], [0, 0.039, 0.042], [-0.08, 0.04, 0.043], [-0.2, 0.028, 0.032], [-0.26, 0.024, 0.031]]),
    hand: loft([[-0.25, 0.022, 0.03], [-0.29, 0.02, 0.042, 0.002], [-0.34, 0.018, 0.043, 0.002], [-0.39, 0.016, 0.036, 0.006], [-0.42, 0.01, 0.024, 0.01], [-0.425, 0.002, 0.004, 0.01]]),
    head: loft(headRows, { n: 30 }), hair, ear: ball(0.012, 0.028, 0.018), nose: loft([[0.072, 0.004, 0.003, 0.1], [0.08, 0.015, 0.02, 0.1], [0.1, 0.011, 0.016, 0.098], [0.13, 0.007, 0.009, 0.095], [0.145, 0.003, 0.003, 0.092]]), mouth: ball(0.027, 0.0055, 0.008, 0, 0.046, 0.086), eye: ball(0.0165, 0.0115, 0.012), iris: ball(0.0085, 0.0095, 0.004), brow: ball(0.021, 0.004, 0.006),
  };
  for (const k in SH) SH[k].userData.solid = true;      // (a crash doesn't bend the people)
  return SH;
}

export class Person {
  constructor(scene, { shirt = 0xe5383b, pants = 0x2b3a55, skin = 0xe0ac85, hair = 0x4a2f1b } = {}) {
    this.scene = scene;
    const m = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const M = { shirt: m(shirt), pants: m(pants, 0.9), skin: m(skin, 0.62), hair: m(hair, 0.7), shoe: m(0xe8e8e6, 0.6), sole: m(0x2a2a2c, 0.8), white: m(0xf6f4ef, 0.25), iris: m(0x3b2413, 0.2), lip: m(new THREE.Color(skin).multiply(new THREE.Color(0.82, 0.55, 0.52)).getHex(), 0.6), belt: m(0x1c1714, 0.6), trim: m(new THREE.Color(shirt).multiplyScalar(0.55).getHex()) };
    const root = this.group = new THREE.Group();
    const g = this.body = new THREE.Group(); root.add(g);      // (tilted when flying)
    const part = (geo, mat, x = 0, y = 0, z = 0, p = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    const S = shapes();
    this.legs = []; this.knees = []; this.arms = []; this.elbows = [];
    for (const s of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.88, 0); g.add(hip); part(S.thigh, M.pants, 0, 0, 0, hip);
      const knee = new THREE.Group(); knee.position.set(0, -0.41, 0); hip.add(knee); part(S.shin, M.pants, 0, 0, 0, knee); part(S.shoe, M.shoe, 0, 0, 0, knee); part(S.sole, M.sole, 0, 0, 0, knee);
      this.legs.push(hip); this.knees.push(knee);
    }
    part(S.torso, M.shirt); part(S.hips, M.pants); part(S.belt, M.belt); part(S.collar, M.trim); part(S.neck, M.skin);
    for (const s of [1, -1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.198, 1.392, -0.002); g.add(sh); part(S.sleeve, M.shirt, 0, 0, 0, sh); part(S.cuff, M.trim, 0, 0, 0, sh); part(S.upper, M.skin, 0, 0, 0, sh);
      const el = new THREE.Group(); el.position.set(s * 0.02, -0.28, 0); sh.add(el); part(S.fore, M.skin, 0, 0, 0, el); const h = part(S.hand, M.skin, 0, 0, 0, el); h.scale.x = s;
      this.arms.push(sh); this.elbows.push(el);
    }
    const head = this.head = new THREE.Group(); head.position.set(0, 1.545, 0.01); head.scale.setScalar(1.12); g.add(head);
    part(S.head, M.skin, 0, 0, 0, head); part(S.hair, M.hair, 0, 0, 0, head); part(S.nose, M.skin, 0, 0, 0, head); part(S.mouth, M.lip, 0, 0, 0, head);
    for (const s of [1, -1]) { part(S.ear, M.skin, s * 0.098, 0.115, -0.008, head); part(S.eye, M.white, s * 0.038, 0.135, 0.086, head); part(S.iris, M.iris, s * 0.037, 0.135, 0.0985, head); const bw = part(S.brow, M.hair, s * 0.04, 0.166, 0.096, head); bw.rotation.z = -s * 0.1; }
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
    scene.add(root); root.userData.mover = true;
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
    this.group.position.set(s.x, s.y, s.z); this.group.rotation.set(s.lean || 0, 0, 0); this.group.scale.setScalar(s.scale || 1);
    this.setPose(s.pose);
    this.show(true);
  }
  /** Back in the world (after riding). */
  unseat() { this.scene.add(this.group); this.group.scale.setScalar(1); this.group.rotation.set(0, 0, 0); this.mode = 'walk'; this.setPose('walk'); }

  setPose(p) {
    if (this.model) { const mine = p === 'walk'; this.model.visible = mine; this.body.visible = !mine; }
    this.pose = p;
    const [l0, l1] = this.legs, [a0, a1] = this.arms;
    for (const o of [l0, l1, a0, a1, ...this.knees, ...this.elbows]) o.rotation.set(0, 0, 0);
    a0.rotation.z = 0.09; a1.rotation.z = -0.09; const bend = (k, e) => { this.knees[0].rotation.x = this.knees[1].rotation.x = k; this.elbows[0].rotation.x = this.elbows[1].rotation.x = -e; }; bend(0, 0.18);
    this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0);
    this.wings.visible = false;
    if (this.canopy) this.canopy.visible = false;
    if (p === 'sit') { l0.rotation.x = l1.rotation.x = -1.45; a0.rotation.x = a1.rotation.x = -0.55; bend(1.4, 0.75); }
    if (p === 'drive') { l0.rotation.x = l1.rotation.x = -1.3; a0.rotation.x = a1.rotation.x = -0.75; a0.rotation.z = -0.1; a1.rotation.z = 0.1; bend(0.7, 0.75); this.head.rotation.x = 0.3; } else this.head.rotation.x = 0;       // (leaning back in a low seat, eyes on the road)
    if (p === 'moto') { l0.rotation.x = l1.rotation.x = -1.2; l0.rotation.z = 0.25; l1.rotation.z = -0.25; a0.rotation.x = a1.rotation.x = -1.15; bend(1.5, 0.35); this.body.rotation.x = 0.35; }
    if (p === 'fly') { a0.rotation.z = 1.3; a1.rotation.z = -1.3; l0.rotation.z = 0.25; l1.rotation.z = -0.25; this.wings.visible = true; }
    if (p === 'chute') { a0.rotation.z = 2.7; a1.rotation.z = -2.7; this._canopy(true); }
  }

  // ---------------- walking (and falling off things)
  /** moveX / moveY from the stick (up = away from the camera); camYaw turns them into a world direction. */
  update(dt, moveX, moveY, run, camYaw) {
    const len = Math.min(1, Math.hypot(moveX, moveY));
    // as quick as the plaza characters: a run all the time (8.2 m/s), a sprint with Shift
    const want = len > 0.05 ? (this.indoors ? (run ? 4.2 : 2.9) : run ? 10 : 8.2) * len : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 8);
    if (len > 0.05) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      const dx = fx * moveY + rx * moveX, dz = fz * moveY + rz * moveX;
      this.facing += wrap(Math.atan2(dx, dz) - this.facing) * Math.min(1, dt * 12);
    }
    this.pos.x += Math.sin(this.facing) * this.speed * dt;
    this.pos.z += Math.cos(this.facing) * this.speed * dt;
    const [px, pz] = pushCircle(this.pos.x, this.pos.z, 0.35, this.pos.y, 0.35, this.skipBox);
    this.pos.x += px; this.pos.z += pz;
    if (this.home) this.home.push(this.pos, 0.27);        // (walls and furniture: homes.js)
    // stand on whatever is under you (the ground, a sidewalk, a roof); walk off an edge and you drop
    let floor = floorUnder(this.pos.x, this.pos.z, this.pos.y, groundHeight(this.pos.x, this.pos.z), 0.6, this.skipBox);
    if (this.home) floor = this.home.floor(this.pos, floor);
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
    const c = Math.cos(this.phase), k = Math.min(1, this.speed / 7); this.knees[0].rotation.x = 0.06 + k * (0.35 + 1.0 * Math.max(0, -c)); this.knees[1].rotation.x = 0.06 + k * (0.35 + 1.0 * Math.max(0, c));
    this.elbows[0].rotation.x = this.elbows[1].rotation.x = -0.18 - k * 1.15; this.body.rotation.x = k * 0.1; this.body.position.y = -0.03 * k;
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
