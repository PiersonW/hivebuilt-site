{
// Scale: 1 inch = 0.5 units. Everything on the client lives in `chair` space (+z = face, +y = up); turning the client rotates `chair`.
const $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchy = matchMedia('(pointer: coarse)').matches;
const INCH = .5, N = 60000, K = 12, C = V(-.06, 2.1, 0);
const GUARDS = [['None', '1/16 in', 1/16, 0], ['½', '1/16 in', .085, 0x8a8f94], ['1', '⅛ in', 1/8, 0xb52a24], ['1½', '3/16 in', 3/16, 0xd9782b], ['2', '¼ in', 1/4, 0xd8b32f], ['3', '⅜ in', 3/8, 0x3f8f4f], ['4', '½ in', 1/2, 0x2c7f99], ['5', '⅝ in', 5/8, 0x2f57a5], ['6', '¾ in', 3/4, 0x6b3f95], ['7', '⅞ in', 7/8, 0xb04a86], ['8', '1 in', 1, 0x24262a]];
GUARDS[0][1] = '0 in'; GUARDS[0][2] = .05;
const STYLES = [
  { name: 'Shaggy', top: 2.0, side: 1.35, back: 1.55, vol: .17, curl: .022, clump: .5 },
  { name: 'Long', top: 3.3, side: 2.9, back: 2.9, vol: .15, curl: .03, clump: .55 },
  { name: 'Curly', top: 1.75, side: 1.25, back: 1.35, vol: .3, curl: .105, clump: .72 },
  { name: 'Grown-out', top: 1.35, side: .72, back: .8, vol: .13, curl: .012, clump: .4 }];
const COLOURS = [['Black', '#1b1817'], ['Dark brown', '#3e2f25'], ['Chestnut', '#68492f'], ['Ginger', '#a85f30'], ['Blond', '#8e7248'], ['Silver', '#8b8a88']];

// ---------- renderer, lights ----------
const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 80), chair = new THREE.Group(); scene.add(chair);
const KEY = V(-6, 9.5, 9), RIM = V(7, 6, -7);
const key = new THREE.DirectionalLight(0xfff0dd, 2.2); key.position.copy(KEY); key.castShadow = true;
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 }); key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.002; key.shadow.normalBias = .04; key.shadow.radius = 9;
const rim = new THREE.DirectionalLight(0xffc98f, 1.3); rim.position.copy(RIM);
scene.add(key, rim, new THREE.HemisphereLight(0xe6ece8, 0x94705c, 1.75));
{ // small lit room, only for reflections on the metal tools
  const room = new THREE.Scene(), box = new THREE.BoxGeometry();
  room.add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x2b3a35, side: THREE.BackSide }))); room.children[0].scale.setScalar(20);
  [[0, 9, 0, 9, .2, 4, 9], [-9, 3, 3, .2, 6, 3, 7], [9, 2, -2, .2, 7, 2, 5], [0, 2, 9, 7, 2, .2, 4]].forEach(([x, y, z, a, b, c, p]) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(p, p * .95, p * .86) })); m.position.set(x, y, z); m.scale.set(a, b, c); room.add(m); });
  const pm = new THREE.PMREMGenerator(renderer); var ENV = pm.fromScene(room, .03).texture;
}

// ---------- the head ----------
const dec = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
const H = window.HEAD, HP = Float32Array.from(dec(H.pos, Int16Array), v => v * H.scale), HNi = dec(H.nor, Int16Array), HI = dec(H.idx, Uint16Array), RAD = Float32Array.from(dec(H.rad, Uint16Array), v => v / 8000);
const MS = 128; // map size: equal-area map of directions from the skull centre, crown in the middle
function dirUV(x, y, z) { const h = Math.hypot(x, z) + 1e-9, k = Math.sqrt(Math.max(0, (1 - y) / 2)) * .5; return [.5 + k * x / h, .5 + k * z / h]; }
function headR(x, y, z) { // unit direction -> skin radius, bilinear
  const h = Math.sqrt(x * x + z * z) + 1e-9, k = Math.sqrt(Math.max(0, (1 - y) / 2)) * .5, u = clamp((.5 + k * x / h) * MS - .5, 0, MS - 1.01), v = clamp((.5 + k * z / h) * MS - .5, 0, MS - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * MS + i;
  return (RAD[o] * (1 - a) + RAD[o + 1] * a) * (1 - b) + (RAD[o + MS] * (1 - a) + RAD[o + MS + 1] * a) * b;
}
const headGeo = new THREE.BufferGeometry();
headGeo.setAttribute('position', new THREE.BufferAttribute(HP, 3)); headGeo.setAttribute('normal', new THREE.BufferAttribute(HNi, 3, true));
headGeo.setAttribute('uv', new THREE.BufferAttribute(dec(H.uv, Uint16Array), 2, true)); headGeo.setIndex(new THREE.BufferAttribute(HI, 1)); headGeo.computeBoundingSphere();
const scalpPix = new Uint8Array(MS * MS * 4), scalpTex = new THREE.DataTexture(scalpPix, MS, MS); scalpTex.magFilter = scalpTex.minFilter = THREE.LinearFilter;
const shared = { scalp: { value: scalpTex }, hairCol: { value: new THREE.Color() }, centre: { value: C } };
const tl = new THREE.TextureLoader(), again = () => { dirty = true; }, colMap = tl.load('assets/skin.jpg', again), norMap = tl.load('assets/skin-normal.jpg', again); colMap.colorSpace = THREE.SRGBColorSpace; colMap.anisotropy = norMap.anisotropy = 8;
const MAPFN = 'vec2 dirUV(vec3 d){return .5+.5*sqrt(max(0.,(1.-d.y)*.5))*d.xz/(length(d.xz)+1e-5);}';
const skin = new THREE.MeshPhysicalMaterial({ map: colMap, normalMap: norMap, normalScale: new THREE.Vector2(.8, .8), roughness: .56, sheen: .35, sheenColor: new THREE.Color(.55, .2, .13), sheenRoughness: .5 });
skin.onBeforeCompile = s => {
  Object.assign(s.uniforms, shared);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform sampler2D scalp;uniform vec3 hairCol,centre;' + MAPFN)
    .replace('#include <map_fragment>', `#include <map_fragment>
    if(vO.y<-1.2-(vO.z+.3)*.24)discard;
    vec4 sc=texture2D(scalp,dirUV(normalize(vO-centre)));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.25+hairCol*.35,sc.r*mix(.42,.9,smoothstep(.0,.45,sc.g)));`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.85,sc.r);');
};
const head = new THREE.Mesh(headGeo, skin); head.castShadow = head.receiveShadow = true; chair.add(head);

// ---------- cape and neck strip ----------
const GW = 96, GD = 72, GX = 12, GZ = 9, heights = a => { // top surface height over an x/z grid
  const g = new Float32Array(GW * GD).fill(-99);
  return { g, put(x, y, z) { const i = ((x / GX + .5) * GW) | 0, j = ((z / GZ + .55) * GD) | 0; if (i >= 0 && j >= 0 && i < GW && j < GD && y > g[j * GW + i]) g[j * GW + i] = y; }, at(x, z) { const i = ((x / GX + .5) * GW) | 0, j = ((z / GZ + .55) * GD) | 0; return i >= 0 && j >= 0 && i < GW && j < GD ? g[j * GW + i] : -99; } };
};
function splat(pos, idx, h, ok) { for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3; if (ok && !ok(pos[a + 1])) continue; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8 - i; j++) { const u = i / 8, v = j / 8, w = 1 - u - v; h.put(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v); } } }
const body = heights(); splat(HP, HI, body, y => y < -1.45);
const collarY = z => -.92 - (z + .3) * .24, TH = 120, neckR = new Float32Array(TH), NZ = -.3;
for (let i = 0; i < HP.length; i += 3) { const x = HP[i] + .06, z = HP[i + 2] - NZ, y = HP[i + 1]; if (Math.abs(y - collarY(HP[i + 2])) > .16) continue; const r = Math.hypot(x, z), k = Math.round((Math.atan2(x, z) / Math.PI / 2 + 1) * TH); if (r < 1.9) for (let d = -3; d <= 3; d++) { const q = (k + d + TH) % TH; neckR[q] = Math.max(neckR[q], r); } }
for (let p = 0; p < 6; p++) { const o = neckR.slice(); for (let i = 0; i < TH; i++) neckR[i] = (o[(i + TH - 1) % TH] + o[i] * 2 + o[(i + 1) % TH]) / 4 || 1.3; }
function ring(rows, fn) { const p = [], ix = [], uv = []; for (let r = 0; r <= rows; r++) for (let i = 0; i <= TH; i++) { p.push(...fn(r / rows, i % TH, i / TH * Math.PI * 2)); uv.push(i / TH, r / rows); if (r < rows && i < TH) { const a = r * (TH + 1) + i, b = a + TH + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; }
const capeY = (x, z, lim) => { let m = -99; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.max(m, body.at(x + a * .12, z + b * .12)); return Math.min(m + .1, lim); };
const capeGeo = ring(56, (t, i, th) => {
  const s = Math.sin(th), c = Math.cos(th), r0 = neckR[i] + .05, ex = 4.55, ez = c > 0 ? 2.75 : 2.6, rE = 1 / Math.hypot(s / ex, c / ez), k = Math.min(t / .62, 1), d = Math.max(0, (t - .62) / .38);
  const fold = Math.sin(th * 11 + Math.sin(th * 3) * 1.5) * (.05 * smooth(.15, 1, k) + .3 * d) + Math.sin(th * 23 + 1) * .1 * d, r = mix(r0, rE, k) + Math.sqrt(d) * .55 + d * .5 + fold * .6, x = -.06 + s * r, z = NZ + c * r, top = collarY(NZ + c * r0) - .02;
  const slope = mix(top, -3.35, Math.pow(k, .8)); let y = d ? -3.35 - d * d * 5 - d * 1.4 : Math.max(Math.min(capeY(x, z, top), top - k * .5), slope - .25); return [x, y + fold * .35 * (1 - d), z];
});
{ // soften the drape
  const p = capeGeo.attributes.position, W = TH + 1; for (let n = 0; n < 7; n++) { const o = p.array.slice(); for (let r = 1; r < 56; r++) for (let i = 0; i < W; i++) { const l = r * W + (i ? i - 1 : TH - 1), q = r * W + (i < TH ? i + 1 : 1), m = r * W + i; p.array[m * 3 + 1] = (o[l * 3 + 1] + o[q * 3 + 1] + o[(m - W) * 3 + 1] + o[(m + W) * 3 + 1] + o[m * 3 + 1] * 2) / 6 ; } }
  for (let r = 3; r < 40; r++) for (let i = 0; i < W; i++) { const m = (r * W + i) * 3, y = capeY(p.array[m], p.array[m + 2], -1.35); if (y > -50 && p.array[m + 1] < y - .03) p.array[m + 1] = y - .03; }
  capeGeo.computeVertexNormals(); const q = capeGeo.attributes.normal; for (let r = 0; r <= 56; r++) { const a = r * W, b = a + TH, n = V(q.getX(a) + q.getX(b), q.getY(a) + q.getY(b), q.getZ(a) + q.getZ(b)).normalize(); q.setXYZ(a, n.x, n.y, n.z); q.setXYZ(b, n.x, n.y, n.z); }
}
const cloth = document.createElement('canvas'); cloth.width = 1024; cloth.height = 8; { const x = cloth.getContext('2d'); x.fillStyle = '#e9e4d8'; x.fillRect(0, 0, 1024, 8); x.fillStyle = '#4d6f86'; for (let i = 0; i < 64; i++) x.fillRect(i * 16, 0, 3, 8); }
const clothTex = new THREE.CanvasTexture(cloth); clothTex.colorSpace = THREE.SRGBColorSpace; clothTex.anisotropy = 8; clothTex.wrapS = THREE.RepeatWrapping; clothTex.repeat.x = 1;
const cape = new THREE.Mesh(capeGeo, new THREE.MeshStandardMaterial({ map: clothTex, roughness: .72, side: THREE.DoubleSide })); cape.receiveShadow = cape.castShadow = true;
const strip = new THREE.Mesh(ring(6, (t, i, th) => { const r = neckR[i] + .0 + Math.sin(t * Math.PI) * .03 + t * .07, c = Math.cos(th), z = NZ + c * r; return [-.06 + Math.sin(th) * r, collarY(NZ + c * neckR[i]) + .17 - t * .45, z]; }), new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: .9, side: THREE.DoubleSide })); strip.receiveShadow = true;
chair.add(cape, strip);
const capeTop = heights(); splat(capeGeo.attributes.position.array, capeGeo.index.array, capeTop);

// ---------- hair: every strand is a K-point curve kept in a texture, cut by shortening its length ----------
const PER = 85, TW = PER * K, THt = Math.ceil(N / PER), pts = new Float32Array(TW * THt * 4), ptsTex = new THREE.DataTexture(pts, TW, THt, THREE.RGBAFormat, THREE.FloatType);
const full = new Float32Array(N), len = new Float32Array(N), grab = new Float32Array(N * 2), rnd = new Float32Array(N * 4), texel = new Int32Array(N), density = new Float32Array(MS * MS);
let style = 0, colour = 1, seed = 7;
const HAIRLINE = [[0, 3.1], [25, 3.13], [40, 3.02], [50, 2.72], [57, 2.3], [60, 1.75], [63, 1.25], [71, 1.2], [74, 1.9], [80, 2.06], [95, 2.02], [103, 1.62], [110, 1.05], [125, .55], [150, .28], [181, .2]];
function hairline(x, z) { const a = Math.atan2(Math.abs(x + .06), z) * 57.2958; for (let i = 1; i < HAIRLINE.length; i++) if (a <= HAIRLINE[i][0]) { const [p, q] = HAIRLINE[i - 1], [r, s] = HAIRLINE[i]; return mix(q, s, (a - p) / (r - p)); } return .2; }
function flow(x, y, z, o) { // the way hair lies: out from the crown, forward on top, down at the sides
  const dx = x + .06 - .18, dy = y - 3.75, dz = z + .95, l = Math.hypot(dx, dy, dz) + .05, side = smooth(2.4, 3.6, y);
  o[0] = dx / l * .8 + (x + .06) * .25 * side - dz / l * .22; o[1] = dy / l * .5 - .75 * (1 - side * .6); o[2] = dz / l * .8 + dx / l * .22; }
function grow(s, c, sd) {
  style = s; colour = c; seed = sd; const S = STYLES[s]; let q = sd * 7919 + 11;
  const R = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // scalp triangles, weighted by area
  const tri = [], cum = []; let sum = 0;
  for (let t = 0; t < HI.length; t += 3) { const a = HI[t] * 3, b = HI[t + 1] * 3, d = HI[t + 2] * 3, x = (HP[a] + HP[b] + HP[d]) / 3, y = (HP[a + 1] + HP[b + 1] + HP[d + 1]) / 3, z = (HP[a + 2] + HP[b + 2] + HP[d + 2]) / 3; if (y < hairline(x, z) - .4) continue; const ux = HP[b] - HP[a], uy = HP[b + 1] - HP[a + 1], uz = HP[b + 2] - HP[a + 2], vx = HP[d] - HP[a], vy = HP[d + 1] - HP[a + 1], vz = HP[d + 2] - HP[a + 2]; sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); tri.push(a, b, d); cum.push(sum); }
  const CL = 1400, fl = [0, 0, 0], cells = new Map(), key3 = (x, y, z) => (x * 3.5 + 20 | 0) * 4096 + (y * 3.5 + 20 | 0) * 64 + (z * 3.5 + 20 | 0);
  density.fill(0);
  for (let i = 0; i < N; i++) {
    let x, y, z, nx, ny, nz;
    for (;;) {
      let r = R() * sum, lo = 0, hi = cum.length - 1; while (lo < hi) { const m = lo + hi >> 1; cum[m] < r ? lo = m + 1 : hi = m; }
      const a = tri[lo * 3], b = tri[lo * 3 + 1], d = tri[lo * 3 + 2]; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      x = HP[a] * w + HP[b] * u + HP[d] * v; y = HP[a + 1] * w + HP[b + 1] * u + HP[d + 1] * v; z = HP[a + 2] * w + HP[b + 2] * u + HP[d + 2] * v;
      const e = y - hairline(x, z) - .07 * Math.sin(x * 9 + z * 7); if (e < -.06 || R() > smooth(-.06, .2, e) + .02) continue;
      if (y < 2 && Math.hypot(x + .06, y - 2.1, z) > headR((x + .06) / 2, 0, z / 2) * 1.25 + .3) continue;
      nx = HNi[a] * w + HNi[b] * u + HNi[d] * v; ny = HNi[a + 1] * w + HNi[b + 1] * u + HNi[d + 1] * v; nz = HNi[a + 2] * w + HNi[b + 2] * u + HNi[d + 2] * v; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; break;
    }
    const top = smooth(2.5, 3.35, y), bk = smooth(.2, -.9, z), line = y - hairline(x, z);
    let L = mix(mix(S.side, S.back, bk), S.top, top) * (1 + (R() - .5) * .22); if (top < .5) L *= mix(.62, 1, smooth(0, .5, line)); if (R() < .07) L *= .6; L *= mix(.55, 1, smooth(.1, .5, Math.hypot(x - .12, y - 3.75, z + .95)));
    const rank = R(), h = L / (K - 1), o0 = i * K * 4; full[i] = L;
    const px0 = x, py0 = y, pz0 = z, wob = Math.sin(x * 5.1 + y * 3.7) + Math.sin(z * 6.3 - y * 4.1), wob2 = Math.sin(x * 7.7 - z * 5.2 + 2) ;
    flow(x, y, z, fl); let dx = nx * .8 + fl[0] * .9 + (R() - .5) * .35, dy = ny * .8 + fl[1] * .9 + (R() - .5) * .35, dz = nz * .8 + fl[2] * .9 + (R() - .5) * .35, l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const off = (.05 + S.vol * (.25 + rank * .75)) ; pts[o0] = x; pts[o0 + 1] = y; pts[o0 + 2] = z; pts[o0 + 3] = L;
    for (let k = 1; k < K; k++) {
      const s = k * h; flow(x, y, z, fl); const g = Math.min(1, h * 2.1), G = .6 + .9 * smooth(.25, 1.2, s);
      dx += (fl[0] + wob2 * .22 - dx * .25) * g; dy += (fl[1] - G - dy * .25) * g; dz += (fl[2] + wob * .16 - dz * .25) * g; l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      let X = x + dx * h, Y = y + dy * h, Z = z + dz * h;
      for (let n = 0; n < 2; n++) { let ax = X - C.x, ay = Y - C.y, az = Z - C.z, r = Math.hypot(ax, ay, az), m = headR(ax / r, ay / r, az / r) + off * smooth(0, .55, s) + .015; if (r < m) { const f = m / r; X = C.x + ax * f; Y = C.y + ay * f; Z = C.z + az * f; } dx = X - x; dy = Y - y; dz = Z - z; l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; X = x + dx * h; Y = y + dy * h; Z = z + dz * h; }
      x = X; y = Y; z = Z; const o = o0 + k * 4; pts[o] = x; pts[o + 1] = y; pts[o + 2] = z;
    }
    // locks: drift toward a neighbouring guide strand
    if (i < CL) { const k = key3(px0, py0, pz0); cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); }
    else {
      let best = -1, bd = .16; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { const c = cells.get(key3(px0 + a / 3.5, py0 + b / 3.5, pz0 + d / 3.5)); if (c) for (const j of c) { const o = j * K * 4, e = (pts[o] - px0) ** 2 + (pts[o + 1] - py0) ** 2 + (pts[o + 2] - pz0) ** 2; if (e < bd) { bd = e; best = j; } } }
      if (best >= 0) { const gL = full[best]; for (let k = 1; k < K; k++) { const s = k * h, f = Math.min(s / gL * (K - 1), K - 1.01), a = f | 0, e = f - a, o = o0 + k * 4, g = (best * K + a) * 4, w = S.clump * (.35 + rank * .3 + .35 * (i % 7) / 7) * smooth(.15, 1.3, s); for (let n = 0; n < 3; n++) pts[o + n] += (pts[g + n] * (1 - e) + pts[g + 4 + n] * e - pts[o + n]) * w; } }
    }
    // curl
    const ph = (Math.sin(px0 * 4.3 + 1) + Math.sin(py0 * 5.1) + Math.sin(pz0 * 4.7)) * 3 + R() * .9, tw = (S.curl > .08 ? 7.5 : 3.4) * (1 + .25 * Math.sin(px0 * 9 + pz0 * 8)); let tx = -nz, tz = nx, tt = Math.hypot(tx, tz) || 1; tx /= tt; tz /= tt;
    for (let k = 1; k < K; k++) { const s = k * h, a = S.curl * smooth(.1, .8, s) * (1 + R() * .3), o = o0 + k * 4, c1 = Math.cos(ph + s * tw) * a, c2 = (Math.sin(ph + s * tw) * .5 + .5) * a; pts[o] += tx * c1 + nx * c2; pts[o + 1] += c1 * .3 + ny * c2; pts[o + 2] += tz * c1 + nz * c2; }
    rnd[i * 4] = rank; rnd[i * 4 + 1] = R(); rnd[i * 4 + 2] = R(); rnd[i * 4 + 3] = Math.sin(px0 * 6) * Math.sin(pz0 * 5 + py0 * 4);
    const rx = px0 - C.x, ry = py0 - C.y, rz = pz0 - C.z, rl = Math.hypot(rx, ry, rz), [u, v] = dirUV(rx / rl, ry / rl, rz / rl); texel[i] = clamp(v * MS | 0, 0, MS - 1) * MS + clamp(u * MS | 0, 0, MS - 1); density[texel[i]]++;
  }
  len.set(full); grab.fill(0); ptsTex.needsUpdate = true; shared.hairCol.value.set(COLOURS[c][1]);
  [hairGeo.attributes.aLen, hairGeo.attributes.aGrab, hairGeo.attributes.aRnd].forEach(a => a.needsUpdate = true); paintScalp();
}
const sumL = new Float32Array(MS * MS), blurA = new Float32Array(MS * MS), blurB = new Float32Array(MS * MS);
function paintScalp() { // density and mean hair length under the hair, for the skin and for shading
  sumL.fill(0); for (let i = 0; i < N; i++) sumL[texel[i]] += Math.sqrt(len[i] / 3.5);
  for (let y = 1; y < MS - 1; y++) for (let x = 1; x < MS - 1; x++) { const o = y * MS + x; let d = 0, s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const w = a || b ? 1 : 2, p = o + b * MS + a; d += density[p] * w; s += sumL[p] * w; } scalpPix[o * 4] = clamp(d / 10 / 5.5, 0, 1) * 255; scalpPix[o * 4 + 1] = d ? s / d * 255 : 0; scalpPix[o * 4 + 3] = 255; }
  scalpTex.needsUpdate = true;
}
const SEG = 12;
function ribbon(seg, n) { const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i <= seg; i++) { p.push(-1, i / seg, 0, 1, i / seg, 0); if (i < seg) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = n; return g; }
const hairGeo = ribbon(SEG, N), inst = (a, n) => { const b = new THREE.InstancedBufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
hairGeo.setAttribute('aLen', inst(len, 1)); hairGeo.setAttribute('aGrab', inst(grab, 2)); hairGeo.setAttribute('aRnd', inst(rnd, 4));
const comb = { on: false, pull: 0, vel: 0, pos: V(0, 0, 0), ax: V(1, 0, 0), half: .95, dir: V(0, 0, 1), reach: 1 };
const HU = { pts: { value: ptsTex }, ...shared, cPos: { value: comb.pos }, cAx: { value: comb.ax }, cHalf: { value: comb.half }, pull: { value: 0 }, px: { value: .01 }, thick: { value: 1 }, keyL: { value: KEY.clone().normalize() }, rimL: { value: RIM.clone().normalize() }, eye: { value: V(0, 0, 10) } };
const CURVE = `uniform highp sampler2D pts;uniform vec3 cPos,cAx,centre;uniform float cHalf,pull,px,thick;attribute float aLen;attribute vec2 aGrab;attribute vec4 aRnd;
vec4 P(int k){int i=gl_InstanceID;return texelFetch(pts,ivec2((i%${PER})*${K}+clamp(k,0,${K - 1}),i/${PER}),0);}
vec3 curve(float s,float h,vec3 root,out vec3 T){
 float f=min(s/h,${K - 1}.-.001);int i=int(f);f-=float(i);vec3 b=P(i).xyz,c=P(i+1).xyz,a=i>0?P(i-1).xyz:2.*b-c,d=i<${K - 2}?P(i+2).xyz:2.*c-b;
 vec3 m=(c-a)*.5,n=(d-b)*.5;float g=f*f,q=g*f;vec3 p=(2.*q-3.*g+1.)*b+(q-2.*g+f)*m+(3.*g-2.*q)*c+(q-g)*n;T=normalize((6.*g-6.*f)*(b-c)+(3.*g-4.*f+1.)*m+(3.*g-2.*f)*n+1e-5);
 if(aGrab.x>0.&&pull!=0.){vec3 t=cPos+cAx*aGrab.y*cHalf,D=t-root;float l=length(D);D/=l;float w=aGrab.x*pull*smoothstep(l*.96,l*1.03,aLen);vec3 N=normalize(root-centre);
  vec3 r=s<l?root+D*s+N*sin(3.1416*s/l)*l*.07:t+normalize(D+vec3(0.,-.3*(s-l),0.))*(s-l);p=mix(p,r,w);T=normalize(mix(T,D,clamp(w,0.,1.))+1e-5);}
 return p;}`;
const LIGHT = `uniform vec3 hairCol,keyL,rimL;
vec3 shade(vec3 T,vec3 V_,vec3 N,float ao,vec4 r){
 vec3 base=hairCol*(.72+.5*r.y+.14*r.w);base=mix(base,base*vec3(1.18,1.03,.86),r.z*.5);
 float a=dot(T,keyL),s=sqrt(max(0.,1.-a*a)),wrap=clamp(dot(N,keyL)*.6+.45,0.,1.),rw=clamp(dot(N,rimL)*.7+.35,0.,1.);
 vec3 H=normalize(keyL+V_);float t1=dot(normalize(T+N*.12),H),t2=dot(normalize(T-N*.14),H),b=dot(T,normalize(rimL+V_));
 vec3 c=base*(vec3(1.,.93,.85)*2.3*s*wrap+vec3(1.,.72,.45)*1.1*rw+vec3(.62,.68,.68)*(.5+.3*N.y));
 float g=.55+.45*r.y;c+=((vec3(.045)+base*.35)*pow(max(0.,1.-t1*t1),110.)*wrap+ (base*.9+.02)*pow(max(0.,1.-t2*t2),16.)*wrap*.8+(vec3(.05,.04,.03)+base*.3)*pow(max(0.,1.-b*b),40.)*rw)*g;
 return c*ao;}`;
const hairMat = new THREE.ShaderMaterial({ uniforms: HU, side: THREE.DoubleSide, vertexShader: CURVE + `uniform sampler2D scalp;uniform vec3 eye;varying vec3 vT,vN,vV;varying float vA;varying vec4 vR;${MAPFN}
 void main(){vec4 p0=P(0);float L=aLen,h=p0.w/${K - 1}.,s=position.y*L;vec3 T,p=curve(s,h,p0.xyz,T);vec4 w=modelMatrix*vec4(p,1.);vec3 v=normalize(cameraPosition-w.xyz);T=normalize(mat3(modelMatrix)*T);
 float mean=texture2D(scalp,dirUV(normalize(p0.xyz-centre))).g;mean=mean*mean*3.5;
 float uncut=step(p0.w*.995,L),tip=1.-uncut*.75*pow(position.y,3.);float wd=clamp(px*.75,.0035,.0095)*thick*tip*(.75+.5*aRnd.y);
 w.xyz+=normalize(cross(T,v)+1e-5)*position.x*wd;gl_Position=projectionMatrix*viewMatrix*w;
 vT=T;vV=v;vec3 nr=normalize(p0.xyz-centre),nh=normalize(p-centre);vN=normalize(mat3(modelMatrix)*mix(nr,nh,smoothstep(.1,.8,s)));
 float long_=smoothstep(.1,.9,mean);vA=mix(mix(.62,.22,long_),1.,smoothstep(0.,max(mean*.6,.05),s))*mix(1.,.42+.58*aRnd.x,long_);if(aGrab.x>0.)vA=mix(vA,.75+.35*position.y,clamp(pull,0.,1.)*smoothstep(0.,.3,position.y));vR=aRnd;}`,
  fragmentShader: LIGHT + `varying vec3 vT,vN,vV;varying float vA;varying vec4 vR;void main(){gl_FragColor=vec4(shade(normalize(vT),normalize(vV),normalize(vN),vA,vR),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }` });
const hair = new THREE.Mesh(hairGeo, hairMat); hair.frustumCulled = false; hair.castShadow = true; chair.add(hair);
hair.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: HU, side: THREE.DoubleSide, vertexShader: '#include <common>\n' + CURVE + `varying vec2 z;void main(){vec4 p0=P(0);vec3 T,p=curve(position.y*aLen,p0.w/${K - 1}.,p0.xyz,T);vec4 w=modelMatrix*vec4(p,1.);T=mat3(modelMatrix)*T;w.xyz+=normalize(cross(T,vec3(-.42,.66,.62))+1e-5)*position.x*.03;gl_Position=projectionMatrix*viewMatrix*w;z=gl_Position.zw;}`, fragmentShader: '#include <packing>\nvarying vec2 z;void main(){gl_FragColor=packDepthToRGBA(z.x/z.y*.5+.5);}' });
let drawn = touchy ? 36000 : N;
hair.onBeforeShadow = () => { hairGeo.instanceCount = 9000; }; hair.onAfterShadow = () => { hairGeo.instanceCount = drawn; };

// CPU copy of the shader curve, for cutting. Writes K+2 points along the strand's present length.
const Q = new Float32Array((K + 2) * 3), M_ = K + 1;
function strand(i) {
  const o = i * K * 4, L = len[i], h = full[i] / (K - 1), rx = pts[o], ry = pts[o + 1], rz = pts[o + 2]; let w = 0, tx, ty, tz, Dx, Dy, Dz, l, nx, ny, nz;
  if (grab[i * 2] > 0 && comb.pull) { const u = grab[i * 2 + 1] * comb.half; tx = comb.pos.x + comb.ax.x * u; ty = comb.pos.y + comb.ax.y * u; tz = comb.pos.z + comb.ax.z * u; Dx = tx - rx; Dy = ty - ry; Dz = tz - rz; l = Math.hypot(Dx, Dy, Dz); Dx /= l; Dy /= l; Dz /= l; w = grab[i * 2] * comb.pull * smooth(l * .96, l * 1.03, L); nx = rx - C.x; ny = ry - C.y; nz = rz - C.z; const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n; }
  for (let k = 0; k <= M_; k++) {
    const s = L * k / M_, f = Math.min(s / h, K - 1.001), a = f | 0, e = f - a, p = o + a * 4; let x = pts[p] + (pts[p + 4] - pts[p]) * e, y = pts[p + 1] + (pts[p + 5] - pts[p + 1]) * e, z = pts[p + 2] + (pts[p + 6] - pts[p + 2]) * e;
    if (w) { let X, Y, Z; if (s < l) { const b = Math.sin(Math.PI * s / l) * l * .07; X = rx + Dx * s + nx * b; Y = ry + Dy * s + ny * b; Z = rz + Dz * s + nz * b; } else { const e2 = s - l, yy = Dy - .3 * e2, n = Math.hypot(Dx, yy, Dz); X = tx + Dx / n * e2; Y = ty + yy / n * e2; Z = tz + Dz / n * e2; } x += (X - x) * w; y += (Y - y) * w; z += (Z - z) * w; }
    Q[k * 3] = x; Q[k * 3 + 1] = y; Q[k * 3 + 2] = z;
  }
  return w;
}

// ---------- falling clippings ----------
const F = 7000, fPos = new Float32Array(F * 3).fill(-99), fDir = new Float32Array(F * 3), fBend = new Float32Array(F * 3), fR = new Float32Array(F * 4), fVel = new Float32Array(F * 3), fSpin = new Float32Array(F * 3), fOn = new Uint8Array(F); let fNext = 0, flying = 0;
const fallGeo = ribbon(5, F); [['iPos', fPos, 3], ['iDir', fDir, 3], ['iBend', fBend, 3], ['aRnd', fR, 4]].forEach(([n, a, s]) => fallGeo.setAttribute(n, inst(a, s)));
const fall = new THREE.Mesh(fallGeo, new THREE.ShaderMaterial({ uniforms: HU, side: THREE.DoubleSide, vertexShader: `attribute vec3 iPos,iDir,iBend;attribute vec4 aRnd;uniform float px;varying vec3 vT,vV;varying vec4 vR;void main(){float t=position.y-.5;vec3 p=iPos+iDir*t+iBend*(.25-t*t)*4.,T=normalize(mat3(modelMatrix)*(iDir-iBend*8.*t)+1e-5);vec4 w=modelMatrix*vec4(p,1.);vec3 v=normalize(cameraPosition-w.xyz);w.xyz+=normalize(cross(T,v)+1e-4)*position.x*clamp(px*.7,.004,.0085)*(1.-1.2*t*t);gl_Position=projectionMatrix*viewMatrix*w;vT=T;vV=v;vR=aRnd;}`, fragmentShader: LIGHT + `varying vec3 vT,vV;varying vec4 vR;void main(){gl_FragColor=vec4(shade(normalize(vT),normalize(vV),normalize(vec3(0.,1.,.6)),.5,vR),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }` })); fall.frustumCulled = false; chair.add(fall);
function shed(i, from, kick) { // strand i was just cut at arc length `from`; Q still holds its old curve
  const L = len[i], a = clamp(from / L, 0, .97), at = (t, n) => { const f = Math.min(t * M_, M_ - .001), k = f | 0; return Q[k * 3 + n] + (Q[k * 3 + 3 + n] - Q[k * 3 + n]) * (f - k); }, j = fNext++ % F, m = (a + 1) / 2, lock = Math.sin(at(0, 0) * 8) + Math.sin(at(0, 1) * 7 + at(0, 2) * 6);
  if (fOn[j]) flying--; fOn[j] = 1; flying++;
  for (let n = 0; n < 3; n++) { const p = at(a, n), q = at(1, n), c = at(m, n), o = j * 3 + n; fPos[o] = (p + q) / 2; fDir[o] = q - p; fBend[o] = c - (p + q) / 2; fVel[o] = kick[n] * (.6 + Math.random() * .6) + (Math.random() - .5) * .5; fSpin[o] = (lock * .8 + (Math.random() - .5) * 2.5) * (n == 1 ? .4 : 1); }
  const s = Math.hypot(fDir[j * 3], fDir[j * 3 + 1], fDir[j * 3 + 2]); if (s < .07) for (let n = 0; n < 3; n++) fDir[j * 3 + n] *= .07 / (s + 1e-4);
  for (let n = 0; n < 4; n++) fR[j * 4 + n] = rnd[i * 4 + n]; fallGeo.attributes.aRnd.needsUpdate = true;
}
function drift(dt) {
  if (!flying) return; flying = 0;
  for (let j = 0; j < F; j++) {
    if (!fOn[j]) continue; const o = j * 3; let x = fPos[o], y = fPos[o + 1], z = fPos[o + 2];
    fVel[o + 1] -= 13 * dt; const drag = Math.exp(-1.7 * dt); for (let n = 0; n < 3; n++) { fVel[o + n] *= drag; fPos[o + n] += fVel[o + n] * dt; }
    const wx = fSpin[o] * dt, wy = fSpin[o + 1] * dt, wz = fSpin[o + 2] * dt; for (const A of [fDir, fBend]) { const a = A[o], b = A[o + 1], c = A[o + 2], l0 = Math.hypot(a, b, c), X = a + wy * c - wz * b, Y = b + wz * a - wx * c, Z = c + wx * b - wy * a, l = Math.hypot(X, Y, Z) || 1; A[o] = X / l * l0; A[o + 1] = Y / l * l0; A[o + 2] = Z / l * l0; }
    x = fPos[o]; y = fPos[o + 1]; z = fPos[o + 2];
    if (y > -.6) { const ax = x - C.x, ay = y - C.y, az = z - C.z, r = Math.hypot(ax, ay, az), m = headR(ax / r, ay / r, az / r) + .1 + Math.pow(scalpPix[texelOf(ax / r, ay / r, az / r) * 4 + 1] / 255, 2) * .5; if (r < m) { const f = m / r; fPos[o] = C.x + ax * f; fPos[o + 1] = C.y + ay * f; fPos[o + 2] = C.z + az * f; fVel[o] += ax / r * 2.5 * dt * 10; fVel[o + 2] += az / r * 2.5 * dt * 10; fVel[o + 1] *= .9; } }
    else { const g = capeTop.at(x, z), e = .25, sx = capeTop.at(x + e, z) - capeTop.at(x - e, z), sz = capeTop.at(x, z + e) - capeTop.at(x, z - e);
      if (g > -50 && y < g + .03 && y > g - 1.2) { const steep = Math.hypot(sx, sz) / (2 * e); fPos[o + 1] = g + .025 + Math.random() * .02; if (steep > 1.5 || g < -4.2) { fVel[o] -= clamp(sx, -2, 2) * .5; fVel[o + 2] -= clamp(sz, -2, 2) * .5; fVel[o + 1] = -.5; } else { const l = Math.hypot(fDir[o], fDir[o + 1], fDir[o + 2]); fDir[o + 1] = fDir[o] * sx / (2 * e) + fDir[o + 2] * sz / (2 * e); fBend[o + 1] = Math.abs(fBend[o + 1]) * .3; const k = l / (Math.hypot(fDir[o], fDir[o + 1], fDir[o + 2]) || 1); for (let n = 0; n < 3; n++) fDir[o + n] *= k; fOn[j] = 0; continue; } } }
    if (fPos[o + 1] < -9) { fOn[j] = 0; fPos[o + 1] = -99; continue; } flying++;
  }
  ['iPos', 'iDir', 'iBend'].forEach(n => fallGeo.attributes[n].needsUpdate = true);
}
const texelOf = (x, y, z) => { const [u, v] = dirUV(x, y, z); return clamp(v * MS | 0, 0, MS - 1) * MS + clamp(u * MS | 0, 0, MS - 1); };

// ---------- tools ----------
const steel = new THREE.MeshStandardMaterial({ color: 0x9da3a8, metalness: 1, roughness: .28, envMap: ENV, envMapIntensity: .6 }), dark = new THREE.MeshStandardMaterial({ color: 0x16191b, metalness: .3, roughness: .5, envMap: ENV, envMapIntensity: .22 }), chrome = new THREE.MeshStandardMaterial({ color: 0xb9322b, metalness: .2, roughness: .4, envMap: ENV, envMapIntensity: .25 });
const add = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
function slab(pts2, depth, bevel = .02) { const s = new THREE.Shape(); pts2.forEach((p, i) => i ? (p.length > 2 ? s.quadraticCurveTo(p[2], p[3], p[0], p[1]) : s.lineTo(p[0], p[1])) : s.moveTo(p[0], p[1])); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 14 }); g.translate(0, 0, -depth / 2); return g; }
// Clippers: local +y = cutting edge direction, +z = away from the scalp, origin = cutting edge on the skin
const clip = new THREE.Group(), clipIn = new THREE.Group(), guardG = new THREE.Group(); clip.add(clipIn); chair.add(clip);
add(clipIn, slab([[-.4, -.5], [-.43, -.9], [-.33, -1.5, -.34, -1.2], [-.36, -2.7, -.3, -2.1], [0, -3.02, -.34, -3.02], [.36, -2.7, .34, -3.02], [.33, -1.5, .3, -2.1], [.43, -.9, .34, -1.2], [.4, -.5]], .34, .1), dark, 0, 0, .3);
add(clipIn, slab([[-.24, -1.05], [-.2, -1.5], [-.2, -2.5], [.2, -2.5], [.2, -1.5], [.24, -1.05]], .04, .03), chrome, 0, 0, .58);
add(clipIn, new THREE.BoxGeometry(.13, .3, .09), steel, 0, -1.62, .64); add(clipIn, new THREE.CylinderGeometry(.06, .05, 3, 12), dark, 0, -4.45, .3);
add(clipIn, slab([[-.44, -.62], [-.45, -.12], [.45, -.12], [.44, -.62]], .1, .015), steel, 0, 0, .16); add(clipIn, slab([[-.36, -.5], [-.37, -.2], [.37, -.2], [.36, -.5]], .05, .01), steel, 0, 0, .25);
for (const [x, z] of [[-.2, .22], [.2, .22]]) add(clipIn, new THREE.CylinderGeometry(.045, .045, .04, 12), dark, x, -.42, z, Math.PI / 2);
const teeth = new THREE.InstancedMesh(new THREE.ConeGeometry(.016, .15, 4), steel, 48), mm = new THREE.Matrix4(); for (let i = 0; i < 24; i++) { mm.makeTranslation(-.44 + i * .0383, -.05, .13); teeth.setMatrixAt(i, mm); mm.makeTranslation(-.43 + i * .0375, -.07, .2); teeth.setMatrixAt(i + 24, mm); } clipIn.add(teeth); clipIn.add(guardG);
let guard = 4;
function fitGuard() {
  guardG.clear(); const g = GUARDS[guard]; if (!guard) { clipIn.position.z = 0; return; } const d = g[2] * INCH, m = new THREE.MeshStandardMaterial({ color: g[3], roughness: .35, metalness: .05, envMap: ENV, envMapIntensity: .6 });
  for (let i = 0; i < 11; i++) { const x = -.44 + i * .088; add(guardG, slab([[-.62, 0], [.04, 0], [.13, d * .5 + .05, .13, .0], [.0, d + .05], [-.62, d + .05]], .014, .003), m, x, 0, .09 - d - .05, 0, -Math.PI / 2, 0).rotation.set(Math.PI / 2, Math.PI / 2, 0, 'XYZ'); }
  guardG.children.forEach(c => { c.rotation.set(0, 0, 0); c.matrixAutoUpdate = false; c.matrix.makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)).setPosition(c.position); });
  add(guardG, new THREE.BoxGeometry(.96, .14, .1), m, 0, -.6, .12); add(guardG, new THREE.BoxGeometry(.94, .05, .05), m, 0, -.3, .1); clipIn.position.z = d;
}
// Comb: local x = along, -y = teeth
const combM = new THREE.Group(); { const resin = new THREE.MeshPhysicalMaterial({ color: 0x1b1310, roughness: .22, clearcoat: .7, envMap: ENV }); add(combM, slab([[-1.1, 0], [-1.1, .2], [1.1, .24, 0, .27], [2.5, .17, 1.9, .2], [2.5, .02, 2.6, .1], [1.1, -.02, 1.9, 0]], .05, .025), resin); const t = new THREE.InstancedMesh(new THREE.ConeGeometry(.021, .5, 5), resin, 44); mm.makeRotationX(Math.PI); for (let i = 0; i < 44; i++) { mm.setPosition(-1.07 + i * .0495, -.22, 0); t.setMatrixAt(i, mm); } combM.add(t); } chair.add(combM);
// Scissors: in the xy plane, blades toward -x, origin = middle of the blades
const shear = new THREE.Group(), armA = new THREE.Group(), armB = new THREE.Group(), BL = .8; { for (const [g, s] of [[armA, 1], [armB, -1]]) { g.position.x = BL + .12; add(g, slab([[.1, -.07 * s], [-1.78, -.008 * s], [-1.7, .035 * s], [-.2, .12 * s, -.9, .11 * s], [.1, .09 * s]], .025, .008), steel, 0, 0, s * .022); add(g, slab([[0, -.07 * s], [0, .08 * s], [1.15, -.2 * s, .6, .02 * s], [1.15, -.3 * s], [0, -.07 * s, .6, -.12 * s]], .06, .02), steel, 0, 0, s * .01); const r = add(g, new THREE.TorusGeometry(.25, .05, 10, 32), steel, 1.38, -.33 * s, 0); r.scale.set(1.15, .9, 1); } add(shear, new THREE.CylinderGeometry(.055, .055, .1, 16), chrome, BL + .12, 0, 0, Math.PI / 2); shear.add(armA, armB); } chair.add(shear);
let jaws = 1; const setJaws = a => { armA.rotation.z = -a * .2; armB.rotation.z = a * .2; };

// ---------- view ----------
let yaw = Math.PI, yawTo = null, pitch = .1, zoom = 1, panX = 0, panY = 0, dirty = true, W = 1, Ht = 1, dpr = Math.min(devicePixelRatio || 1, 2), tool = 'clip', tilt = 0, started = false, show = 0;
function aim() {
  const narrow = clamp(W / Ht / .95, .55, 1), D = 17.5 / narrow / zoom, ty = mix(narrow < .8 ? .9 : 1.15, 2.1, smooth(1, 2, zoom)) + panY;
  cam.position.set(panX, ty + Math.sin(pitch) * D, Math.cos(pitch) * D); cam.lookAt(panX, ty, 0); cam.near = Math.max(.4, D - 9); cam.far = D + 14; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); chair.rotation.y = -yaw; chair.updateMatrixWorld(true);
  HU.px.value = 2 * Math.tan(cam.fov * Math.PI / 360) * D / Ht; dirty = true;
}
function size() { const r = $('stage').getBoundingClientRect(); W = r.width; Ht = r.height; renderer.setPixelRatio(dpr); renderer.setSize(W, Ht, false); cam.aspect = W / Ht; aim(); paintShop(); }
function paintShop() { // barbershop wall, out of focus
  const c = $('shop'), w = c.width = 480, h = c.height = Math.round(480 * Ht / W) || 300, x = c.getContext('2d'), G = (a, b, y0 = 0, y1 = h) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }, R = (f, a, b, u, v) => { x.fillStyle = f; x.fillRect(a, b, u, v); };
  const U = Math.min(w, h * 1.5), L = (w - U) / 2; R(G('#2c5a4b', '#163a30'), 0, 0, w, h); R(G('#123128', '#0c241d'), 0, h * .62, w, h); for (let i = 0; i < w; i += 13) R('#ffffff0b', i, h * .62, 2, h);
  R('#7b4e2c', L + U * .17, h * .05, U * .66, h * .57); const m = x.createLinearGradient(L, 0, L + U, h * .6); m.addColorStop(0, '#9db8ac'); m.addColorStop(.45, '#dfe6d6'); m.addColorStop(.55, '#b5c7b8'); m.addColorStop(1, '#73968a'); R(m, L + U * .2, h * .09, U * .6, h * .5);
  R('#8b5a33', 0, h * .6, w, h * .035); R('#5d3a20', 0, h * .635, w, h * .012);
  [['#a33326', .03, .13], ['#d9a441', .07, .1], ['#e9dfc8', .1, .16], ['#31708a', .14, .11], ['#d9a441', .84, .15], ['#a33326', .88, .1], ['#e9dfc8', .915, .13], ['#4f8a62', .955, .1]].forEach(([c2, a, k]) => { R(c2, L + U * a, h * (.6 - k), U * .027, h * k); R('#ffffff44', L + U * a + 2, h * (.6 - k), 2, h * k); });
  const px = L + U * .9, py = h * .1; R('#d8d4c8', px, py, U * .055, h * .27); x.save(); x.beginPath(); x.rect(px, py + 5, U * .055, h * .27 - 10); x.clip(); for (let i = -2; i < 12; i++) { x.strokeStyle = i % 2 ? '#b92a24' : '#254f86'; x.lineWidth = 6; x.beginPath(); x.moveTo(px - 4, py + i * 14 + 14); x.lineTo(px + U * .055 + 4, py + i * 14); x.stroke(); } x.restore();
  for (let i = 0; i < 7; i++) for (const s of [0, 1]) { const a = L + U * (s ? .815 : .185), b = h * (.1 + i * .078), g = x.createRadialGradient(a, b, 1, a, b, 26); g.addColorStop(0, '#fff6dc'); g.addColorStop(.25, '#ffdf9acc'); g.addColorStop(1, '#ffc96a00'); R(g, a - 26, b - 26, 52, 52); }
}
new ResizeObserver(size).observe($('stage'));
const zoomBy = (f, cx, cy) => { const z = clamp(zoom * f, .85, 6), k = 1 / zoom - 1 / z, v = HU.px.value * zoom; if (cx != null) { panX += (cx - W / 2) * v * k; panY += (Ht / 2 - cy) * v * k; } zoom = z; if (z <= 1) { panX *= .5; panY *= .5; } panX = clamp(panX, -2.6, 2.6); panY = clamp(panY, -2.4, 2.2); aim(); };

// ---------- sound ----------
let AC, hum, humG, humF, loud = true, biting = 0;
function wake() { if (AC || !loud) { AC?.resume?.(); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); humG = AC.createGain(); humG.gain.value = 0; humF = AC.createBiquadFilter(); humF.type = 'bandpass'; humF.frequency.value = 900; humF.Q.value = .5; hum = [60, 120, 241].map((f, i) => { const o = AC.createOscillator(); o.type = i ? 'sawtooth' : 'square'; o.frequency.value = f; o.connect(humF); o.start(); return o; }); humF.connect(humG).connect(AC.destination); } catch { AC = null; } }
const buzz = on => { if (AC) { humG.gain.setTargetAtTime(on && loud ? .07 + biting * .05 : 0, AC.currentTime, .04); hum.forEach((o, i) => o.frequency.setTargetAtTime([60, 120, 241][i] * (1 - biting * .1), AC.currentTime, .05)); } };
function snipSound(many) { if (!AC || !loud) return; for (const [t, f] of [[0, 5200], [.07, 3600]]) { const n = AC.sampleRate * .06 | 0, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; const s = AC.createBufferSource(), q = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 2.5; g.gain.value = many ? .55 : .3; s.connect(q).connect(g).connect(AC.destination); s.start(AC.currentTime + t); } }

// ---------- history, saving ----------
const past = []; const mark = () => { past.push(len.slice()); if (past.length > 25) past.shift(); $('undo').disabled = false; };
const changed = () => { hairGeo.attributes.aLen.needsUpdate = true; paintScalp(); renderer.shadowMap.needsUpdate = true; dirty = true; };
const SAVE = 'barber-chair-1'; let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { const b = new Uint8Array(N); for (let i = 0; i < N; i++) b[i] = Math.round(Math.sqrt(len[i] / full[i]) * 255); let s = ''; for (let i = 0; i < N; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); localStorage.setItem(SAVE, JSON.stringify({ style, colour, seed, cut: btoa(s) })); } catch { } }, 400); }
function restore() { try { const d = JSON.parse(localStorage.getItem(SAVE)); if (!d || !STYLES[d.style] || !COLOURS[d.colour]) return false; grow(d.style, d.colour, d.seed | 0); const b = dec(d.cut, Uint8Array); for (let i = 0; i < N; i++) if (b[i] < 255) len[i] = full[i] * (b[i] / 255) ** 2; return true; } catch { return false; } }
let sayT; const say = (t, ms = 4200) => { $('say').textContent = t; $('say').classList.remove('off'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.add('off'), ms); };

// ---------- picking ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), inv = new THREE.Matrix4(), ro = V(0, 0, 0), rd = V(0, 0, 0), camL = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0);
function shoot(x, y) { ndc.set(x / W * 2 - 1, 1 - y / Ht * 2); ray.setFromCamera(ndc, cam); inv.copy(chair.matrixWorld).invert(); ro.copy(ray.ray.origin).applyMatrix4(inv); rd.copy(ray.ray.direction).transformDirection(inv); camL.copy(cam.position).applyMatrix4(inv); right.set(1, 0, 0).applyQuaternion(cam.quaternion).transformDirection(inv); up.set(0, 1, 0).applyQuaternion(cam.quaternion).transformDirection(inv); }
function hitHead() { const h = ray.intersectObject(head, false)[0]; if (!h || h.point.y < -1) return null; const p = h.point.clone().applyMatrix4(inv); if (p.y < -.8) return null; return { p, n: h.normal?.clone() || h.face.normal.clone() }; }
const plane = (x, y, at) => { shoot(x, y); const f = V(0, 0, 0).crossVectors(right, up).negate(); return ro.clone().addScaledVector(rd, V(0, 0, 0).subVectors(at, ro).dot(f) / rd.dot(f)); };
const scr = p => { const v = p.clone().applyMatrix4(chair.matrixWorld).project(cam); return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * Ht]; };
function onHair(x, y) { // nearest visible hair to a screen point: sampled strands, front side only
  shoot(x, y); let best = null, bd = 1e9, near = 0; const lim = Math.max(.11, HU.px.value * 9);
  for (let i = 0; i < N; i += 5) { strand(i); for (let k = 1; k <= M_; k += 2) { const a = Q[k * 3] - ro.x, b = Q[k * 3 + 1] - ro.y, c = Q[k * 3 + 2] - ro.z, t = a * rd.x + b * rd.y + c * rd.z, d = (a - rd.x * t) ** 2 + (b - rd.y * t) ** 2 + (c - rd.z * t) ** 2; if (d < lim * lim) { near++; if (t < bd) { bd = t; best = V(Q[k * 3], Q[k * 3 + 1], Q[k * 3 + 2]); } } } }
  return near > 2 ? best : null;
}

const onCape = () => { const h = ray.intersectObject(cape, false)[0]; return h && h.point.y > -3.4 ? h.point.clone().applyMatrix4(inv) : null; };

// ---------- clippers ----------
let clipAt = null;
function placeClip(x, y) {
  shoot(x, y); let h = hitHead(), p, n;
  if (h) { p = h.p; const q = V(0, 0, 0).subVectors(p, C).normalize(); n = h.n.lerp(q, .55).normalize(); } else { const c = onCape(); p = c || plane(x, y, clipAt ? clipAt.p : C); n = c ? V(0, 0, 0).subVectors(camL, p).normalize() : V(0, 0, 0).subVectors(p, C).normalize(); }
  const e = up.clone().addScaledVector(n, -up.dot(n)); if (e.lengthSq() < .05) e.copy(right).cross(n); e.normalize(); const s = e.clone().cross(n).normalize(), a = .42, E = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, -Math.sin(a)), Z = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a));
  clip.matrixAutoUpdate = false; clip.matrix.makeBasis(s, E, Z).setPosition(p.clone().addScaledVector(n, .015)); clip.matrixWorldNeedsUpdate = true; const was = clipAt; clipAt = { p, n, hit: !!h, s, e }; dirty = true; return was;
}
function mow(from, to) { // cut every strand that passes through the swept blade
  const g = GUARDS[guard][2] * INCH, a = from.p, b = to.p, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dy * dy + dz * dz + 1e-6, s = to.s, n = to.n; let cut = 0, shown = 0;
  const kick = [n.x * 1.6, n.y * 1.6 + .4, n.z * 1.6];
  for (let i = 0; i < N; i++) {
    const L = len[i]; if (L <= g * 1.04) continue; const o = i * K * 4, rx = pts[o] - a.x, ry = pts[o + 1] - a.y, rz = pts[o + 2] - a.z; let t = clamp((rx * dx + ry * dy + rz * dz) / L2, 0, 1); const r0 = Math.hypot(rx - dx * t, ry - dy * t, rz - dz * t); if (r0 > L + .6) continue;
    strand(i); let at = -1; const st = L / M_;
    for (let k = 0; k <= M_; k++) { const x = Q[k * 3] - a.x, y = Q[k * 3 + 1] - a.y, z = Q[k * 3 + 2] - a.z; t = clamp((x * dx + y * dy + z * dz) / L2, 0, 1); const u = x - dx * t, v = y - dy * t, w = z - dz * t, side = Math.abs(u * s.x + v * s.y + w * s.z), hgt = u * n.x + v * n.y + w * n.z; if (side > .46 || hgt > .8 || hgt < -.3) continue; const e2 = u * u + v * v + w * w - side * side - hgt * hgt; if (e2 > .035) continue; if (k * st >= g || k < 2) { at = k ? k * st - st * rnd[i * 4 + 1] : 0; break; } }
    if (at < 0) continue; const nl = Math.max(g * (.95 + .09 * rnd[i * 4 + 2]), at); if (nl >= L * .995) continue; cut++;
    if (shown < 220 && (i * 7919 + fNext) % 3 == 0) { shown++; shed(i, nl, kick); } len[i] = nl;
  }
  if (cut) changed(); return cut;
}

// ---------- comb and scissors ----------
let G0 = null, sAt = null; // grab point; scissors position
const heldCount = () => { let n = 0; for (let i = 0; i < N; i++) if (grab[i * 2]) n++; return n; };
function take(p, sx, sy) { // comb catches the hair lying under it, then will pull toward (sx,sy) on screen
  const d = right.clone().multiplyScalar(sx).addScaledVector(up, -sy).normalize(), ax = V(0, 0, 0).crossVectors(d, V(0, 0, 0).subVectors(camL, p).normalize()).normalize(), view = V(0, 0, 0).subVectors(camL, p).normalize(); let m = 0, R = []; const mean = V(0, 0, 0); comb.pull = 0; grab.fill(0);
  for (let i = 0; i < N; i++) { const o = i * K * 4; if (len[i] < .3) continue; const a = pts[o] - p.x, b = pts[o + 1] - p.y, c = pts[o + 2] - p.z; if (a * a + b * b + c * c > 4) continue; strand(i); for (let k = 0; k <= M_; k++) { const x = Q[k * 3] - p.x, y = Q[k * 3 + 1] - p.y, z = Q[k * 3 + 2] - p.z, u = x * ax.x + y * ax.y + z * ax.z, v = x * d.x + y * d.y + z * d.z, w = x * view.x + y * view.y + z * view.z; if (Math.abs(u) < comb.half * .96 && Math.abs(v) < .2 && Math.abs(w) < .6) { const ru = a * ax.x + b * ax.y + c * ax.z; if (k * len[i] / M_ > len[i] * .93) break; grab[i * 2] = 1; grab[i * 2 + 1] = clamp(mix(u, ru, .5) / comb.half, -.97, .97); m++; mean.x += pts[o]; mean.y += pts[o + 1]; mean.z += pts[o + 2]; R.push(len[i]); break; } } }
  if (m < 60) { grab.fill(0); hairGeo.attributes.aGrab.needsUpdate = true; return false; }
  R.sort((a, b) => a - b); comb.reach = R[R.length * .7 | 0]; comb.root = mean.multiplyScalar(1 / m); comb.ax.copy(ax); comb.on = true; comb.pull = .01; comb.vel = 0; comb.dir.copy(d); hairGeo.attributes.aGrab.needsUpdate = true; $('drop').disabled = false; return true;
}
function pullTo(x, y) {
  const q = plane(x, y, G0), drag = q.distanceTo(G0), toCam = V(0, 0, 0).subVectors(camL, q).normalize(); q.addScaledVector(toCam, .22 + Math.min(.75, drag * .5));
  for (let n = 0; n < 12; n++) { const a = V(0, 0, 0).subVectors(q, C), r = a.length(); a.multiplyScalar(1 / r); if (r > headR(a.x, a.y, a.z) + .28) break; q.addScaledVector(toCam, .15); }
  const v = V(0, 0, 0).subVectors(q, comb.root), l = v.length(), lim = comb.reach * .64; if (l > lim) q.copy(comb.root).addScaledVector(v, lim / l);
  comb.pos.copy(q); const d = V(0, 0, 0).subVectors(q, comb.root).normalize(), f = V(0, 0, 0).crossVectors(d, toCam); if (drag > .35 && f.lengthSq() > .12) { f.normalize(); if (f.dot(comb.ax) < 0) f.negate(); comb.ax.lerp(f, .2).normalize(); } comb.dir.copy(d); placeComb(); renderer.shadowMap.needsUpdate = true; dirty = true;
}
function placeComb() { const view = V(0, 0, 0).subVectors(camL, comb.pos).normalize(), t = view.multiplyScalar(-.5).addScaledVector(comb.dir, -.8), x = comb.ax.clone(); if (x.dot(right) < 0) x.negate(); t.addScaledVector(x, -t.dot(x)).normalize(); const y = t.negate(), z = x.clone().cross(y); combM.matrixAutoUpdate = false; combM.matrix.makeBasis(x, y, z).setPosition(comb.pos.clone().addScaledVector(y, .2)); combM.matrixWorldNeedsUpdate = true; }
function letGo() { if (!comb.on) return; comb.on = false; $('drop').disabled = true; dirty = true; }
function shearAngle() { let a = 0; if (comb.on) { const p = scr(comb.pos), q = scr(comb.pos.clone().add(comb.ax)); a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]); if (Math.cos(a) < 0) a += Math.PI; } return a + tilt; }
function placeShear(x, y) { let d = comb.on ? comb.pos : null; if (!d) { shoot(x, y); const h = hitHead(); d = h ? h.p : C; } sAt = [x, y]; const p = plane(x, y, d); p.addScaledVector(rd, comb.on ? -.12 : -.55); const a = shearAngle(), X = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), Z = V(0, 0, 0).crossVectors(right, up), Y = Z.clone().cross(X); shear.matrixAutoUpdate = false; shear.matrix.makeBasis(X, Y, Z).setPosition(p); shear.matrixWorldNeedsUpdate = true; shear.P = p; shear.X = X; dirty = true; }
function snip() {
  if (!sAt) return; placeShear(...sAt); mark(); jaws = -1; const A = scr(shear.P.clone().addScaledVector(shear.X, -BL - .05)), B = scr(shear.P.clone().addScaledVector(shear.X, BL)), m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(chair.matrixWorld).elements, bx = B[0] - A[0], by = B[1] - A[1], L2 = bx * bx + by * by, held = comb.on, view = V(0, 0, 0).subVectors(camL, C).normalize(), jobs = []; let cut = 0;
  for (let i = 0; i < N; i++) {
    if (len[i] < .06 || held && !grab[i * 2]) continue; const w = strand(i); if (held && w < .5) continue; let px = 0, py = 0, pv = 0;
    for (let k = 0; k <= M_; k++) {
      const x = Q[k * 3], y = Q[k * 3 + 1], z = Q[k * 3 + 2], W_ = m[3] * x + m[7] * y + m[11] * z + m[15], X = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / W_ * .5 + .5) * W - A[0], Y = (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / W_ * .5) * Ht - A[1], v = X * by - Y * bx;
      if (k && v * pv < 0 && (held || (x - C.x) * view.x + (y - C.y) * view.y + (z - C.z) * view.z > -.05)) { const f = pv / (pv - v), cx = px + (X - px) * f, cy = py + (Y - py) * f, t = (cx * bx + cy * by) / L2; if (t > 0 && t < 1) { const nl = Math.max(.05, (k - 1 + f) * len[i] / M_ + (rnd[i * 4 + 2] - .5) * .035); if (nl < len[i] * .995) { jobs.push(i, nl); cut++; } break; } }
      px = X; py = Y; pv = v;
    }
  }
  const keep = Math.min(1, 1300 / (cut || 1)), kick = [view.x * 1.1, .2, view.z * 1.1]; for (let j = 0; j < jobs.length; j += 2) { const i = jobs[j]; if (Math.random() < keep) { strand(i); shed(i, jobs[j + 1], kick); } len[i] = jobs[j + 1]; }
  snipSound(cut > 50); if (cut) { changed(); save(); } else { past.pop(); $('undo').disabled = !past.length; } return cut;
}

// ---------- pointers ----------
const P2 = new Map(); let mode = null, lastX = 0, lastY = 0, downX = 0, downY = 0, pinch = 0, hinted = {};
const lift = e => e.pointerType == 'mouse' ? 0 : 46;
const xy = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
canvas.addEventListener('pointerdown', e => {
  if (!started) return; e.preventDefault(); wake(); yawTo = null; stopShow(); const [x, y] = xy(e); try { canvas.setPointerCapture(e.pointerId); } catch { } P2.set(e.pointerId, [x, y]);
  if (P2.size == 2) {
    if (mode?.kind == 'comb') { mode.second = e.pointerId; placeShear(x, y); return; }
    if (mode?.kind == 'mow' && mode.cut) return; buzz(false); mode = { kind: 'pinch' }; const [a, b] = [...P2.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); lastX = (a[0] + b[0]) / 2; lastY = (a[1] + b[1]) / 2; return;
  }
  if (P2.size > 2) return; downX = lastX = x; downY = lastY = y;
  if (e.button == 2) { mode = { kind: 'turn' }; return; }
  if (tool == 'clip') { shoot(x, y - lift(e)); const h = hitHead() || onCape() || onHair(x, y - lift(e)); if (!h) { mode = { kind: 'turn' }; return; } clipAt = null; placeClip(x, y - lift(e)); clip.visible = true; mark(); mode = { kind: 'mow', cut: 0, id: e.pointerId }; mode.wait = performance.now() + (e.pointerType == 'mouse' ? 0 : 90); biting = 0; buzz(true); if (!mode.wait || e.pointerType == 'mouse') mode.cut += mow(clipAt, clipAt); return; }
  if (comb.on) { const c = scr(comb.pos), d = Math.hypot(c[0] - x, c[1] - y); mode = { kind: 'press', near: d < 70, id: e.pointerId, ox: c[0] - x, oy: c[1] - y }; } else mode = { kind: 'press', id: e.pointerId };
  mode.hair = onHair(x, y); if (!mode.hair && !mode.near && !comb.on) { shoot(x, y); if (!hitHead()) mode = { kind: 'turn' }; }
});
canvas.addEventListener('pointermove', e => {
  if (!started) return; const [x, y] = xy(e);
  if (!P2.has(e.pointerId)) { if (e.pointerType != 'mouse') return; if (tool == 'clip') { placeClip(x, y); } else placeShear(x, y); hover = true; return; }
  P2.set(e.pointerId, [x, y]); if (!mode) return;
  if (mode.kind == 'pinch') { if (P2.size < 2) return; const [a, b] = [...P2.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; panX -= (cx - lastX) * HU.px.value; panY += (cy - lastY) * HU.px.value; zoomBy(d / (pinch || d), cx, cy); pinch = d; lastX = cx; lastY = cy; return; }
  if (mode.second == e.pointerId) { placeShear(x, y); return; }
  if (mode.kind == 'turn') { yaw -= (x - lastX) * .0085; pitch = clamp(pitch + (y - lastY) * .006, -.25, 1.35); lastX = x; lastY = y; aim(); renderer.shadowMap.needsUpdate = true; marked(); return; }
  if (mode.kind == 'mow' && e.pointerId == mode.id) { if (performance.now() < mode.wait) return; const was = placeClip(x, y - lift(e)); let far = was && was.p.distanceTo(clipAt.p) > 1.4; const n = mow(far ? clipAt : was || clipAt, clipAt); mode.cut += n; biting = clamp(n / 250, 0, 1); buzz(true); return; }
  if (mode.kind == 'press' && Math.hypot(x - downX, y - downY) > 9) {
    if (mode.near) { G0 ||= comb.pos.clone(); mode.kind = 'comb'; } else if (mode.hair) { const p = mode.hair; shoot(downX, downY); if (take(p, x - downX, y - downY)) { G0 = p; mode.kind = 'comb'; mode.ox = mode.oy = 0; } else { mode.kind = 'none'; comb.on = false; $('drop').disabled = true; say('That hair is too short for the comb. Try the clippers, or pick a longer bit.'); } } else mode.kind = 'none';
  }
  if (mode.kind == 'comb') { pullTo(x + mode.ox, y + mode.oy); if (e.pointerType != 'mouse' || sAt) { if (e.pointerType == 'mouse') { placeShear(x + 30, y - 46); } else if (mode.second == null) parkShear(); } }
});
function parkShear() { const p = scr(comb.pos.clone().addScaledVector(comb.dir, .22)); placeShear(p[0], p[1]); }
const upP = e => {
  if (!P2.has(e.pointerId)) return; const [x, y] = xy(e); P2.delete(e.pointerId); if (!mode) return;
  if (mode.second == e.pointerId) { if (e.type == 'pointerup') snip(); mode.second = null; return; }
  if (mode.kind == 'pinch') { if (!P2.size) mode = null; return; }
  if (mode.kind == 'mow') { buzz(false); if (mode.wait > performance.now() && e.type == 'pointerup') mode.cut += mow(clipAt, clipAt); if (!mode.cut) { past.pop(); $('undo').disabled = !past.length; } else save(); if (e.pointerType != 'mouse') clip.visible = true; }
  else if (mode.kind == 'press' && e.type == 'pointerup') { placeShear(x, y); snip(); }
  else if (mode.kind == 'comb') { if (!hinted.snip) { hinted.snip = 1; say(e.pointerType == 'mouse' ? 'The comb is holding the hair. Move the scissors and click to snip.' : 'The comb is holding the hair. Tap where you want to cut, or press Snip.', 6000); } parkShear(); }
  mode = null; if (P2.size) mode = { kind: 'none' }; dirty = true;
};
canvas.addEventListener('pointerup', upP); canvas.addEventListener('pointercancel', upP); canvas.addEventListener('contextmenu', e => e.preventDefault());
let hover = false; canvas.addEventListener('pointerleave', () => { hover = false; });
canvas.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = xy(e); zoomBy(Math.exp(-clamp(e.deltaY, -120, 120) * .0022), x, y); }, { passive: false });
const hold = (id, dir) => { const b = $(id); b.addEventListener('pointerdown', e => { stopShow(); yawTo = null; spin = dir; try { b.setPointerCapture(e.pointerId); } catch { } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { spin = 0; }); b.addEventListener('click', e => { if (e.detail == 0) { yawTo = yaw + dir * Math.PI / 4; } }); };
let spin = 0; hold('turnL', 1); hold('turnR', -1);

// ---------- buttons ----------
const VIEWS = [['Back', Math.PI, .1], ['Left', -Math.PI / 2, .1], ['Right', Math.PI / 2, .1], ['Front', 0, .08], ['Top', Math.PI, 1.15]]; let pitchTo = null;
$('views').innerHTML = VIEWS.map(v => `<button>${v[0]}</button>`).join('');
function marked() { const n = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); [...$('views').children].forEach((b, i) => b.setAttribute('aria-pressed', n(yaw - VIEWS[i][1]) < .2 && Math.abs(pitch - VIEWS[i][2]) < .3)); }
[...$('views').children].forEach((b, i) => b.onclick = () => { stopShow(); const d = VIEWS[i][1] - yaw; yawTo = yaw + Math.atan2(Math.sin(d), Math.cos(d)); pitchTo = VIEWS[i][2]; });
$('guards').innerHTML = GUARDS.map(g => `<button aria-label="${g[0] == 'None' ? 'No guard' : 'Guard ' + g[0] + ', ' + g[1]}"><b>${g[0] == 'None' ? '0' : g[0]}</b><small>${g[0] == 'None' ? 'bare' : g[1]}</small></button>`).join('');
function setGuard(i) { guard = i; [...$('guards').children].forEach((b, j) => b.setAttribute('aria-pressed', i == j)); fitGuard(); dirty = true; } [...$('guards').children].forEach((b, i) => b.onclick = () => { setGuard(i); });
function setTool(t) { tool = t; letGo(); $('tClip').setAttribute('aria-pressed', t == 'clip'); $('tShear').setAttribute('aria-pressed', t != 'clip'); $('guards').hidden = t != 'clip'; $('shears').hidden = t == 'clip'; clip.visible = shear.visible = false; sAt = null; dirty = true; if (!hinted[t]) { hinted[t] = 1; say(t == 'clip' ? 'Pick a guard, then push the clippers up through the hair. Drag beside him to turn him.' : 'Drag on the hair to comb it out. Let go and the comb holds it there. Then snip.', 7000); } }
$('tClip').onclick = () => setTool('clip'); $('tShear').onclick = () => setTool('shear');
const tiltBy = a => { tilt += a; if (sAt) placeShear(...sAt); }; $('tiltL').onclick = () => tiltBy(.26); $('tiltR').onclick = () => tiltBy(-.26);
$('snip').onclick = () => { wake(); if (!sAt) { say('Drag on the hair with the comb first, or tap the hair to snip it.'); return; } if (!snip()) say('The scissors missed. Move them onto the hair.', 2500); };
$('drop').onclick = letGo;
$('undo').disabled = true; $('undo').onclick = () => { const p = past.pop(); if (p) { len.set(p); changed(); save(); } $('undo').disabled = !past.length; };
$('zin').onclick = () => { const p = tool == 'clip' ? clipAt?.p : comb.on ? comb.pos : null, s = p ? scr(p) : [W / 2, Ht / 2]; const ok = s[0] > 0 && s[1] > 0 && s[0] < W && s[1] < Ht; zoomBy(1.4, ok ? s[0] : W / 2, ok ? s[1] : Ht / 2); }; $('zout').onclick = () => zoomBy(1 / 1.4);
$('sound').onclick = () => { loud = !loud; $('sound').setAttribute('aria-pressed', loud); $('sound').querySelector('.w').style.opacity = loud ? 1 : 0; wake(); };
$('brush').onclick = () => { for (let j = 0; j < F; j++) if (fPos[j * 3 + 1] > -50 && !fOn[j]) { fOn[j] = 1; flying++; const o = j * 3; fPos[o + 1] += .15; fVel[o] = (fPos[o] + .06) * 2.2 + (Math.random() - .5) * 2; fVel[o + 1] = 2.5 + Math.random() * 2; fVel[o + 2] = (fPos[o + 2] + .4) * 4 + Math.sign(fPos[o + 2] + .4) * 3; } if (!flying) say('The cape is already clean.', 2000); };
function stopShow() { show = 0; }
addEventListener('keydown', e => { if ($('pick').open || e.ctrlKey && e.key != 'z' || e.metaKey && e.key != 'z') return; const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k == 'z') { e.preventDefault(); $('undo').click(); } else if (k == 'arrowleft') yawTo = (yawTo ?? yaw) + .4; else if (k == 'arrowright') yawTo = (yawTo ?? yaw) - .4; else if (k == 'q') tiltBy(.13); else if (k == 'e') tiltBy(-.13); else if (k == 'escape') letGo(); else if (k == '+' || k == '=') $('zin').click(); else if (k == '-') $('zout').click(); else if (k == ' ' && tool != 'clip' && e.target.tagName != 'BUTTON') { e.preventDefault(); snip(); } });
let pS = 0, pC = 1; const chips = (id, n, get, set) => { const d = () => [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', i == get())); [...$(id).children].forEach((b, i) => b.onclick = () => { set(i); d(); }); return d; };
$('styles').innerHTML = STYLES.map(s => `<button>${s.name}</button>`).join(''); $('colours').innerHTML = COLOURS.map(c => `<button style="background:${c[1]}" aria-label="${c[0]}" title="${c[0]}"></button>`).join('');
const d1 = chips('styles', 0, () => pS, i => { pS = i; }), d2 = chips('colours', 0, () => pC, i => { pC = i; });
$('fresh').onclick = () => { pS = (style + 1) % STYLES.length; pC = (colour + 2) % COLOURS.length; d1(); d2(); $('pick').showModal(); };
$('pick').addEventListener('click', e => { if (e.target == $('pick')) $('pick').close(); });
$('begin').onclick = () => { $('pick').close(); letGo(); comb.pull = 0; $('load').style.display = 'grid'; setTimeout(() => { grow(pS, pC, Math.random() * 1e6 | 0); past.length = 0; $('undo').disabled = true; fPos.fill(-99); fOn.fill(0); flying = 0; fallGeo.attributes.iPos.needsUpdate = true; yaw = Math.PI; pitch = .1; zoom = 1; panX = panY = 0; aim(); marked(); changed(); save(); $('load').style.display = 'none'; }, 30); };

// ---------- loop ----------
let last = 0, ema = 16, hot = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; const dt = Math.min(raw, 40) / 1000; if (!started) return;
  if (spin) { yaw += spin * dt * 1.7; aim(); renderer.shadowMap.needsUpdate = true; marked(); }
  if (yawTo != null) { const k = calm ? 1 : 1 - Math.exp(-7 * dt); yaw += (yawTo - yaw) * k; if (pitchTo != null) pitch += (pitchTo - pitch) * k; aim(); renderer.shadowMap.needsUpdate = true; if (Math.abs(yawTo - yaw) < .004 && (pitchTo == null || Math.abs(pitchTo - pitch) < .004)) { yawTo = pitchTo = null; } marked(); }
  const want = comb.on ? 1 : 0; if (comb.pull !== want) { comb.vel += ((want - comb.pull) * (want ? 420 : 150) - comb.vel * (want ? 40 : 9)) * dt; comb.pull += comb.vel * dt; if (calm || Math.abs(want - comb.pull) < .003 && Math.abs(comb.vel) < .05) { comb.pull = want; comb.vel = 0; if (!want) { grab.fill(0); hairGeo.attributes.aGrab.needsUpdate = true; G0 = null; } renderer.shadowMap.needsUpdate = true; } dirty = true; } HU.pull.value = comb.pull;
  if (jaws < 1) { jaws = Math.min(1, jaws + dt * 9); setJaws(Math.abs(jaws)); dirty = true; }
  if (mode?.kind == 'mow') { clipIn.position.x = Math.sin(now) * .006; dirty = true; }
  combM.visible = comb.on; clip.visible = tool == 'clip' && !!clipAt && (hover || mode?.kind == 'mow'); shear.visible = tool != 'clip' && !!sAt && (hover || comb.on || jaws < 1 || touchy);
  if (flying) { drift(dt); dirty = true; }
  if (!dirty) { hot = 0; return; } dirty = false; renderer.render(scene, cam);
  // keep it smooth on slower devices: lower resolution first, then fewer, thicker hairs
  if (++hot > 20 && raw < 400) { ema += (raw - ema) * .06; if (ema > 30) { ema = 18; hot = -10; if (dpr > 1.3) { dpr = 1.25; size(); } else if (drawn > 16000) { drawn = Math.max(16000, drawn * .75 | 0); thickness(); } } }
}
const thickness = () => { hairGeo.instanceCount = drawn; HU.thick.value = Math.pow(N / drawn, .7); dirty = true; };
setTimeout(() => {
  const back = restore(); if (!back) grow(0, 1, 7); setGuard(4); setJaws(1); size(); thickness(); changed(); marked(); started = true; $('load').style.display = 'none'; setTool('clip'); requestAnimationFrame(frame);
  window.game = { lite: n => { drawn = n; thickness(); }, mowTest: () => { const t = performance.now(); for (let i = 0; i < 10; i++) { clipAt = null; placeClip(W * .5, Ht * .6); mow(clipAt, clipAt); } return (performance.now() - t) / 10; }, tip: p => scr(p), cut: () => { let n = 0; for (let i = 0; i < N; i++) if (len[i] < full[i] * .99) n++; return n; }, comb, flying: () => flying, held: heldCount, grow: (s, c) => { grow(s, c, 7); changed(); }, view: (y, p, z) => { yaw = y; pitch = p; zoom = z; aim(); renderer.shadowMap.needsUpdate = true; } };
}, 30);
}
