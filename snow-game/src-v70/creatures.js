// Wildlife: deer, elk and brown bears in the backcountry, a yeti that only comes out at night, and bats in the
// mines. The animals are Meshy models Pierson made (assets/creatures, still meshes: they walk with a bob and a
// sway instead of moving legs). The bats are built in code.
//
//   const creatures = new Creatures(scene, terrain, { low });
//   creatures.update(dt, { pos, vel, speed, onSnowmo, inMine, camera, active, isNight }) -> events
//     { type: 'bear-hit' }                     a bear caught you (the game knocks you down, back to the lodge)
//     { type: 'bump', name }                   you ran into a deer or an elk
//     { type: 'yeti-seen' } / { type: 'yeti-hid' }
//     { type: 'bats' }                         a roost of bats woke up
//
// Behaviour (Pierson's rules, 2026-11-29): deer and elk run away from you; bears chase you if you get close
// and can knock you down (no gore; you go back to the lodge); the yeti is a rare night sighting that runs off
// and hides when you find it, and never attacks.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lightenModel } from './art.js';
import { BACKCOUNTRY, WORLD } from './terrain.js';

const UP = new THREE.Vector3(0, 1, 0);
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// file, height in metres (top of the model, antlers included), collision radius, speeds (m/s), how close you
// can get before it bolts (m; further on a snowmobile)
const KINDS = {
  buck: { file: 'deer', h: 1.7, r: 0.8, walk: 1.2, run: 11, shy: 40, name: 'a deer' },
  doe: { file: 'doe', h: 1.45, r: 0.7, walk: 1.2, run: 11, shy: 40, name: 'a deer' },
  elk: { file: 'elk', h: 2.6, r: 1.2, walk: 1.1, run: 10, shy: 50, name: 'an elk' },
  cow: { file: 'elk_cow', h: 2.1, r: 1.1, walk: 1.1, run: 10, shy: 50, name: 'an elk' },
  bear: { file: 'brown_bear', h: 1.3, r: 1.3, walk: 0.9, run: 10.5, name: 'a bear' },
  yeti: { file: 'yeti', h: 2.7, r: 1.0, walk: 1.0, run: 13, name: 'the yeti' },
};
const BEAR_SEE = 30;          // m: a bear this close comes for you
const BEAR_QUIT = 85;         // m: ...and gives up when you get this far away (or after BEAR_CHASE s)
const BEAR_CHASE = 14;
const BEAR_REACH = 1.9;       // m: caught
const YETI_SPOT = 90;         // m: close enough to count as a sighting (if it's in front of the camera)
const YETI_BOLT = 70;         // m: it runs for the trees
const YETI_CHANCE = 0.35;     // each minute of night in the backcountry without one, the chance it shows up

export class Creatures {
  constructor(scene, terrain, { low = false } = {}) {
    this.scene = scene; this.T = terrain; this.low = low;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.models = null; this.loading = null;
    this.animals = [];
    this.events = [];
    this.yeti = null; this.yetiClock = 0;
    this.forceYeti = new URLSearchParams(location.search).get('yeti') === '1';   // testing: the yeti comes out by day too
    this.bats = new Bats(scene, terrain, low);
    let seed = 7; this.rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }

  // ---------- loading: only once you come near the backcountry (nothing to download or draw before that) ----------
  _load() {
    if (this.loading) return;
    const loader = new GLTFLoader(), files = [...new Set(Object.values(KINDS).map(k => k.file))];
    this.loading = Promise.all(files.map(f => loader.loadAsync(`assets/creatures/${f}.glb`).then((g) => {
      lightenModel(g.scene, 512);      // (low graphics: no detail maps, 512 px; full graphics: as made)
      let mesh = null; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geo.computeBoundingBox(); const b = geo.boundingBox;
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);    // feet on y = 0, centred
      geo.computeBoundingBox();
      const h = geo.boundingBox.max.y;
      return [f, { geo, mat: mesh.material, h, legs: legInfo(geo, h, f === 'yeti') }];
    }).catch((e) => { console.warn('creature model failed to load', f, e); return [f, null]; })))
      .then((list) => { this.models = Object.fromEntries(list); this._populate(); });
  }

  _mesh(kind) {
    const K = KINDS[kind], m = this.models[K.file];
    if (!m) return null;
    // each animal gets its own copy of the material (same textures) so its legs can swing to its own step
    const L = m.legs, U = { uPhase: { value: 0 }, uAmp: { value: 0 }, uTop: { value: L.top }, uSplit: { value: L.split },
      uZF: { value: L.zf }, uZB: { value: L.zb }, uBiped: { value: L.biped ? 1 : 0 } };
    const mat = m.mat.clone();
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uPhase, uAmp, uTop, uSplit, uZF, uZB, uBiped;`).replace('#include <begin_vertex>', `#include <begin_vertex>
// legs: everything below the belly swings from the hip, diagonal pairs together (a trot); the swing fades in
// just below the body so the hips bend instead of tearing
if (transformed.y < uTop && uAmp > 0.001) {
  float left = transformed.x > 0.0 ? 1.0 : -1.0;
  float front = uBiped > 0.5 ? 1.0 : (transformed.z > uSplit ? 1.0 : -1.0);
  float off = (left * front > 0.0) ? 0.0 : 3.14159;
  float w = smoothstep(uTop, uTop * 0.7, transformed.y);
  float a = uAmp * sin(uPhase + off) * w;
  float pz = uBiped > 0.5 ? 0.0 : (front > 0.0 ? uZF : uZB);
  vec2 d = vec2(transformed.z - pz, transformed.y - uTop);
  float c = cos(a), s = sin(a);
  transformed.z = pz + d.x * c - d.y * s;
  transformed.y = uTop + d.x * s + d.y * c;
}`);
    };
    mat.customProgramCacheKey = () => 'creature-legs';
    const o = new THREE.Mesh(m.geo, mat), s = K.h / m.h;
    o.scale.setScalar(s); o.castShadow = !this.low;
    const g = new THREE.Group(); g.add(o); this.group.add(g);
    g.userData.legs = U;
    return g;
  }

  _spot(margin = 60) {
    const B = BACKCOUNTRY, r = this.rng;
    for (let k = 0; k < 40; k++) {
      const x = B.crest + margin + r() * (WORLD.x1 - margin - B.crest - margin), z = B.z0 + margin + r() * (B.z1 - B.z0 - 2 * margin);
      if (!this.T.treeNear(x, z)) return { x, z };
    }
    return { x: B.crest + margin + 40, z: (B.z0 + B.z1) / 2 };
  }

  _add(kind, home, spread = 12) {
    const g = this._mesh(kind); if (!g) return null;
    const r = this.rng, x = home.x + (r() - 0.5) * spread, z = home.z + (r() - 0.5) * spread;
    const a = { kind, K: KINDS[kind], g, home, pos: new THREE.Vector3(x, this.T.terrainHeight(x, z), z), yaw: r() * 6.28, speed: 0, want: 0,
      state: 'graze', t: 1 + r() * 4, phase: r() * 6, target: null, herd: null, cool: 0, chaseT: 0, q: new THREE.Quaternion() };
    this.animals.push(a);
    return a;
  }

  // herds: a buck and his does, a bull elk and his cows, and lone bears (fewer on the Xbox and phones)
  _populate() {
    const L = this.low, herds = [];
    for (let i = 0; i < (L ? 2 : 3); i++) herds.push(['buck', 'doe', L ? 2 : 3]);
    for (let i = 0; i < (L ? 1 : 2); i++) herds.push(['elk', 'cow', L ? 2 : 3]);
    for (const [lead, rest, n] of herds) {
      const home = this._spot(), herd = [];
      const a = this._add(lead, home); if (a) herd.push(a);
      for (let i = 0; i < n; i++) { const b = this._add(rest, home); if (b) herd.push(b); }
      for (const b of herd) b.herd = herd;
    }
    for (let i = 0; i < 2; i++) this._add('bear', this._spot(90), 0);
  }

  // ---------- every frame ----------
  update(dt, P) {
    const ev = this.events; ev.length = 0;
    this.bats.update(dt, P, ev);
    const near = P.active && P.pos.x > BACKCOUNTRY.crest - 160;
    if (near) this._load();
    this.group.visible = !!this.models && P.pos.x > BACKCOUNTRY.crest - 400;
    if (!this.models || !this.group.visible || !P.active) return ev;
    const inBC = P.pos.x > BACKCOUNTRY.crest && !P.inMine;
    for (const a of this.animals) this._animal(a, dt, P, inBC);
    this._yeti(dt, P, inBC);
    return ev;
  }

  _animal(a, dt, P, inBC) {
    const K = a.K, dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    const away = Math.atan2(-dx, dz);         // heading away from you (yaw: 0 = -z, like the riders)
    a.cool = Math.max(0, a.cool - dt);
    if (d > 700 && a.state !== 'chase') { a.g.visible = false; return; }
    a.g.visible = true;
    if (a.kind === 'bear') {
      if (a.state !== 'chase' && inBC && d < BEAR_SEE && a.cool <= 0) { a.state = 'chase'; a.chaseT = 0; }
      if (a.state === 'chase') {
        a.chaseT += dt;
        a.yaw = turn(a.yaw, Math.atan2(dx, -dz), 3.5, dt); a.want = K.run;
        if (!inBC || d > BEAR_QUIT || a.chaseT > BEAR_CHASE) { a.state = 'walk'; a.t = 6; a.target = a.home; a.cool = 20; }
        else if (d < BEAR_REACH + K.r * 0.3 && Math.abs(P.pos.y - a.pos.y) < 2.5) { this.events.push({ type: 'bear-hit' }); a.state = 'graze'; a.t = 5; a.cool = 30; a.want = 0; }
      }
    } else if (a.kind !== 'yeti') {
      // deer and elk: bolt when you come close (the whole herd goes), further off when you're on a snowmobile
      const shy = K.shy * (P.onSnowmo ? 1.5 : 1);
      if (inBC && d < shy && a.state !== 'flee') for (const b of a.herd || [a]) { b.state = 'flee'; b.t = 5 + this.rng() * 3; b.fleeYaw = away + (this.rng() - 0.5) * 0.6; }
      if (a.state === 'flee') { a.yaw = turn(a.yaw, a.fleeYaw, 4, dt); a.want = K.run; }
      // ran into one
      if (inBC && d < K.r + 0.5 && P.speed > 4 && Math.abs(P.pos.y - a.pos.y) < 2.5 && a.cool <= 0) {
        a.cool = 3; this.events.push({ type: 'bump', name: K.name });
        for (const b of a.herd || [a]) { b.state = 'flee'; b.t = 6; b.fleeYaw = away; }
      }
    }
    if (a.state === 'graze' || a.state === 'walk') {
      a.t -= dt;
      if (a.t <= 0) {
        if (a.state === 'graze') { a.state = 'walk'; a.t = 4 + this.rng() * 6; const r = 25; a.target = { x: a.home.x + (this.rng() - 0.5) * 2 * r, z: a.home.z + (this.rng() - 0.5) * 2 * r }; }
        else { a.state = 'graze'; a.t = 3 + this.rng() * 6; }
      }
      if (a.state === 'walk' && a.target) { a.yaw = turn(a.yaw, Math.atan2(a.target.x - a.pos.x, -(a.target.z - a.pos.z)), 1.2, dt); a.want = K.walk; if (Math.hypot(a.target.x - a.pos.x, a.target.z - a.pos.z) < 2) { a.state = 'graze'; a.t = 4; } }
      else a.want = 0;
    } else if (a.state === 'flee') {
      a.t -= dt;
      if (a.t <= 0) { a.state = 'walk'; a.t = 8; a.home = { x: a.pos.x, z: a.pos.z }; a.target = a.home; }   // settle where they ended up
    }
    this._move(a, dt);
  }

  _move(a, dt) {
    a.speed = damp(a.speed, a.want, a.want > a.speed ? 2.5 : 4, dt);
    const fx = Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    let nx = a.pos.x + fx * a.speed * dt, nz = a.pos.z + fz * a.speed * dt;
    // round the trees, and stay in the backcountry (east of the ridge, inside the map)
    const t = this.T.treeNear(nx, nz);
    if (t) { a.yaw += 1.4 * dt * (Math.sin(a.phase * 0.3) > 0 ? 1 : -1); nx = a.pos.x; nz = a.pos.z; }
    const B = BACKCOUNTRY, M = 25;
    if (nx < B.crest + M || nx > WORLD.x1 - M || nz < B.z0 + M || nz > B.z1 - M) {
      a.yaw = turn(a.yaw, Math.atan2((B.crest + WORLD.x1) / 2 - a.pos.x, -((B.z0 + B.z1) / 2 - a.pos.z)), 3, dt);
      nx = Math.max(B.crest + 5, Math.min(WORLD.x1 - 5, nx)); nz = Math.max(B.z0 + 5, Math.min(B.z1 - 5, nz));
    }
    a.pos.set(nx, this.T.terrainHeight(nx, nz), nz);
    // walking / running: a bob and a sway (the models don't have legs that move); grazing: head a little down
    // one leg cycle per stride (longer strides running), the legs swing further the faster it goes, and the body
    // only rises a little with each step (it used to bounce along like a toy)
    const run = a.speed > 5, stride = a.K.h * (run ? 1.7 : 0.8);
    a.phase += dt * 2 * Math.PI * a.speed / stride;
    const gait = Math.min(1, a.speed / 1.2);
    const U = a.g.userData.legs; if (U) { U.uPhase.value = a.phase; U.uAmp.value = gait * (run ? 0.55 : 0.32); }
    const bob = Math.abs(Math.sin(a.phase)) * (run ? 0.035 : 0.01) * gait * a.K.h;
    const pitch = (run ? 0.035 : 0.01) * Math.sin(a.phase * 2) * gait + (a.state === 'graze' ? 0.07 : 0);
    const roll = 0.012 * Math.sin(a.phase) * gait;
    const n = this.T.normalAt(nx, nz, new THREE.Vector3()).lerp(UP, 0.4).normalize();
    a.q.setFromUnitVectors(UP, n)
      .multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI - a.yaw))      // (the models face +z)
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, roll)));
    a.g.quaternion.slerp(a.q, 1 - Math.exp(-10 * dt));
    a.g.position.set(nx, a.pos.y + bob, nz);
  }

  // ---------- the yeti: night only, rare, and it hides when you find it ----------
  _yeti(dt, P, inBC) {
    const night = this.forceYeti || (P.isNight && P.isNight());
    if (!this.yeti) {
      if (!night || !inBC) return;
      this.yetiClock += dt;
      if (this.yetiClock < (this.forceYeti ? 1 : 60)) return;
      this.yetiClock = 0;
      if (!this.forceYeti && this.rng() > YETI_CHANCE) return;
      // somewhere out of the way, 150-300 m from you, near the trees
      for (let k = 0; k < 30; k++) {
        const s = this._spot(40), d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z);
        if (d < 150 || d > 300) continue;
        const a = this._add('yeti', s, 0); if (!a) return;
        a.state = 'walk'; a.t = 999; a.target = s; this.yeti = { a, seen: false, t: 0 };
        return;
      }
      return;
    }
    const Y = this.yeti, a = Y.a; Y.t += dt;
    const dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    // spotted: close enough, and in front of the camera
    if (!Y.seen && d < YETI_SPOT && P.camera) {
      const f = new THREE.Vector3(); P.camera.getWorldDirection(f);
      const to = a.pos.clone().sub(P.camera.position).normalize();
      if (f.dot(to) > 0.75) { Y.seen = true; this.events.push({ type: 'yeti-seen' }); }
    }
    if ((Y.seen || d < YETI_BOLT) && a.state !== 'flee') { a.state = 'flee'; a.t = 7; a.fleeYaw = Math.atan2(-dx, dz); Y.fled = 0; }
    if (a.state === 'flee') {
      Y.fled += dt; a.yaw = turn(a.yaw, a.fleeYaw, 3, dt); a.want = a.K.run;
      if (Y.fled > 7 || d > 170) { this._dropYeti(); if (Y.seen) this.events.push({ type: 'yeti-hid' }); return; }
    } else { a.want = a.K.walk * 0.6; if (this.rng() < dt * 0.1) a.yaw += (this.rng() - 0.5) * 2; }
    this._move(a, dt);
    if (Y.t > 240 || !(night)) this._dropYeti();      // nobody found it (or the sun came up): it wanders off
  }
  _dropYeti() {
    const a = this.yeti && this.yeti.a; this.yeti = null;
    if (!a) return;
    this.group.remove(a.g); this.animals.splice(this.animals.indexOf(a), 1);
  }
}

// Where a model's legs are (it's a still mesh: the shader swings them): the belly height they hang from, where
// front and back feet split, and the front and back hip positions. Found from the vertices: the feet are the
// bottom 8%, split at the widest gap between them; the belly is where the space between them fills in.
function legInfo(geo, h, biped) {
  const p = geo.attributes.position, n = p.count;
  if (biped) return { top: 0.42 * h, split: 0, zf: 0, zb: 0, biped: true };
  const zs = [];
  for (let i = 0; i < n; i++) if (p.getY(i) < 0.08 * h) zs.push(p.getZ(i));
  zs.sort((a, b) => a - b);
  let gap = 0, gi = 1;
  for (let i = 1; i < zs.length; i++) if (zs[i] - zs[i - 1] > gap) { gap = zs[i] - zs[i - 1]; gi = i; }
  const split = zs.length > 1 ? (zs[gi] + zs[gi - 1]) / 2 : 0;
  let top = 0.35 * h;
  for (let b = 2; b < 60; b++) {
    const y0 = b * h / 60, y1 = (b + 1) * h / 60; let cnt = 0;
    for (let i = 0; i < n; i++) { const y = p.getY(i); if (y >= y0 && y < y1 && Math.abs(p.getZ(i) - split) < gap * 0.25) cnt++; }
    if (cnt > 10) { top = (y0 + y1) / 2; break; }
  }
  const fr = zs.filter(z => z > split), bk = zs.filter(z => z <= split);
  const avg = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  return { top, split, zf: avg(fr), zb: avg(bk), biped: false };
}

function turn(yaw, want, rate, dt) { const d = wrap(want - yaw); return yaw + Math.max(-rate * dt, Math.min(rate * dt, d)); }

// ---------- bats: roosts under the roof of the big halls in the mines ----------
// Asleep they hang in a cluster; ride in close and they wake and swirl round the hall for a while.
const ROOSTS = [[200, 0], [430, 3], [600, -2], [850, 2]];     // [s along the main tunnel, metres across]
class Bats {
  constructor(scene, terrain, low) {
    this.T = terrain; this.low = low;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.built = false; this.roosts = [];
  }
  _build() {
    this.built = true;
    const M = this.T.mine; if (!M) return;
    const c = M.main, body = new THREE.MeshBasicMaterial({ color: 0x1b1512 }), wing = new THREE.MeshBasicMaterial({ color: 0x2a201b, side: THREE.DoubleSide });
    const bodyG = new THREE.SphereGeometry(0.07, 6, 4).scale(1, 0.9, 1.6);
    // a wing: a scalloped triangle out to the side
    const wingG = new THREE.BufferGeometry();
    wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.06, 0.32, 0.02, 0.02, 0, 0, 0.08, 0.32, 0.02, 0.02, 0.2, -0.01, 0.12, 0, 0, 0.08], 3));
    wingG.computeVertexNormals();
    const per = this.low ? 6 : 12;
    for (const [s, v] of ROOSTS) {
      if (s > c.L - 20) continue;
      const [x, z] = c.point(s, v), roof = c.nominal(s) + c.H(s) - 0.5;
      const centre = new THREE.Vector3(x, roof, z), bats = [];
      for (let i = 0; i < per; i++) {
        const g = new THREE.Group(), b = new THREE.Mesh(bodyG, body);
        const wl = new THREE.Mesh(wingG, wing), wr = new THREE.Mesh(wingG, wing); wr.scale.x = -1;
        g.add(b, wl, wr); this.group.add(g);
        const home = centre.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 0, (Math.random() - 0.5) * 2.4));
        g.position.copy(home);
        bats.push({ g, wl, wr, home, a: Math.random() * 6.28, r: 3 + Math.random() * 4, h: 2.5 + Math.random() * 4.5, w: (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.8), ph: Math.random() * 6 });
      }
      this.roosts.push({ centre, bats, awakeT: 0, said: false });
    }
  }
  update(dt, P, ev) {
    const on = P.active && P.inMine;
    this.group.visible = on;
    if (!on) return;
    if (!this.built) this._build();
    for (const R of this.roosts) {
      const d = Math.hypot(P.pos.x - R.centre.x, P.pos.z - R.centre.z);
      if (d < 22 && R.awakeT <= 0) { R.awakeT = 9; if (!R.said) { R.said = true; ev.push({ type: 'bats' }); } }
      R.awakeT = Math.max(0, R.awakeT - dt);
      const awake = R.awakeT > 0;
      for (const b of R.bats) {
        if (awake) {
          // swirl round the hall below the roof, wings beating fast
          b.a += b.w * dt * 2.2; b.ph += dt * 26;
          const want = R.centre.clone().add(new THREE.Vector3(Math.cos(b.a) * b.r, -b.h - Math.sin(b.a * 1.7) * 0.8, Math.sin(b.a) * b.r));
          b.g.position.lerp(want, 1 - Math.exp(-4 * dt));
          b.g.rotation.set(0, -b.a * Math.sign(b.w) + (b.w > 0 ? Math.PI : 0), 0);
          const f = Math.sin(b.ph) * 0.9; b.wl.rotation.z = f; b.wr.rotation.z = -f;
        } else {
          // asleep: back up to the roof, hanging upside down with the wings folded
          b.g.position.lerp(b.home, 1 - Math.exp(-2 * dt));
          b.g.rotation.set(Math.PI, b.ph, 0);
          b.wl.rotation.z = 1.3; b.wr.rotation.z = -1.3;
        }
      }
    }
  }
}
