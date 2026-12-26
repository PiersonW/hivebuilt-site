// Trees with real leaves: trunks and branches with bark, crowns made of leafy twigs that move in the wind.
// Every tree is always there in a simple version (that's the one that casts shadows and that the tornado
// knocks over: damage.js); the ones near you are swapped for the full version.
import * as THREE from 'three';
import { surface } from './surfaces.js?v=20261226b';
import { groundHeight } from './layout.js?v=20261226b';
import { addCircle } from './collide.js?v=20261226b';
import { rng } from './kit.js?v=20261226b';

const NEAR = 62, PI = Math.PI;

/** Canvas to texture, with the see-through parts given the leaves' own colour (or they'd get dark edges). */
function leafTex(draw, fill) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); draw(g, N);
  const d = g.getImageData(0, 0, N, N), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 40) { a[i] = fill[0]; a[i + 1] = fill[1]; a[i + 2] = fill[2]; }
  const t = new THREE.DataTexture(new Uint8Array(a.buffer), N, N); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function twig(g, N) {
  const R = rng(11); g.translate(N / 2, N / 2);
  const leaf = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); const l = 60 + R() * 60; g.fillStyle = `rgb(${l * 1.55 + 40},${l * 1.65 + 62},${l * 0.72 + 12})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.55, -s * 0.25, s * 0.42, -s * 0.8, 0, -s * 1.15); g.bezierCurveTo(-s * 0.42, -s * 0.8, -s * 0.55, -s * 0.25, 0, 0); g.fill(); g.strokeStyle = 'rgba(230,240,170,.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s * 1.05); g.stroke(); g.restore(); };
  g.strokeStyle = '#6a563c'; g.lineCap = 'round';
  for (let b = 0; b < 9; b++) { const a = b / 9 * PI * 2 + R() * 0.4, L = N * (0.27 + R() * 0.13); g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.stroke(); for (let k = 0; k < 13; k++) { const t = 0.12 + k / 13, r = L * t; leaf(Math.cos(a) * r + (R() - 0.5) * 14, Math.sin(a) * r + (R() - 0.5) * 14, a + PI / 2 + (k % 2 ? 1 : -1) * (0.5 + R() * 0.6), 34 + R() * 20); } leaf(Math.cos(a) * L, Math.sin(a) * L, a + PI / 2, 46); }
}
function spruce(g, N) {        // a flat branch: the stem along the bottom to the top, needles either side
  const R = rng(5); g.lineCap = 'round'; const needle = (x, y, a, l) => { const v = 45 + R() * 60; g.strokeStyle = `rgb(${v * 0.95 + 26},${v * 1.35 + 40},${v * 0.85 + 22})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
  const stem = (x, y, a, L, w, d) => { g.strokeStyle = '#5b4630'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); const n = Math.round(L / 3.6); for (let i = 0; i < n; i++) { const t = i / n, px = x + Math.cos(a) * L * t, py = y + Math.sin(a) * L * t; for (const s of [1, -1]) needle(px, py, a + s * (0.65 + R() * 0.35), 24 * (1 - t * 0.45)); } if (d) for (let i = 1; i < 8; i++) { const t = i / 8.6; for (const s of [1, -1]) stem(x + Math.cos(a) * L * t, y + Math.sin(a) * L * t, a + s * 0.85, L * 0.46 * (1 - t * 0.72), 3, 0); } };
  stem(N / 2, N - 4, -PI / 2, N * 0.93, 8, 1);
}

class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  /** A leafy card: middle p, across a, up b (half sizes in them), normal from the middle of the crown. */
  card(p, a, b, mid, shade) { const o = this.p.length / 3; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 1, 2].map((k) => p[k] + a[k] * s + b[k] * t), n = [q[0] - mid[0], (q[1] - mid[1]) * 0.9 + 0.35, q[2] - mid[2]], l = Math.hypot(...n) || 1; this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push((s + 1) / 2, (t + 1) / 2); const e = shade(q); this.c.push(e, e, e); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  tube(P, n = 8) { const o = this.p.length / 3; let len = 0; P.forEach(([x, y, z, r], k) => { if (k) len += Math.hypot(x - P[k - 1][0], y - P[k - 1][1], z - P[k - 1][2]); for (let j = 0; j <= n; j++) { const a = j / n * PI * 2; this.p.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); this.n.push(Math.cos(a), 0.05, Math.sin(a)); this.u.push(j / n, len); this.c.push(1, 1, 1); } }); for (let k = 0; k < P.length - 1; k++) for (let j = 0; j < n; j++) { const a = o + k * (n + 1) + j, b = a + n + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); } }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(this.i); return g; }
}
const dir = (a, e) => [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], mul = (v, k) => v.map((x) => x * k), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => mul(v, 1 / (Math.hypot(...v) || 1));

function broad(seed, cards, size) {
  const R = rng(seed), b = new Build(), mid = [0, 4.3, 0], lumps = Array.from({ length: 8 }, (_, i) => { const d = dir(i * 2.4 + R(), -0.35 + R() * 1.35); return [d[0] * 1.25, 4.35 + d[1] * 1.2, d[2] * 1.25, 0.95 + R() * 0.35]; }); lumps.push([0, 4.6, 0, 1.4]);
  for (let i = 0; i < cards; i++) { const L = lumps[i % lumps.length], d = dir(R() * PI * 2, Math.asin(R() * 2 - 1)), r = L[3] * (0.72 + 0.34 * R()), p = [L[0] + d[0] * r, L[1] + d[1] * r * 0.85, L[2] + d[2] * r], n = unit([d[0] + (R() - 0.5) * 1.3, d[1] + (R() - 0.5) * 1.3, d[2] + (R() - 0.5) * 1.3]), a = unit(cross(n, [0.1, 1, 0.2])), u = cross(n, a), t = R() * 6.28, s = size * (0.75 + R() * 0.5), A = a.map((x, k) => (x * Math.cos(t) + u[k] * Math.sin(t)) * s), U = a.map((x, k) => (-x * Math.sin(t) + u[k] * Math.cos(t)) * s); b.card(p, A, U, mid, (q) => { const h = Math.hypot(q[0], (q[1] - 4.3) * 1.1, q[2]) / 2.3; return 0.3 + 0.55 * Math.min(1, h * h) + 0.22 * Math.min(1, Math.max(0, (q[1] - 2.8) / 3.2)); }); }
  return b.geo();
}
function conifer(seed, tiers, per, size) {
  const R = rng(seed), b = new Build();
  for (let t = 0; t < tiers; t++) { const k = t / (tiers - 1), y = 1.0 + 6.2 * k ** 0.92, L = (1.95 * (1 - k) + 0.32) * size; for (let i = 0; i < per; i++) { const a = i / per * PI * 2 + t * 1.1 + R() * 0.3, e = -0.32 + 0.75 * k * k, d = dir(a, e), w = [-Math.sin(a), 0, Math.cos(a)], l = L * (0.88 + R() * 0.24); b.card([d[0] * l * 0.5, y + d[1] * l * 0.5, d[2] * l * 0.5], mul(w, l * 0.42), mul(d, -l * 0.52), [0, y - 1.2, 0], (q) => 0.38 + 0.62 * Math.min(1, Math.hypot(q[0], q[2]) / (L + 0.01))); } }
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI; b.card([0, 7.45, 0], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [0, -0.5, 0], [0, 6.5, 0], () => 1); }
  return b.geo();
}
function trunkGeo(full) {
  const R = rng(3), b = new Build(); b.tube([[0, -0.2, 0, 0.36], [0, 0.12, 0, 0.27], [0.02, 0.6, 0.01, 0.215], [0.05, 1.8, -0.02, 0.18], [0.02, 3.0, 0.03, 0.14], [0, 4.6, 0, 0.05]], full ? 10 : 5);
  if (full) for (let i = 0; i < 7; i++) { const a = i * 2.4 + R(), y = 1.9 + i * 0.28, d = dir(a, 0.75); b.tube([[0.03, y, 0, 0.085], [d[0] * 0.7, y + d[1] * 0.75, d[2] * 0.7, 0.055], [d[0] * 1.5, y + d[1] * 1.9, d[2] * 1.5, 0.015]], 5); }
  return b.geo();
}

/** Leaves: soft light all round, some of the sun coming through, moving in the wind. far: the simple version. */
function leafMat(map, far) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 0.72 });
  surface(m, 'none', { light: `{ vec3 V_ = normalize(vWp - cameraPosition); float th = pow(max(dot(V_, uSunD), 0.0), 3.0); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.45) * uSunUp * farSh * (0.10 + 0.55 * th) * vColor.g; }`, head: 'uniform vec3 uSunD;\n', uniforms: { uSunD: { value: SUNV } } });
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    old(s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;${far ? ' attribute float aOn;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 o_ = instanceMatrix[3].xyz; float w_ = uTime * 1.5 + dot(o_.xz, vec2(0.13, 0.17)); float hh = smoothstep(1.0, 7.0, position.y);
    transformed.xz += vec2(sin(w_), cos(w_ * 0.83)) * 0.07 * hh; transformed += normal * sin(uTime * 3.1 + position.x * 3.0 + position.z * 4.0 + o_.x) * 0.035 * hh;${far ? ' transformed *= aOn;' : ''} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'leaf' + (far ? 'F' : 'N'); return m;
}
import { SUN } from './atmos.js?v=20261226b';
const SUNV = SUN.clone().normalize();

export function addTrees(group, props, R, low) {
  const trees = low ? props.trees.filter((_, i) => i % 2 === 0) : props.trees;
  const T1 = leafTex(twig, [104, 122, 52]), T2 = leafTex(spruce, [70, 92, 56]);
  const leafy = trees.filter((t) => !t[3]), pines = trees.filter((t) => t[3]), bark = surface(new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.95 }), 'bark');
  const inst = (g, m, n, cast) => { const o = new THREE.InstancedMesh(g, m, Math.max(1, n)); o.count = n; o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; o.userData.noMap = true; group.add(o); return o; };
  const f1 = broad(2, 34, 0.95), f2 = conifer(4, 7, 5, 1.05), tg = trunkGeo(false);
  const cm = inst(f1, leafMat(T1, true), leafy.length, true), pm = inst(f2, leafMat(T2, true), pines.length, true), tm = inst(tg, bark, trees.length, true);
  const on = [cm, pm].map((m) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(m.count || 1).fill(1), 1); m.geometry.setAttribute('aOn', a); return a; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const greens = [0x9fbf6a, 0xb0c878, 0x86ad5e, 0xc2cc7c, 0x93b062], pineG = [0x86a882, 0x98b48c, 0x789c78];
  let li = 0, pi = 0; const items = []; props.treeInfo = { tm, cm, pm, items };     // (the tornado knocks them over: damage.js)
  trees.forEach(([x, z, s, isPine], i) => {
    q.setFromAxisAngle(up, R() * 6.28);
    m4.compose(new THREE.Vector3(x, groundHeight(x, z), z), q, new THREE.Vector3(s, s * (0.9 + R() * 0.3), s)); tm.setMatrixAt(i, m4);
    const item = { x, z, s, i, pine: !!isPine, j: isPine ? pi : li, m: m4.clone() };
    if (isPine) { pm.setMatrixAt(pi, m4); pm.setColorAt(pi++, c.set(pineG[Math.floor(R() * pineG.length)])); } else { cm.setMatrixAt(li, m4); cm.setColorAt(li++, c.set(greens[Math.floor(R() * greens.length)])); }
    item.c = addCircle(x, z, 0.35 * s, 7 * s); items.push(item);
  });
  if (low) return { update() {}, baking() {} };
  // the full version, for the trees round you
  const MAX = 150, n1 = [broad(7, 150, 0.52), broad(23, 150, 0.52)].map((g) => inst(g, leafMat(T1, false), MAX, false)), n2 = inst(conifer(9, 17, 8, 1), leafMat(T2, false), MAX, false), nt = inst(trunkGeo(true), bark, MAX * 2, false); for (const o of [...n1, n2, nt]) { o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } for (const o of [...n1, n2]) o.setColorAt(0, c.set(0xffffff));
  // shadows: only the trees near enough for the sharp shadow map (the far ones are in the baked map: bakeShadows)
  const SR = 125, casters = [[f1, cm], [f2, pm], [tg, tm]].map(([g, src]) => { const h = g.clone(); if (h.attributes.aOn) h.setAttribute('aOn', new THREE.InstancedBufferAttribute(new Float32Array(420).fill(1), 1)); const o = inst(h, src.material.clone(), 420, true); o.material.onBeforeCompile = () => {}; o.material.customProgramCacheKey = () => 'tc'; o.material.colorWrite = o.material.depthWrite = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.receiveShadow = false; o.count = 0; src.castShadow = false; return o; });
  let lx = 1e9, lz = 0, ver = -1;
  return { baking(on) { for (const o of [cm, pm, tm]) o.castShadow = on; for (const o of casters) o.castShadow = !on; }, update(cam) {
    const v = cm.instanceMatrix.version + pm.instanceMatrix.version; if (Math.hypot(cam.x - lx, cam.z - lz) < 5 && v === ver) return; lx = cam.x; lz = cam.z; ver = v;
    const k = [0, 0]; let kp = 0, kt = 0; on[0].array.fill(1); on[1].array.fill(1);
    for (const o of items) { const d = Math.hypot(o.x - lx, o.z - lz); if (d > NEAR) continue; const src = o.pine ? pm : cm, e = o.i % 2, dst = o.pine ? n2 : n1[e], j = o.pine ? kp : k[e]; if (j >= MAX || kt >= MAX * 2) continue; src.getMatrixAt(o.j, m4); dst.setMatrixAt(j, m4); src.getColorAt(o.j, c); dst.setColorAt(j, c); nt.setMatrixAt(kt++, m4); if (o.pine) kp++; else k[e]++; on[o.pine ? 1 : 0].array[o.j] = 0; }
    const s = [0, 0, 0]; for (const o of items) { if (Math.hypot(o.x - lx, o.z - lz) > SR) continue; const a = o.pine ? 1 : 0; if (s[a] >= 420 || s[2] >= 420) continue; (o.pine ? pm : cm).getMatrixAt(o.j, m4); casters[a].setMatrixAt(s[a]++, m4); casters[2].setMatrixAt(s[2]++, m4); } casters.forEach((o, i) => { o.count = s[i]; o.instanceMatrix.needsUpdate = true; });
    n1[0].count = k[0]; n1[1].count = k[1]; n2.count = kp; nt.count = kt; for (const a of on) a.needsUpdate = true; for (const o of [...n1, n2, nt]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
  } };
}
