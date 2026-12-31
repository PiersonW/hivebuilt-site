import * as T from 'three';
export const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function vn(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = ss(0, 1, x - i), g = ss(0, 1, y - j), h = ss(0, 1, z - k); return mix(mix(mix(h3(i, j, k), h3(i + 1, j, k), f), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), f), g), mix(mix(h3(i, j, k + 1), h3(i + 1, j, k + 1), f), mix(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), f), g), h); }
// Random values the shaders blend between. A lookup here is far cheaper than working them out for every pixel.
const NZ = (() => { const d = new Uint8Array(64 ** 3); let r = 1234567; for (let i = 0; i < d.length; i++) { r = Math.imul(r ^ r >>> 15, 2246822519) + 1831565813 | 0; d[i] = (r ^ r >>> 13) >>> 8 & 255; } const t = new T.Data3DTexture(d, 64, 64, 64); t.format = T.RedFormat; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t }; })();
export const GL = `
uniform highp sampler3D uNoise;
float vn(vec3 x){vec3 i=floor(x),f=x-i;return texture(uNoise,(i+f*f*(3.-2.*f)+.5)/64.).r;}
float fb(vec3 p){return vn(p)*.5+vn(p*2.1+3.)*.3+vn(p*4.3+7.)*.2;}
vec3 C(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
vec3 bumpN(vec3 p,vec3 n,float h,float fd){vec3 sx=dFdx(p),sy=dFdy(p),r1=cross(sy,n),r2=cross(n,sx);float d=dot(sx,r1)*fd;vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g+n*1e-9);}
`;
// Add our own surface code to a three.js material. v: vertex, c: colour, r: roughness, m: metalness, n: bump height "hh" (cm), l: after lights are set up, e: glow
export function patch(mat, uni, o, key) {
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, uni, { uNoise: NZ }); const f = (a, b) => { s.fragmentShader = s.fragmentShader.replace(`#include <${a}>`, `#include <${a}>\n${b}`); };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GL.split("vec3 bumpN")[0]}\nvarying vec3 vO;varying vec3 vW;${o.vh || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position;${o.v || ''}\nvW=(modelMatrix*vec4(transformed,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GL}\nvarying vec3 vO;varying vec3 vW;float hh=0.;${o.fh || ''}`); f('color_fragment', o.c || ''); f('roughnessmap_fragment', o.r || ''); f('metalnessmap_fragment', o.m || ''); if (o.n !== undefined) f('normal_fragment_maps', `normal=bumpN(-vViewPosition,normal,hh,faceDirection);${o.n}`); f('emissivemap_fragment', o.e || ''); f('lights_physical_fragment', o.l || ''); };
  mat.customProgramCacheKey = () => key; return mat;
}
// A smooth tube through points [x, y, z, radius]; nearly every tool is made of these
export function tube(pts, mat, seg = 36, rad = 14, flat = 1) {
  const c = new T.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), false, 'centripetal'), n = pts.length - 1, P = [], I = []; let u = V(1, 0, 0);
  for (let i = 0; i <= seg; i++) { const t = i / seg, p = c.getPoint(t), d = c.getTangent(t), k = Math.min(n - 1, Math.floor(t * n)), r = mix(pts[k][3], pts[k + 1][3], ss(0, 1, t * n - k)); u = u.clone().addScaledVector(d, -u.dot(d)); if (u.lengthSq() < 1e-6) u = V(0, 0, 1).addScaledVector(d, -d.z); u.normalize(); const w = d.clone().cross(u); for (let j = 0; j < rad; j++) { const a = j / rad * Math.PI * 2; P.push(...p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r * flat).toArray()); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad; I.push(a, b, a + rad, b, b + rad, a + rad); }
  for (const e of [0, seg]) { const k = P.length / 3; P.push(...c.getPoint(e / seg).toArray()); for (let j = 0; j < rad; j++) { const a = e * rad + j, b = e * rad + (j + 1) % rad; e ? I.push(k, a, b) : I.push(k, b, a); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.castShadow = true; return m;
}
export const cyl = (r0, r1, h, mat, y = 0, seg = 24) => { const g = new T.CylinderGeometry(r1, r0, h, seg); g.translate(0, y + h / 2, 0); const m = new T.Mesh(g, mat); m.castShadow = true; return m; };
export const ball = (r, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.SphereGeometry(r, r >= 1 ? 48 : 24, r >= 1 ? 32 : 16), mat); m.position.set(x, y, z); m.castShadow = true; return m; };
export const grp = (...a) => { const g = new T.Group(); g.add(...a.filter(Boolean)); return g; };
