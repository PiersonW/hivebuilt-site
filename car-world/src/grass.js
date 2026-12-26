// Real grass round you: tens of thousands of little tufts that sway. They follow you about, and only grow where
// a small picture taken from straight above (uGm) says there's grass and nothing standing on it.
import * as THREE from 'three';
import { surface, uMapMode } from './surfaces.js?v=20261226b';
import { rng } from './kit.js?v=20261226b';

const HALF = 36, SIZE = 50;
export class Grass {
  constructor(scene, renderer, city, { density = 1, extras = [] } = {}) {
    this.extras = extras; this.r = renderer; this.city = city; this.scene = scene; const n = Math.round(120000 * density), R = rng(77), g = new THREE.InstancedBufferGeometry();
    const p = [], nn = [], uv = [], c = []; for (let b = 0; b < 5; b++) { const a = b * 1.26 + R(), x = Math.cos(a) * 0.05 * (b ? 1 : 0), z = Math.sin(a) * 0.05 * (b ? 1 : 0), w = 0.0065 + R() * 0.004, h = 0.65 + R() * 0.5, l = 0.5 * (R() - 0.3), ca = Math.cos(a + 1), sa = Math.sin(a + 1); p.push(x - w * ca, 0, z - w * sa, x + w * ca, 0, z + w * sa, x + Math.cos(a) * l * 0.12, h, z + Math.sin(a) * l * 0.12); for (let k = 0; k < 3; k++) nn.push(0, 1, 0); uv.push(0, 0, 1, 0, 0.5, 1); c.push(0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 1.45, 1.42, 1.15); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.set([R() * SIZE, R() * SIZE, R() * 6.28, 0.7 + R() * 0.7], i * 4); g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n; this.n = n;
    this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 400); this.cam.up.set(0, 0, -1);
    this.u = { uGm: { value: this.rt.texture }, uGc: { value: new THREE.Vector2(1e6, 0) }, uCam: { value: new THREE.Vector2() } };
    const m = new THREE.MeshStandardMaterial({ color: 0x73a04b, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }); surface(m, 'grass', { after: 'outgoingLight *= vColor;' }); const old = m.onBeforeCompile, U = this.u;
    m.onBeforeCompile = (s, r) => { old(s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aO; uniform sampler2D uGm; uniform vec2 uGc, uCam; uniform float uTime;').replace('#include <begin_vertex>', `
  vec2 g_ = mod(aO.xy - uCam, ${SIZE}.0) - ${SIZE / 2}.0 + uCam; vec2 m_ = (g_ - uGc) / ${HALF * 2}.0; vec4 k_ = texture2D(uGm, vec2(m_.x, -m_.y) + 0.5); float d_ = length(g_ - uCam);
  float s_ = step(0.75, k_.r) * step(k_.r, 1.25) * aO.w * (1.0 - smoothstep(${(SIZE * 0.3).toFixed(2)}, ${(SIZE * 0.49).toFixed(2)}, d_)); float tall = 0.085 + 0.2 * smoothstep(520.0, 760.0, max(abs(g_.x), abs(g_.y)));
  vec3 transformed = vec3(position.x * cos(aO.z) - position.z * sin(aO.z), position.y * tall, position.x * sin(aO.z) + position.z * cos(aO.z)); transformed.xz *= 1.0 + 0.2 * d_;
  transformed.xz += vec2(sin(uTime * 1.9 + g_.x * 0.6 + g_.y * 0.4), cos(uTime * 1.6 + g_.y * 0.7)) * 0.16 * tall * position.y; transformed = transformed * s_ + vec3(g_.x, s_ > 0.0 ? k_.g - 0.01 : -50.0, g_.y);`); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace('sGrad = vec3(0.0); sRough', 'sGrad = vec3(0.0); sRough').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'); };
    m.customProgramCacheKey = () => 'blades'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.userData.mover = true; scene.add(this.mesh);
  }
  /** cam: where you're looking from; k: how much of it to draw (0..1). */
  update(cam, k = 1) {
    const M = this.mesh; M.visible = k > 0 && cam.y < 40; if (!M.visible) return; M.geometry.instanceCount = Math.round(this.n * k);
    this.u.uCam.value.set(cam.x, cam.z); const G = this.u.uGc.value; if (Math.hypot(cam.x - G.x, cam.z - G.y) < 7 && !this.dirty) return; this.dirty = false;
    // one pixel is 12 cm: look down on the town and note what's what
    const r = this.r, px = HALF * 2 / 512; G.set(Math.round(cam.x / px) * px, Math.round(cam.z / px) * px); const c = this.cam; c.position.set(G.x, 300, G.y); c.lookAt(G.x, 0, G.y); c.updateMatrixWorld();
    const g = this.city, par = g.parent, s = this.top || (this.top = new THREE.Scene()), tgt = r.getRenderTarget(), sh = r.shadowMap.enabled, au = r.shadowMap.autoUpdate, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); s.fog = null; if (!this.hide) { this.hide = []; g.traverse((o) => { if (o.userData.noMap || o.isSprite || o.isPoints) this.hide.push(o); }); } const was = this.hide.map((o) => o.visible); for (const o of this.hide) o.visible = false; s.add(g); s.children.push(...this.extras); r.shadowMap.autoUpdate = false; uMapMode.value = 1; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(s, c); r.setRenderTarget(tgt); r.setClearColor(cc, ca); uMapMode.value = 0; this.hide.forEach((o, i) => { o.visible = was[i]; }); r.shadowMap.autoUpdate = au; s.children.length = 0; par.add(g);
  }
}
