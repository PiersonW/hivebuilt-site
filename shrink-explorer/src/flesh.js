// Living tissue: wet, soft, veined, gently moving. Used for every wall and most creatures.
import * as THREE from 'three';
import { rng } from './util.js?v=09877a8';
export const U = { uT: { value: 0 }, uBeat: { value: 0 }, uNoise: { value: null } };

// a repeating picture: height, its two slopes, and branching veins
export function makeNoise(n = 512) {
  const r = rng(9), lat = (f) => Float32Array.from({ length: f * f }, () => r() * 2 - 1);
  const oct = (f0, k) => { const L = []; for (let i = 0; i < k; i++) L.push([f0 << i, lat(f0 << i), 0.5 ** i]); return (x, y) => { let s = 0; for (const [f, g, a] of L) { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v), G = (c, d) => g[((d + f) % f) * f + (c + f) % f]; s += a * ((G(i, j) * (1 - p) + G(i + 1, j) * p) * (1 - q) + (G(i, j + 1) * (1 - p) + G(i + 1, j + 1) * p) * q); } return s; }; };
  const hgt = oct(6, 5), v1 = oct(4, 4), v2 = oct(9, 3), H = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = hgt(x / n, y / n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, w = (a, b) => H[((b + n) % n) * n + (a + n) % n], u = x / n, v = y / n; const a = Math.max(0, 1 - Math.abs(v1(u, v)) * 9), b = Math.max(0, 1 - Math.abs(v2(u, v)) * 8) * 0.55; d[i * 4] = 128 + H[i] * 80; d[i * 4 + 1] = Math.max(0, Math.min(255, 128 + (w(x + 1, y) - w(x - 1, y)) * 900)); d[i * 4 + 2] = Math.max(0, Math.min(255, 128 + (w(x, y + 1) - w(x, y - 1)) * 900)); d[i * 4 + 3] = Math.min(255, Math.max(a * a, b * b) * 255); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; U.uNoise.value = t;
}

// col: main colour, vein: colour of the veins, glow: light coming through the flesh, bump, scale, veins 0..1,
// wave: how far the walls move by themselves, beat: how far they move with the heart, local: pattern moves with the object
export function flesh({ col = 0xd98078, vein = 0x8a1f2a, glow = 0x5a0c10, bump = 0.7, scale = 0.05, veins = 0.5, wave = 0, beat = 0, rough = 0.34, local = false, net = 0, opacity = 1, side = THREE.FrontSide, skin = 1, squeeze = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: 0, vertexColors: true, side, transparent: opacity < 1, opacity });
  const V = { uVein: { value: new THREE.Color(vein) }, uGlow: { value: new THREE.Color(glow) }, uP: { value: new THREE.Vector4(bump, scale, veins, net) }, uW: { value: new THREE.Vector3(wave, beat, skin) }, uSq: { value: squeeze } }; m.userData.u = V;
  m.customProgramCacheKey = () => 'flesh' + local;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, V);
    const inst = `#ifdef USE_INSTANCING\n mat4 mI = modelMatrix * instanceMatrix;\n#else\n mat4 mI = modelMatrix;\n#endif\n`;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ, vN2; uniform float uT, uBeat, uSq; uniform vec3 uW; attribute float aS;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; float wv = sin(dot(position, vec3(0.31, 0.23, 0.27)) + uT * 1.6) * uW.x + uBeat * uW.y; if (uSq > 0.0) wv += uSq * pow(max(0.0, sin(aS * 0.13 - uT * 1.5)), 5.0); transformed += normal * wv;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${inst} ${local ? 'vQ = position * 4.0; vN2 = normal;' : 'vQ = (mI * vec4(position, 1.0)).xyz; vN2 = normalize(mat3(mI) * normal);'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ, vN2; uniform float uT; uniform sampler2D uNoise; uniform vec3 uVein, uGlow, uW; uniform vec4 uP; float gH, gV; vec3 gG;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 bw = pow(abs(normalize(vN2)), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 q = vQ * uP.y;
  vec4 tx = texture2D(uNoise, q.yz), ty = texture2D(uNoise, q.xz + 0.37), tz = texture2D(uNoise, q.xy + 0.71); vec3 q3 = q * 5.3; vec4 fx = texture2D(uNoise, q3.yz), fy = texture2D(uNoise, q3.xz), fz = texture2D(uNoise, q3.xy);
  gH = dot(vec3(tx.r, ty.r, tz.r), bw); gV = dot(vec3(tx.a, ty.a, tz.a), bw); float fine = dot(vec3(fx.r, fy.r, fz.r), bw);
  gG = vec3(0.0, tx.gb - 0.5) * bw.x + vec3(ty.g - 0.5, 0.0, ty.b - 0.5) * bw.y + vec3(tz.gb - 0.5, 0.0) * bw.z; gG += 0.55 * (vec3(0.0, fx.gb - 0.5) * bw.x + vec3(fy.g - 0.5, 0.0, fy.b - 0.5) * bw.y + vec3(fz.gb - 0.5, 0.0) * bw.z);
  diffuseColor.rgb *= 0.62 + 0.76 * gH; diffuseColor.rgb *= 0.86 + 0.28 * fine; diffuseColor.rgb = mix(diffuseColor.rgb, uVein, clamp(gV * uP.z, 0.0, 0.9));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (gH - 0.5) * 0.35, 0.24, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 wn = normalize(vN2); vec3 g = gG - dot(gG, wn) * wn; ${local ? 'normal = normalize(normal - g * uP.x * 1.6);' : 'wn = normalize(wn - g * uP.x * 1.8); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz) * (gl_FrontFacing ? 1.0 : -1.0);'} }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float fr = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.5); totalEmissiveRadiance += uGlow * (0.30 + 0.9 * fr * uW.z + 0.35 * gH); totalEmissiveRadiance += uVein * gV * uP.w * (0.6 + 0.4 * sin(uT * 2.2 + (vQ.x + vQ.y + vQ.z) * 0.35)); }`);
  };
  return m;
}
// soft glowing dot, for sparks and lights
let dot; export function glowTex() { if (dot) return dot; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return dot = new THREE.CanvasTexture(c); }
export const spark = (color, size, op = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false })); s.scale.setScalar(size); return s; };
