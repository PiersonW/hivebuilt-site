// Rain: short showers now and then (a minute and a half or two, off the real clock, so friends get them
// together), or tap the weather button (Y on the keyboard) for a shower of your own (2 minutes). No rain
// while a tornado's about: just dark storm clouds. Streaks fall round the camera, the sky
// goes grey, the roads get wet and shiny, puddles fill up on the streets and splash when you drive through
// them, and sometimes there's lightning and thunder.
import * as THREE from 'three';
import { ROADS, groundHeight } from './layout.js?v=20261226b';
import { rng } from './kit.js?v=20261226b';
import { uWet } from './surfaces.js?v=20261226b';

const SEG = 6 * 60 * 1000;          // a chance of a shower in every 6 minutes
const SHOWER = 100 * 1000;          // how long a shower lasts (manual ones: 2 minutes)
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };

export class Weather {
  constructor(scene, { low = false, roadMats = [] } = {}) {
    this.scene = scene; this.low = low; this.roadMats = roadMats;
    this.k = 0; this.wet = 0; this.cloud = 0; this.manual = null; this.manualT = 0;     // manual: null = automatic, true / false = the button (for a while)
    this.flash = 0; this.thunderT = 20;
    // falling streaks in a box round the camera (one draw call)
    const N = low ? 1200 : 3000, B = this.box = { w: 46, h: 26 };
    const pos = new Float32Array(N * 6);
    this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * B.w; this.drops[i * 3 + 1] = Math.random() * B.h; this.drops[i * 3 + 2] = (Math.random() - 0.5) * B.w; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xdde6f0, transparent: true, opacity: 0, depthWrite: false });
    this.rain = new THREE.LineSegments(g, this.rainMat); this.rain.frustumCulled = false; this.rain.visible = false;
    scene.add(this.rain);
    // puddles on the streets
    const R = rng(77), spots = [];
    for (const r of ROADS) {
      const len = r.to - r.from, n = Math.floor(len / 32);
      for (let k = 0; k < n; k++) {
        const t = r.from + (k + R()) * (len / n), off = (R() - 0.5) * r.w * 0.6;
        spots.push(r.axis === 'x' ? [t, r.c + off, 1.6 + R() * 2.2, R()] : [r.c + off, t, 1.6 + R() * 2.2, R()]);
      }
    }
    this.puddles = spots;
    const pm = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x29323c, roughness: 0.04, metalness: 0.7, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, z, r, a], i) => { q.setFromAxisAngle(up, a * 6.28); m4.compose(new THREE.Vector3(x, groundHeight(x, z) + 0.03, z), q, new THREE.Vector3(r * 1.5, 1, r)); pm.setMatrixAt(i, m4); });
    pm.receiveShadow = true; pm.visible = false;
    this.pud = pm; scene.add(pm);
    // splashes (a small pool of sprites)
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const cg = cv.getContext('2d'), gr = cg.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(230,240,255,0.9)'); gr.addColorStop(1, 'rgba(230,240,255,0)');
    cg.fillStyle = gr; cg.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(cv);
    this.splash = [];
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s); this.splash.push({ s, v: new THREE.Vector3(), life: 0 });
    }
    this.next = 0;
  }

  /** Is it raining? (never while there's a tornado: storm) */
  get raining() {
    if (this.storm) return false;
    if (this.manual !== null && Date.now() < this.manualT) return this.manual;
    const now = Date.now(), seg = Math.floor(now / SEG);
    if (hash(seg) >= 0.3) return false;
    const at = seg * SEG + hash(seg * 5 + 1) * (SEG - SHOWER), len = SHOWER * (0.8 + 0.4 * hash(seg * 9 + 2));
    return now >= at && now < at + len;
  }
  set manualRain(on) { this.manual = on; this.manualT = Date.now() + (on ? 2 * 60 * 1000 : SHOWER * 1.3); }
  toggle() { this.manualRain = !this.raining; return this.manual; }
  label() { return this.k > 0.5 ? '🌧️ Rain' : this.raining ? '🌦️ Rain coming' : this.storm ? '⛈️ Stormy' : '☀️ Dry'; }

  _splash(x, y, z, sp) {
    for (let k = 0; k < 4; k++) {
      const p = this.splash[this.next]; this.next = (this.next + 1) % this.splash.length;
      p.s.position.set(x + (Math.random() - 0.5), y + 0.2, z + (Math.random() - 0.5));
      p.v.set((Math.random() - 0.5) * 4, 2.5 + Math.random() * 2 + sp * 0.08, (Math.random() - 0.5) * 4);
      p.life = 0.7; p.s.visible = true;
    }
  }

  /** Returns the thunder strength this frame (0 most of the time) for the sound. */
  update(dt, camera, vehicles, dayNight) {
    const want = this.raining ? 1 : 0;
    this.k += (want - this.k) * Math.min(1, dt * (want ? 0.25 : 0.4));
    this.wet += ((this.k > 0.4 ? 1 : 0) - this.wet) * Math.min(1, dt * (this.k > 0.4 ? 0.08 : 0.03));
    // dark clouds: when it rains, and when a tornado's about (with no rain)
    this.cloud += (Math.max(want, this.storm ? 1 : 0) - this.cloud) * Math.min(1, dt * 0.3);
    dayNight.grey = Math.max(this.k, this.cloud) * 0.85;
    // streaks
    const on = this.k > 0.02;
    this.rain.visible = on;
    if (on) {
      const B = this.box, P = this.rain.geometry.attributes.position.array, D = this.drops, cx = camera.position.x, cy = camera.position.y - 8, cz = camera.position.z;
      const n = Math.floor((D.length / 3) * Math.min(1, this.k * 1.2));
      for (let i = 0; i < D.length / 3; i++) {
        D[i * 3 + 1] -= 22 * dt;
        if (D[i * 3 + 1] < 0) { D[i * 3 + 1] += B.h; D[i * 3] = (Math.random() - 0.5) * B.w; D[i * 3 + 2] = (Math.random() - 0.5) * B.w; }
        const x = cx + D[i * 3], y = cy + D[i * 3 + 1], z = cz + D[i * 3 + 2], j = i * 6;
        if (i >= n) { P[j] = P[j + 3] = x; P[j + 1] = P[j + 4] = -100; P[j + 2] = P[j + 5] = z; continue; }
        P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = x + 0.08; P[j + 4] = y + 1.1; P[j + 5] = z + 0.04;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rainMat.opacity = 0.7 * this.k;
    }
    // wet roads and puddles
    this.pud.visible = this.wet > 0.02;
    this.pud.material.opacity = 0.75 * this.wet;
    uWet.value = this.wet;
    // splashes when something drives through a puddle
    if (this.wet > 0.2) for (const v of vehicles) {
      if (Math.abs(v.speed) < 4 || v.asleep || v.air) continue;
      if (Math.abs(v.pos.x - camera.position.x) > 120 || Math.abs(v.pos.z - camera.position.z) > 120) continue;
      for (const [x, z, r] of this.puddles) if (Math.abs(v.pos.x - x) < r * 1.5 + 1 && Math.abs(v.pos.z - z) < r * 1.5 + 1) { if (Math.random() < dt * Math.abs(v.speed) * 0.5) this._splash(v.pos.x, v.pos.y, v.pos.z, Math.abs(v.speed)); break; }
    }
    for (const p of this.splash) {
      if (!p.s.visible) continue;
      p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
      p.v.y -= 9.8 * dt; p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(0.4 + (0.7 - p.life) * 1.2); p.s.material.opacity = p.life;
    }
    // lightning now and then in heavy rain
    let thunder = 0;
    this.thunderT -= dt;
    if (this.k > 0.8 && this.thunderT <= 0) { this.thunderT = 15 + Math.random() * 25; this.flash = 1; thunder = 0.6 + Math.random() * 0.4; }
    this.flash = Math.max(0, this.flash - dt * 4);
    return thunder;
  }
}
