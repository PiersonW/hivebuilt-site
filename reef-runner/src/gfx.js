// The picture: the scene is drawn in high dynamic range, then finished like a photo: contact shadows, light
// spilling round bright things, real shafts of sunlight through the water, and a gentle grade.
// It watches how fast frames come and steps the quality down (never the game) on slower computers.
//   const gfx = new Gfx(renderer, scene, camera, { low });   gfx.render(dt);
// ?gfx=low skips all of this (Xbox, phones). ?q=0..5 holds one quality level (0 is best).
import * as THREE from 'three';
import { G, GLSL } from './ocean.js?v=8a46a8f';
import { hAt } from './world.js?v=8a46a8f';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// how many pixels to draw (million), edge smoothing, contact shadows, sun shafts, tree shadows
const TIERS = [
  { mp: 4.6, msaa: 4, ao: true, rays: true, bloom: true },
  { mp: 3.2, msaa: 4, ao: true, rays: true, bloom: true },
  { mp: 2.1, msaa: 4, ao: true, rays: true, bloom: true },
  { mp: 1.6, msaa: 2, ao: false, rays: true, bloom: true },
  { mp: 1.1, msaa: 2, ao: false, rays: false, bloom: true },
  { mp: 0.8, msaa: 0, ao: false, rays: false, bloom: false },
];

export class Gfx {
  constructor(renderer, scene, camera, { low = false } = {}) {
    this.r = renderer; this.scene = scene; this.cam = camera; this.low = low;
    this.rays = 1;                 // how much sun there is for the shafts (main.js: weather, night, the mines)
    if (low) return;
    if (!renderer.extensions.get('EXT_color_buffer_float') && !renderer.extensions.get('EXT_color_buffer_half_float')) { this.low = true; return; }
    const hold = new URLSearchParams(location.search).get('q');
    this.hold = hold !== null && TIERS[+hold] ? +hold : null;
    let saved = 0; try { saved = +localStorage.getItem('reefGfxTier') || 0; } catch {}
    this.tier = this.hold ?? Math.max(0, Math.min(TIERS.length - 1, saved));     // (where it settled last time)
    this.usual = 0; this.good = 0; this.block = [];
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    const V = () => ({ value: null });
    this.mBright = pass({ t: V(), px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
vec3 g(vec2 o) { vec3 c = texture2D(t, vUv + o * px).rgb; if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.0); c = clamp(c, 0.0, 24.0); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
void main() { vec3 c = (g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0))) * 0.25;
  float m = max(c.r, max(c.g, c.b)); c /= max(1.0 - m * 0.25, 0.15); gl_FragColor = vec4(max(c, vec3(0.0)), 1.0); }`);
    this.mDown = pass({ t: V(), px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main() { vec4 c = texture2D(t, vUv) * 4.0; c += texture2D(t, vUv + px * vec2(-1.0, -1.0)) + texture2D(t, vUv + px * vec2(1.0, -1.0)) + texture2D(t, vUv + px * vec2(-1.0, 1.0)) + texture2D(t, vUv + px); gl_FragColor = vec4(c.rgb / 8.0, 1.0); }`);
    this.mUp = pass({ t: V(), px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main() { vec4 c = vec4(0.0); c += texture2D(t, vUv + px * vec2(-2.0, 0.0)) + texture2D(t, vUv + px * vec2(2.0, 0.0)) + texture2D(t, vUv + px * vec2(0.0, 2.0)) + texture2D(t, vUv + px * vec2(0.0, -2.0));
  c += 2.0 * (texture2D(t, vUv + px * vec2(-1.0, 1.0)) + texture2D(t, vUv + px) + texture2D(t, vUv + px * vec2(1.0, -1.0)) + texture2D(t, vUv - px)); gl_FragColor = vec4(c.rgb / 12.0, 1.0); }`,
      { blending: THREE.AdditiveBlending, transparent: true });
    // contact shadows: how boxed-in each spot is by what's around it (from the depth picture)
    this.mAo = pass({ d: V(), px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, fp: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D d; uniform vec2 px, nf, fp;
float z(vec2 u) { float n = texture2D(d, u).r; return nf.x * nf.y / (nf.y - n * (nf.y - nf.x)); }
vec3 P(vec2 u) { float q = z(u); return vec3((u * 2.0 - 1.0) * fp * q, -q); }
void main() {
  vec3 p = P(vUv); if (-p.z > 90.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r1 = P(vUv + vec2(px.x, 0.0)) - p, l1 = p - P(vUv - vec2(px.x, 0.0)), u1 = P(vUv + vec2(0.0, px.y)) - p, b1 = p - P(vUv - vec2(0.0, px.y));
  vec3 n = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(b1.z) ? u1 : b1));
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0;
  float R = 0.75, rs = clamp(R / (-p.z * fp.y) * 0.5, px.y * 2.0, 0.12);
  for (int i = 0; i < 10; i++) {
    float f = (float(i) + 0.5) / 10.0, a = a0 + float(i) * 2.39996;
    vec3 v = P(vUv + vec2(cos(a) * px.x / px.y, sin(a)) * rs * f) - p; float l = dot(v, v);
    o += max(dot(v, n) - 0.02 - 0.004 * -p.z, 0.0) / (l + 0.02) * smoothstep(R * R * 1.6, 0.0, l) * R;
  }
  gl_FragColor = vec4(vec3(mix(clamp(1.0 - o * 0.17, 0.0, 1.0), 1.0, smoothstep(50.0, 90.0, -p.z))), 1.0);
}`);
    this.mAoB = pass({ t: V(), px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main() { float s = 0.0; for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px).r; gl_FragColor = vec4(vec3(s / 16.0), 1.0); }`);
    // sun shafts: smear the open sky near the sun away from it
    this.mRay = pass({ t: V(), d: V(), sun: { value: new THREE.Vector2() }, asp: { value: 1 } }, `varying vec2 vUv; uniform sampler2D t, d; uniform vec2 sun; uniform float asp;
void main() {
  vec2 v = (sun - vUv) * 0.62 / 28.0, u = vUv + v * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); float w = 1.0; vec3 s = vec3(0.0);
  for (int i = 0; i < 28; i++) { vec2 q = (u - sun) * vec2(asp, 1.0); float near = smoothstep(0.55, 0.0, length(q));
    s += clamp(texture2D(t, u).rgb, vec3(0.0), vec3(6.0)) * step(0.99999, texture2D(d, u).r) * near * w; w *= 0.955; u += v; }
  gl_FragColor = vec4(s / 28.0, 1.0);
}`);
    // underwater: walk along each line of sight and add up the sunlight that reaches it through the waves
    this.mVol = pass({ d: V(), nf: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, uT: G.uT, uUnder: G.uUnder, uDay: G.uDay, uSun: G.uSun, uSunW: G.uSunW, uSunCol: G.uSunCol, uTint: G.uTint, uHaze: G.uHaze, uFocus: G.uFocus, uCaus: G.uCaus, uNoise: G.uNoise, uHt: G.uHt }, `varying vec2 vUv; uniform sampler2D d; uniform vec2 nf; uniform mat4 inv;\n${GLSL}
void main() { float n = texture2D(d, vUv).r; vec4 q = inv * vec4(vUv * 2.0 - 1.0, n * 2.0 - 1.0, 1.0); vec3 v = q.xyz / q.w - cameraPosition; float len = length(v); v /= len; float dep = max(-cameraPosition.y, 0.0);
  if (v.y > 0.0) len = min(len, dep / max(v.y, 1e-3)); len = min(len, 52.0); float s = 0.0, st = len / 18.0, t = st * (floor(mod(gl_FragCoord.x, 4.0)) * 4.0 + floor(mod(gl_FragCoord.y, 4.0)) + 0.5) / 16.0;
  for (int i = 0; i < 18; i++) { vec3 p = cameraPosition + v * t; float k = -p.y; vec2 u = p.xz + uSunW.xz / uSunW.y * k; float c = texture2D(uCaus, u * 0.030, 1.2).r * texture2D(uCaus, u.yx * 0.011 + 0.2, 1.2).r; s += pow(max(c - 0.35, 0.0), 1.5) * exp(-k * 0.05 - t * 0.045) * smoothstep(0.0, 2.0, k + 1.0) * st; t += st; }
  float m = max(dot(v, uSunW), 0.0); gl_FragColor = vec4(s * vec3(0.10, 0.23, 0.25) * uTint * (0.05 + 0.26 * m * m * m) * (0.45 + 0.55 * smoothstep(1.0, 10.0, dep)), 1.0); }`);
    this.mVolB = pass({ t: V(), px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main() { vec3 s = vec3(0.0); for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px).rgb; gl_FragColor = vec4(s / 16.0, 1.0); }`);
    this.mOut = new THREE.ShaderMaterial({
      uniforms: { t: V(), b: V(), a: V(), r: V(), bk: { value: 0 }, ak: { value: 0 }, rk: { value: 0 }, warm: { value: 0 }, vol: { value: 0 }, wet: { value: 0 }, time: G.uT, noise: G.uNoise, hurt: { value: 0 }, asp: { value: 1 } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, b, a, r; uniform float bk, ak, rk, vol, wet, time, hurt, asp; uniform sampler2D noise;
void main() {
  vec2 uv = vUv; vec2 q0 = uv - 0.5; if (vol > 0.0) uv += vec2(sin(uv.y * 9.0 + time * 0.9), cos(uv.x * 8.0 + time * 0.8)) * 0.0011 * vol;
  if (wet > 0.01) { vec2 g = vec2(asp, 1.0) * uv; float a = texture2D(noise, g * vec2(0.55, 0.40) + vec2(0.0, time * 0.05)).g, b = texture2D(noise, g * vec2(1.3, 0.55) + vec2(0.3, time * 0.16)).r; float w = smoothstep(1.0 - wet * 0.75, 1.0, b * 0.6 + a * 0.5); uv += (vec2(a, b) - 0.5) * 0.022 * w * wet; }
  vec3 c = texture2D(t, uv).rgb; if (vol > 0.0) { vec2 k = q0 * dot(q0, q0) * 0.012 * vol; c.r = texture2D(t, uv + k).r; c.b = texture2D(t, uv - k).b; }
  float ao = mix(1.0, texture2D(a, vUv).r, ak);
  c *= mix(vec3(ao), vec3(1.0), vec3(0.0, 0.05, 0.14));
  c = mix(c, texture2D(b, vUv).rgb, bk) + texture2D(r, vUv).rgb * mix(vec3(1.0, 0.88, 0.7), vec3(1.0), vol) * rk;
  c *= 1.0 - dot(q0, q0) * mix(0.34, 0.62, vol); c = mix(c, vec3(0.55, 0.02, 0.01), hurt * smoothstep(0.10, 0.55, dot(q0, q0)));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  // a touch of contrast and colour, like a printed photo
  vec3 g = clamp(gl_FragColor.rgb, 0.0, 1.0); float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = max(mix(vec3(l), g, 1.16), vec3(0.0));
  gl_FragColor.rgb = g;
  #include <colorspace_fragment>
  g = gl_FragColor.rgb; gl_FragColor.rgb = mix(g, g * g * (3.0 - 2.0 * g), 0.32);
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}` });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.sv = new THREE.Vector3(); this.sf = new THREE.Vector3(); this.acc = 0; this.n = 0; this.slow = 0; this.tried = null;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight, r = this.r;
    if (this.low) { r.setSize(w, h); return; }
    const T = this.T = TIERS[this.tier];
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(T.mp * 1e6 / Math.max(1, w * h))));
    r.setSize(w, h);
    const W = Math.max(8, r.domElement.width), H = Math.max(8, r.domElement.height);
    for (const t of this.rts || []) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    const hf = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.main = hf(W, H, { samples: T.msaa, depthBuffer: true });
    if (T.ao || T.rays) { this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; }
    this.bl = []; if (T.bloom) for (let i = 0, a = W / 2, b = H / 2; i < 6; i++, a /= 2, b /= 2) this.bl.push(hf(a, b));
    this.ao = T.ao ? [hf(W / 2, H / 2, { type: THREE.UnsignedByteType }), hf(W / 2, H / 2, { type: THREE.UnsignedByteType })] : null;
    this.ray = T.rays ? hf(W / 4, H / 4) : null; this.ray2 = T.rays ? hf(W / 4, H / 4) : null;
    this.rts = [this.main, ...this.bl, ...(this.ao || []), ...(this.ray ? [this.ray, this.ray2] : [])];
    if (this.onTier) this.onTier(this.tier, T);
  }

  _p(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }

  render(dt) {
    const r = this.r;
    if (this.low) { r.render(this.scene, this.cam); return; }
    this._watch(dt);
    const T = this.T, U = (m) => m.uniforms, c = this.cam;
    r.setRenderTarget(this.main); r.render(this.scene, c);
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    const O = U(this.mOut);
    if (this.ao) {
      const a = U(this.mAo), t = Math.tan(c.fov * Math.PI / 360); a.d.value = this.main.depthTexture; a.px.value.set(1 / this.ao[0].width, 1 / this.ao[0].height); a.nf.value.set(c.near, c.far); a.fp.value.set(t * c.aspect, t);
      this._p(this.mAo, this.ao[0]);
      const b = U(this.mAoB); b.t.value = this.ao[0].texture; b.px.value.copy(a.px.value); this._p(this.mAoB, this.ao[1]);
      O.a.value = this.ao[1].texture; O.ak.value = 1;
    } else { O.a.value = this.white; O.ak.value = 0; }
    if (this.bl.length) {
      const B = this.bl, b = U(this.mBright); b.t.value = this.main.texture; b.px.value.set(1 / this.main.width, 1 / this.main.height); this._p(this.mBright, B[0]);
      const d = U(this.mDown), u = U(this.mUp);
      for (let i = 1; i < B.length; i++) { d.t.value = B[i - 1].texture; d.px.value.set(1 / B[i - 1].width, 1 / B[i - 1].height); this._p(this.mDown, B[i]); }
      for (let i = B.length - 1; i > 0; i--) { u.t.value = B[i].texture; u.px.value.set(0.7 / B[i].width, 0.7 / B[i].height); this._p(this.mUp, B[i - 1]); }
      O.b.value = B[0].texture; O.bk.value = 0.022;       // (six layers added up, so this is about a tenth of the light)
    } else { O.b.value = this.black; O.bk.value = 0; }
    O.rk.value = 0; O.r.value = this.black;
    O.vol.value = G.uUnder.value; O.asp.value = c.aspect;
    if (this.ray && G.uUnder.value > 0.5) { const R = U(this.mVol); R.d.value = this.main.depthTexture; R.inv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); this.mVol.uniforms.d.value = this.main.depthTexture; this.camPos = c.position;
      this.quad.material = this.mVol; r.setRenderTarget(this.ray); this.qc.matrixAutoUpdate = false; this.qc.matrixWorld.copy(c.matrixWorld); this.qc.matrixWorld.elements[12] = c.position.x; this.qc.matrixWorldAutoUpdate = false; r.render(this.qs, this.qc);
      const b = U(this.mVolB); b.t.value = this.ray.texture; b.px.value.set(1 / this.ray.width, 1 / this.ray.height); this._p(this.mVolB, this.ray2); O.r.value = this.ray2.texture; O.rk.value = this.rays; }
    else if (this.ray && this.rays > 0.02) {
      const v = this.sv.copy(G.uSun.value).transformDirection(c.matrixWorldInverse);
      if (v.z < -0.05) {
        const p = this.sf.copy(G.uSun.value).multiplyScalar(5000).add(c.position).project(c), R = U(this.mRay);
        const vis = Math.max(0, 1 - Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.y)) - 1) / 0.7);
        if (vis > 0) {
          R.t.value = (this.bl[0] || this.main).texture; if (this.bl[0]) R.t.value = this.main.texture;
          R.d.value = this.main.depthTexture; R.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); R.asp.value = c.aspect;
          this._p(this.mRay, this.ray); O.r.value = this.ray.texture; O.rk.value = 0.4 * vis * this.rays;
        }
      }
    }
    O.t.value = this.main.texture;
    this._p(this.mOut, null);
    r.autoClear = auto; r.shadowMap.autoUpdate = sh;
    this.stats = { calls, tris };
  }

  // Too slow for a few seconds: one step down. If that didn't help (a slow screen, or the processor is what's
  // busy), go back and accept that speed. Smooth for a while: try one step up; if that turns out too slow, come
  // back down and wait longer before trying it again (another program may just have been busy).
  _watch(dt) {
    if (this.hold !== null || document.hidden || dt <= 0 || dt > 0.09) return;
    this.acc += dt; this.n++; this.clock = (this.clock || 0) + dt;
    if (this.acc < 1.5) return;
    const ms = this.acc / this.n * 1000; this.acc = 0; this.n = 0;
    if ((this.warm = (this.warm || 0) + 1) < 4) return;         // (everything is still loading in)
    if (this.tried) {
      if (--this.tried.wait > 0) return;
      if (ms > this.tried.ms * 0.93) { if (++this.tried.miss >= 2) { this.usual = Math.max(ms, this.tried.ms); const t = this.tried.from; this.tried = null; this.slow = this.good = 0; this.block[t] = null; this._set(t); return; } }
      else this.tried = null;
    }
    const limit = Math.max(20.5, this.usual * 1.12), fine = Math.max(17.8, this.usual * 1.04);
    this.slow = ms > limit ? this.slow + 1 : 0; this.good = ms < fine && !this.tried ? this.good + 1 : 0;
    if (this.slow >= 2 && this.tier < TIERS.length - 1) {
      const b = this.block[this.tier], again = b ? b.wait * 4 : 45;
      this.block[this.tier] = { wait: again, until: this.clock + again };
      this.slow = 0; this.tried = this.tried ? { ...this.tried, wait: 2 } : { ms, from: this.tier, wait: 2, miss: 0 };
      this._set(this.tier + 1);
    } else if (this.good >= 4 && this.tier > 0 && !(this.block[this.tier - 1] && this.clock < this.block[this.tier - 1].until)) { this.good = 0; this._set(this.tier - 1); }
  }
  _set(t) { this.tier = t; try { localStorage.setItem('reefGfxTier', t); } catch {} this.resize(); }
}
