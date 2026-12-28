// The picture: drawn in high dynamic range, then finished with contact shadows, soft glow, a gentle grade and the
// shrinking blur. It steps the quality down by itself on slow computers. ?gfx=low skips it; ?q=0..4 holds a level.
import * as THREE from 'three';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const TIERS = [{ mp: 3.6, msaa: 4, ao: true, bloom: true }, { mp: 2.1, msaa: 4, ao: true, bloom: true }, { mp: 1.5, msaa: 2, ao: false, bloom: true }, { mp: 1, msaa: 0, ao: false, bloom: true }, { mp: 0.7, msaa: 0, ao: false, bloom: false }];
const KEY = 'shrinkGfxTier';
export class Gfx {
  constructor(renderer, scene, camera, { low = false } = {}) {
    this.r = renderer; this.scene = scene; this.cam = camera; this.low = low; this.warp = 0; this.flash = 0; this.tint = new THREE.Color(1, 1, 1);
    if (!low && !renderer.extensions.get('EXT_color_buffer_float') && !renderer.extensions.get('EXT_color_buffer_half_float')) this.low = true;
    if (this.low) { this.resize(); return; }
    const hold = new URLSearchParams(location.search).get('q'); this.hold = hold !== null && TIERS[+hold] ? +hold : null;
    let saved = 0; try { saved = +localStorage.getItem(KEY) || 0; } catch {} this.tier = this.hold ?? Math.max(0, Math.min(TIERS.length - 1, saved));
    this.acc = this.n = this.slow = this.good = this.warm = this.clock = 0; this.until = [];
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const V = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() }), pass = (uniforms, fragmentShader, x = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...x }), H = 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px;\n';
    this.mBright = pass({ t: V(), px: v2() }, H + 'vec3 g(vec2 o) { vec3 c = texture2D(t, vUv + o * px).rgb; if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.0); return clamp(c, 0.0, 12.0); } void main() { vec3 c = (g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0))) * 0.25; gl_FragColor = vec4(c * smoothstep(0.5, 1.6, max(c.r, max(c.g, c.b))), 1.0); }');
    this.mDown = pass({ t: V(), px: v2() }, H + 'void main() { vec4 c = texture2D(t, vUv) * 4.0; c += texture2D(t, vUv - px) + texture2D(t, vUv + px * vec2(1.0, -1.0)) + texture2D(t, vUv + px * vec2(-1.0, 1.0)) + texture2D(t, vUv + px); gl_FragColor = vec4(c.rgb / 8.0, 1.0); }');
    this.mUp = pass({ t: V(), px: v2() }, H + 'void main() { vec4 c = texture2D(t, vUv + px * vec2(-2.0, 0.0)) + texture2D(t, vUv + px * vec2(2.0, 0.0)) + texture2D(t, vUv + px * vec2(0.0, 2.0)) + texture2D(t, vUv + px * vec2(0.0, -2.0)); c += 2.0 * (texture2D(t, vUv + px * vec2(-1.0, 1.0)) + texture2D(t, vUv + px) + texture2D(t, vUv + px * vec2(1.0, -1.0)) + texture2D(t, vUv - px)); gl_FragColor = vec4(c.rgb / 12.0, 1.0); }', { blending: THREE.AdditiveBlending, transparent: true });
    this.mAo = pass({ d: V(), px: v2(), nf: v2(), fp: v2() }, `varying vec2 vUv; uniform sampler2D d; uniform vec2 px, nf, fp;
float z(vec2 u) { float n = texture2D(d, u).r; return nf.x * nf.y / (nf.y - n * (nf.y - nf.x)); } vec3 P(vec2 u) { float q = z(u); return vec3((u * 2.0 - 1.0) * fp * q, -q); }
void main() { vec3 p = P(vUv); vec3 r1 = P(vUv + vec2(px.x, 0.0)) - p, l1 = p - P(vUv - vec2(px.x, 0.0)), u1 = P(vUv + vec2(0.0, px.y)) - p, b1 = p - P(vUv - vec2(0.0, px.y)); vec3 n = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(b1.z) ? u1 : b1));
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0, R = 1.6, rs = clamp(R / (-p.z * fp.y) * 0.5, px.y * 2.0, 0.14);
  for (int i = 0; i < 10; i++) { float f = (float(i) + 0.5) / 10.0, a = a0 + float(i) * 2.39996; vec3 v = P(vUv + vec2(cos(a) * px.x / px.y, sin(a)) * rs * f) - p; float l = dot(v, v); o += max(dot(v, n) - 0.03 - 0.004 * -p.z, 0.0) / (l + 0.05) * smoothstep(R * R * 1.6, 0.0, l) * R; }
  gl_FragColor = vec4(vec3(mix(clamp(1.0 - o * 0.17, 0.0, 1.0), 1.0, smoothstep(50.0, 90.0, -p.z))), 1.0); }`);
    this.mAoB = pass({ t: V(), px: v2() }, H + 'void main() { float s = 0.0; for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px).r; gl_FragColor = vec4(vec3(s / 16.0), 1.0); }');
    this.mOut = new THREE.ShaderMaterial({ uniforms: { t: V(), b: V(), a: V(), k: { value: new THREE.Vector4() }, tint: { value: this.tint } }, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; uniform sampler2D t, b, a; uniform vec4 k; uniform vec3 tint;
void main() { vec2 q = vUv - 0.5; vec3 c;
  if (k.z > 0.01) { c = vec3(0.0); float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); for (int i = 0; i < 14; i++) { float f = (float(i) + j) / 14.0 * 0.42 * k.z; c += vec3(texture2D(t, 0.5 + q * (1.0 - f * 1.06)).r, texture2D(t, 0.5 + q * (1.0 - f)).g, texture2D(t, 0.5 + q * (1.0 - f * 0.94)).b); } c /= 14.0; }
  else { vec2 e = q * dot(q, q) * 0.010; c = vec3(texture2D(t, vUv + e).r, texture2D(t, vUv).g, texture2D(t, vUv - e).b); }
  c *= mix(vec3(mix(1.0, texture2D(a, vUv).r, k.y)), vec3(1.0), vec3(0.18, 0.0, 0.03)); c += texture2D(b, vUv).rgb * k.x; c *= tint; c *= 1.0 - dot(q, q) * 0.75; c += vec3(0.75, 0.95, 1.0) * k.w;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  vec3 g = clamp(gl_FragColor.rgb, 0.0, 1.0); g = max(mix(vec3(dot(g, vec3(0.2126, 0.7152, 0.0722))), g, 1.12), vec3(0.0)); gl_FragColor.rgb = g;
  #include <colorspace_fragment>
  g = gl_FragColor.rgb; gl_FragColor.rgb = mix(g, g * g * (3.0 - 2.0 * g), 0.28) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }` });
    const px1 = (v) => { const x = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); x.needsUpdate = true; return x; }; this.white = px1(255); this.black = px1(0); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, r = this.r; if (this.low) { r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); r.setSize(w, h); return; }
    const T = this.T = TIERS[this.tier]; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(T.mp * 1e6 / Math.max(1, w * h)))); r.setSize(w, h); const W = Math.max(8, r.domElement.width), H = Math.max(8, r.domElement.height);
    for (const t of this.rts || []) { t.depthTexture?.dispose(); t.dispose(); }
    const hf = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = hf(W, H, { samples: T.msaa, depthBuffer: true }); if (T.ao) { this.main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; }
    this.bl = []; if (T.bloom) for (let i = 0, a = W / 2, b = H / 2; i < 6; i++, a /= 2, b /= 2) this.bl.push(hf(a, b)); this.ao = T.ao ? [0, 1].map(() => hf(W / 2, H / 2, { type: THREE.UnsignedByteType })) : null; this.rts = [this.main, ...this.bl, ...(this.ao || [])];
  }
  _p(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.qs, this.qc); }
  render(dt) {
    const r = this.r, c = this.cam; if (this.low) { r.render(this.scene, c); return; } this._watch(dt); r.setRenderTarget(this.main); r.render(this.scene, c); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
    const O = this.mOut.uniforms, ac = r.autoClear; r.autoClear = false; let bk = 0, ak = 0; O.a.value = this.white; O.b.value = this.black;
    if (this.ao) { const a = this.mAo.uniforms, t = Math.tan(c.fov * Math.PI / 360); a.d.value = this.main.depthTexture; a.px.value.set(1 / this.ao[0].width, 1 / this.ao[0].height); a.nf.value.set(c.near, c.far); a.fp.value.set(t * c.aspect, t); this._p(this.mAo, this.ao[0]); const b = this.mAoB.uniforms; b.t.value = this.ao[0].texture; b.px.value.copy(a.px.value); this._p(this.mAoB, this.ao[1]); O.a.value = this.ao[1].texture; ak = 1; }
    if (this.bl.length) { const B = this.bl, go = (m, s, d, k) => { m.uniforms.t.value = s.texture; m.uniforms.px.value.set(k / s.width, k / s.height); this._p(m, d); }; go(this.mBright, this.main, B[0], 1); for (let i = 1; i < B.length; i++) go(this.mDown, B[i - 1], B[i], 1); for (let i = B.length - 1; i > 0; i--) go(this.mUp, B[i], B[i - 1], 0.7); O.b.value = B[0].texture; bk = 0.13; }
    O.t.value = this.main.texture; O.k.value.set(bk, ak, this.warp, this.flash); this._p(this.mOut, null); r.autoClear = ac;
  }
  _watch(dt) {
    if (this.hold !== null || document.hidden || dt <= 0 || dt > 0.09) return; this.acc += dt; this.n++; this.clock += dt; if (this.acc < 1.5) return; const ms = this.acc / this.n * 1000; this.acc = this.n = 0; if (++this.warm < 4) return;
    this.slow = ms > 21 ? this.slow + 1 : 0; this.good = ms < 17.8 ? this.good + 1 : 0; const set = (t) => { this.tier = t; this.slow = this.good = 0; try { localStorage.setItem(KEY, t); } catch {} this.resize(); };
    if (this.slow >= 2 && this.tier < TIERS.length - 1) { this.until[this.tier] = this.clock + (this.wait = (this.wait || 30) * 2); set(this.tier + 1); } else if (this.good >= 5 && this.tier > 0 && this.clock > (this.until[this.tier - 1] || 0)) set(this.tier - 1);
  }
}
