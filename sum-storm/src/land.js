// The ground under the storm: hills, mountains, red mesas, islands or a city, built once each from noise.
import * as T from 'three';
export const LONG = 3200, DEEP = -46;
const hash = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// x runs 0 to 1 and joins up with itself, so the ground repeats without a seam
function noise(x, z, per, s) { const X = Math.floor(x), Z = Math.floor(z), u = x - X, v = z - Z, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (i, j) => hash(((X + i) % per + per) % per, Z + j, s); return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b; }
function fbm(x, z, f, s, oct = 5, ridge = false) { let v = 0, a = .5, sum = 0; for (let i = 0; i < oct; i++) { let n = noise(x * f, z * f / LONG, f, s + i); if (ridge) { n = 1 - Math.abs(n * 2 - 1); n *= n; } v += n * a; sum += a; a *= .5; f *= 2; } return v / sum; }
const HEIGHT = {
  hills: (x, z) => (fbm(x, z, 9, 1) - .42) * 110 * smooth(120, 620, z) + fbm(x, z, 7, 9, 5, true) * 300 * smooth(1100, 2300, z),
  peaks: (x, z) => (fbm(x, z, 10, 3) - .4) * 90 * smooth(100, 500, z) + fbm(x, z, 6, 4, 6, true) ** 1.25 * 520 * smooth(480, 1700, z),
  mesas: (x, z) => { const n = fbm(x, z, 11, 5, 4), far = smooth(330, 700, z); return fbm(x, z, 24, 6, 3) * 14 + (smooth(.5, .56, n) * 105 + smooth(.62, .66, n) * 80) * far + fbm(x, z, 8, 8, 4, true) * 170 * smooth(1700, 2500, z); },
  sea: (x, z) => -16 + Math.max(0, fbm(x, z, 9, 12, 5) - .53) * 620 * smooth(240, 800, z) + Math.max(0, fbm(x, z, 5, 15, 5) - .5) * 700 * smooth(1300, 2300, z),
  city: (x, z) => fbm(x, z, 14, 20, 3) * 4 + fbm(x, z, 7, 21, 5, true) * 260 * smooth(1500, 2400, z),
};
const LIGHT = `
uniform vec3 sunDir, sunCol, ambCol, haze, hazeSun; uniform float thick, flash, night; uniform sampler2D grain;
vec3 air(vec3 c, vec3 p){ float d = length(p), k = 1.0 - exp(-d * thick); vec3 v = p / d; float s = pow(max(dot(v, normalize(vec3(sunDir.x, .08, -1.0))), 0.0), 8.0); return mix(c, mix(haze, hazeSun, s * .7) + flash * .12, k); }`;
const vert = (extra = '', body = '') => `varying vec3 vP, vW, vN; ${extra} void main(){ vec3 q = position, n = normal; ${body} vN = normalize(mat3(modelMatrix) * n); vec4 w = modelMatrix * vec4(q, 1.0); vP = w.xyz; vW = q; gl_Position = projectionMatrix * viewMatrix * w; }`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const GROUND = {
  hills: `float woods = smoothstep(.5, .6, a.r + b.g * .3 - .12); c = mix(vec3(.06,.12,.018), vec3(.17,.2,.042), b.r); c = mix(c, vec3(.014,.04,.012), woods); c = mix(c, vec3(.27,.25,.21), rock); c = mix(c, vec3(.75,.8,.88), smoothstep(150., 210., h + b.r * 40.) * (1. - rock * .6));`,
  peaks: `c = mix(vec3(.05,.085,.02), vec3(.13,.145,.05), b.r); c = mix(c, vec3(.03,.07,.03), smoothstep(.42, .55, a.g) * smoothstep(150., 60., h)); vec3 st = mix(vec3(.17,.165,.17), vec3(.33,.31,.29), b.g); c = mix(c, st, max(rock, smoothstep(70., 130., h + b.r * 40.))); c = mix(c, vec3(.86,.9,.97), smoothstep(105., 160., h + a.r * 70. - 20.) * smoothstep(.42, .66, n.y + b.g * .16));`,
  mesas: `float y = h + a.r * 14. + b.r * 4.; float ly = fract(y / 23.); vec3 st = mix(vec3(.30,.075,.03), vec3(.5,.19,.075), smoothstep(.1, .5, ly) - smoothstep(.55, .9, ly)); st = mix(st, vec3(.72,.46,.29), step(.88, fract(y / 41.))); c = mix(vec3(.36,.14,.055), vec3(.48,.22,.10), b.r); c = mix(c, vec3(.16,.17,.07), smoothstep(.62, .7, b.g) * .8 * smoothstep(40., 20., h)); c = mix(c, st, max(rock, smoothstep(30., 45., h) * .8));`,
  sea: `c = mix(vec3(.66,.56,.38), mix(vec3(.05,.13,.03), vec3(.16,.25,.06), b.r), smoothstep(-8., 2., h + b.g * 8.)); c = mix(c, vec3(.27,.24,.2), rock * smoothstep(0., 18., h));`,
  city: `c = mix(vec3(.05,.06,.065), vec3(.1,.11,.1), b.r); float x = abs(fract(vW.x / 64.) - .5), z = abs(fract(vW.z / 64.) - .5); float road = max(smoothstep(.465, .49, x), smoothstep(.465, .49, z)); glow = vec3(1., .42, .1) * road * (.35 + .65 * step(.5, texture2D(grain, vW.xz * .06).g)) * .62 * smoothstep(1500., 500., -vW.z); c = mix(c, vec3(.08,.1,.06), smoothstep(20., 50., h));`,
};
function mesh(kind, U) {
  const NX = 256, NZ = 130, P = new Float32Array((NX + 1) * (NZ + 1) * 3), H = HEIGHT[kind]; let k = 0;
  for (let j = 0; j <= NZ; j++) { const z = 50 + 2600 * (j / NZ) ** 1.9; for (let i = 0; i <= NX; i++) { const x = i / NX; P[k++] = (x - .5) * LONG; P[k++] = H(x === 1 ? 0 : x, z); P[k++] = -z; } }
  const ix = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j <= NZ; j++) { const a = j * (NX + 1), b = a + NX, v = new T.Vector3().fromBufferAttribute(n, a).add(new T.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, vertexShader: vert(), fragmentShader: `varying vec3 vP, vW, vN; ${LIGHT} void main(){ float h = vW.y; vec2 t = vW.xz / 3200.; vec3 a = texture2D(grain, t * 6.).rgb, b = texture2D(grain, t * 40.).rgb, d = texture2D(grain, t * 9. + vec2(0., h * .004)).rgb;
    vec3 n = normalize(vN + (vec3(b.r, 0., b.g) - vec3(.5, 0., .5)) * .75 + (vec3(d.g, 0., d.r) - vec3(.5, 0., .5)) * .5); float rock = smoothstep(.86, .68, n.y); vec3 c, glow = vec3(0.); ${GROUND[kind]}
    float s = max(dot(n, sunDir), 0.) * mix(.62, 1.1, a.b); vec3 o = c * (sunCol * s + ambCol * (.55 + .45 * n.y) + flash * .5) + glow * night; gl_FragColor = vec4(air(o, vP), 1.); ${END} }` }));
}
const at = (kind, X, z) => HEIGHT[kind](((X / LONG + .5) % 1 + 1) % 1, z);
function trees(kind, U) {
  const cone = (r, y, h, k) => { const g = new T.ConeGeometry(r, h, 7, 1, true); g.rotateY(k); g.translate(0, y + h / 2, 0); return g; }, parts = [0, 1, 2, 3, 4].map((i) => cone(.25 - i * .043, .1 + i * .165, .34 - i * .025, i * .9)), pos = [], nor = [];
  for (const g of parts) { const q = g.toNonIndexed(); pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  const list = [], m = new T.Matrix4(); for (let i = 0; i < 9000 && list.length < 2600; i++) { const X = (hash(i, 1, 7) - .5) * LONG, z = 95 + 800 * hash(i, 2, 7) ** 1.5, y = at(kind, X, z), wood = fbm(X / LONG + .5, z, 26, 31, 3); if (wood < .47 || y > 90) continue; const s = 6 + hash(i, 3, 7) ** 1.6 * 9, f = .8 + hash(i, 4, 7) * .5; list.push(m.clone().compose(new T.Vector3(X, y - .6, -z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), i), new T.Vector3(s * f, s, s * f))); }
  const o = new T.InstancedMesh(g, new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, vertexShader: vert('varying float vT; varying vec3 vL;', 'vL = position; vT = instanceMatrix[3].x * .137; q = (instanceMatrix * vec4(position, 1.)).xyz;'), fragmentShader: `varying vec3 vP, vW, vN; varying float vT; varying vec3 vL; ${LIGHT} void main(){ vec3 n = normalize(vN); float an = atan(vL.z, vL.x), g = texture2D(grain, vec2(an * .9, vL.y * 1.9) + vT).g, tier = fract((vL.y - .1) / .165); if (g < .5 - tier * .55 + .06) discard; vec3 c = mix(vec3(.008,.024,.012), vec3(.04,.075,.02), g * .6 + tier * .4) * (.75 + .5 * fract(vT * 7.)); gl_FragColor = vec4(air(c * (sunCol * (max(dot(n, sunDir), 0.) * .8 + .15) + ambCol + flash * .5), vP), 1.); ${END} }` }), list.length);
  list.forEach((q, i) => o.setMatrixAt(i, q)); o.frustumCulled = false; return o;
}
function towers(U) {
  const g = new T.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); const list = [], m = new T.Matrix4();
  for (let i = 0; i < 1500 && list.length < 950; i++) { const gx = Math.floor(hash(i, 1, 40) * (LONG / 64)), z = 200 + 1150 * hash(i, 2, 40) ** 1.2, X = (gx + .5) * 64 - LONG / 2 + (hash(i, 4, 40) - .5) * 18, Z = Math.round(z / 64) * 64 + 32 + (hash(i, 5, 40) - .5) * 18, mid = noise(gx / 8, Z / 420, Math.round(LONG / 512), 44), h = 14 + hash(i, 3, 40) ** 3 * 60 + smooth(.55, .85, mid) * smooth(260, 520, Z) * (40 + hash(i, 6, 40) * 130), w = 14 + hash(i, 7, 40) * 20; list.push(m.clone().compose(new T.Vector3(X, 0, -Z), new T.Quaternion(), new T.Vector3(w, h, 14 + hash(i, 8, 40) * 18))); }
  const o = new T.InstancedMesh(g, new T.ShaderMaterial({ uniforms: U, vertexShader: vert('varying vec3 vS; varying float vI;', 'vI = float(gl_InstanceID); vS = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); q = (instanceMatrix * vec4(position, 1.)).xyz;'), fragmentShader: `varying vec3 vP, vW, vN, vS; varying float vI; ${LIGHT} void main(){ vec3 n = normalize(vN); float id = fract(sin(vI * 12.99) * 437.5); vec3 c = mix(vec3(.1,.12,.15), vec3(.24,.2,.17), id); vec2 w = vec2(abs(n.x) > .5 ? vS.z : vS.x, vS.y) / vec2(1.7, 2.5); vec2 cell = floor(w), f = fract(w); float far = smoothstep(900., 300., -vP.z), win = step(abs(n.y), .5) * smoothstep(.12, .2, f.x) * smoothstep(.88, .8, f.x) * smoothstep(.2, .3, f.y) * smoothstep(.85, .75, f.y); win = mix(.3, win, far) * step(abs(n.y), .5);
    float r = fract(sin(dot(cell + id * 91., vec2(12.98, 78.23))) * 43758.5), on = step(.66, r); vec3 warm = mix(vec3(1., .5, .16), vec3(.55, .75, 1.), step(.8, fract(r * 17. + id))); vec3 o = c * (sunCol * max(dot(n, sunDir), 0.) + ambCol + flash * .5); o += win * on * warm * night * (.15 + fract(r * 31.) * .95) + (1. - night) * win * haze * .3; if (vS.y > 100. && abs(n.y) > .5) o += vec3(1.2, .05, .03) * night; gl_FragColor = vec4(air(o, vP), 1.); ${END} }` }), list.length);
  list.forEach((q, i) => o.setMatrixAt(i, q)); o.frustumCulled = false; return o;
}
function water(U) {
  const g = new T.PlaneGeometry(9000, 2700); g.rotateX(-Math.PI / 2); g.translate(0, 0, -1380);
  return new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, vertexShader: vert(), fragmentShader: `varying vec3 vP, vW, vN; ${LIGHT} uniform float time, go; uniform vec3 zenith; void main(){ vec2 p = vec2(vP.x + go, vP.z); float d = length(vP); vec2 r = texture2D(grain, p * .007 + vec2(time * .010, time * .006)).rg + texture2D(grain, p * .021 - vec2(time * .016, -time * .011)).gr * .7 + texture2D(grain, p * .06 + time * .02).rg * .4 - 1.05; vec3 n = normalize(vec3(r.x, 2.1 + d * .0022, r.y)), v = normalize(vP), q = reflect(v, n); q.y = abs(q.y);
    float fr = .03 + .97 * pow(1. - max(dot(-v, n), 0.), 5.); vec3 sky = mix(haze, zenith, smoothstep(0., .55, q.y)); vec3 deep = vec3(.006,.05,.075) * (sunCol * .5 + ambCol) ; vec3 o = mix(deep, sky, clamp(fr, 0., .85)); float sp = pow(max(dot(q, normalize(vec3(sunDir.x, .24, -1.))), 0.), 90.); o += sunCol * sp * 1.6 + vec3(.8) * smoothstep(.62, .8, r.x + r.y) * .12 * ambCol; gl_FragColor = vec4(air(o + flash * .06, vP), 1.); ${END} }` }));
}
// A place is three copies side by side, slid along under the ship
export class Land {
  constructor(scene, U) { this.scene = scene; this.U = U; this.made = {}; }
  build(kind) { const g = new T.Group(), one = [mesh(kind, this.U)]; if (kind === 'hills' || kind === 'peaks') one.push(trees(kind, this.U)); if (kind === 'city') one.push(towers(this.U)); g.tiles = [-1, 0, 1].map((i) => { const t = new T.Group(); for (const m of one) { const q = i ? m.clone() : m; q.frustumCulled = false; t.add(q); } t.at = i; g.add(t); return t; }); if (kind === 'sea') { const w = water(this.U); w.position.y = 0; g.add(w); } g.position.y = DEEP; this.scene.add(g); return g; }
  show(kind) { if (this.kind === kind) return; this.kind = kind; this.made[kind] ||= this.build(kind); for (const k in this.made) this.made[k].visible = k === kind; }
  slide(go) { const o = ((go % LONG) + LONG) % LONG; for (const t of this.made[this.kind].tiles) t.position.x = t.at * LONG + LONG / 2 - o; }
}
