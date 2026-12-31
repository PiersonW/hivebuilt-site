// The picture: drawn in high dynamic range, then finished like film: contact shadows, light shafts between the canyon
// walls, glow, motion blur and a gentle grade. It lowers its own quality on slower computers. ?q=0..5 holds a level.
import * as THREE from 'three';
import { G, HEAD } from './shade.js?v=ae666b9';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// how many pixels to draw (million), edge smoothing, contact shadows, light shafts, glow, motion blur
const TIERS = [
  { mp: 4.6, msaa: 4, ao: true, rays: true, bloom: true, mb: 9 },
  { mp: 3.2, msaa: 4, ao: true, rays: true, bloom: true, mb: 9 },
  { mp: 2.1, msaa: 4, ao: true, rays: true, bloom: true, mb: 7 },
  { mp: 1.6, msaa: 2, ao: false, rays: true, bloom: true, mb: 6 },
  { mp: 1.1, msaa: 2, ao: false, rays: false, bloom: true, mb: 5 },
  { mp: 0.8, msaa: 0, ao: false, rays: false, bloom: false, mb: 0 },
];

export class Gfx {
  constructor(renderer, scene, camera, { low = false } = {}) {
    this.r = renderer; this.scene = scene; this.cam = camera; this.low = low;
    this.rays = 1;                 // how much sun there is for the shafts (main.js: weather, night, the mines)
    this.blur = 1; this.low = false; this.pv = new THREE.Matrix4(); this.pp = new THREE.Vector3(); this.m4 = new THREE.Matrix4(); renderer.extensions.get('EXT_color_buffer_float'); renderer.extensions.get('EXT_color_buffer_half_float');
    const hold = new URLSearchParams(location.search).get('q');
    this.hold = hold !== null && TIERS[+hold] ? +hold : null;
    let saved = 0; try { saved = +(localStorage.getItem('thunderTrailsGfxTier') ?? (low ? 3 : 0)); } catch {}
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
  vec3 p = P(vUv); if (-p.z > 400.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r1 = P(vUv + vec2(px.x, 0.0)) - p, l1 = p - P(vUv - vec2(px.x, 0.0)), u1 = P(vUv + vec2(0.0, px.y)) - p, b1 = p - P(vUv - vec2(0.0, px.y));
  vec3 n = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(b1.z) ? u1 : b1));
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0;
  float R = 0.5 + min(-p.z * 0.02, 5.0), rs = clamp(R / (-p.z * fp.y) * 0.5, px.y * 2.0, 0.12);
  for (int i = 0; i < 10; i++) {
    float f = (float(i) + 0.5) / 10.0, a = a0 + float(i) * 2.39996;
    vec3 v = P(vUv + vec2(cos(a) * px.x / px.y, sin(a)) * rs * f) - p; float l = dot(v, v);
    o += max(dot(v, n) - 0.02 - 0.004 * -p.z, 0.0) / (l + 0.02) * smoothstep(R * R * 1.6, 0.0, l) * R;
  }
  gl_FragColor = vec4(vec3(mix(clamp(1.0 - o * 0.17, 0.0, 1.0), 1.0, smoothstep(250.0, 400.0, -p.z))), 1.0);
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
    // haze lit by the sun: walk along each line of sight and add up where the canyon walls let the light through
    this.mVol = pass({ ...G, d: V(), inv: { value: new THREE.Matrix4() }, cp: { value: new THREE.Vector3() }, dens: { value: 1 } }, `varying vec2 vUv; uniform sampler2D d; uniform mat4 inv; uniform vec3 cp; uniform float dens;
${HEAD}
void main() { float n = texture2D(d, vUv).r; vec4 q = inv * vec4(vUv * 2.0 - 1.0, n * 2.0 - 1.0, 1.0); vec3 v = q.xyz / q.w; float len = length(v); v /= len; len = min(len, 1500.0); float s = 0.0, a = 0.0, st = len / 20.0, t = st * (floor(mod(gl_FragCoord.x, 4.0)) * 4.0 + floor(mod(gl_FragCoord.y, 4.0)) + 0.5) / 16.0;
  for (int i = 0; i < 20; i++) { vec3 p = cp + v * t; float h = max(p.y - field(p.xz).a, 0.0), k = exp(-h / 150.0) * (0.6 + 0.8 * texture2D(uNoise, p.xz * 0.0016 + vec2(uT * 0.004, p.y * 0.003)).r); s += sunVis(p) * k * st; t += st; }
  float m = max(dot(v, uSun), 0.0); gl_FragColor = vec4(s * 0.00042 * dens * uSunCol * (0.16 + 0.55 * m * m + 1.1 * pow(m, 9.0)), 1.0); }`);
    this.mVolB = pass({ t: V(), px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main() { vec3 s = vec3(0.0); for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px).rgb; gl_FragColor = vec4(s / 16.0, 1.0); }`);
    this.mOut = new THREE.ShaderMaterial({ defines: { MB: 9 },
      uniforms: { t: V(), b: V(), a: V(), r: V(), vo: V(), d: V(), nf: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, mv: { value: new THREE.Vector3() }, bk: { value: 0 }, ak: { value: 0 }, rk: { value: 0 }, vk: { value: 0 }, mb: { value: 0 }, near: { value: 45 }, hurt: { value: 0 }, grey: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, b, a, r, vo, d; uniform mat4 inv, prev; uniform vec3 mv, tint; uniform vec2 nf; uniform float bk, ak, rk, vk, mb, near, hurt, grey;
float z(vec2 u) { float n = texture2D(d, u).r; return nf.x * nf.y / (nf.y - n * (nf.y - nf.x)); }
void main() {
  vec2 q0 = vUv - 0.5; vec3 c = texture2D(t, vUv).rgb;
#if MB > 0
  if (mb > 0.0) { float n = texture2D(d, vUv).r; vec4 w = inv * vec4(vUv * 2.0 - 1.0, n * 2.0 - 1.0, 1.0); vec3 p = w.xyz / w.w; float zz = length(p); vec4 o = prev * vec4(p + mv, 1.0); vec2 vel = (vUv - (o.xy / o.w * 0.5 + 0.5)) * mb; float l = length(vel); vel *= min(1.0, 0.045 / max(l, 1e-5)); vel *= smoothstep(near, near * 1.7, zz);
    if (l > 0.0006) { float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, tw = 1.0; for (int i = 0; i < MB; i++) { vec2 u = vUv + vel * ((float(i) + 0.5 + j) / float(MB) - 0.5); float k = smoothstep(near, near * 1.3, z(u)); c += min(texture2D(t, u).rgb, vec3(12.0)) * k; tw += k; } c /= tw; } }
#endif
  c *= mix(vec3(mix(1.0, texture2D(a, vUv).r, ak)), vec3(1.0), vec3(0.0, 0.05, 0.14));
  c = mix(c, texture2D(b, vUv).rgb, bk) + texture2D(r, vUv).rgb * vec3(1.0, 0.88, 0.7) * rk + texture2D(vo, vUv).rgb * vk; c *= tint;
  c *= 1.0 - dot(q0, q0) * 0.42; float e = dot(q0, q0); c = mix(c, vec3(0.5, 0.02, 0.01), hurt * smoothstep(0.08, 0.5, e)); c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), min(1.0, grey * 1.2)); c *= 1.0 - smoothstep(0.30 - grey * 0.28, 0.62 - grey * 0.30, e) * grey * 1.3;
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  vec3 g = clamp(gl_FragColor.rgb, 0.0, 1.0); float l2 = dot(g, vec3(0.2126, 0.7152, 0.0722)); g = max(mix(vec3(l2), g, 1.14), vec3(0.0)); gl_FragColor.rgb = g;
  #include <colorspace_fragment>
  g = gl_FragColor.rgb; g = mix(g, g * g * (3.0 - 2.0 * g), 0.34); g += (vec3(-0.012, 0.0, 0.016) * (1.0 - l2) + vec3(0.014, 0.004, -0.012) * l2); gl_FragColor.rgb = g + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}` });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.sv = new THREE.Vector3(); this.sf = new THREE.Vector3(); this.acc = 0; this.n = 0; this.slow = 0; this.tried = null;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight, r = this.r;
    const T = this.T = TIERS[this.tier];
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(T.mp * 1e6 / Math.max(1, w * h))));
    r.setSize(w, h);
    const W = Math.max(8, r.domElement.width), H = Math.max(8, r.domElement.height);
    for (const t of this.rts || []) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    const hf = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.main = hf(W, H, { samples: T.msaa, depthBuffer: true });
    { this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; }
    this.bl = []; if (T.bloom) for (let i = 0, a = W / 2, b = H / 2; i < 6; i++, a /= 2, b /= 2) this.bl.push(hf(a, b));
    this.ao = T.ao ? [hf(W / 2, H / 2, { type: THREE.UnsignedByteType }), hf(W / 2, H / 2, { type: THREE.UnsignedByteType })] : null;
    this.ray = T.rays ? hf(W / 4, H / 4) : null; this.ray2 = T.rays ? hf(W / 3, H / 3) : null; this.ray3 = T.rays ? hf(W / 3, H / 3) : null;
    this.rts = [this.main, ...this.bl, ...(this.ao || []), ...(this.ray ? [this.ray, this.ray2, this.ray3] : [])];
    this.mOut.defines.MB = T.mb; this.mOut.needsUpdate = true; if (this.onTier) this.onTier(this.tier, T);
  }

  _p(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }

  render(dt) {
    const r = this.r;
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
      O.b.value = B[0].texture; O.bk.value = 0.026;       // (six layers added up, so this is about a tenth of the light)
    } else { O.b.value = this.black; O.bk.value = 0; }
    O.rk.value = 0; O.r.value = this.black;
    const pi = this.m4.copy(c.matrixWorld).setPosition(0, 0, 0).multiply(c.projectionMatrixInverse); O.vk.value = 0; O.vo.value = this.black;
    if (this.ray && this.rays > 0.01) { const R = U(this.mVol); R.d.value = this.main.depthTexture; R.inv.value.copy(pi); R.cp.value.copy(c.position); R.dens.value = this.rays; this._p(this.mVol, this.ray2); const b = U(this.mVolB); b.t.value = this.ray2.texture; b.px.value.set(1 / this.ray2.width, 1 / this.ray2.height); this._p(this.mVolB, this.ray3); O.vo.value = this.ray3.texture; O.vk.value = 1; }
    O.d.value = this.main.depthTexture; O.nf.value.set(c.near, c.far); O.inv.value.copy(pi); O.mv.value.copy(c.position).sub(this.pp); const jump = O.mv.value.length() > 60; O.prev.value.copy(this.pv); O.mb.value = jump || !dt ? 0 : this.blur * Math.min(1.6, (1 / 60) / Math.max(dt, .004)) * .55; this.pp.copy(c.position); this.pv.copy(c.matrixWorld).setPosition(0, 0, 0).invert().premultiply(c.projectionMatrix);
    if (this.ray && this.rays > 0.02) {
      const v = this.sv.copy(G.uSun.value).transformDirection(c.matrixWorldInverse);
      if (v.z < -0.05) {
        const p = this.sf.copy(G.uSun.value).multiplyScalar(5000).add(c.position).project(c), R = U(this.mRay);
        const vis = Math.max(0, 1 - Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.y)) - 1) / 0.7);
        if (vis > 0) {
          R.t.value = (this.bl[0] || this.main).texture; if (this.bl[0]) R.t.value = this.main.texture;
          R.d.value = this.main.depthTexture; R.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); R.asp.value = c.aspect;
          this._p(this.mRay, this.ray); O.r.value = this.ray.texture; O.rk.value = 0.30 * vis * Math.min(1, this.rays);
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
  _set(t) { this.tier = t; try { localStorage.setItem('thunderTrailsGfxTier', t); } catch {} this.resize(); }
}
