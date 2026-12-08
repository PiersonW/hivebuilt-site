// Day and night, like the Snow Game: a whole day takes 24 minutes (16 of daylight, 8 of night) and every
// game starts at 8 AM. Dawn and dusk turn the light warm; at night the sky goes dark with stars and a full
// moon, the street lamps come on (glowing heads and pools of light on the road), office windows light up,
// and cars put their headlights on (yours lights the road ahead). In a party everyone follows the host's
// clock. The clock button (or T / d-pad up) jumps ahead a few hours.
//
// Testing: ?hour=21 starts the clock at 9 PM.
import * as THREE from 'three';
import { props } from './kit.js?v=830becd';
import { CURB, groundHeight } from './layout.js?v=830becd';

const CYCLE = 24 * 60;
const RISE = [5.5, 6.5], SET = [20.5, 21.5];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = (h) => new THREE.Color(h);
const FOG = { day: C(0xb4c8de), dusk: C(0xd8a083), night: C(0x0d1630) };
const SUN = { day: C(0xfff0dc), dusk: C(0xff9a5c), night: C(0xa9c2ff) };
const HEMI = { day: C(0xdfeaff), night: C(0x4a5f99) };
const NIGHT_SKY = C(0x081026);
const GREY = { day: C(0x9aa3ad), night: C(0x161c28) };

function glowTex(inner, outer) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(0.3, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class DayNight {
  constructor(scene, renderer, { sun, hemi, sunDir, low = false }) {
    this.scene = scene; this.renderer = renderer; this.sun = sun; this.hemi = hemi; this.low = low;
    this.sunDir = sunDir.clone().normalize();
    const hq = new URLSearchParams(location.search).get('hour');
    const start = hq !== null && !isNaN(+hq) ? +hq : 8;
    this.offset = (start / 24 - this._raw(0)) * CYCLE;
    this.L = 1; this.dusk = 0; this.n = 0; this.applyT = 0; this.exposure = 0.72;
    this.grey = 0; this.wet = 0;          // set by the weather (weather.js)
    this.sky = new THREE.Group(); scene.add(this.sky);
    this._stars(); this._moon(); this._lamps();
    this.windows = [];
    scene.traverse((o) => { if (o.isMesh && o.material && o.material.map && o.material.map.userData.glow) this._window(o.material); });
    // your headlights: one spotlight that follows whatever you're driving
    this.beam = new THREE.SpotLight(0xfff2d0, 0, 70, 0.55, 0.5, 1.2);
    this.beam.castShadow = false; scene.add(this.beam, this.beam.target);
    this._phase();
  }

  setOffset(off) { this.offset = off; this.applyT = 0; this._phase(); }
  /** Jump ahead (the clock button). */
  skip(hours) { this.offset += (hours / 24) * CYCLE; this.applyT = 0; this._phase(); }

  _raw(off) { return ((((Date.now() / 1000 + off) % CYCLE) + CYCLE) % CYCLE) / CYCLE; }
  hour() { return this._raw(this.offset) * 24; }
  isNight() { return this.n > 0.6; }
  label() {
    const h = this.hour(), hh = Math.floor(h), mm = Math.floor(((h - hh) * 60) / 5) * 5;
    const h12 = ((hh + 11) % 12) + 1, ap = hh < 12 ? 'AM' : 'PM';
    const icon = this.L > 0.8 ? '☀️' : this.L > 0.2 ? (h < 12 ? '🌅' : '🌇') : '🌙';
    return `${icon} ${h12}:${String(mm).padStart(2, '0')} ${ap}`;
  }

  _stars() {
    const n = this.low ? 500 : 1400, pos = new Float32Array(n * 3), R = 8000;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, el = Math.asin(0.06 + Math.random() * 0.94);
      pos[i * 3] = Math.cos(el) * Math.cos(a) * R; pos[i * 3 + 1] = Math.sin(el) * R; pos[i * 3 + 2] = Math.cos(el) * Math.sin(a) * R;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: this.low ? 2 : 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; this.stars.visible = false;
    this.sky.add(this.stars);
  }

  _moon() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    const glow = g.createRadialGradient(128, 128, 60, 128, 128, 128);
    glow.addColorStop(0, 'rgba(210,225,255,0.35)'); glow.addColorStop(1, 'rgba(210,225,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#f2f1ea'; g.beginPath(); g.arc(128, 128, 62, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(150,150,160,0.35)';
    for (const [x, y, r] of [[105, 110, 16], [150, 100, 10], [140, 150, 20], [100, 155, 9], [160, 130, 7], [120, 90, 6]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    this.moonMat = new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.moon = new THREE.Sprite(this.moonMat); this.moon.scale.setScalar(700); this.moon.visible = false;
    const d = this.sunDir.clone(); d.y = Math.max(0.2, d.y * 0.6); d.normalize();
    this.moon.position.copy(d.multiplyScalar(7000));
    this.sky.add(this.moon);
  }

  // street lamps: their heads glow, a soft halo round each, and a pool of light on the road below
  _lamps() {
    const L = props.lamps, n = L.length;
    this.lampHead = props.lampHeadMat || null;
    const heads = new Float32Array(n * 3);
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,220,150,0.85)', 'rgba(255,190,110,0.45)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), Math.max(1, n));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(18, 1, 18);
    L.forEach(([x, z, a], i) => {
      const hx = x + Math.sin(a) * 1.9, hz = z + Math.cos(a) * 1.9;
      heads[i * 3] = hx; heads[i * 3 + 1] = CURB + 6.75; heads[i * 3 + 2] = hz;
      m4.compose(new THREE.Vector3(hx, groundHeight(hx, hz) + 0.06, hz), q, s); pool.setMatrixAt(i, m4);
    });
    pool.frustumCulled = false; pool.visible = false; pool.renderOrder = 2;
    this.pool = pool; this.scene.add(pool);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(heads, 3));
    this.haloMat = new THREE.PointsMaterial({ map: glowTex('rgba(255,245,215,1)', 'rgba(255,210,140,0.7)'), size: 4, sizeAttenuation: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffd9a0 });
    this.halos = new THREE.Points(hg, this.haloMat); this.halos.frustumCulled = false; this.halos.visible = false;
    this.scene.add(this.halos);
  }

  _window(mat) {
    if (mat.userData.lit) return;
    mat.userData.lit = true;
    mat.emissiveMap = mat.map.userData.glow; mat.emissive = new THREE.Color(0xffcf8a); mat.emissiveIntensity = 0;
    mat.needsUpdate = true;
    this.windows.push(mat);
  }

  _phase() {
    const h = this.hour();
    this.L = smooth(RISE[0], RISE[1], h) * (1 - smooth(SET[0], SET[1], h));
    this.dusk = Math.max(1 - Math.abs(h - (RISE[0] + RISE[1]) / 2) / 1.0, 1 - Math.abs(h - (SET[0] + SET[1]) / 2) / 1.0, 0);
    this.n = 1 - this.L;
  }

  /** v: the vehicle you're driving (for your headlights), all: every vehicle. */
  update(dt, camera, v, all) {
    this._phase();
    this.sky.position.copy(camera.position);
    const n = this.n;
    // your headlights
    if (v && n > 0.05) {
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading), f = v.spec.length / 2;
      this.beam.position.set(v.pos.x + fx * f, v.pos.y + 1.2, v.pos.z + fz * f);
      this.beam.target.position.set(v.pos.x + fx * (f + 20), v.pos.y - 1, v.pos.z + fz * (f + 20));
      this.beam.intensity = 60 * n;
    } else this.beam.intensity = 0;
    // (the rest only needs doing a few times a second)
    this.applyT -= dt; if (this.applyT > 0) return; this.applyT = 0.25;
    for (const o of all) {
      const H = o.parts.head; if (!H) continue;
      const on = o.driven || o.ai || o.remote || o === v;
      H.emissiveIntensity = on ? 1.2 + n * 5 : 1.2 * (1 - n) + 0.05;
    }
    const up = this.L, dusk = this.dusk, S = this.scene, sc = new THREE.Color(), grey = this.grey;
    this.sun.intensity = 3.4 * up * (1 - 0.6 * grey) + 0.55 * n;
    this.sun.color.copy(sc.copy(SUN.day).lerp(SUN.dusk, dusk * 0.8)).lerp(SUN.night, n);
    this.hemi.intensity = 0.45 * up * (1 - 0.3 * grey) + 0.3 * n; this.hemi.color.copy(HEMI.day).lerp(HEMI.night, n);
    S.environmentIntensity = (0.06 + 0.94 * up) * (1 - 0.45 * grey);
    const photo = S.userData.skyPhoto;
    if (photo) {
      if (grey > 0.5) { this.greySky = this.greySky || new THREE.Color(); this.greySky.copy(GREY.day).lerp(GREY.night, n); S.background = this.greySky; }
      else if (up < 0.04) { if (S.background !== NIGHT_SKY) S.background = NIGHT_SKY; }
      else { if (S.background !== photo) S.background = photo; S.backgroundIntensity = 0.9 * Math.max(0.05, up) * (1 - 0.25 * dusk); }
    }
    if (S.fog) {
      S.fog.color.copy(sc.copy(FOG.day).lerp(FOG.dusk, dusk * 0.7)).lerp(FOG.night, n);
      S.fog.color.lerp(sc.copy(GREY.day).lerp(GREY.night, n), grey);
      S.fog.density = 0.00038 + 0.0012 * grey;
    }
    this.exposure = 0.72 + 0.28 * n;        // (main.js sets it each frame, plus any lightning)
    const so = Math.max(0, (n - 0.3) / 0.7) * (1 - Math.min(1, grey * 1.6));
    this.starMat.opacity = so; this.stars.visible = so > 0.01;
    this.moonMat.opacity = so; this.moon.visible = so > 0.01;
    const lamps = Math.min(1, n * 1.4);
    this.haloMat.opacity = lamps; this.halos.visible = lamps > 0.03;
    this.pool.material.opacity = lamps * 0.55; this.pool.visible = lamps > 0.03;
    if (this.lampHead) this.lampHead.emissiveIntensity = 0.3 + lamps * 4;
    for (const m of this.windows) m.emissiveIntensity = lamps * 0.9;
  }
}
