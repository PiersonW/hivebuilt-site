// The snow itself: every flake in the garden is a real one you can pick up. Drawn in one go with instancing;
// shapes come from a stack of small distance pictures, so edges stay sharp up close.
import * as THREE from 'three';
import { N, EXT, RANGE, FLAKES, differs, bake } from './flakes.js?v=d438337';
import { rng, clamp, mix, ease, surf } from './util.js?v=d438337';
export const R = 0.27, PER = 11;                       // flake radius; flakes per square unit of garden
export const SIZES = { small: { n: 'Small', W: 8, D: 7 }, medium: { n: 'Medium', W: 11, D: 9 }, large: { n: 'Large', W: 15, D: 12 } };
export const countFor = (s) => Math.min(N, Math.round(SIZES[s].W * SIZES[s].D * PER));
const tex = (data, S, n) => { const t = new THREE.DataArrayTexture(data, S, S, n); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.anisotropy = 4; t.needsUpdate = true; return t; };
export async function bakeAll(progress) { const S = 64, b = new Uint8Array(S * S * 2 * N); let t = performance.now(); for (let i = 0; i < N; i++) { bake(i, S, b, i * S * S * 2); if (performance.now() - t > 24) { progress(i / N); await new Promise((r) => setTimeout(r)); t = performance.now(); } } return tex(b, S, N); }

const time = { value: 0 };
export function flakeMaterial(map, size) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .32, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .55 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTex = { value: map }; s.uniforms.uT = time; s.uniforms.uPx = { value: 1 / size };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      in vec3 aPos; in vec4 aQ; in vec4 aSt; out vec2 vP; out vec3 vTx; out vec3 vTy; flat out vec4 vSt; flat out float vShell; flat out float vId;
      vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = qr(aQ, vec3(0., 1., 0.));')
      .replace('#include <begin_vertex>', `vP = position.xz * ${EXT.toFixed(2)}; vSt = aSt; vShell = position.y; vId = float(gl_InstanceID);
      vec3 transformed = aPos + qr(aQ, vec3(position.x, -position.y * .055, position.z) * vec3(${EXT.toFixed(2)}, 1., ${EXT.toFixed(2)}) * aSt.z);
      vTx = normalMatrix * qr(aQ, vec3(1., 0., 0.)); vTy = normalMatrix * qr(aQ, vec3(0., 0., 1.));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2DArray uTex; uniform float uT, uPx; in vec2 vP; in vec3 vTx; in vec3 vTy; flat in vec4 vSt; flat in float vShell; flat in float vId; float gH;
      vec2 fs(vec2 p) { return texture(uTex, vec3(abs(p) / ${EXT.toFixed(2)}, vSt.x)).rg; }
      float hg(vec2 s) { return sqrt(clamp((s.r - .5) * ${(RANGE / .05).toFixed(2)}, 0., 1.)) - s.g * .45; }`)
      .replace('#include <map_fragment>', `vec2 s0 = fs(vP); float dd = (s0.r - .5) * ${RANGE.toFixed(2)}, aa = max(fwidth(dd), 1e-4); diffuseColor.a = clamp(dd / aa + .5, 0., 1.); if (diffuseColor.a < .06) discard; gH = hg(s0);
      vec3 ice = mix(vec3(.34, .54, .92), vec3(.93, .97, 1.), clamp(gH, 0., 1.)); ice *= mix(vec3(1.), vec3(.13, .27, .62), vSt.w); ice *= 1. - .42 * s0.g; if (vShell > .5) ice *= vec3(.36, .5, .78);
      float seen = step(1.5, vSt.y), lit = mod(vSt.y, 2.); ice = mix(ice, ice * vec3(.60, .60, .86), seen); ice = mix(ice, vec3(1., .56, .06) * (vShell > .5 ? .5 : 1.), lit * .85); diffuseColor.rgb = ice;`)
      .replace('#include <normal_fragment_maps>', `float e = uPx * 1.2; float hx = hg(fs(vP + vec2(e, 0.))) - hg(fs(vP - vec2(e, 0.))), hy = hg(fs(vP + vec2(0., e))) - hg(fs(vP - vec2(0., e)));
      if (vShell < .5) diffuseColor.rgb *= clamp(1. + (hy - hx) * .32, .6, 1.12); if (vShell < .5) normal = normalize(normal - normalize(vTx) * hx * .55 - normalize(vTy) * hy * .55);`)
      .replace('#include <emissivemap_fragment>', `vec2 gc = floor(vP * 26.); float gr = fract(sin(dot(gc, vec2(12.98, 78.23)) + vId * 3.7) * 43758.5); float gl = pow(max(0., sin(gr * 60. + uT * (.6 + gr) + dot(normalize(vViewPosition), vec3(31., 17., 23.)) * 3.)), 60.) * step(.86, gr);
      totalEmissiveRadiance += vec3(.9, .97, 1.) * gl * (1. - vSt.w) * (1. - seen) * .9 + vec3(1., .5, .04) * lit * (.3 + .15 * sin(uT * 7.));`);
  }; m.customProgramCacheKey = () => 'flake' + size; return m;
}
// two stacked sheets give each flake a visible thickness
function sheets() { const p = [], ix = []; [1, 0].forEach((s, k) => { p.push(-1, s, -1, 1, s, -1, 1, s, 1, -1, s, 1); const o = k * 4; ix.push(o, o + 2, o + 1, o, o + 3, o + 2); }); return [new Float32Array(p), ix]; }
export function flakeGeometry(n) {
  const g = new THREE.InstancedBufferGeometry(), [p, ix] = sheets(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(24).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  for (const [k, c] of [['aPos', 3], ['aQ', 4], ['aSt', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g;
}
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();

export class Field {
  constructor(scene, map) {
    this.g = flakeGeometry(N); this.mesh = new THREE.Mesh(this.g, flakeMaterial(map, 64)); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; scene.add(this.mesh);
    for (const k of ['x', 'y', 'z', 'yaw', 'tx', 'tz', 'off', 'hx', 'hz', 'fx', 'fy', 'fz', 'spin']) this[k] = new Float32Array(N);
    this.sid = new Uint16Array(N); this.gone = new Uint8Array(N); this.goneN = 0; this.by = new Array(N).fill(null); this.n = 0; this.fly = []; this.hi = -1; this.gust = 0; this.hide = -1;
  }
  // which flakes are in this garden (stays the same for a whole game)
  setup(seed, size, obstacles) {
    const r = rng(seed), s = SIZES[size]; this.W = s.W; this.D = s.D; this.obs = obstacles; this.n = countFor(size); this.g.instanceCount = this.n;
    const all = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } for (let i = 0; i < this.n; i++) this.sid[i] = all[i];
  }
  // where they lie this round, and which one is the match. Same seed, same answer for everybody.
  layout(seed, past = [], animate = true) {
    const r = rng(seed), n = this.n, W = this.W - .5, D = this.D - .5, slot = Array.from({ length: n }, (_, i) => i), ox = r(), oy = r();
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slot[i], slot[j]] = [slot[j], slot[i]]; }
    for (let i = 0; i < n; i++) {
      const k = slot[i]; let x = (((k + 1) * .7548776662 + ox) % 1 - .5) * W + (r() - .5) * .14, z = (((k + 1) * .5698402910 + oy) % 1 - .5) * D + (r() - .5) * .14;
      for (const o of this.obs) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || .01; if (d < o.r + .2) { x = o.x + dx / d * (o.r + .2); z = o.z + dz / d * (o.r + .2); } }
      const L = k % 3, t = L ? .42 : .26; this.fx[i] = this.x[i]; this.fy[i] = this.y[i]; this.fz[i] = this.z[i]; this.x[i] = this.hx[i] = clamp(x, -W / 2, W / 2); this.z[i] = this.hz[i] = clamp(z, -D / 2, D / 2);
      this.off[i] = -L * .095 + (r() - .5) * .035; this.yaw[i] = r() * 1.047; this.tx[i] = (r() + r() - 1) * t; this.tz[i] = (r() + r() - 1) * t; this.spin[i] = r(); this.by[i] = null; this.gone[i] = 0;
    } this.goneN = 0;
    // the match: on top of the snow, away from the front door, and clearly different from every other flake here
    let best = -1, bs = -1; for (let tries = 0; tries < 60; tries++) {
      const i = Math.floor(r() * n); if (slot[i] % 3 || past.includes(this.sid[i]) || Math.hypot(this.x[i], this.z[i] + this.D / 2) < 2.6 || this.obs.some((o) => Math.hypot(this.x[i] - o.x, this.z[i] - o.z) < o.r + .45)) continue;
      let twins = 0; const f = FLAKES[this.sid[i]]; for (let j = 0; j < n; j++) if (j !== i && differs(f, FLAKES[this.sid[j]]) < 2) twins++;
      const sc = 10 - twins; if (sc > bs) { bs = sc; best = i; } if (!twins) break;
    }
    if (best < 0) best = slot.indexOf(0); this.target = best; this.off[best] = .02; const a = r() * 6.283, q = r() * .5; this.hint = [Math.cos(a) * q, Math.sin(a) * q];
    this.fly.length = 0; this.hi = -1; this.hide = -1; this.gust = animate ? 1 : 0; if (!animate) for (let i = 0; i < n; i++) this.y[i] = this.rest(i); this.all = true; return best;
  }
  rest(i) { return surf(this.x[i], this.z[i]) + this.off[i] - (this.dent ? this.dent(this.x[i], this.z[i]) * .5 : 0); }
  put(i, x, y, z, q, scale, st, dark) {
    const p = this.g.attributes.aPos.array, a = this.g.attributes.aQ.array, s = this.g.attributes.aSt.array, j = i * 3, k = i * 4;
    p[j] = x; p[j + 1] = y; p[j + 2] = z; a[k] = q.x; a[k + 1] = q.y; a[k + 2] = q.z; a[k + 3] = q.w; s[k] = this.sid[i]; s[k + 1] = st; s[k + 2] = scale; s[k + 3] = dark;
  }
  settle(i) { if (this.gone[i]) { this.put(i, 0, -9, 0, Q, 0, 0, 0); return; } E.set(this.tx[i], this.yaw[i], this.tz[i], 'XZY'); Q.setFromEuler(E); this.y[i] = this.rest(i); this.put(i, this.x[i], this.y[i], this.z[i], Q, R, this.hi === i ? 1 : 0, clamp(-this.off[i] * 5.2, 0, 1)); }
  light(i) { if (i === this.hi) return; const o = this.hi; this.hi = i; if (o >= 0 && !this.by[o]) this.settle(o); if (i >= 0 && !this.by[i]) this.settle(i); this.dirty = true; }
  take(i, who) { this.by[i] = who; if (this.hi === i) this.hi = -1; this.fly = this.fly.filter((f) => f.i !== i); }
  // a looked-at flake that isn't the match melts away for the rest of the round. The match itself can never melt.
  // to: knocked out of someone's hands, so it flies there first and then melts
  melt(i, from, q, to) { this.by[i] = null; if (this.hi === i) this.hi = -1; if (i === this.target || this.gone[i]) return; this.gone[i] = 1; this.goneN++; const p = this.g.attributes.aPos.array; this.fly = this.fly.filter((f) => f.i !== i); this.fly.push({ i, t: 0, melt: 1, to: to && [clamp(to.x, .3 - this.W / 2, this.W / 2 - .3), .75, clamp(to.z, .3 - this.D / 2, this.D / 2 - .3)], w: 0, q: q ? q.clone() : new THREE.Quaternion(), a: from ? [from.x, from.y, from.z] : [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] }); }
  // which flakes have melted, as a short piece of text (for friends who join late or miss a message)
  meltList() { let s = ''; for (let i = 0; i < this.n; i += 6) { let v = 0; for (let k = 0; k < 6; k++) if (this.gone[i + k]) v |= 1 << k; s += String.fromCharCode(48 + v); } return s; }
  meltFrom(s) { if (typeof s !== 'string') return; for (let i = 0; i < this.n; i++) if (((s.charCodeAt(Math.floor(i / 6)) - 48) >> (i % 6)) & 1 && !this.gone[i] && !this.by[i]) this.melt(i); }
  drop(i, x, z, from) { const p = this.g.attributes.aPos.array, W = this.W / 2 - .3, D = this.D / 2 - .3; for (const o of this.obs) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || .01; if (d < o.r + .4) { x = o.x + dx / d * (o.r + .4); z = o.z + dz / d * (o.r + .4); } } this.by[i] = null; this.fly = this.fly.filter((f) => f.i !== i); this.x[i] = clamp(x, -W, W); this.z[i] = clamp(z, -D, D); this.off[i] = .015; this.fly.push({ i, t: 0, a: from ? [from.x, from.y, from.z] : [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] }); }
  // wading: flakes slide out of a fairy's way and pile up beside the path
  wade(x, z, dt) {
    const W = this.W / 2 - .2, D = this.D / 2 - .2, k = Math.min(1, dt * 13); for (let i = 0; i < this.n; i++) { if (this.gone[i]) continue; const dx = this.x[i] - x, dz = this.z[i] - z, d2 = dx * dx + dz * dz; if (d2 > .1764 || this.by[i]) continue; const d = Math.sqrt(d2) || .01, m = (.42 - d) * k; this.x[i] = clamp(this.x[i] + dx / d * m, -W, W); this.z[i] = clamp(this.z[i] + dz / d * m, -D, D); this.yaw[i] += m * 2; this.tx[i] += dz / d * m * .5; this.tz[i] -= dx / d * m * .5; this.tx[i] = clamp(this.tx[i], -.5, .5); this.tz[i] = clamp(this.tz[i], -.5, .5); if (this.off[i] < 0) this.off[i] += m * .06; this.settle(i); } this.dirty = true;
  }
  update(dt, t) {
    time.value = t; if (this.all && !this.gust) { this.all = false; for (let i = 0; i < this.n; i++) if (!this.by[i]) this.settle(i); this.dirty = true; }
    if (this.gust) {                                       // a big gust whirls everything up and lays it down somewhere new
      this.gust = Math.max(0, this.gust - dt / 2.1); const g = 1 - this.gust; for (let i = 0; i < this.n; i++) { const u = clamp(g * 1.35 - this.spin[i] * .35, 0, 1), e = ease(u), h = Math.sin(u * Math.PI), w = u * 7 + this.spin[i] * 6; const y1 = this.rest(i); E.set(this.tx[i] + h * 3 * (this.spin[i] - .5), this.yaw[i] + (1 - u) * 5, this.tz[i] + h * 2, 'XZY'); Q.setFromEuler(E); this.y[i] = mix(this.fy[i], y1, e) + h * (.6 + this.spin[i] * 2.2); this.put(i, mix(this.fx[i], this.x[i], e) + Math.cos(w) * h * 1.1, this.y[i], mix(this.fz[i], this.z[i], e) + Math.sin(w) * h * 1.1, Q, R, 0, clamp(-this.off[i] * 5.2, 0, 1) * (1 - h)); } if (!this.gust) this.all = true; this.dirty = true;
    }
    for (const f of this.fly) { if (f.melt) { if (f.to && f.w < 1) { f.w = Math.min(1, f.w + dt / .5); const e = f.w; this.put(f.i, mix(f.a[0], f.to[0], e), mix(f.a[1], f.to[1], e) + Math.sin(e * 3.14) * .6, mix(f.a[2], f.to[2], e), f.q, .3, 0, 0); if (f.w === 1) f.a = f.to; this.dirty = true; continue; } f.t = Math.min(1, f.t + dt / .4); this.put(f.i, f.a[0], f.a[1] + f.t * .25, f.a[2], f.q, .28 * (1 - f.t) ** .7, 0, 0); this.dirty = true; continue; } f.t = Math.min(1, f.t + dt / .24); const i = f.i, e = ease(f.t); this.settle(i); if (f.t < 1) { E.set(this.tx[i] + (1 - e) * 1.2, this.yaw[i] + (1 - e) * 3, this.tz[i], 'XZY'); Q.setFromEuler(E); this.put(i, mix(f.a[0], this.x[i], e), mix(f.a[1], this.y[i], e) + Math.sin(f.t * 3.14) * .25, mix(f.a[2], this.z[i], e), Q, R, 0, 0); } this.dirty = true; } if (this.fly.length) this.fly = this.fly.filter((f) => f.t < 1);
    if (this.dirty) { this.dirty = false; for (const k of ['aPos', 'aQ', 'aSt']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
  }
  // the flake under the pointer: the first one the ray passes well inside of
  pick(o, d) {
    let bi = -1, bt = 1e9; for (let i = 0; i < this.n; i++) { if (this.by[i] || this.gone[i]) continue; const y = this.y[i], t = (y - o.y) / d.y; if (t <= 0 || t > bt) continue; const x = o.x + d.x * t - this.x[i], z = o.z + d.z * t - this.z[i]; if (x * x + z * z < R * R * .72) { bt = t; bi = i; } } return bi;
  }
  // the easiest flake to reach
  near(x, z, dx, dz, reach) { let b = -1, bs = 1e9; for (let i = 0; i < this.n; i++) { if (this.by[i] || this.gone[i]) continue; const ex = this.x[i] - x, ez = this.z[i] - z, d = Math.hypot(ex, ez); if (d > reach) continue; const s = d * (1.35 - .6 * (ex * dx + ez * dz) / (d || 1)) - this.off[i] * 4; if (s < bs) { bs = s; b = i; } } return b; }
}
