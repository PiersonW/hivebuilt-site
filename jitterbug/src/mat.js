// Materials. Every surface shares one set of extras: mirror-ball light spots, and textures made on the graphics card.
import * as THREE from 'three';
export const U = { uT: { value: 0 }, uBeat: { value: 0 }, uPulse: { value: 0 }, uBall: { value: new THREE.Vector4(0, 5, 0, 0) }, uBallCol: { value: new THREE.Color(1, 1, 1) }, uFloorGlow: { value: 0 } };
export const HEAD = `uniform float uT, uBeat, uPulse, uFloorGlow; uniform vec4 uBall; uniform vec3 uBallCol; varying vec3 vW;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
// light thrown around by a mirror ball: a grid of soft squares on the inside of a turning sphere
vec3 ballSpots(vec3 w, vec3 n) { if (uBall.w <= 0.0) return vec3(0.0); vec3 d = w - uBall.xyz; float l = length(d); d /= l; float a = atan(d.z, d.x) / 6.28318 + uT * 0.012, e = asin(clamp(d.y, -1.0, 1.0)) / 3.14159;
  float rows = 26.0, row = floor(e * rows); float cols = max(4.0, floor(52.0 * cos((row + 0.5) / rows * 3.14159))); vec2 c = vec2(a * cols, e * rows); vec2 id = vec2(mod(floor(c.x), cols), row), f = fract(c) - 0.5; f += (vec2(h21(id), h21(id + 7.0)) - 0.5) * 0.4;
  float k = smoothstep(0.24, 0.12, max(abs(f.x), abs(f.y))) * step(0.45, h21(id + 3.0)); vec3 col = mix(uBallCol, hue(h21(id + 11.0)), 0.45); return col * k * uBall.w * (0.35 + 0.65 * max(dot(n, -d), 0.0)) * 9.0 / (4.0 + l * l); }
`;
// add the extras to a standard material. frag: { pars, color, rough, normal, glow } pieces of shader
export function extend(m, { vpars = '', vert = '', pars = '', color = '', rough = '', metal = '', normal = '', glow = '', end = '', uniforms = {}, key = '' } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, uniforms); m.userData.s = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${vpars}`).replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vW = (modelMatrix * wq).xyz;\n${vert}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${pars}`);
    if (m.userData.baked) f = f.replace('#include <map_fragment>', 'vec4 bk = texture2D(map, vMapUv); diffuseColor.rgb *= bk.rgb * bk.rgb;');
    if (color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${color}`);
    f = f.replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;${m.userData.baked ? ' roughnessFactor *= bk.a * 1.6;' : ''}\n${rough}`);
    if (metal) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metal}`);
    if (normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n if (uBall.w > 0.0) { vec3 wn = inverseTransformDirection(normal, viewMatrix), bs = ballSpots(vW, wn); reflectedLight.directDiffuse += bs * diffuseColor.rgb; reflectedLight.directSpecular += bs * 0.05 * (1.0 - roughnessFactor); }`);
    if (end) f = f.replace('#include <opaque_fragment>', `${end}\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key + (m.userData.baked ? 'b' : '') ; return m;
}
// plain material by colour
const cache = new Map();
export function M(color, rough = 0.6, metal = 0, o = {}) {
  const k = JSON.stringify([color, rough, metal, o]); if (cache.has(k)) return cache.get(k);
  const { glow = 0, vc = false, ...rest } = o, P = rest.clearcoat || rest.transmission || rest.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new P({ color, roughness: rough, metalness: metal, vertexColors: vc, ...rest }); if (glow) { m.emissive = new THREE.Color(rest.emissive ?? color); m.emissiveIntensity = glow; }
  extend(m); cache.set(k, m); return m;
}

// ---- surfaces painted by the graphics card: colour+roughness in one picture, bumps in another ----
const NOISE = `
float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p, vec2 per) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, per), b = mod(i + 1.0, per); return mix(mix(hh(a), hh(vec2(b.x, a.y)), f.x), mix(hh(vec2(a.x, b.y)), hh(b), f.x), f.y); }
float fb(vec2 p, vec2 per) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n(p + float(i) * 19.0, per); p *= 2.0; per *= 2.0; a *= 0.5; } return s; }
vec2 vor(vec2 p, vec2 per) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per); vec2 r = g + vec2(hh(c), hh(c + 41.0)) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a, b)); }
float scr(vec2 u, float k) { float s = 0.0; for (int i = 0; i < 7; i++) { float a = float(i) * 0.9 + 0.3; vec2 d = floor(vec2(cos(a), sin(a)) * k * 5.0 + 0.5); vec2 e = vec2(-d.y, d.x); float v = n(vec2(dot(u, d) * 6.0, dot(u, e) * 0.5) + float(i) * 7.0, vec2(4096.0)); s += smoothstep(0.93, 0.99, v); } return min(s, 1.0); }
// wood: q = along/across in metres, id = which board. returns grain 0..1 and pores
vec3 wood(vec2 q, float id, vec3 a, vec3 b, out float h) { q += vec2(id * 7.31, id * 3.77); float w = fb(q * vec2(3.0, 14.0), vec2(4096.0)); float ring = sin((q.y * 95.0 + w * 14.0 + sin(q.x * 2.3 + id) * 2.4) ) * 0.5 + 0.5; float fine = fb(q * vec2(22.0, 520.0), vec2(8192.0)); float pore = smoothstep(0.62, 0.78, n(q * vec2(75.0, 1500.0), vec2(8192.0)));
  float k = clamp(ring * 0.45 + fine * 0.75 + (w - 0.5) * 0.5 - 0.1, 0.0, 1.0); h = 0.6 + fine * 0.15 - pore * 0.35; return mix(a, b, k) * (0.82 + 0.36 * hh(vec2(id, 5.0))) * (1.0 - pore * 0.35); }
float edge(float x, float w) { return smoothstep(0.0, w, min(x, 1.0 - x)); }
`;
let R = null, big = 2048; const qs = new THREE.Scene(), qc = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
export function setBaker(renderer, size) { R = renderer; big = size; }
// code fills: vec3 c (colour), float r (roughness), float h (height, metres*1000), float g (glow mask) at p metres on a tile of size T
export function bake(code, T = 1, { size = big, bump = 1, aniso = 16 } = {}) {
  const mk = () => { const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso }); return t; };
  const make = (tail) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { px: { value: T / size }, T: { value: T }, bump: { value: bump } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float px, T, bump; ${NOISE}
void S(vec2 p, out vec3 c, out float r, out float h, out float g) { c = vec3(0.5); r = 0.5; h = 0.0; g = 0.0; vec2 u = p / T; ${code} }
void main() { vec3 c; float r, h, g; vec2 p = vUv * T; S(p, c, r, h, g); ${tail} }` });
  const a = mk(), b = mk(), old = R.getRenderTarget(); const run = (tail, t) => { const m = make(tail); quad.material = m; R.setRenderTarget(t); R.render(qs, qc); m.dispose(); };
  run('gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(r, 0.02, 1.0) / 1.6);', a);
  run('vec3 q; float a, hx, hy, z; S(p + vec2(px, 0.0), q, a, hx, z); S(p + vec2(0.0, px), q, a, hy, z); vec3 n = normalize(vec3((h - hx) * 0.001 * bump / px, (h - hy) * 0.001 * bump / px, 1.0)); gl_FragColor = vec4(n * 0.5 + 0.5, g);', b);
  R.setRenderTarget(old); return { map: a.texture, nm: b.texture, T, free() { a.dispose(); b.dispose(); } };
}
// a wall-type material from a baked surface. uv on the mesh is in metres
export function baked(b, { color = 0xffffff, rough = 1, metal = 0, ns = 1, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map: b.map, normalMap: b.nm, normalScale: new THREE.Vector2(ns, ns), ...o }); m.userData.baked = true; m.userData.T = b.T; return extend(m, { key: 'wall' });
}
