// Day and night, like Minecraft: a whole day takes 24 minutes (16 of daylight, 8 of night). Every game starts at
// 8 AM (the kids kept hopping on in the dark), so night comes about 14 minutes in. In a party everyone follows
// the host's clock (net.js dayClock). Dawn and dusk turn the
// light warm; at night the sky goes dark with stars and a big full moon, the moon lights the snow (from the same
// side the sun did, so the baked tree and ridge shadows stay right), and lamps light the runs.
//
//   const dn = new DayNight(scene, renderer, terrain, { sun, hemi, sunDir, low });
//   dn.update(dt, camera)     // every frame
//   dn.isNight()              // the yeti and the UFO come out
//   dn.label()                // '☀️ 2:15 PM'
//
// Testing: ?hour=21 starts the clock at 9 PM instead (it keeps running from there).
import * as THREE from 'three';

const CYCLE = 24 * 60;               // real seconds in a whole day
const RISE = [5.5, 6.5], SET = [21.5, 22.5];   // dawn and dusk (game hours): light fades between these
const MOON_I = 0.9;                   // moonlight (the sun's light is 4.2)
const NIGHT_EXPOSURE = 0.85;          // brighter exposure at night so the moonlit snow reads (day 0.5)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = (h) => new THREE.Color(h);
const FOG = { day: C(0xa9c3e0), dusk: C(0xd8a083), night: C(0x101c38) };
const SUN = { day: C(0xfff0dc), dusk: C(0xff9a5c), night: C(0xa9c2ff) };
const HEMI = { day: C(0xdfeaff), night: C(0x6a80b8) };
const NIGHT_SKY = C(0x0a1328);
const GREY = { day: C(0xb7bfca), night: C(0x1a212e) };     // overcast sky and fog

export class DayNight {
  constructor(scene, renderer, terrain, { sun, hemi, sunDir, low = false }) {
    this.scene = scene; this.renderer = renderer; this.T = terrain; this.sun = sun; this.hemi = hemi; this.low = low;
    this.envI = scene.environmentIntensity; this.bgI = scene.backgroundIntensity;     // (what it sets them to; the mines dim from these)
    this.sunDir = sunDir.clone().normalize();
    const hq = new URLSearchParams(location.search).get('hour');
    // offset so that the game starts at 8 AM (or ?hour=h)
    const start = (hq !== null && !isNaN(+hq)) ? +hq : 8;
    this.offset = ((start / 24) - this._raw(0)) * CYCLE;
    this.L = 1; this.dusk = 0; this.applyT = 0;
    this.wx = { sun: 1, env: 1, grey: 0 };
    this.sunI = 4.2; this.hemiI = 0.3;      // the light's strength right now (main.js dims it in the mines)      // the weather (weather.js): sunlight and sky light factors, how grey it is
    this.sky = new THREE.Group(); this.sky.renderOrder = -10; scene.add(this.sky);
    this._stars(); this._moon(); this._lamps();
    this._phase();      // (right away: isNight() is asked before the first frame)
  }

  // take another player's clock (the party host's: net.js)
  setOffset(off) { this.offset = off; this.applyT = 0; this._phase(); }

  _raw(off) { return (((Date.now() / 1000 + off) % CYCLE) + CYCLE) % CYCLE / CYCLE; }
  hour() { return this._raw(this.offset) * 24; }
  isNight() { this._phase(); return this.L < 0.2; }
  label() {
    const h = this.hour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 5) * 5;
    const h12 = ((hh + 11) % 12) + 1, ap = hh < 12 ? 'AM' : 'PM';
    const icon = this.L > 0.8 ? '☀️' : this.L > 0.2 ? (h < 12 ? '🌅' : '🌇') : '🌙';
    return `${icon} ${h12}:${String(mm).padStart(2, '0')} ${ap}`;
  }

  // ---------- stars: points on a big sphere that follows the camera ----------
  _stars() {
    const n = this.low ? 500 : 1400, pos = new Float32Array(n * 3), R = 9000;
    for (let i = 0; i < n; i++) {
      const u = Math.random(), v = 0.06 + Math.random() * 0.94;        // (above the horizon)
      const a = u * Math.PI * 2, el = Math.asin(v);
      pos[i * 3] = Math.cos(el) * Math.cos(a) * R; pos[i * 3 + 1] = Math.sin(el) * R; pos[i * 3 + 2] = Math.cos(el) * Math.sin(a) * R;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: this.low ? 2 : 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; this.stars.visible = false;
    this.sky.add(this.stars);
  }

  // ---------- the full moon: a disc with soft craters, where the light comes from ----------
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
    this.moon = new THREE.Sprite(this.moonMat); this.moon.scale.setScalar(1100); this.moon.visible = false;
    // the moon sits where the light comes from, a little lower so it's in view from the slopes
    const d = this.sunDir.clone(); d.y = Math.max(0.18, d.y * 0.6); d.normalize();
    this.moon.position.copy(d.multiplyScalar(8000));
    this.sky.add(this.moon);
  }

  // ---------- lamps along the runs: posts with glowing heads, and their pools of light painted into the snow ----------
  _lamps() {
    const T = this.T, spots = [];
    for (const run of T.runs || []) {
      const hw = (run.width || 30) / 2, gap = 55;
      for (let s = 20, k = 0; s < run.length - 10; s += gap, k++) {
        const p = run.at(s), side = k % 2 ? 1 : -1;
        const x = p.x + -p.tz * side * (hw + 1.5), z = p.z + p.tx * side * (hw + 1.5);
        if (T.treeNear && T.treeNear(x, z)) continue;
        spots.push([x, z]);
      }
    }
    this.lampSpots = spots;
    const n = spots.length, H = 6.5;
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, H, 6).translate(0, H / 2, 0), new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.6 }), n);
    const heads = new Float32Array(n * 3), M = new THREE.Matrix4();
    spots.forEach(([x, z], i) => {
      const y = T.terrainHeight(x, z);
      M.makeTranslation(x, y, z); pole.setMatrixAt(i, M);
      heads[i * 3] = x; heads[i * 3 + 1] = y + H + 0.2; heads[i * 3 + 2] = z;
    });
    pole.instanceMatrix.needsUpdate = true; pole.castShadow = false; pole.frustumCulled = false;
    this.scene.add(pole);
    // glowing heads (one draw call for all of them)
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,245,215,1)'); gr.addColorStop(0.25, 'rgba(255,210,140,0.7)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(heads, 3));
    this.headMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 5, sizeAttenuation: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffd9a0 });
    this.heads = new THREE.Points(hg, this.headMat); this.heads.frustumCulled = false; this.heads.visible = false;
    this.scene.add(this.heads);
    // pools of light on the snow: baked into a map over the whole mountain, the same layout as the shadow map
    const U = T.bakedUniforms; if (!U || !U.lampTex) return;
    const A = U.shadowArea.value, RES = this.low ? 3 : 2;
    const w = Math.ceil(A.z / RES), h = Math.ceil(A.w / RES), data = new Uint8Array(w * h), R = 14;
    for (const [x, z] of spots) {
      const cx = (x - A.x) / RES, cz = (A.y - z) / RES, r = Math.ceil(R / RES);
      for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(h - 1, Math.ceil(cz + r)); j++)
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(w - 1, Math.ceil(cx + r)); i++) {
          const d = Math.hypot((i - cx) * RES, (j - cz) * RES) / R;
          if (d >= 1) continue;
          const v = Math.exp(-d * d * 3.2) * 255;
          data[j * w + i] = Math.min(255, data[j * w + i] + v);
        }
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    tex.unpackAlignment = 1;      // (rows aren't a multiple of 4 bytes wide)
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    U.lampTex.value = tex;
  }

  // ---------- every frame ----------
  // how light it is now: L (0 night .. 1 day) and dusk (0..1 around sunrise and sunset)
  _phase() {
    const h = this.hour();
    this.L = smooth(RISE[0], RISE[1], h) * (1 - smooth(SET[0], SET[1], h));
    this.dusk = Math.max(1 - Math.abs(h - (RISE[0] + RISE[1]) / 2) / 1.0, 1 - Math.abs(h - (SET[0] + SET[1]) / 2) / 1.0, 0);
  }

  update(dt, camera) {
    this._phase();
    const up = this.L, dusk = this.dusk;
    this.sky.position.copy(camera.position);
    // (the light only needs setting a few times a second)
    this.applyT -= dt; if (this.applyT > 0) return; this.applyT = 0.2;
    const n = 1 - up, S = this.scene, sc = new THREE.Color();
    const W = this.wx, grey = W.grey;
    this.sunI = this.sun.intensity = 4.2 * up * W.sun + MOON_I * n * Math.max(0.35, W.sun);
    this.sun.color.copy(sc.copy(SUN.day).lerp(SUN.dusk, dusk * 0.8)).lerp(SUN.night, n);
    this.hemiI = this.hemi.intensity = 0.3 * up + 0.22 * n; this.hemi.color.copy(HEMI.day).lerp(HEMI.night, n);
    const photo = S.userData.skyPhoto;
    const envDay = photo ? 1.5 : 0.65;
    this.envI = S.environmentIntensity = envDay * (0.06 + 0.94 * up) * W.env;
    if (photo) {
      // the sky photo darkens toward dusk; at night it gives way to a dark sky with the stars and moon
      // under heavy cloud (and in snow) the sky is the same grey as the fog
      if (grey > 0.7) { this.greySky = this.greySky || new THREE.Color(); this.greySky.copy(GREY.day).lerp(GREY.night, n); S.background = this.greySky; }
      else if (up < 0.04) { if (S.background !== NIGHT_SKY) S.background = NIGHT_SKY; }
      else { if (S.background !== photo) S.background = photo; this.bgI = S.backgroundIntensity = 0.9 * Math.max(0.05, up) * (1 - 0.25 * dusk) * (1 - 0.6 * grey); }
    }
    if (S.fog) { S.fog.color.copy(sc.copy(FOG.day).lerp(FOG.dusk, dusk * 0.7 * (1 - grey))).lerp(FOG.night, n); S.fog.color.lerp(new THREE.Color().copy(GREY.day).lerp(GREY.night, n), grey); }
    this.renderer.toneMappingExposure = 0.5 + (NIGHT_EXPOSURE - 0.5) * n;
    const so = Math.max(0, (n - 0.3) / 0.7) * (1 - Math.min(1, grey * 1.6));      // (clouds hide the stars and moon)
    this.starMat.opacity = so; this.stars.visible = so > 0.01;
    this.moonMat.opacity = so; this.moon.visible = so > 0.01;
    this.headMat.opacity = Math.min(1, n * 1.4); this.heads.visible = n > 0.05;
    if (this.T.bakedUniforms && this.T.bakedUniforms.uNight) this.T.bakedUniforms.uNight.value = n;
  }
}

export const DAY_CYCLE_S = CYCLE;
