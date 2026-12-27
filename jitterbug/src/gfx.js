// The picture: drawn in high dynamic range, then finished: contact shadows, glow, a little lens blur, colour grade.
// It lowers its own quality on slower computers. ?q=0..4 holds a level.
import * as THREE from 'three';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const TIERS = [
  { mp: 4.6, msaa: 4, ao: 1, dof: 14, refl: .6, tex: 4096, shadow: 2048, near: 2.6, mid: 6 },
  { mp: 3.0, msaa: 4, ao: 1, dof: 12, refl: .5, tex: 4096, shadow: 2048, near: 2.0, mid: 5 },
  { mp: 2.0, msaa: 4, ao: 1, dof: 8, refl: .4, tex: 2048, shadow: 2048, near: 1.6, mid: 3.5 },
  { mp: 1.4, msaa: 2, ao: 0, dof: 0, refl: .33, tex: 2048, shadow: 1024, near: 1.2, mid: 2.4 },
  { mp: 0.9, msaa: 0, ao: 0, dof: 0, refl: 0, tex: 1024, shadow: 1024, near: 0.9, mid: 1.6 },
];
const IGN = 'float ign() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }';
export class Gfx {
  constructor(r, { low = false } = {}) {
    this.r = r; r.extensions.get('EXT_color_buffer_float'); r.extensions.get('EXT_color_buffer_half_float'); const hold = new URLSearchParams(location.search).get('q'); this.hold = hold !== null && TIERS[+hold] ? +hold : null; let sv = null; try { sv = localStorage.getItem('jitterbugTier'); } catch {}
    this.tier = this.hold ?? Math.max(0, Math.min(TIERS.length - 1, sv === null ? (low ? 3 : 1) : +sv)); this.T = TIERS[this.tier]; this.usual = 0; this.good = this.slow = 0; this.block = []; this.acc = this.n = 0;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); const V = () => ({ value: null }), V2 = () => ({ value: new THREE.Vector2() });
    const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.mBright = pass({ t: V(), px: V2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; vec3 g(vec2 o) { vec3 c = texture2D(t, vUv + o * px).rgb; if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.0); c = clamp(c, 0.0, 24.0); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
void main() { vec3 c = (g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0))) * 0.25; float m = max(c.r, max(c.g, c.b)); c /= max(1.0 - m * 0.25, 0.15); gl_FragColor = vec4(max(c, vec3(0.0)), 1.0); }`);
    this.mDown = pass({ t: V(), px: V2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main() { vec4 c = texture2D(t, vUv) * 4.0; c += texture2D(t, vUv - px) + texture2D(t, vUv + px * vec2(1.0, -1.0)) + texture2D(t, vUv + px * vec2(-1.0, 1.0)) + texture2D(t, vUv + px); gl_FragColor = vec4(c.rgb / 8.0, 1.0); }`);
    this.mUp = pass({ t: V(), px: V2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main() { vec4 c = texture2D(t, vUv + px * vec2(-2.0, 0.0)) + texture2D(t, vUv + px * vec2(2.0, 0.0)) + texture2D(t, vUv + px * vec2(0.0, 2.0)) + texture2D(t, vUv + px * vec2(0.0, -2.0)); c += 2.0 * (texture2D(t, vUv + px * vec2(-1.0, 1.0)) + texture2D(t, vUv + px) + texture2D(t, vUv + px * vec2(1.0, -1.0)) + texture2D(t, vUv - px)); gl_FragColor = vec4(c.rgb / 12.0, 1.0); }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.mAo = pass({ d: V(), px: V2(), nf: V2(), fp: V2() }, `varying vec2 vUv; uniform sampler2D d; uniform vec2 px, nf, fp; ${IGN}
float z(vec2 u) { float n = texture2D(d, u).r; return nf.x * nf.y / (nf.y - n * (nf.y - nf.x)); } vec3 P(vec2 u) { float q = z(u); return vec3((u * 2.0 - 1.0) * fp * q, -q); }
void main() { vec3 p = P(vUv); vec3 r1 = P(vUv + vec2(px.x, 0.0)) - p, l1 = p - P(vUv - vec2(px.x, 0.0)), u1 = P(vUv + vec2(0.0, px.y)) - p, b1 = p - P(vUv - vec2(0.0, px.y)); vec3 n = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(b1.z) ? u1 : b1)); float a0 = ign() * 6.2832, o = 0.0, R = 0.012 + min(-p.z * 0.055, 0.35), rs = clamp(R / (-p.z * fp.y) * 0.5, px.y * 2.0, 0.12);
  for (int i = 0; i < 10; i++) { float f = (float(i) + 0.5) / 10.0, a = a0 + float(i) * 2.39996; vec3 v = P(vUv + vec2(cos(a) * px.x / px.y, sin(a)) * rs * f) - p; float l = dot(v, v); o += max(dot(v, n) - 0.003 * -p.z, 0.0) / (l + 0.02 * R * R) * smoothstep(R * R * 1.6, 0.0, l) * R; } gl_FragColor = vec4(vec3(clamp(1.0 - o * 0.17, 0.0, 1.0)), 1.0); }`);
    this.mAoB = pass({ t: V(), px: V2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main() { float s = 0.0; for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px).r; gl_FragColor = vec4(vec3(s / 16.0), 1.0); }`);
    this.grade = { lift: new THREE.Vector3(0, 0, 0), gain: new THREE.Vector3(1, 1, 1), sat: { value: 1.1 }, ex: { value: 1 } };
    this.mOut = new THREE.ShaderMaterial({ defines: { DOF: 12 }, uniforms: { t: V(), b: V(), a: V(), d: V(), nf: V2(), px: V2(), bk: { value: 0 }, ak: { value: 0 }, focus: { value: .3 }, blur: { value: 1 }, hurt: { value: 0 }, dark: { value: 0 }, lift: { value: this.grade.lift }, gain: { value: this.grade.gain }, sat: this.grade.sat, ex: this.grade.ex, fly: { value: 0 } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, b, a, d; uniform vec2 nf, px; uniform vec3 lift, gain; uniform float bk, ak, focus, blur, hurt, dark, sat, ex, fly; ${IGN}
float z(vec2 u) { float n = texture2D(d, u).r; return nf.x * nf.y / (nf.y - n * (nf.y - nf.x)); } float coc(float q) { return q > focus ? min(1.0, max(0.0, (q - focus * 9.0) / (q + 6.0)) * 1.1) : clamp((focus * 0.32 - q) / (focus * 0.32), 0.0, 1.0); }
void main() { vec2 q0 = vUv - 0.5; vec3 c = texture2D(t, vUv).rgb; float ao = mix(1.0, texture2D(a, vUv).r, ak);
#if DOF > 0
  { float z0 = z(vUv), c0 = coc(z0) * blur; float R = max(c0, 0.0) * 5.5; vec3 s = min(c, vec3(14.0)); float w = 1.0, j = ign() * 6.2832; if (R > 0.35) { for (int i = 0; i < DOF; i++) { float f = sqrt((float(i) + 0.5) / float(DOF)), an = float(i) * 2.39996 + j; vec2 u = vUv + vec2(cos(an), sin(an)) * f * R * px; float zq = z(u), k = zq > z0 - 0.4 * z0 ? 1.0 : coc(zq) * blur; s += min(texture2D(t, u).rgb, vec3(14.0)) * k; w += k; } c = s / w; } }
#endif
  c *= mix(vec3(ao), vec3(1.0), vec3(0.06, 0.03, 0.0)); c = mix(c, texture2D(b, vUv).rgb, bk) * ex; float e = dot(q0, q0); c *= 1.0 - e * 0.55; c = mix(c, vec3(0.45, 0.02, 0.015), hurt * smoothstep(0.05, 0.5, e)); c *= 1.0 - dark; gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  vec3 g = clamp(gl_FragColor.rgb, 0.0, 1.0); float l = dot(g, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor.rgb = max(mix(vec3(l), g, sat), vec3(0.0)) * gain;
  #include <colorspace_fragment>
  g = gl_FragColor.rgb; g = mix(g, g * g * (3.0 - 2.0 * g), 0.28); g += lift * (1.0 - l) * (1.0 - l); gl_FragColor.rgb = g + (ign() - 0.5) / 200.0; }` });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, r = this.r, T = this.T = TIERS[this.tier]; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(T.mp * 1e6 / Math.max(1, w * h)))); r.setSize(w, h); const W = Math.max(8, r.domElement.width), H = Math.max(8, r.domElement.height); for (const t of this.rts || []) { t.depthTexture?.dispose(); t.dispose(); }
    const hf = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.main = hf(W, H, { samples: T.msaa, depthBuffer: true }); this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; this.bl = []; for (let i = 0, a = W / 2, b = H / 2; i < 6; i++, a /= 2, b /= 2) this.bl.push(hf(a, b)); this.ao = T.ao ? [0, 1].map(() => hf(W / 2, H / 2, { type: THREE.UnsignedByteType })) : null;
    this.refl = T.refl ? hf(W * T.refl, H * T.refl, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: T.msaa > 2 ? 2 : 0 }) : null; this.rts = [this.main, ...this.bl, ...(this.ao || []), ...(this.refl ? [this.refl] : [])]; this.mOut.defines.DOF = T.dof; this.mOut.needsUpdate = true; this.onTier?.(T);
  }
  _p(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  // floor: { mesh, mirror(cam) } draws the upside-down room first, for the shine
  render(scene, c, dt, floor) {
    const r = this.r, u = (m) => m.uniforms, O = u(this.mOut); this._watch(dt); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; r.info.autoReset = false; r.info.reset();
    if (floor) { floor.use(this.refl); if (this.refl) floor.mirror(r, scene, c, this.refl); } r.setRenderTarget(this.main); r.render(scene, c); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles }; const auto = r.autoClear; r.autoClear = false;
    if (this.ao) { const a = u(this.mAo), t = Math.tan(c.fov * Math.PI / 360); a.d.value = this.main.depthTexture; a.px.value.set(1 / this.ao[0].width, 1 / this.ao[0].height); a.nf.value.set(c.near, c.far); a.fp.value.set(t * c.aspect, t); this._p(this.mAo, this.ao[0]); const b = u(this.mAoB); b.t.value = this.ao[0].texture; b.px.value.copy(a.px.value); this._p(this.mAoB, this.ao[1]); O.a.value = this.ao[1].texture; O.ak.value = .85; } else { O.a.value = this.white; O.ak.value = 0; }
    const B = this.bl, b = u(this.mBright); b.t.value = this.main.texture; b.px.value.set(1 / this.main.width, 1 / this.main.height); this._p(this.mBright, B[0]); const d = u(this.mDown), q = u(this.mUp); for (let i = 1; i < B.length; i++) { d.t.value = B[i - 1].texture; d.px.value.set(1 / B[i - 1].width, 1 / B[i - 1].height); this._p(this.mDown, B[i]); } for (let i = B.length - 1; i > 0; i--) { q.t.value = B[i].texture; q.px.value.set(.7 / B[i].width, .7 / B[i].height); this._p(this.mUp, B[i - 1]); }
    O.b.value = B[0].texture; O.bk.value = .030 * (this.glow ?? 1); O.d.value = this.main.depthTexture; O.nf.value.set(c.near, c.far); O.px.value.set(1 / this.main.width, 1 / this.main.height); O.t.value = this.main.texture; this._p(this.mOut, null); r.autoClear = auto;
  }
  _watch(dt) {
    if (this.hold !== null || document.hidden || dt <= 0 || dt > .12) return; this.acc += dt; this.n++; this.clock = (this.clock || 0) + dt; if (this.acc < 1.5) return; const ms = this.acc / this.n * 1000; this.acc = this.n = 0; if ((this.warm = (this.warm || 0) + 1) < 4) return;
    if (this.tried) { if (--this.tried.wait > 0) return; if (ms > this.tried.ms * .93) { if (++this.tried.miss >= 2) { this.usual = Math.max(ms, this.tried.ms); const t = this.tried.from; this.tried = null; this.slow = this.good = 0; this.block[t] = null; this._set(t); return; } } else this.tried = null; }
    const limit = Math.max(20.5, this.usual * 1.12), fine = Math.max(17.8, this.usual * 1.04); this.slow = ms > limit ? this.slow + 1 : 0; this.good = ms < fine && !this.tried ? this.good + 1 : 0;
    if (this.slow >= 2 && this.tier < TIERS.length - 1) { const b = this.block[this.tier], again = b ? b.wait * 4 : 45; this.block[this.tier] = { wait: again, until: this.clock + again }; this.slow = 0; this.tried = this.tried ? { ...this.tried, wait: 2 } : { ms, from: this.tier, wait: 2, miss: 0 }; this._set(this.tier + 1); } else if (this.good >= 5 && this.tier > 0 && !(this.block[this.tier - 1] && this.clock < this.block[this.tier - 1].until)) { this.good = 0; this._set(this.tier - 1); }
  }
  _set(t) { this.tier = t; try { localStorage.setItem('jitterbugTier', t); } catch {} this.resize(); }
}
