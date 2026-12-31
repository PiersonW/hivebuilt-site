// Shared shader pieces: sunlight blocked by canyon walls, haze, sky colours, and a patch for three.js materials.
import * as THREE from 'three';
import { rng } from './util.js?v=4549af9';
const v = (x) => ({ value: x }), C = () => new THREE.Color();
export const G = { uT: v(0), uSun: v(new THREE.Vector3(0, 1, 0)), uSunCol: v(C()), uZen: v(C()), uHor: v(C()), uGlow: v(C()), uFog: v(new THREE.Vector4(.0001, 400, 0, 0)), uField: v(null), uFieldR: v(new THREE.Vector4()), uNoise: v(null), uNight: v(0), uAurora: v(0), uCloud: v(.5), uMoon: v(0), uCanopy: v(0) };
// tileable noise. R soft clouds, G cells, B ripples, A fine grain
export function noiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(5);
  const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return (x, y) => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, s = u * u * (3 - 2 * u), t = w * w * (3 - 2 * w), A = (p, q) => a[((q + n) % n) * n + (p + n) % n]; return (A(i, j) * (1 - s) + A(i + 1, j) * s) * (1 - t) + (A(i, j + 1) * (1 - s) + A(i + 1, j + 1) * s) * t; }; };
  const o = [4, 8, 16, 32, 64, 128].map(lat), rp = [8, 16, 32, 64].map(lat), pts = []; for (let i = 0; i < 90; i++) pts.push([r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, w = y / N; let s = 0, a = .5; for (const f of o) { s += a * f(u, w); a *= .52; } let m = 9; for (const p of pts) { let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - w); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; m = Math.min(m, dx * dx + dy * dy); }
    let q = 0; a = .55; for (const f of rp) { q += a * (1 - Math.abs(f(u, w) * 2 - 1)); a *= .5; } const i = (y * N + x) * 4; d[i] = Math.min(255, s * 262); d[i + 1] = Math.min(255, Math.sqrt(m) * 2600); d[i + 2] = Math.min(255, q * 255); d[i + 3] = o[5](u, w) * 140 + o[4](u, w) * 115;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const HEAD = /* glsl */`
uniform float uT, uNight, uAurora, uCloud, uMoon, uCanopy; uniform vec3 uSun, uSunCol, uZen, uHor, uGlow; uniform vec4 uFog, uFieldR; uniform sampler2D uField, uNoise;
vec4 field(vec2 q) { return texture2D(uField, (q - uFieldR.xy) * uFieldR.zw); }
float inField(vec2 q) { vec2 u = (q - uFieldR.xy) * uFieldR.zw; vec2 e = smoothstep(vec2(0.0), vec2(0.03), u) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - u); return e.x * e.y; }
float sunVis(vec3 p) { vec4 fq = field(p.xz); float v = mix(1.0, smoothstep(-3.0, 4.0, p.y - fq.g), inField(p.xz));
  if (uCanopy > 0.0) { float up = p.y - fq.a; vec2 q = p.xz - uSun.xz / uSun.y * up; float n = texture2D(uNoise, q * 0.0085).r * 0.65 + texture2D(uNoise, q * 0.031 + 0.4).r * 0.35; v *= mix(1.0, smoothstep(0.40, 0.56, n), uCanopy * smoothstep(75.0, 30.0, up)); }
  return v; }
vec3 airCol(vec3 d) { float s = max(dot(d, uSun), 0.0); return mix(uHor, uZen, 0.10) * 0.86 + uGlow * (pow(s, 5.0) * 0.30 + pow(s, 32.0) * 0.32); }
vec3 haze(vec3 c, vec3 p) { vec3 v = p - cameraPosition; float l = length(v), y = max(0.5 * (p.y + cameraPosition.y) - uFog.z, 0.0); float f = 1.0 - exp(-pow(l * uFog.x * (0.35 + 0.65 * exp(-y / uFog.y)), 1.25) * 1.6); return mix(c, airCol(v / l), f); }`;
export const SKY = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 skyCol(vec3 d, bool disc) {
  float y = max(d.y, 0.0); vec3 c = mix(uHor, uZen, pow(y, 0.46)); float s = max(dot(d, uSun), 0.0), low = 1.0 - smoothstep(0.0, 0.55, uSun.y);
  c += uGlow * (pow(s, 6.0) * 0.36 * (0.4 + low) + pow(s, 48.0) * 0.5 + pow(s, 400.0) * 1.5) * (1.0 - y * 0.3);
  if (uNight > 0.01 && d.y > 0.0) { vec2 q = d.xz / (0.35 + d.y) * 90.0, i = floor(q), f = fract(q) - 0.5; float r = h21(i); if (r > 0.92) { vec2 o = vec2(h21(i + 3.1), h21(i + 7.7)) * 0.6 - 0.3; c += vec3(0.9, 0.95, 1.1) * smoothstep(0.11, 0.0, length(f - o)) * (r - 0.92) * 12.0 * uNight; }
    float band = exp(-pow(dot(d, normalize(vec3(0.7, 0.35, -0.5))) * 3.2, 2.0)); c += vec3(0.030, 0.036, 0.060) * band * texture2D(uNoise, d.xz / (0.4 + d.y) * 0.35).r * uNight; }
  if (uAurora > 0.01 && d.y > 0.02) { vec3 au = vec3(0.0); for (int k = 0; k < 14; k++) { float h = 1.0 + float(k) * 0.11; vec2 q = d.xz / (d.y + 0.12) * h; float w = texture2D(uNoise, q * 0.022 + vec2(uT * 0.0012, 0.0)).r - 0.5; float l = abs(sin(q.x * 0.55 + w * 7.0 + uT * 0.05 + q.y * 0.18)); float r = pow(max(1.0 - l * 1.5, 0.0), 3.0) * (0.35 + texture2D(uNoise, q * vec2(0.16, 0.05) + uT * 0.004).r); au += mix(vec3(0.05, 0.62, 0.34), vec3(0.30, 0.12, 0.55), float(k) / 13.0) * r * (1.0 - float(k) / 16.0); }
    c += au * 0.040 * uAurora * smoothstep(0.03, 0.3, d.y) * smoothstep(0.35, -0.5, d.z); }
  if (d.y > 0.012) { vec2 q = d.xz / (d.y + 0.10) * 0.085 + uT * vec2(0.0009, 0.0003); float a = texture2D(uNoise, q).r, b = texture2D(uNoise, q * 2.7 + 0.3).r, e = texture2D(uNoise, q * 7.3 + uT * 0.0008).r, n = a * 0.56 + b * 0.29 + e * 0.15;
    vec2 q2 = q + uSun.xz * 0.018; float n2 = texture2D(uNoise, q2).r * 0.56 + texture2D(uNoise, q2 * 2.7 + 0.3).r * 0.29 + e * 0.15, th = mix(0.66, 0.40, uCloud); float cov = smoothstep(th, th + 0.17, n) * smoothstep(0.012, 0.15, d.y), light = clamp(0.62 + (n - n2) * 5.5, 0.16, 1.25);
    vec3 cl = mix(uHor * 0.66 + uZen * 0.3, uSunCol * mix(0.40, 0.10, uNight) + uHor * 0.25, light) + uGlow * pow(s, 9.0) * 0.7 * (1.0 - cov * 0.6); c = mix(c, cl, cov * 0.9);
    float ci = smoothstep(0.42, 0.9, texture2D(uNoise, d.xz / (d.y + 0.25) * vec2(0.10, 0.03) + 0.6).r) * 0.25 * smoothstep(0.05, 0.4, d.y) * (1.0 - uNight); c = mix(c, uSunCol * 0.32 + uHor * 0.3, ci); }
  if (disc) { float m = dot(d, uSun); c += uMoon > 0.5 ? vec3(3.4, 3.9, 4.6) * smoothstep(0.99955, 0.99966, m) * (0.72 + 0.4 * texture2D(uNoise, d.xy * 9.0).r) + vec3(0.25, 0.32, 0.45) * pow(max(m, 0.0), 300.0) * 0.5 : uSunCol * smoothstep(0.99985, 0.99994, m) * 34.0; }
  return c;
}`;
// Adds canyon shadow + haze to a normal three.js material. o.v / o.f: extra [find, replace] pairs.
export function patch(m, key, { u = {}, v = [], f = [], head = '', vhead = '' } = {}) {
  m.fog = false; m.customProgramCacheKey = () => key; m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, u); let a = s.vertexShader, b = s.fragmentShader;
    a = a.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + vhead); for (const [x, y] of v) a = a.replace(x, y);
    a = a.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvWPos = (modelMatrix * wq).xyz; }');
    b = b.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; float gAo = 1.0;\n' + HEAD + head); for (const [x, y] of f) b = b.replace(x, y);
    b = b.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunVis(vWPos);'));
    b = b.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo;');
    b = b.replace('#include <fog_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vWPos);'); s.vertexShader = a; s.fragmentShader = b; }; return m;
}
