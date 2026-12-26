// Weather: sunny, cloudy, light snow and blizzards, changing every few minutes. Like the time of day it runs off the
// real clock, so everyone in a party has the same weather without sending anything. Snow falls round the camera
// (drawn on the graphics card: cheap on the Xbox), a blizzard closes the view right in, and a storm fills in
// everyone's tracks. After a storm, avalanches come down the backcountry slopes, and out in the backcountry one
// can come down on you.
//
//   const wx = new Weather(scene, terrain, dayNight, { low });
//   wx.update(dt, { camera, playerPos, inBC, under, indoors }) -> events
//     { type: 'avalanche-warning' } / { type: 'avalanche-hit' } / { type: 'storm-start', kind } / { type: 'fresh-snow' }
//   wx.label()     // '❄️ Light snow'
//
// Testing: ?weather=sunny|cloudy|snow|blizzard holds that weather; ?avalanche=1 brings one down above you.
import * as THREE from 'three';
import { BACKCOUNTRY, WORLD } from './terrain.js';

const SLOT = 300;                  // real seconds each spell of weather lasts (5 minutes)
const BLEND = 40;                  // seconds to change from one to the next
// what each kind of weather does: sun (x daylight), env (x sky light), fog density, how grey (0..1),
// snow falling (flakes per m³ scale), fall speed, wind (m/s, sideways)
const KINDS = {
  sunny: { sun: 1, env: 1, fog: 0.00038, grey: 0, snow: 0, fall: 1.2, wind: 0, label: '☀️ Sunny' },
  cloudy: { sun: 0.35, env: 0.8, fog: 0.0007, grey: 0.6, snow: 0, fall: 1.2, wind: 1, label: '☁️ Cloudy' },
  snow: { sun: 0.28, env: 0.75, fog: 0.0013, grey: 0.75, snow: 0.45, fall: 1.4, wind: 1.5, label: '🌨️ Snowing' },
  blizzard: { sun: 0.1, env: 0.55, fog: 0.0042, grey: 1, snow: 1, fall: 3.2, wind: 9, label: '🌬️ Blizzard' },
};
// how often each comes up (a blizzard always has snow either side of it)
const PLAN = ['sunny', 'sunny', 'cloudy', 'snow', 'blizzard', 'snow', 'cloudy', 'sunny', 'snow', 'sunny', 'cloudy', 'sunny'];
const GREY = new THREE.Color(0xb7bfca), GREY_NIGHT = new THREE.Color(0x1c2330);
const smooth = (t) => t * t * (3 - 2 * t);

export class Weather {
  constructor(scene, terrain, dayNight, { low = false } = {}) {
    this.scene = scene; this.T = terrain; this.dn = dayNight; this.low = low;
    const q = new URLSearchParams(location.search);
    this.hold = KINDS[q.get('weather')] ? q.get('weather') : null;
    this.testAvalanche = q.get('avalanche') === '1';
    this.mix = { ...KINDS.sunny }; this.kind = 'sunny'; this.prevKind = null;
    this.cleared = false; this.avs = []; this.avT = 60 + Math.random() * 120; this.afterStorm = 0;
    this._flakes();
    this._puffTex();
  }

  // which spell of weather it is now, and how far into it
  _now() {
    const t = Date.now() / 1000, slot = Math.floor(t / SLOT), into = t - slot * SLOT;
    const pick = (s) => PLAN[((s % PLAN.length) + PLAN.length) % PLAN.length];
    return { kind: pick(slot), prev: pick(slot - 1), k: smooth(Math.min(1, into / BLEND)) };
  }
  label() { return KINDS[this.kind].label; }
  get storm() { return this.mix.snow; }
  // how much thicker than a clear day the fog is (main.js eases the fog toward this)
  get fogK() { return this.mix.fog / KINDS.sunny.fog; }

  // ---------- falling snow: a box of flakes that moves with the camera, animated in the vertex shader ----------
  _flakes() {
    const n = this.low ? 2200 : 6000, B = 70, pos = new Float32Array(n * 3), rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * B; pos[i * 3 + 1] = Math.random() * B; pos[i * 3 + 2] = Math.random() * B; rnd[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    this.flakeU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: B }, uFall: { value: 1 }, uWind: { value: new THREE.Vector2() },
      uAmount: { value: 0 }, uBright: { value: 1 }, uSize: { value: this.low ? 2.2 : 1.6 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.flakeU, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float uTime, uBox, uFall, uAmount, uSize; uniform vec3 uCam; uniform vec2 uWind;
        attribute float rnd; varying float vA;
        void main() {
          // each flake drifts down and with the wind, wrapped in a box centred on the camera
          vec3 p = position + vec3(uWind.x * uTime + sin(uTime * 0.7 + rnd * 40.0) * 0.6, -uFall * (0.7 + 0.6 * rnd) * uTime, uWind.y * uTime + cos(uTime * 0.6 + rnd * 30.0) * 0.6);
          p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = step(rnd, uAmount) * smoothstep(1.0, 5.0, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, d));
          gl_PointSize = min(uSize * 125.0 / max(d, 0.5) + 2.0, 20.0) * (0.6 + 0.8 * rnd);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uBright; varying float vA;
        void main() {
          vec2 c = gl_PointCoord - 0.5; float r = dot(c, c);
          if (r > 0.25 || vA <= 0.0) discard;
          gl_FragColor = vec4(vec3(uBright), vA * (1.0 - r * 4.0) * 0.85);
        }`,
    });
    this.flakes = new THREE.Points(g, m); this.flakes.frustumCulled = false; this.flakes.visible = false;
    this.scene.add(this.flakes);
  }

  _puffTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(240,244,250,0.5)'); gr.addColorStop(1, 'rgba(235,240,248,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.puffMap = new THREE.CanvasTexture(cv);
  }

  // ---------- every frame ----------
  update(dt, P) {
    const ev = [];
    // the weather now: a blend from the last spell into this one
    const w = this._now();
    let kind = this.hold || w.kind, prev = this.hold || w.prev, k = this.hold ? 1 : w.k;
    const A = KINDS[prev], B = KINDS[kind];
    for (const key of ['sun', 'env', 'fog', 'grey', 'snow', 'fall', 'wind']) this.mix[key] = A[key] + (B[key] - A[key]) * k;
    if (kind !== this.kind) {
      if (kind === 'blizzard' || (kind === 'snow' && this.kind !== 'blizzard')) ev.push({ type: 'storm-start', kind });
      if (this.kind === 'blizzard' && kind !== 'blizzard') { this.afterStorm = 2 + Math.floor(Math.random() * 2); this.avT = 15; }   // avalanches after the storm
      this.prevKind = this.kind; this.kind = kind; this.cleared = false;
    }
    // the storm fills in the tracks (while you can barely see)
    if (!this.cleared && this.mix.snow > 0.85) { this.cleared = true; ev.push({ type: 'fresh-snow' }); }
    // light and fog: hand the weather to the day/night light (it does the sky)
    const dn = this.dn;
    dn.wx.sun = this.mix.sun; dn.wx.env = this.mix.env; dn.wx.grey = this.mix.grey;
    // snowflakes round the camera (not in the mines or indoors)
    const amt = P.under || P.indoors ? 0 : this.mix.snow;
    this.flakes.visible = amt > 0.01;
    if (this.flakes.visible) {
      const U = this.flakeU;
      U.uTime.value += dt; U.uCam.value.copy(P.camera.position); U.uAmount.value = amt; U.uFall.value = this.mix.fall;
      U.uWind.value.set(this.mix.wind * 0.8, this.mix.wind * 0.6);
      U.uBright.value = 0.35 + 0.65 * dn.L;
    }
    this._avalanches(dt, P, ev);
    return ev;
  }

  // ---------- avalanches ----------
  // A powder cloud that runs down a steep backcountry slope: puffs boil up at its front and hang behind it.
  _avalanches(dt, P, ev) {
    this.avT -= dt;
    if (this.testAvalanche) { this.testAvalanche = false; this._start(P.playerPos, true, ev); }
    if (this.avT <= 0) {
      if (this.afterStorm > 0) { this.afterStorm--; this.avT = 20 + Math.random() * 25; this._start(P.playerPos, false, ev); }
      else if (P.inBC && Math.random() < 0.5) { this.avT = 150 + Math.random() * 150; this._start(P.playerPos, true, ev); }
      else this.avT = 120 + Math.random() * 120;
    }
    for (const a of this.avs) this._stepAv(a, dt, P, ev);
    this.avs = this.avs.filter(a => !a.done);
  }

  // a path straight down the fall line from a steep spot. near: above the player (in the backcountry), else anywhere out there
  _start(p, near, ev) {
    const B = BACKCOUNTRY, T = this.T, n = new THREE.Vector3();
    let best = null;
    for (let k = 0; k < 60 && !best; k++) {
      let x, z;
      if (near && p) { const a = Math.random() * 6.28, r = 90 + Math.random() * 80; x = p.x + Math.cos(a) * r; z = p.z + Math.sin(a) * r; }
      else { x = B.crest + 60 + Math.random() * (WORLD.x1 - B.crest - 100); z = B.z0 + 60 + Math.random() * (B.z1 - B.z0 - 120); }
      if (x < B.crest + 20 || x > WORLD.x1 - 20 || z < B.z0 + 20 || z > B.z1 - 20) continue;
      T.normalAt(x, z, n);
      const steep = Math.hypot(n.x, n.z) / n.y;
      if (steep < 0.45) continue;
      // trace the fall line down
      const path = [new THREE.Vector3(x, T.terrainHeight(x, z), z)];
      let cx = x, cz = z;
      for (let i = 0; i < 160; i++) {
        T.normalAt(cx, cz, n); const l = Math.hypot(n.x, n.z);
        if (l < 0.05) break;
        cx += n.x / l * 2.5; cz += n.z / l * 2.5;
        if (cx < B.crest + 5 || cx > WORLD.x1 - 5 || cz < B.z0 + 5 || cz > B.z1 - 5) break;
        path.push(new THREE.Vector3(cx, T.terrainHeight(cx, cz), cz));
      }
      if (path.length < 50) continue;
      // near: it comes right down on you (passes within 10 m of where you are) — so move!
      if (near && p && !path.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 10)) continue;
      best = path;
    }
    if (!best) return;
    const puffs = [], N = this.low ? 30 : 60;
    const mat = new THREE.SpriteMaterial({ map: this.puffMap, transparent: true, depthWrite: false, fog: true, color: 0xf2f5fa });
    for (let i = 0; i < N; i++) { const s = new THREE.Sprite(mat); s.visible = false; this.scene.add(s); puffs.push({ s, born: -1, at: new THREE.Vector3(), life: 6 + Math.random() * 4, grow: 6 + Math.random() * 8, off: new THREE.Vector3((Math.random() - 0.5) * 26, 0, (Math.random() - 0.5) * 10) }); }
    const a = { path: best, d: 0, v: 4, t: 0, puffs, next: 0, mat, near, hit: false, done: false, L: (best.length - 1) * 2.5 };
    this.avs.push(a);
    ev.push({ type: near ? 'avalanche-warning' : 'avalanche-far', at: best[0] });
  }

  _stepAv(a, dt, P, ev) {
    a.t += dt;
    const running = a.d < a.L;
    if (running) { a.v = Math.min(26, a.v + 7 * dt); a.d = Math.min(a.L, a.d + a.v * dt); }
    const i = Math.min(a.path.length - 1, Math.floor(a.d / 2.5)), front = a.path[i];
    // a new puff at the front every so often (they boil up and drift)
    a.next -= dt;
    if (running && a.next <= 0) {
      a.next = 0.1;
      const p = a.puffs.find(q => q.born < 0 || a.t - q.born > q.life);
      if (p) { p.born = a.t; p.at.copy(front).add(p.off); p.s.visible = true; }
    }
    let alive = false;
    for (const p of a.puffs) {
      if (p.born < 0) continue;
      const age = a.t - p.born, f = age / p.life;
      if (f >= 1) { p.s.visible = false; continue; }
      alive = true;
      const size = 4 + p.grow * Math.sqrt(age) * 0.9;
      p.s.scale.setScalar(size); p.s.position.set(p.at.x, p.at.y + size * 0.22 + age * 0.8, p.at.z);
    }
    a.mat.opacity = 0.9 * (1 - Math.max(0, (a.t - a.L / 15 - 6) / 6));
    a.mat.color.setScalar(0.35 + 0.65 * this.dn.L);
    // caught in it: the front (or the cloud just behind it) goes over you
    if (running && a.near && !a.hit && P.playerPos && !P.under) {
      for (let j = Math.max(0, i - 6); j <= i; j++) {
        const q = a.path[j];
        if (Math.hypot(q.x - P.playerPos.x, q.z - P.playerPos.z) < 16 && Math.abs(q.y - P.playerPos.y) < 10) { a.hit = true; ev.push({ type: 'avalanche-hit' }); break; }
      }
    }
    if (!running && !alive) {
      a.done = true;
      for (const p of a.puffs) this.scene.remove(p.s);
      a.mat.dispose();
    }
  }
}

export const WEATHER_KINDS = Object.keys(KINDS);
