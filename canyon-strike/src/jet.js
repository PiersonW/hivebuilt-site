// The jet, built piece by piece: blended body, wings, twin tails, moving surfaces, glass and burners. Nose is -z.
import * as THREE from 'three';
import { loft, merge, paint, at, cyl, box, clamp, damp, ball } from './util.js?v=5b3b5c8'; import { patch, G } from './shade.js?v=5b3b5c8';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const PAINTS = [['Navy grey', 0x7d868f, 0x98a1a8, 0xd0a020], ['Night', 0x23262b, 0x33373d, 0xc23a22], ['Desert', 0xa58a62, 0xc4ad86, 0x5a3a22], ['Arctic', 0xc9d3da, 0x8fa2b1, 0x1f5fa8], ['Red flag', 0x9c1f1c, 0xe6e4de, 0x1c2430], ['Gold', 0xb98a2c, 0x4a3a1c, 0xf2e6c0]];
const AF = [[0, 0], [.02, .42], [.10, .82], [.28, 1], [.55, .82], [.8, .42], [1, .04]];      // half thickness along the chord
// a wing from slices: {le:[x,y,z], te:[x,y,z], t: thickness}; up is which way the thickness goes
function foil(S, up = [0, 1, 0]) {
  const pos = [], idx = [], m = AF.length, row = (m - 1) * 2; for (const s of S) { for (let j = 0; j < row; j++) { const top = j < m, [f, h] = top ? AF[j] : AF[row - j], q = h * s.t * .5 * (top ? 1 : -1); for (let k = 0; k < 3; k++) pos.push(s.le[k] + (s.te[k] - s.le[k]) * f + up[k] * q); } }
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < row; j++) { const a = i * row + j, b = i * row + (j + 1) % row, c = a + row, d = b + row; idx.push(a, b, c, b, d, c); } for (const e of [0, S.length - 1]) for (let j = 1; j < m - 1; j++) { const o = e * row, a = o + j, b = o + j + 1, c = o + (row - j) % row, d = o + (row - j - 1) % row; e ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); const p = g.attributes.position, A = V(), B = V(), C = V(), c0 = V(); // (make every face point outward)
  g.computeVertexNormals(); const uv = new Float32Array(p.count * 2); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const flip = (g) => { const h = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)), p = h.index ? h.toNonIndexed() : h; for (const n in p.attributes) { const a = p.attributes[n], s = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = a.array[(i + 1) * s + k]; a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k]; a.array[(i + 2) * s + k] = t; } } if (p.attributes.normal && !h.index) p.computeVertexNormals(); return p; };
const ring = (x, y, z, w, u, d, k) => ({ c: [x, y, z], r: [1, 0, 0], y: [0, 1, 0], w, u, d, k });
const T = 0xffffff;
function body() {
  const P = [];
  P.push(loft([ring(0, .1, 6.6, .55, .22, .12), ring(0, .14, 5.6, 1.0, .42, .30), ring(0, .16, 3.4, 1.16, .62, .5), ring(0, .2, 1, 1.12, .76, .62), ring(0, .24, -1.4, 1.02, .86, .68), ring(0, .26, -3.2, .92, .84, .72), ring(0, .22, -5, .82, .72, .7), ring(0, .10, -6.6, .64, .56, .6), ring(0, -.02, -8, .42, .38, .42), ring(0, -.12, -9.1, .17, .17, .18), ring(0, -.16, -9.75, .02, .02, .02)], 24, { pow: .86 }));
  for (const s of [1, -1]) {
    P.push(loft([ring(.92 * s, .02, 7.5, .52, .52, .52), ring(.94 * s, .02, 6.4, .68, .66, .66), ring(.98 * s, 0, 4.4, .82, .72, .74), ring(1.06 * s, -.06, 2, .88, .70, .78), ring(1.2 * s, -.12, 0, .78, .66, .78), ring(1.3 * s, -.14, -1.9, .62, .62, .74), ring(1.32 * s, -.13, -2.5, .58, .60, .70)], 18, { pow: .72, caps: false }));
    P.push(paint(loft([ring(1.3 * s, -.14, -1.2, .02, .02, .02), ring(1.32 * s, -.13, -2.48, .54, .56, .66)], 18, { pow: .72, caps: false }), 0x0a0b0c));       // the dark inside of the intake
  }
  // strakes, wings, tails
  const le = foil([{ le: [.5, .28, -5.6], te: [.5, .28, 2.5], t: .16 }, { le: [.95, .27, -4.2], te: [.95, .26, 2.6], t: .16 }, { le: [1.45, .24, -2.5], te: [1.45, .22, 2.8], t: .2 }, { le: [2.0, .2, -.9], te: [2.0, .18, 3.0], t: .24 }]);
  const wing = foil([{ le: [1.6, .2, -1.1], te: [1.6, .18, 3.05], t: .30 }, { le: [3.4, .12, .35], te: [3.4, .1, 3.1], t: .20 }, { le: [6.1, .0, 2.15], te: [6.1, .0, 3.35], t: .09 }]);
  const lean = .38, tl = (y, z) => [1.35 + y * Math.sin(lean), .45 + y * Math.cos(lean), z], tail = foil([{ le: tl(0, 2.7), te: tl(0, 5.9), t: .2 }, { le: tl(1.4, 4.0), te: tl(1.4, 6.35), t: .14 }, { le: tl(2.9, 5.35), te: tl(2.9, 6.75), t: .07 }], [Math.cos(lean), -Math.sin(lean), 0]);
  P.push(le, flip(le), wing, flip(wing), tail, flip(tail));
  for (const s of [1, -1]) { P.push(loft([ring(6.2 * s, 0, 3.9, .09, .09, .09), ring(6.2 * s, 0, 1.2, .1, .1, .1), ring(6.2 * s, 0, .6, .02, .02, .02)], 8)); for (const x of [2.9]) { P.push(box(.12, .42, 1.6, T, x * s, -.12, 1.3)); } P.push(box(.06, .5, .5, T, 1.36 * s, 1.0, 3.0)); }
  return P.map((g) => (g.attributes.color ? g : paint(g, T))).map((g) => (g.index ? g : g));
}
const store = (l, r, c1, c2) => { const g = [loft([ring(0, 0, l * .5, r * .7, r * .7, r * .7, c1), ring(0, 0, l * .3, r, r, r, c1), ring(0, 0, -l * .3, r, r, r, c1), ring(0, 0, -l * .42, r * .7, r * .7, r * .7, c2), ring(0, 0, -l * .5, .01, .01, .01, c2)], 10)]; for (let i = 0; i < 4; i++) g.push(box(.03, r * 2.1, l * .12, c1, 0, 0, l * .38, 0, 0, i * .785), box(.03, r * 2.2, l * .1, c1, 0, 0, -l * .12, 0, 0, i * .785)); return merge(g); };
export const missileGeo = () => store(4.4, .2, 0xe4e4de, 0xb03020), bombGeo = () => store(3.6, .27, 0x5c6350, 0xc9a227);
export function jetMaterial(u, ghost) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: .35, clearcoat: .25, clearcoatRoughness: .35, envMapIntensity: 1.15 });
  return patch(m, 'jet', { u, vhead: 'varying vec3 vO;\n', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvO = position;']], head: 'varying vec3 vO; uniform vec3 p1, p2, p3; uniform float heat;\nfloat ln(float x, float w) { float f = abs(fract(x) - 0.5), a = fwidth(x); return 1.0 - smoothstep(w, w + a * 1.3, 0.5 - f); }\n', f: [['#include <color_fragment>', /* glsl */`#include <color_fragment>
  { float n = texture2D(uNoise, vO.xz * 0.11 + vO.y * 0.07).r, fine = texture2D(uNoise, vO.xz * vec2(0.9, 0.16) + vO.y * 0.3).r, camo = smoothstep(0.47, 0.51, n + (vO.y - 0.1) * 0.16); vec3 c = mix(p2, p1, camo); vec2 g = vec2(abs(vO.x), vO.z);
    float l = max(ln(vO.z * 0.62 + 0.2, 0.008), ln(g.x * 0.72 + 0.13, 0.008) * step(1.7, g.x)); l = max(l, ln((vO.z - g.x * 0.72) * 0.45 + 0.1, 0.006) * step(1.7, g.x)); l *= 1.0 - smoothstep(35.0, 90.0, length(vWPos - cameraPosition));
    c *= 1.0 - l * 0.42; c *= 0.84 + 0.30 * fine; c *= mix(1.0, 0.45, smoothstep(5.6, 7.2, vO.z)); c = mix(c, p1 * 0.55, smoothstep(-7.4, -7.5, vO.z)); 
    float tip = step(5.55, g.x) * step(-0.2, vO.z) + step(3.05, vO.y) ; c = mix(c, p3, clamp(tip, 0.0, 1.0)); float band = step(abs(vO.z + 4.9 + g.x * 0.5), 0.14) * step(vO.y, 0.62) * step(g.x, 0.95); c = mix(c, p3, band); diffuseColor.rgb *= c; }`],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.25, 0.05) * heat * smoothstep(6.4, 7.6, vO.z) * step(length(vec2(abs(vO.x) - 0.92, vO.y)), 0.60) * 1.2;']] });
}
export class Jet {
  constructor(scene, paintI = 0) {
    this.root = new THREE.Group(); scene.add(this.root); this.b = new THREE.Group(); this.root.add(this.b); this.u = { p1: { value: new THREE.Color() }, p2: { value: new THREE.Color() }, p3: { value: new THREE.Color() }, heat: { value: 0 } }; this.paint(paintI); const mat = this.mat = jetMaterial(this.u), mk = (g, m = mat, p = this.b) => { const q = new THREE.Mesh(g, m); q.castShadow = true; q.receiveShadow = m === mat; p.add(q); return q; };
    mk(merge(body()));
    const plain = this.plain = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .5 }), 'props');
    // glass
    const can = loft([ring(0, .82, -1.2, .10, .10, .1), ring(0, .80, -2.0, .46, .34, .1), ring(0, .76, -3.1, .60, .60, .1), ring(0, .70, -4.1, .60, .64, .1), ring(0, .58, -5.1, .50, .46, .1), ring(0, .42, -6.0, .26, .22, .1), ring(0, .32, -6.5, .04, .04, .04)], 22); mk(can, new THREE.MeshPhysicalMaterial({ color: 0x1a1206, roughness: .04, metalness: .85, clearcoat: 1, envMapIntensity: 2.4, transparent: true, opacity: .86 }));
    mk(merge([box(1.12, .05, .07, 0x30343a, 0, 1.28, -4.62, .0), box(.05, .08, 1.7, 0x30343a, 0, 1.33, -3.4, .02)].slice(0, 0).concat([cyl(.02, .06, .9, 5, 0x9a9da0, 0, -.16, -10.1, 1.57)])), plain);
    // nozzles: petals with a hot ring inside
    for (const s of [1, -1]) { const p = []; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; p.push(at(paint(new THREE.BoxGeometry(.25, .05, .95), 0x2c2a29), .92 * s + Math.sin(a) * .5, .02 + Math.cos(a) * .5, 7.85, 0, 0, -a)); } p.push(at(paint(new THREE.CylinderGeometry(.5, .5, .1, 18), 0x0c0a09), .92 * s, .02, 7.35, 1.57)); mk(merge(p), plain); }
    this.core = mk(merge([1, -1].map((s) => at(new THREE.CircleGeometry(.44, 18), .92 * s, .02, 7.45))), new THREE.MeshBasicMaterial({ color: 0xffffff })); this.core.castShadow = false;
    // moving parts, each turning about its own hinge
    const hinge = (x, y, z, S, up) => { const g = new THREE.Group(); g.position.set(x, y, z); this.b.add(g); const f = foil(S, up); mk(x < 0 ? paint(flip(f), T) : paint(f, T), mat, g); return g; };
    const st = [{ le: [0, 0, -.9], te: [0, 0, 1.35], t: .13 }, { le: [2.5, -.08, 1.0], te: [2.5, -.08, 1.95], t: .05 }]; this.stab = [hinge(1.55, -.02, 5.9, st), hinge(-1.55, -.02, 5.9, st)]; const fl = [{ le: [0, 0, 0], te: [0, 0, .8], t: .16 }, { le: [2.05, -.06, .05], te: [2.05, -.06, .72], t: .1 }]; this.flap = [hinge(2.1, .17, 3.05, fl), hinge(-2.1, .17, 3.05, fl)]; const ai = [{ le: [0, 0, 0], te: [0, 0, .62], t: .09 }, { le: [1.7, -.04, .1], te: [1.7, -.04, .5], t: .06 }]; this.ail = [hinge(4.3, .08, 3.12, ai), hinge(-4.3, .08, 3.12, ai)];
    this.brk = new THREE.Group(); this.brk.position.set(0, .82, .6); this.b.add(this.brk); mk(paint(at(new THREE.BoxGeometry(.9, .06, 1.9, 2, 1, 2), 0, 0, .95), T), mat, this.brk);
    const mg = missileGeo(), bg = bombGeo(); for (const s of [1, -1]) { const m = mk(mg, plain); m.scale.setScalar(.72); m.position.set(6.25 * s, -.02, 2.3); } this.bombs = [1, -1].map((s) => { const m = mk(bg, plain); m.position.set(2.9 * s, -.52, .9); return m; });
    this.flame = new THREE.Group(); this.b.add(this.flame); this.fu = { uT: G.uT, k: { value: 0 } }; const fm = new THREE.ShaderMaterial({ uniforms: this.fu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec3 q; varying float e; uniform float k, uT; void main() { q = position; vec3 p = position; float z = p.z; p.xy *= mix(1.0, 0.25 + 0.75 * (1.0 - z), z); p.z *= (1.2 + 6.4 * k) * (0.94 + 0.06 * sin(uT * 71.0)); vec4 v = modelViewMatrix * vec4(p, 1.0); vec3 n = normalize(normalMatrix * vec3(position.xy, 0.12)); e = abs(dot(n, normalize(-v.xyz))); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying vec3 q; varying float e; uniform float k, uT; void main() { float z = q.z, d = pow(0.5 + 0.5 * cos(z * 34.0), 3.0) * clamp(1.0 - z, 0.0, 1.0); vec3 c = mix(vec3(0.75, 0.85, 1.7), vec3(1.7, 0.55, 0.16), smoothstep(0.0, 0.55, z)); c += vec3(1.8, 1.2, 0.7) * d * 1.6; float y = clamp(1.0 - z, 0.0, 1.0), a = pow(clamp(e, 0.0, 1.0), 2.4) * pow(y, 2.2) * k; gl_FragColor = vec4(max(c * a * 1.7, vec3(0.0)), 1.0); }' });
    for (const s of [1, -1]) for (const [r, sc] of [[.47, 1], [.28, .72]]) { const g = new THREE.CylinderGeometry(1, 1, 1, 20, 14, true); g.rotateX(1.5708); g.translate(0, 0, .5); const m = new THREE.Mesh(g, fm); m.position.set(.92 * s, .02, 8.2); m.scale.set(r, r, sc); m.frustumCulled = false; this.flame.add(m); }
    this.light = new THREE.PointLight(0xff8a40, 0, 40, 1.6); this.light.position.set(0, .4, 9.6); this.b.add(this.light); this.f = { r: 0, p: 0, y: 0, b: 0, a: 0 };
  }
  paint(i) { const p = PAINTS[i] || PAINTS[0]; this.u.p1.value.set(p[1]); this.u.p2.value.set(p[2]); this.u.p3.value.set(p[3]); }
  // s: roll, pitch (-1..1), brake, burner (0..1)
  pose(dt, s) { const f = this.f; f.r = damp(f.r, s.roll, 9, dt); f.p = damp(f.p, s.pitch, 9, dt); f.b = damp(f.b, s.brake, 5, dt); f.a = damp(f.a, s.burner, 7, dt);
    this.stab[0].rotation.x = f.p * .34 - f.r * .22; this.stab[1].rotation.x = f.p * .34 + f.r * .22; this.flap[0].rotation.x = f.r * .3 + f.b * .35 + Math.abs(f.p) * .1; this.flap[1].rotation.x = -f.r * .3 + f.b * .35 + Math.abs(f.p) * .1; this.ail[0].rotation.x = -f.r * .5; this.ail[1].rotation.x = f.r * .5; this.brk.rotation.x = -f.b * .9; this.brk.position.y = .82 + f.b * .1; this.fu.k.value = f.a; this.flame.visible = f.a > .03; this.u.heat.value = .05 + f.a * .8; this.light.intensity = f.a * 260 * (.9 + Math.random() * .2); const h = .32 + f.a * 5; this.core.material.color.setRGB(h, h * .42, h * .13); }
}
