// The sea: how light travels through it (every material in the game uses this), the waves, the surf in
// Thunder Bay, and the surface seen from above and below. The JS functions at the top match the shader ones,
// so boats and swimmers sit exactly on the waves you see.
import * as THREE from 'three';
import { clamp, ss, rng, TAU } from './util.js?v=0f5e6aa';
import { hAt, HALF, place } from './world.js?v=0f5e6aa';

const V = (v) => ({ value: v });
export const G = {          // shared by every shader
  uT: V(0), uUnder: V(0), uDay: V(1), uSun: V(new THREE.Vector3(0.4, 0.8, 0.3)), uSunW: V(new THREE.Vector3(0.3, 0.9, 0.2)), uSunCol: V(new THREE.Color(1, 1, 1)),
  uTint: V(new THREE.Color(1, 1, 1)), uCaus: V(null), uNoise: V(null), uHt: V(null), uSky: V(null), uHaze: V(new THREE.Color(0.6, 0.75, 0.9)), uSurfK: V(1), uFocus: V(new THREE.Vector3()),
};

// ---------- waves ----------
export const WAVES = [[0.96, 0.28, 41, 0.34], [0.78, -0.62, 23, 0.19], [0.35, 0.94, 14.5, 0.11], [-0.45, 0.89, 9.1, 0.06], [0.88, 0.47, 5.7, 0.035]].map(([x, z, l, a]) => { const k = TAU / l; return { x: x * k, z: z * k, a, w: Math.sqrt(9.81 * k) }; });
export const SURF = { z: place('surf').z, L: 92, c: 6.6, xb: -292, A: 3.1 };
function shelter(x, z) { const D = -hAt(x, z), far = ss(330, 520, Math.hypot(x, z)), lee = 1 - 0.62 * ss(-120, 220, x) * (1 - far); return (ss(0.2, 13, D) * 0.8 + 0.2 * ss(0, 1.6, D)) * lee; }
export function surfAt(x, z, t) {      // { h, s: how far ahead of the crest, xc: where the crest is, A: its height, b: how far through breaking }
  const ez = ss(88, 58, Math.abs(z - SURF.z)); if (ez <= 0 || x < -560 || x > -140) return null;
  const xx = x + ((z - SURF.z) / 80) ** 2 * 16, q = xx - SURF.c * t, k = Math.round(q / SURF.L), s = q - k * SURF.L, xc = xx - s;
  const A = surfA(xc) * ez * (0.88 + 0.2 * Math.sin(k * 2.4)), st = ss(-420, SURF.xb, xc), w = s > 0 ? 12 - 8.6 * st : 15 - 5 * st;
  return { h: A * Math.exp(-s * s / (w * w)) - A * 0.16 * Math.exp(-(((s - 9) / 6) ** 2)), s, xc, A, b: (xc - SURF.xb) / 26, k };
}
export const surfA = (xc) => SURF.A * ss(-540, -330, xc) * (1 - 0.5 * ss(SURF.xb + 14, SURF.xb + 62, xc)) * (1 - ss(-205, -168, xc));
export function waveAt(x, z, t = G.uT.value) {
  const sh = shelter(x, z); let h = 0; for (const w of WAVES) h += w.a * (Math.exp(Math.sin(w.x * x + w.z * z - w.w * t) - 1) * 2 - 0.93);
  const s = surfAt(x, z, t); return h * sh * (s ? 1 - 0.7 * ss(88, 58, Math.abs(z - SURF.z)) : 1) + (s ? s.h : 0);
}

// ---------- the shader side ----------
export const GLSL = /* glsl */`
#ifndef OCEAN
#define OCEAN
uniform float uT, uUnder, uDay; uniform vec3 uSun, uSunW, uSunCol, uTint, uHaze, uFocus; uniform sampler2D uCaus, uNoise, uHt;
// the colour of open water looking along d from a given depth
vec3 waterCol(vec3 d, float dep) {
  float k = 1.0 - exp(-dep * 0.026);
  vec3 hor = mix(vec3(0.006, 0.150, 0.265), vec3(0.002, 0.028, 0.095), k), up = mix(vec3(0.030, 0.315, 0.430), vec3(0.006, 0.09, 0.21), k), dn = mix(vec3(0.002, 0.075, 0.155), vec3(0.0, 0.006, 0.026), k);
  vec3 c = d.y > 0.0 ? mix(hor, up, pow(d.y, 0.85)) : mix(hor, dn, pow(-d.y, 0.55));
  float s = max(dot(d, uSunW), 0.0); c += vec3(0.07, 0.22, 0.22) * (pow(s, 5.0) * 0.35 + pow(s, 28.0) * 0.6) * exp(-dep * 0.05);
  return c * uTint;
}
float caustic(vec3 p) { float dep = -p.y; if (dep < 0.0) return 1.0; vec2 q = p.xz + uSunW.xz / uSunW.y * dep;
  float c = texture2D(uCaus, q * 0.094).r * 0.62 + texture2D(uCaus, q.yx * 0.041 + 0.37).r * 0.38; return mix(1.0, c, smoothstep(0.0, 1.2, dep) * (0.12 + 0.88 * exp(-dep * 0.028))); }
vec3 sunThrough(vec3 p) { return p.y > 0.0 ? vec3(1.0) : exp(vec3(-0.045, -0.014, -0.013) * -p.y) * mix(1.0, 0.74, smoothstep(0.0, 2.0, -p.y)) * caustic(p); }
vec3 skyThrough(vec3 p) { float dep = max(-p.y, 0.0); return mix(vec3(1.0), vec3(0.84, 0.92, 0.94), smoothstep(0.0, 5.0, dep)) * exp(vec3(-0.030, -0.0145, -0.0115) * dep); }
// what the water (or the air) between the camera and a point does to its colour
vec3 throughWater(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float dist = length(v); vec3 d = v / max(dist, 1e-4);
  if (uUnder > 0.5) {
    float path = wp.y > 0.0 ? dist * clamp(-cameraPosition.y / max(v.y, 1e-3), 0.0, 1.0) : dist;
    return col * exp(-vec3(0.060, 0.030, 0.026) * path) + waterCol(d, max(-cameraPosition.y, 0.0)) * (1.0 - exp(-0.031 * path - 0.00022 * path * path));
  }
  if (wp.y < 0.0) {
    float path = dist * clamp(-wp.y / max(cameraPosition.y - wp.y, 1e-3), 0.0, 1.0); vec3 rd = normalize(vec3(d.x * 0.7, min(d.y, -0.35), d.z * 0.7));
    float dep = min(-wp.y, 60.0); vec3 w = mix(vec3(0.035, 0.50, 0.54), waterCol(rd, dep * 0.5) * 1.15 / max(uTint, vec3(0.001)), smoothstep(1.5, 15.0, dep)) * uTint;
    col = col * exp(-vec3(0.20, 0.050, 0.042) * path) + w * (1.0 - exp(-0.085 * path));
  }
  float a = 1.0 - exp(-max(dist - 60.0, 0.0) * 0.00033); return mix(col, uHaze, a);
}
#endif
`;
const WAVE_GLSL = /* glsl */`
${WAVES.map((w, i) => `#define W${i}(p) (${w.a.toFixed(4)} * (exp(sin(dot(p, vec2(${w.x.toFixed(6)}, ${w.z.toFixed(6)})) - uT * ${w.w.toFixed(6)}) - 1.0) * 2.0 - 0.93))`).join('\n')}
float shelterG(vec2 p, float D) { float far = smoothstep(330.0, 520.0, length(p)), lee = 1.0 - 0.62 * smoothstep(-120.0, 220.0, p.x) * (1.0 - far); return (smoothstep(0.2, 13.0, D) * 0.8 + 0.2 * smoothstep(0.0, 1.6, D)) * lee; }
float surfAmp(float xc) { return ${SURF.A.toFixed(2)} * smoothstep(-540.0, -330.0, xc) * (1.0 - 0.5 * smoothstep(${(SURF.xb + 14).toFixed(1)}, ${(SURF.xb + 62).toFixed(1)}, xc)) * (1.0 - smoothstep(-205.0, -168.0, xc)); }
// height, foam, glow of the breaking wave
vec3 surfG(vec2 p) {
  float ez = 1.0 - smoothstep(58.0, 88.0, abs(p.y - ${SURF.z.toFixed(1)})); if (ez <= 0.0 || p.x < -560.0 || p.x > -140.0) return vec3(0.0);
  float bz = (p.y - ${SURF.z.toFixed(1)}) / 80.0, xx = p.x + bz * bz * 16.0, q = xx - ${SURF.c.toFixed(2)} * uT, k = floor(q / ${SURF.L.toFixed(1)} + 0.5), s = q - k * ${SURF.L.toFixed(1)}, xc = xx - s;
  float A = surfAmp(xc) * ez * (0.88 + 0.2 * sin(k * 2.4)), st = smoothstep(-420.0, ${SURF.xb.toFixed(1)}, xc), w = s > 0.0 ? 12.0 - 8.6 * st : 15.0 - 5.0 * st;
  float h = A * exp(-s * s / (w * w)), b = (xc - ${SURF.xb.toFixed(1)}) / 26.0, f = smoothstep(0.35, 1.0, b) * smoothstep(5.0, 1.5, s) * exp(min(s + 1.0, 0.0) / 13.0) * ez * (1.0 - smoothstep(-172.0, -150.0, xc));
  float lace = smoothstep(${(SURF.xb - 10).toFixed(1)}, ${(SURF.xb + 60).toFixed(1)}, p.x) * ez * 0.2; f = max(f, lace * exp(-abs(s + 20.0) / 30.0));
  return vec3(h - A * 0.16 * exp(-pow((s - 9.0) / 6.0, 2.0)), f, h);
}
`;

// every lit material: sunlight is filtered by depth and shimmers; every material: seen through water
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vWPos;\n#endif';
SC.fog_vertex = '#ifdef USE_FOG\n { vec4 wp_ = vec4( transformed, 1.0 );\n #ifdef USE_INSTANCING\n wp_ = instanceMatrix * wp_;\n #endif\n vWPos = ( modelMatrix * wp_ ).xyz; }\n#endif';
SC.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vWPos;\n' + GLSL + '\n#endif';
SC.fog_fragment = '#ifdef USE_FOG\n #ifdef FOG_BLACK\n gl_FragColor.rgb = throughWater( gl_FragColor.rgb, vWPos ) - throughWater( vec3( 0.0 ), vWPos );\n #else\n gl_FragColor.rgb = throughWater( gl_FragColor.rgb, vWPos );\n #endif\n#endif';
SC.lights_fragment_begin = SC.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef USE_FOG\n directLight.color *= sunThrough( vWPos );\n#endif');
SC.lights_fragment_end = '#if defined( USE_FOG ) && defined( RE_IndirectDiffuse )\n vec3 skT_ = skyThrough( vWPos ); irradiance *= skT_; iblIrradiance *= skT_;\n#endif\n#if defined( USE_FOG ) && defined( RE_IndirectSpecular )\n radiance *= skyThrough( vWPos ) * mix( 1.0, 0.25, smoothstep( 0.0, 1.0, -vWPos.y ) );\n#endif\n' + SC.lights_fragment_end;
export const share = (shader) => { for (const k in G) if (!shader.uniforms[k]) shader.uniforms[k] = G[k]; };
THREE.Material.prototype.onBeforeCompile = function (shader) { share(shader); };
// change a built-in material's shader: edits = [[find, replace], ...] in vertex (v) and fragment (f)
export function patch(mat, name, { v = [], f = [], u = {} } = {}) {
  mat.onBeforeCompile = (s) => { share(s); Object.assign(s.uniforms, u); for (const [a, b] of v) s.vertexShader = s.vertexShader.replace(a, b); for (const [a, b] of f) s.fragmentShader = s.fragmentShader.replace(a, b); };
  mat.customProgramCacheKey = () => name; return mat;
}

// ---------- pictures made once ----------
// tiling noise: r = soft clouds, g = cells (pebbles, coral), b = ripples height, a = fine grain
export function noiseTexture(n = 512) {
  const a = new Uint8Array(n * n * 4), r = rng(5); const lat = (m) => { const v = new Float32Array(m * m); for (let i = 0; i < v.length; i++) v[i] = r(); return (x, y) => { const X = x * m, Y = y * m, i = Math.floor(X), j = Math.floor(Y), fx = X - i, fy = Y - j, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy), g = (p, q) => v[(q % m) * m + p % m]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w; }; };
  const o = [4, 8, 16, 32, 64, 128].map(lat), m = 28, px = [], py = []; for (let i = 0; i < m * m; i++) { px[i] = r(); py[i] = r(); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n; let f = 0, am = 0.5; for (const l of o) { f += am * l(x, y); am *= 0.55; }
    const X = x * m, Y = y * m, ci = Math.floor(X), cj = Math.floor(Y); let d1 = 9, d2 = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = ((cj + q + m) % m) * m + (ci + p + m) % m, e = Math.hypot(ci + p + px[k] - X, cj + q + py[k] - Y); if (e < d1) { d2 = d1; d1 = e; } else if (e < d2) d2 = e; }
    const k = (j * n + i) * 4; a[k] = clamp(f * 1.02) * 255; a[k + 1] = clamp((d2 - d1) * 1.4) * 255; a[k + 2] = (0.5 + 0.5 * Math.sin((y * 14 + o[0](x, y) * 1.6 + o[2](x, y) * 0.45) * TAU)) * 255; a[k + 3] = (o[4](x, y) * 0.5 + r() * 0.5) * 255;
  }
  const t = new THREE.DataTexture(a, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// small ripples on the surface, as directions (tiles)
function rippleTexture(n = 256) {
  const a = new Uint8Array(n * n * 4), r = rng(9), w = []; for (let i = 0; i < 46; i++) { const m = 2 + Math.floor(r() * r() * 22), an = r() * TAU, x = Math.round(Math.cos(an) * m), y = Math.round(Math.sin(an) * m), l = Math.hypot(x, y) || 1; w.push([x * TAU, y * TAU, r() * TAU, 0.75 / l ** 0.75]); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let dx = 0, dy = 0, h = 0; for (const [x, y, p, k] of w) { const q = x * i / n + y * j / n + p, c = Math.cos(q) * k; dx += c * x; dy += c * y; h += Math.sin(q) * k; } const e = (j * n + i) * 4; a[e] = clamp(0.5 + dx * 0.0042) * 255; a[e + 1] = clamp(0.5 + dy * 0.0042) * 255; a[e + 2] = clamp(0.5 + h * 0.13) * 255; a[e + 3] = 255; }
  const t = new THREE.DataTexture(a, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// the shimmering net of light, drawn fresh every frame
export class Caustics {
  constructor(n = 512) {
    this.rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); this.rt.texture.anisotropy = 4;
    this.m = new THREE.ShaderMaterial({ uniforms: { uT: G.uT }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uT; void main() { vec2 p = mod(vUv * 6.28318, 6.28318) - 250.0, i = p; float c = 1.0;
for (int n = 0; n < 5; n++) { float t = uT * 0.62 * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005))); }
c /= 5.0; c = 1.17 - pow(c, 1.4); c = pow(abs(c), 8.0); gl_FragColor = vec4(0.52 + min(c, 1.6) * 2.3, 0.0, 0.0, 1.0); }` });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera(); G.uCaus.value = this.rt.texture;
  }
  render(r) { r.setRenderTarget(this.rt); r.render(this.s, this.c); r.setRenderTarget(null); }
}

// ---------- the surface ----------
export class Surface {
  constructor(scene, low) {
    const R = low ? 130 : 230, S = low ? 160 : 300, pos = new Float32Array((R * S + 1) * 3), idx = []; let o = 3;
    for (let i = 0; i < R; i++) { const r = 0.6 * Math.pow(5200 / 0.6, (i / (R - 1)) ** 0.86); for (let j = 0; j < S; j++) { const a = (j + (i & 1) * 0.5) / S * TAU; pos[o++] = Math.cos(a) * r; pos[o++] = 0; pos[o++] = Math.sin(a) * r; } }
    for (let j = 0; j < S; j++) idx.push(0, 1 + (j + 1) % S, 1 + j);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S, c = a + S, d = b + S; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const uni = { ...G, uRip: V(rippleTexture()), uCam: V(new THREE.Vector3()) }; this.uni = uni;
    const mat = this.mat = new THREE.ShaderMaterial({ uniforms: uni, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform vec3 uCam; varying vec3 vP; varying float vD, vH;\n${GLSL}${WAVE_GLSL}
void main() { vec2 p = position.xz + uCam.xz; float D = -texture2D(uHt, p / ${(HALF * 2).toFixed(1)} + 0.5).r; if (max(abs(p.x), abs(p.y)) > ${(HALF - 5).toFixed(1)}) D = 60.0;
  float sh = shelterG(p, D) * (1.0 - 0.7 * (1.0 - smoothstep(58.0, 88.0, abs(p.y - ${SURF.z.toFixed(1)}))) * step(p.x, -140.0) * step(-560.0, p.x)); vec3 sf = surfG(p); float h = (W0(p) + W1(p) + W2(p) + W3(p) + W4(p)) * sh + sf.x;
  vH = h; vD = D; vP = vec3(p.x, h, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `uniform sampler2D uRip; uniform samplerCube uSky; varying vec3 vP; varying float vD, vH;\n${GLSL}${WAVE_GLSL}
float hgt(vec2 p, float sh) { return (W0(p) + W1(p) + W2(p) + W3(p) + W4(p)) * sh + surfG(p).x; }
void main() {
  vec3 V = vP - cameraPosition; float dist = length(V); V /= dist; vec2 p = vP.xz; float D = -texture2D(uHt, p / ${(HALF * 2).toFixed(1)} + 0.5).r; if (max(abs(p.x), abs(p.y)) > ${(HALF - 5).toFixed(1)}) D = 60.0;
  float sh = shelterG(p, D) * (1.0 - 0.7 * (1.0 - smoothstep(58.0, 88.0, abs(p.y - ${SURF.z.toFixed(1)}))) * step(p.x, -140.0) * step(-560.0, p.x)), e = 0.12 + dist * 0.004;
  float h0 = hgt(p, sh), hx = hgt(p + vec2(e, 0.0), sh), hz = hgt(p + vec2(0.0, e), sh); vec3 sf = surfG(p);
  vec2 g = vec2(hx - h0, hz - h0) / e;
  vec2 r1 = texture2D(uRip, p * 0.13 + uT * vec2(0.021, 0.013)).xy - 0.5, r2 = texture2D(uRip, p.yx * 0.047 - uT * vec2(0.011, 0.016)).xy - 0.5, r3 = texture2D(uRip, p * 0.011 + uT * vec2(0.0021, -0.0027)).xy - 0.5;
  float calm = 0.45 + 0.55 * sh; g += (r1 * 0.42 * exp(-dist * 0.018) + r2 * 0.44 * exp(-dist * 0.004) + r3 * 0.34) * calm;
  // foam: the breaking wave, the beach, and a few white tops out at sea
  float n1 = texture2D(uNoise, p * 0.085 + uT * vec2(0.012, 0.004)).g, n2 = texture2D(uNoise, p * 0.021 - uT * vec2(0.004, 0.006)).r, n3 = texture2D(uNoise, p * 0.31).r;
  float lace = 1.0 - smoothstep(0.02, 0.46, n1 + (n3 - 0.5) * 1.1 + (n2 - 0.5) * 0.6);
  float sw = 0.5 + 0.5 * sin(uT * 0.7 + n2 * 9.0 + p.x * 0.03), edge = (1.0 - smoothstep(0.05, 0.55 + sw * 0.85, D + vP.y)) * smoothstep(-0.7, -0.1, D);
  float foam = clamp(edge * (0.45 + lace * 0.7), 0.0, 1.0) * 0.85; foam = max(foam, clamp(sf.y * 1.35 - (1.0 - lace) * (1.0 - sf.y) * 1.15 - (n3 - 0.5) * 0.35, 0.0, 1.0) * smoothstep(0.02, 0.18, sf.y));
  { float n4 = texture2D(uNoise, p * 0.9 + uT * 0.02).r; foam = max(foam, smoothstep(0.50, 0.95, vH - sf.x) * smoothstep(0.45, 0.75, n3 * 0.55 + n4 * 0.55) * smoothstep(0.46, 0.66, n2) * smoothstep(6.0, 16.0, D) * 0.75); }
  float lit = max(uSun.y, 0.0); vec3 foamCol = (uSunCol * (0.30 + 0.5 * lit) + uHaze * 0.5) * (0.72 + 0.28 * n3);
  if (uUnder < 0.5) {
    vec3 N = normalize(vec3(-g.x, 1.0, -g.y)); if (dot(N, -V) < 0.02) N = normalize(N - V * (0.02 - dot(N, -V)) * 1.05);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, -V), 0.0), 5.0); F *= mix(1.0, 0.72, smoothstep(80.0, 900.0, dist)); vec3 R = reflect(V, N); R.y = abs(R.y) + 0.02;
    vec3 refl = textureCube(uSky, R).rgb; vec3 Hh = normalize(uSun - V); float nh = max(dot(N, Hh), 0.0), rough = 420.0 / (1.0 + dist * 0.012);
    refl += uSunCol * pow(nh, rough) * rough * 0.034 * smoothstep(-0.02, 0.05, uSun.y);
    // light coming through the thin tops of the waves
    float thin = smoothstep(0.15, 2.4, vH + 0.25) * (0.35 + 0.65 * pow(max(dot(V, -normalize(vec3(uSun.x, -0.15, uSun.z)) * -1.0), 0.0), 2.0)); vec3 glow = vec3(0.03, 0.48, 0.42) * uTint * thin * 0.75;
    float body = smoothstep(0.35, 2.2, sf.z) * 0.8; vec3 sea = mix(vec3(0.012, 0.21, 0.27), vec3(0.05, 0.42, 0.42), clamp(vH * 0.35, 0.0, 1.0)) * uTint;
    vec3 c = refl * F + glow * (1.0 - F) + sea * body * (1.0 - F); float a = clamp(F + body, 0.0, 1.0);
    c = mix(c, foamCol, foam); a = mix(a, 1.0, foam); float shore = smoothstep(-0.02, 0.10, D + vP.y); c *= shore; a *= shore;
    float hz2 = 1.0 - exp(-max(dist - 60.0, 0.0) * 0.00033); c = mix(c, uHaze * a, hz2);
    gl_FragColor = vec4(c, a);
  } else {
    // from below: straight up you see the sky squeezed into a bright circle; past that angle it's a mirror
    vec3 N = normalize(vec3(g.x * 1.25, -1.0, g.y * 1.25)); vec3 T = refract(V, N, 1.33); vec3 c; vec3 R = reflect(V, N); R.y = -abs(R.y);
    float dep = max(-cameraPosition.y, 0.0); vec3 mir = waterCol(R, 1.0) * 1.05 + vec3(0.02, 0.10, 0.11) * uTint * max(g.x + g.y, 0.0);
    if (dot(T, T) < 0.01) c = mir; else { float ct = max(dot(T, vec3(0.0, 1.0, 0.0)), 0.0), F = clamp(0.02 + 0.98 * pow(1.0 - ct, 4.0), 0.0, 1.0); vec3 sky = textureCube(uSky, T).rgb * vec3(0.72, 0.98, 1.02) * 1.15; float sd = max(dot(T, uSun), 0.0);
      sky += uSunCol * (pow(sd, 900.0) * 26.0 + pow(sd, 60.0) * 1.5 + pow(sd, 9.0) * 0.28) * smoothstep(-0.02, 0.05, uSun.y); c = mix(sky, mir, F); }
    float fo = clamp(foam * 1.15, 0.0, 1.0); c = mix(c, mix(vec3(0.10, 0.34, 0.40), vec3(0.62, 0.86, 0.88), n3 * 0.65 + lace * 0.35) * uTint * 0.9, fo * 0.88);
    gl_FragColor = vec4(throughWater(c, vec3(vP.x, min(vP.y, -0.001), vP.z)), 1.0);
  }
}` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    this.lip(scene, uni); this.cloud(scene, uni);
  }
  // the falling lip of each breaker: a curved sheet thrown forward from the crest
  lip(scene, uni) {
    const nz = 130, nq = 14, pos = [], idx = []; for (let k = 0; k < 4; k++) { const b = pos.length / 3; for (let i = 0; i <= nz; i++) for (let j = 0; j <= nq; j++) pos.push(j / nq, k, (i / nz * 2 - 1) * 82); for (let i = 0; i < nz; i++) for (let j = 0; j < nq; j++) { const a = b + i * (nq + 1) + j, c = a + nq + 1; idx.push(a, a + 1, c, c, a + 1, c + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: uni, side: THREE.DoubleSide, transparent: true, vertexShader: `varying vec3 vP; varying vec2 vQ; varying float vA;\n${GLSL}${WAVE_GLSL}
void main() { float z = position.z + ${SURF.z.toFixed(1)}, bz = position.z / 80.0, q = position.x, L = ${SURF.L.toFixed(1)};
  float k = floor((-360.0 - ${SURF.c.toFixed(2)} * uT) / L) + 1.0 + position.y, xc = ${SURF.c.toFixed(2)} * uT + k * L + sin(z * 0.21 + k * 3.0) * 0.35 + sin(z * 0.57) * 0.12;
  float ez = 1.0 - smoothstep(58.0, 88.0, abs(position.z)), A = surfAmp(xc) * ez * (0.88 + 0.2 * sin(k * 2.4)), b = (xc - ${SURF.xb.toFixed(1)}) / 26.0 - abs(bz) * 0.45 + 0.15;
  float th = clamp(b, 0.0, 1.25), r = q * th; vec2 o = vec2(0.6 + r * A * 1.55, A * (0.985 + 0.10 * r) - r * r * A * 1.02 - 0.05);
  vP = vec3(xc - bz * bz * 16.0 + o.x, o.y, z); vQ = vec2(q, th); vA = smoothstep(0.16, 0.42, b) * (1.0 - smoothstep(1.25, 2.3, b)) * smoothstep(0.35, 0.9, A);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `uniform samplerCube uSky; varying vec3 vP; varying vec2 vQ; varying float vA;\n${GLSL}
void main() { if (vA < 0.01) discard; vec3 V = normalize(vP - cameraPosition), N = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(N, V) > 0.0) N = -N;
  float n = texture2D(uNoise, vec2(vP.z * 0.11, vQ.x * 0.28 - uT * 0.35)).r, n2 = texture2D(uNoise, vec2(vP.z * 0.5, vQ.x * 0.5 - uT * 0.7)).g, F = 0.03 + 0.97 * pow(1.0 - max(dot(N, -V), 0.0), 5.0);
  float f = smoothstep(0.62, 1.0, vQ.x + (n - 0.5) * 0.7) * smoothstep(0.1, 0.6, vQ.y) + smoothstep(0.9, 1.2, vQ.y) * 0.5; f = clamp(f, 0.0, 1.0);
  vec3 c = mix(vec3(0.015, 0.33, 0.36), vec3(0.09, 0.66, 0.60), vQ.x) * uTint + textureCube(uSky, reflect(V, N)).rgb * F * (1.0 - 0.8 * uUnder) + uSunCol * vec3(0.05, 0.16, 0.14) * n; c = mix(c, (uSunCol * 0.6 + uHaze * 0.55) * (0.75 + 0.3 * n2), f);
  float a = vA * mix(0.86, 1.0, f) * (1.0 - smoothstep(0.86, 1.02, vQ.x + n * 0.18)); gl_FragColor = vec4(throughWater(c, vP), a); }` });
    this.lipMesh = new THREE.Mesh(g, m); this.lipMesh.frustumCulled = false; this.lipMesh.renderOrder = 6; scene.add(this.lipMesh);
  }
  // white water tumbling under (and spraying over) each breaker
  cloud(scene, uni) {
    const n = 5200, r = rng(31), a = new Float32Array(n * 3), b = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r(); a[i * 3 + 1] = r(); a[i * 3 + 2] = (r() * 2 - 1) * 80; b[i * 3] = r(); b[i * 3 + 1] = Math.floor(r() * 3); b[i * 3 + 2] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(b, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { ...uni, uPx: V(800) }, transparent: true, depthWrite: false, vertexShader: `attribute vec3 rnd; uniform float uPx; varying float vA, vS; varying vec3 vP;\n${GLSL}${WAVE_GLSL}
void main() { float z = position.z + ${SURF.z.toFixed(1)}, bz = position.z / 80.0, L = ${SURF.L.toFixed(1)}; float k = floor((-330.0 - ${SURF.c.toFixed(2)} * uT) / L) + 1.0 + rnd.y, xc = ${SURF.c.toFixed(2)} * uT + k * L;
  float ez = 1.0 - smoothstep(58.0, 88.0, abs(position.z)), A = surfAmp(xc) * ez, b = (xc - ${SURF.xb.toFixed(1)}) / 26.0 - abs(bz) * 0.45, life = fract(rnd.x + uT * (0.35 + rnd.z * 0.3)), on = smoothstep(0.55, 1.1, b) * (1.0 - smoothstep(-185.0, -160.0, xc));
  float a = position.x * 6.283 + life * 5.0, up = step(0.62, rnd.z); vec2 q = vec2(cos(a), sin(a)) * (0.35 + life) * A * 0.62;
  vec3 P = vec3(xc - bz * bz * 16.0 + 3.0 - life * 11.0 * position.y + q.x, up > 0.5 ? A * 0.75 + (life * 3.2 - life * life * 4.2) * (0.4 + position.y) : 0.1 - A * 0.25 * position.y - position.y * 1.9 * (1.0 - life) + q.y * 0.55, z + sin(uT + rnd.x * 40.0) * 0.5);
  vS = up; vA = on * sin(life * 3.1416) * (up > 0.5 ? 0.35 : 0.42); vP = P; vec4 mv = viewMatrix * vec4(P, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(uPx * (up > 0.5 ? 0.22 + rnd.x * 0.35 : 0.9 + rnd.x * 1.5) / max(-mv.z, 0.4), 420.0); if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying float vA, vS; varying vec3 vP;\n${GLSL}
void main() { vec2 u = gl_PointCoord - 0.5; float n = texture2D(uNoise, gl_PointCoord * 0.22 + vP.xz * 0.05).r, d = length(u) * 2.0 + (n - 0.5) * 0.9, a = smoothstep(1.0, 0.25, d) * vA; if (a < 0.01) discard;
  vec3 c = (uSunCol * 0.55 + uHaze * 0.55) * (0.65 + 0.5 * n - u.y * 0.4); c = mix(c, c * vec3(0.55, 0.95, 1.0), (1.0 - vS)); gl_FragColor = vec4(throughWater(c, vP), a); }` });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 7; scene.add(this.pts);
  }
  update(cam, h) { this.uni.uCam.value.set(cam.position.x, 0, cam.position.z); const near = cam.position.x < 120 && Math.hypot(cam.position.x - -285, cam.position.z - SURF.z) < (G.uUnder.value ? 230 : 700); this.lipMesh.visible = this.pts.visible = near; this.pts.material.uniforms.uPx.value = h * 0.5 / Math.tan(cam.fov * Math.PI / 360); this.pts.renderOrder = this.lipMesh.renderOrder + 1; }
}
