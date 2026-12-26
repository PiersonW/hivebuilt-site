// Tornadoes. Every so often (off the real clock, so friends in a party get theirs at the same time) the sky
// goes dark, the TORNADO SIRENS on the poles round town start to wail, and a few seconds later a twister
// drops out of the clouds a few hundred metres away and comes roaring across the map. It spins and throws
// cars (yours too: you land on your wheels), picks you up if you're on foot (wingsuit time!), and pushes
// helicopters and planes about. Get inside a 🛡️ bunker (bunkers.js) and you're safe. After a minute and a
// bit it lifts back into the clouds and the sirens wind down: all clear.
//
// The weather button (Y on the keyboard, d-pad ↓ on the Xbox) goes Dry → Rain → Tornado → EF5 → Dry, so
// you can call one any time.
//
// Ratings (EF1 to EF5, like real tornadoes): the automatic ones are mostly EF1 to EF3, now and then an EF4,
// and about one in eight is an EF5. An EF5 is a huge dark wedge (2.6 times as wide), lasts longer, throws
// even fire trucks and tanks three or four times higher, and the banner says TORNADO EMERGENCY.
import * as THREE from 'three';
import { BLOCKS, groundHeight, EDGE } from './layout.js?v=20261226b';
import { addCircle } from './collide.js?v=20261226b';
import { Geo } from './kit.js?v=20261226b';
import { funnel } from './funnel.js?v=20261226b';

const SEG = 8 * 60 * 1000;           // a chance of a tornado in every 8 minutes
const CHANCE = 0.5;
const WARN = 22, DOWN = 75, LIFT = 7;
const SIZE = [0, 0.85, 1, 1.15, 1.35, 2.6];      // how wide each EF rating is
/** EF rating from a 0..1 number: EF1 30%, EF2 25%, EF3 20%, EF4 13%, EF5 12%. */
const rating = (r) => (r < 0.3 ? 1 : r < 0.55 ? 2 : r < 0.75 ? 3 : r < 0.88 ? 4 : 5);
const H = 170, N = 14;               // funnel height, layers
const R_PULL = 55, R_CORE = 15;     // (it grabs from as far out as the dust and flying junk)
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
const rad = (y) => 4.5 + 60 * Math.pow(y / H, 2.1);

function streakTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8b8780'; g.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 260; k++) {
    const x = Math.random() * 256, y = Math.random() * 128, l = 20 + Math.random() * 70, v = 90 + Math.random() * 90;
    g.strokeStyle = `rgba(${v},${v - 4},${v - 10},${0.25 + Math.random() * 0.4})`; g.lineWidth = 1 + Math.random() * 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.25); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

export class Tornado {
  constructor(scene, fx, { low = false, sirens = [] } = {}) {
    this.scene = scene; this.fx = fx; this.low = low;
    this.state = null;               // { phase: 'warn' | 'down' | 'lift', t, x, z, dx, dz, manual }
    this.lastSeg = Math.floor(Date.now() / SEG);    // (no tornado the moment you open the game)
    this.siren = 0; this.sirenT = 0; this.roar = 0;
    // ---- the funnel: layers of swirling cloud, two shells (a dark core and a misty outside)
    this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g);
    const tex = streakTex(), tex2 = tex.clone(); tex2.needsUpdate = true; tex2.repeat.set(2, 1);
    this.coreMat = new THREE.MeshLambertMaterial({ color: 0x77736b, map: tex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
    this.mistMat = new THREE.MeshLambertMaterial({ color: 0xa39d92, map: tex2, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    this.layers = [];
    for (let k = 0; k < N; k++) {
      const y0 = (k * H) / N, y1 = ((k + 1) * H) / N, h = y1 - y0 + 1.5;
      const L = new THREE.Group(); L.position.y = y0; this.g.add(L);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(rad(y1), rad(y0), h, 28, 1, true).translate(0, h / 2, 0), this.coreMat);
      const mist = new THREE.Mesh(new THREE.CylinderGeometry(rad(y1) * 1.35 + 2, rad(y0) * 1.6 + 2, h, 28, 1, true).translate(0, h / 2, 0), this.mistMat);
      core.renderOrder = 2; mist.renderOrder = 3;
      L.add(core, mist); this.layers.push(L);
    }
    // the dark wall cloud it hangs from
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0x4a4d52, transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide });
    this.cloud = new THREE.Group(); this.cloud.position.y = H - 4; this.g.add(this.cloud);
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(160, 70, 22, 40, 1, true), cloudMat); c1.position.y = 11;
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(260, 160, 14, 40, 1, false), cloudMat); c2.position.y = 28;
    const c3 = new THREE.Mesh(new THREE.CircleGeometry(70, 32).rotateX(Math.PI / 2), cloudMat); c3.position.y = 0.2;
    this.cloud.add(c1, c2, c3);
    if (!low) { this.fun = funnel(H); this.g.add(this.fun); this.cloud.visible = false; }      // (the layers above are for slow computers)
    // flying junk: boards, bits of roof, a few boxes
    const nD = low ? 40 : 90;
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.25, 1.8), new THREE.MeshLambertMaterial({ color: 0xffffff }), nD);
    this.debris.frustumCulled = false; this.g.add(this.debris);
    const col = new THREE.Color(), cols = [0x6b4f2a, 0x8d6e4a, 0x555555, 0x9c3d2b, 0x3d5a40, 0xbfae8e];
    this.bits = [];
    for (let i = 0; i < nD; i++) { this.bits.push({ a: Math.random() * 6.28, y: Math.random() * 90, r: 6 + Math.random() * 22, w: 1.4 + Math.random() * 1.6, up: 4 + Math.random() * 8, s: 0.4 + Math.random() * 1.4, rx: Math.random() * 6, rz: Math.random() * 6 }); this.debris.setColorAt(i, col.set(cols[i % cols.length])); }
    this._m4 = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
    // ---- the siren poles round town (plus one by every bunker)
    this.poles = [];
    const pole = new Geo(), poleMat = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.5, metalness: 0.6 });
    const headGeo = new THREE.CylinderGeometry(0.55, 0.65, 1.1, 12);
    const hornGeo = new THREE.ConeGeometry(0.9, 1.8, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 1.4);
    const yellow = new THREE.MeshStandardMaterial({ color: 0xffc300, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
    this.beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff0000, emissiveIntensity: 0.1 });
    const beaconGeo = new THREE.SphereGeometry(0.32, 12, 8);
    const spots = [...sirens];
    for (const [i, j] of [[4, 4], [8, 4], [4, 8], [8, 8], [1, 1], [11, 1], [1, 11], [11, 11], [6, 1], [1, 6], [11, 6], [6, 11]]) {
      const b = BLOCKS.find((q) => q.i === i && q.j === j); if (b) spots.push([b.x0 + 1.3, b.z0 + 1.3]);
    }
    for (const [x, z] of spots) {
      const y = groundHeight(x, z);
      pole.box(x - 0.16, y, z - 0.16, x + 0.16, y + 12, z + 0.16, 2);
      const head = new THREE.Group(); head.position.set(x, y + 12.5, z); scene.add(head);
      const hm = new THREE.Mesh(headGeo, yellow); head.add(hm);
      for (const a of [0, Math.PI]) { const h = new THREE.Mesh(hornGeo, yellow); h.rotation.y = a; head.add(h); }
      const bc = new THREE.Mesh(beaconGeo, this.beaconMat); bc.position.y = 0.85; head.add(bc);
      addCircle(x, z, 0.3, y + 13);
      this.poles.push({ x, z, head });
    }
    scene.add(pole.mesh(poleMat));
  }

  get active() { return !!this.state; }
  /** Where it is (while it's down), or null. */
  get pos() { return this.state && this.state.phase !== 'warn' ? { x: this.state.x, z: this.state.z } : null; }
  label() { const s = this.state; return !s ? null : s.phase === 'warn' ? `🌪️ EF${s.ef} warning!` : s.phase === 'down' ? `🌪️ EF${s.ef}${s.ef === 5 ? '!!' : ''}` : '🌪️ Leaving'; }
  get ef() { return this.state ? this.state.ef : 0; }

  /** Make it an EF5 (the weather button, tapped again during a tornado). */
  upgrade() {
    const S = this.state;
    if (!S || S.phase === 'lift' || S.ef === 5) return false;
    S.ef = 5; S.dur = DOWN + 30;
    if (S.phase === 'down') S.t = Math.min(S.t, 10);
    return true;
  }

  /** Start one now (the weather button), a few hundred metres from me. */
  start(me, manual = true, seed = Math.random(), ef = rating(Math.random())) {
    const a = seed * Math.PI * 2, d = 300 + seed * 60;
    let x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d;
    x = Math.max(-EDGE + 60, Math.min(EDGE - 60, x)); z = Math.max(-EDGE + 60, Math.min(EDGE - 60, z));
    // heads roughly your way
    const h = Math.atan2(me.z - z, me.x - x) + (hash(Math.floor(seed * 1e6)) - 0.5) * 0.7;
    this.state = { phase: 'warn', t: manual ? 8 : 0, x, z, dx: Math.cos(h), dz: Math.sin(h), wob: seed * 100, manual, ef, sc: SIZE[ef], dur: ef === 5 ? DOWN + 30 : DOWN };
    this.g.position.set(x, groundHeight(x, z), z);
  }
  stop() { if (this.state && this.state.phase !== 'lift') { this.state.phase = 'lift'; this.state.t = 0; } }

  /** Time for an automatic one? (same moment for everyone, off the real clock) */
  _schedule(me) {
    const now = Date.now(), seg = Math.floor(now / SEG);
    if (seg === this.lastSeg || this.state) return;
    if (hash(seg * 7 + 3) >= CHANCE) { this.lastSeg = seg; return; }
    const at = seg * SEG + hash(seg * 13 + 5) * (SEG - 150000);
    if (now >= at) { this.lastSeg = seg; if (now - at < 60000) this.start(me, false, hash(seg * 31 + 9), rating(hash(seg * 17 + 11))); }
  }

  /** Returns what happened this frame: 'warn' | 'down' | 'clear' | null. */
  /** chase: where it's heading for (you, or round the bunker you're hiding in), or null to wander. */
  update(dt, me, camera, started, chase = null) {
    if (started) this._schedule(me);
    const s = this.state;
    let event = null;
    if (s) {
      s.t += dt;
      if (s.phase === 'warn' && s.t >= WARN) { s.phase = 'down'; s.t = 0; event = 'down'; }
      else if (s.phase === 'down' && s.t >= s.dur) { s.phase = 'lift'; s.t = 0; }
      else if (s.phase === 'lift' && s.t >= LIFT) { this.state = null; event = 'clear'; }
    }
    // sirens: from the warning until it's gone
    const want = s && s.phase !== 'lift' ? 1 : 0;
    this.siren += (want - this.siren) * Math.min(1, dt * (want ? 2 : 0.35));
    this.sirenT += dt;
    const spin = this.sirenT * 1.3;
    for (const p of this.poles) p.head.rotation.y = this.siren > 0.05 ? spin : p.head.rotation.y;
    this.beaconMat.emissiveIntensity = this.siren > 0.05 ? ((this.sirenT * 2) % 1 < 0.5 ? 3 : 0.2) : 0.1;
    if (!this.state) { this.g.visible = false; this.roar += (0 - this.roar) * Math.min(1, dt * 2); return event; }
    // move: roughly straight, wobbling, and it turns back before the edge of the map
    const S = this.state;
    const g = S.phase === 'warn' ? Math.max(0, (S.t - (WARN - 9)) / 9) : S.phase === 'down' ? 1 : Math.max(0, 1 - S.t / LIFT);
    if (S.phase !== 'warn') {
      // it chases you: turns your way (not too sharply, so you can dodge it), with a wobble
      let turn = Math.sin(S.t * 0.35 + S.wob) * 0.4;
      if (chase && S.phase === 'down') {
        const want = Math.atan2(chase.z - S.z, chase.x - S.x), cur = Math.atan2(S.dz, S.dx);
        let e = want - cur; e = Math.atan2(Math.sin(e), Math.cos(e));
        const rate = S.ef === 5 ? 0.6 : 0.45;
        turn += Math.max(-rate, Math.min(rate, e * 1.5));
      }
      const c = Math.cos(turn * dt), sn = Math.sin(turn * dt);
      const dx = S.dx * c - S.dz * sn, dz = S.dx * sn + S.dz * c; S.dx = dx; S.dz = dz;
      if (Math.abs(S.x) > EDGE - 120) S.dx = -Math.sign(S.x) * Math.abs(S.dx);
      if (Math.abs(S.z) > EDGE - 120) S.dz = -Math.sign(S.z) * Math.abs(S.dz);
      const sp = S.phase === 'lift' ? 6 : chase ? (S.ef === 5 ? 15 : 12 + S.ef * 0.5) : 9;     // (a car can still outrun it)
      S.x += S.dx * sp * dt; S.z += S.dz * sp * dt;
    }
    this.g.visible = true;
    S.sc += (SIZE[S.ef] - S.sc) * Math.min(1, dt * 0.5);
    this.g.scale.set(S.sc, 1 + (S.sc - 1) * 0.15, S.sc);
    this.g.position.set(S.x, groundHeight(S.x, S.z), S.z);
    // the funnel reaches down from the cloud (warning), and goes back up (leaving)
    const t = performance.now() / 1000;
    this.coreMat.map.offset.x -= dt * 0.9; this.mistMat.map.offset.x -= dt * 0.55;
    this.coreMat.map.offset.y += dt * 0.25; this.mistMat.map.offset.y += dt * 0.15;
    for (let k = 0; k < N; k++) {
      const L = this.layers[k], f = k / N;
      L.visible = !this.fun && 1 - f <= g + 0.02;
      L.position.x = Math.sin(t * 0.6 + f * 2.2) * f * 14; L.position.z = Math.cos(t * 0.45 + f * 1.7) * f * 10;
      L.children[0].rotation.y = -t * (3 - f * 1.5); L.children[1].rotation.y = -t * (2.1 - f);
    }
    if (this.fun) this.fun.material.uniforms.uG.value = g;
    const down = S.phase === 'down' || (S.phase === 'warn' && g > 0.95) || (S.phase === 'lift' && g > 0.6);
    // dust at the bottom and flying junk
    if (down) {
      for (let k = 0; k < (this.low ? 1 : 3) * (S.ef === 5 ? 2 : 1); k++) { const a = Math.random() * 6.28, r = (4 + Math.random() * 14) * S.sc; this.fx.smoke(S.x + Math.cos(a) * r, this.g.position.y + 0.5, S.z + Math.sin(a) * r, Math.random() < 0.5, 2.2); }
    }
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      b.a += b.w * dt * (1.5 - b.y / 120); b.y += b.up * dt; if (b.y > 100) b.y = 0;
      const r = b.r * (0.6 + b.y / 60);
      this._v.set(Math.cos(b.a) * r, down ? b.y : -500, Math.sin(b.a) * r);
      this._q.setFromEuler(this._e.set(t * b.rx, b.a, t * b.rz)); this._s.setScalar(b.s);
      this._m4.compose(this._v, this._q, this._s); this.debris.setMatrixAt(i, this._m4);
    }
    this.debris.instanceMatrix.needsUpdate = true;
    const dist = Math.hypot(S.x - me.x, S.z - me.z);
    this.roar = (down ? 1 : g * 0.5) * (S.ef === 5 ? 1.5 : 1) * Math.min(1, 1 / (1 + Math.max(0, dist - 30 * S.sc) / (90 * S.sc)));
    return event;
  }

  /** How far out it wrecks things on the ground (m), or 0 when it isn't down. */
  groundReach() { const S = this.state; return S && S.phase === 'down' ? R_CORE * S.sc : 0; }

  /** How loud the nearest siren pole is (0..1). */
  sirenNear(me) {
    let d = Infinity; for (const p of this.poles) d = Math.min(d, Math.hypot(p.x - me.x, p.z - me.z));
    return 1 / (1 + d / 90);
  }

  /** Swirl at (x, z): { d, tx, tz, ix, iz, k } (k: 0 outside the pull, 1 at the middle), or null. */
  pull(x, z, y = 0) {
    const S = this.state;
    if (!S || !(S.phase === 'down' || (S.phase === 'lift' && S.t < LIFT * 0.4))) return null;
    // the funnel's middle at this height (it sways, and it's much wider up high)
    const h = Math.max(0, Math.min(H, y - this.g.position.y)), f = h / H, t = performance.now() / 1000;
    const sc = S.sc, cx = S.x + Math.sin(t * 0.6 + f * 2.2) * f * 14 * sc, cz = S.z + Math.cos(t * 0.45 + f * 1.7) * f * 10 * sc;
    const R = Math.max(R_PULL, rad(h) * 1.4 + 30) * sc, core = Math.max(R_CORE, rad(h) * 0.95) * sc;
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > R || y > H + 25) return null;
    const n = Math.max(d, 0.5);
    // counter-clockwise from above, like most tornadoes
    return { d, tx: dz / n, tz: -dx / n, ix: -dx / n, iz: -dz / n, k: 1 - d / R, core: d < core, ef: S.ef };
  }
}
