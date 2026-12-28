// The world outside: a kid in a garden, saying "aah". The adventure starts here with the ship at toy size.
// The kid is made up, not a likeness of anyone. One unit is about 2 mm, the same as inside the mouth, so a shrunken ship really is rice sized.
// The face looks toward -z, so flying in is flying toward +z, just like the tunnels inside.
import * as THREE from 'three';
import { Field, Lane, smooth } from './field.js?v=3e63900';
import { flesh, spark, U } from './flesh.js?v=3e63900';
import { makeTooth, makeHairs } from './beings.js?v=3e63900';
import { rng, clamp, ss, noise3, paint, tube, TAU } from './util.js?v=3e63900';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), T1 = V(), T2 = V();

// ---- shapes as distances: positive in the air, negative inside the kid ----
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, cut = (a, b, k) => -smin(-a, b, k);
const ell = (x, y, z, cx, cy, cz, a, b, c) => { const p = (x - cx) / a, q = (y - cy) / b, r = (z - cz) / c, k = Math.hypot(p, q, r), g = Math.hypot(p / a, q / b, r / c); return k < 1e-4 ? -Math.min(a, b, c) : k * (k - 1) / g; };
const cap = (x, y, z, a, b, c, d, e, f, r, s = r) => { const X = d - a, Y = e - b, Z = f - c, t = clamp(((x - a) * X + (y - b) * Y + (z - c) * Z) / (X * X + Y * Y + Z * Z)); return Math.hypot(x - a - X * t, y - b - Y * t, z - c - Z * t) - r - (s - r) * t; };
const EYE = [17.5, 36, -30], MOUTH = [0, -3, -44];
// the open mouth: 1 at the edge, less inside; turned up at the corners
const grin = (x, y) => { const v = y - MOUTH[1] - x * x * 0.016; return Math.hypot(x / (14 + v * 0.22), v / 9.6); };
export function head(x, y, z) {
  const X = Math.abs(x); let d = ell(x, y, z, 0, 42, 5, 43, 46, 47);
  d = smin(d, ell(x, y, z, 0, 15, -7, 40, 34, 36.5), 16); d = smin(d, ell(x, y, z, 0, -15, -26, 15, 8, 11), 16); d = smin(d, ell(X, y, z, 21, 15, -29, 12, 11, 10), 16);
  d = smin(d, cap(x, y, z, 0, -8, 12, 0, -80, 18, 16, 19), 10);
  if (z < 0) {
    d = smin(d, cap(X, y, z, 6, 47, -39, 24, 49, -33, 2.4), 9); // brow
    d = cut(d, ell(X, y, z, 17.5, 37, -47, 13, 11, 9), 6); d = smin(d, Math.hypot(X - EYE[0], y - EYE[1], z - EYE[2]) - 13.4, 2.5); // socket, then the lids round the eye
    d = cut(d, ell(X, y, z, 17.5, 36, -44, 11.2, 9.6, 11), 1.2);
    d = smin(d, cap(x, y, z, 0, 34, -43, 0, 21, -51, 2.6, 5), 8); d = smin(d, Math.hypot(x, y - 18.5, z + 54) - 6.4, 5); d = smin(d, ell(X, y, z, 7, 15.5, -51.5, 5.6, 5.4, 7), 3.5); // nose
    d = cut(d, cap(X, y, z, 4.7, 7, -55, 3.8, 15.5, -50, 2.9), 1.2); // nostrils
    // an open mouth with lips round it
    const e = (grin(x, y) - 1) * 10, lz = -44 + x * x * 0.024 - (y < MOUTH[1] ? 1 : 0); d = smin(d, Math.hypot(e, (z - lz) * 0.85) - 2.1, 6); d = cut(d, Math.max((grin(x, y) - 0.9) * 9.5, z + 18), 1.5);
  }
  if (X > 30) { let e = ell(X, y, z, 45, 32, 5, 5.5, 14, 10); e = cut(e, ell(X, y, z, 51, 33, 2.5, 5.5, 9.5, 6), 2); d = smin(d, e, 4); d = cut(d, cap(X, y, z, 54, 31, 2.5, 36, 31, 5, 3.6), 1.2); }
  return d;
}
const arm = (X, y, z) => Math.min(cap(X, y, z, 66, -112, 18, 86, -196, 22, 15, 12), cap(X, y, z, 86, -196, 22, 84, -272, 0, 12, 9));
const hand = (X, y, z) => { let d = ell(X, y, z, 84, -286, -3, 7, 14, 11); for (let i = 0; i < 4; i++) d = smin(d, cap(X, y, z, 84, -294, 5 - i * 5, 82, -312 + Math.abs(i - 1.5) * 3, 3 - i * 5, 3.2), 2); return smin(d, cap(X, y, z, 83, -284, -11, 78, -298, -17, 3.4), 3); };
const limbs = (x, y, z) => { const X = Math.abs(x); return Math.min(smin(arm(X, y, z), hand(X, y, z), 5), cap(X, y, z, 26, -270, 18, 27, -440, 18, 17, 12)); };
const shirt = (x, y, z) => { const X = Math.abs(x); let d = ell(x, y, z, 0, -160, 18, 58, 92, 36); d = smin(d, cap(x, y, z, -48, -100, 18, 48, -100, 18, 23), 20); d = smin(d, cap(X, y, z, 62, -106, 18, 77, -160, 20, 21, 20), 10); d = cut(d, ell(x, y, z, 0, -64, 14, 28, 22, 30), 3); d = Math.max(d, -242 - y); if (X > 60) d = Math.max(d, -160 - y); return d + noise3(x * 0.05, y * 0.03, z * 0.05) * 2.2; };
const shorts = (x, y, z) => { const X = Math.abs(x); let d = ell(x, y, z, 0, -246, 18, 54, 40, 34); d = smin(d, cap(X, y, z, 26, -262, 18, 29, -318, 18, 24, 25), 8); return Math.max(d, -322 - y) + noise3(x * 0.06, y * 0.03, z * 0.06) * 1.6; };

class Shape extends Field { constructor(f, lo, hi) { super({ tubes: {}, rough: 0 }); this.fn = f; this.lo = lo; this.hi = hi; } d(x, y, z) { return this.fn(x, y, z); } }
const col = (c) => new THREE.Color(c), SKIN = col(0xe3a57e), LIP = col(0xcf6f66), IN = col(0x7a2026), BLUSH = col(0xe07a62);
function skinPaint(c, x, y, z) {
  const X = Math.abs(x); c.copy(SKIN); const mix = (q, k) => c.lerp(q, clamp(k));
  mix(BLUSH, 0.55 * ss(15, 3, Math.hypot(X - 23, y - 12, z + 34))); mix(BLUSH, 0.4 * ss(11, 3, Math.hypot(x, y - 17, z + 60))); if (X > 40) mix(BLUSH, 0.45);
  const e = grin(x, y); if (z < -28 && Math.abs(y - MOUTH[1]) < 18) { mix(LIP, 0.75 * ss(1.42, 1.2, e)); if (e < 1.02 && z > -45) mix(IN, ss(1.0, 0.92, e)); }
  const n = Math.hypot(X - 4.5, (z + 53) * 0.9); if (y > 8.5 && y < 17 && z < -44) mix(IN, 0.9 * ss(4.2, 3.2, n) * ss(8.6, 11, y));
  // freckles
  if (z < -25 && y > 8 && y < 30) { const q = noise3(x * 0.62 + 9, y * 0.62, z * 0.62); mix(col(0xb06f48), 0.5 * ss(0.5, 0.66, q) * ss(28, 12, Math.hypot(X - 16, y - 19))); }
}

export class Outside {
  constructor(z, game, first = 0) {
    this.z = z; this.game = game; this.first = first; const g = this.g = new THREE.Group(), R = this.R = rng(41); this.valves = []; this.doors = []; this.finds = []; this.hazards = []; this.gates = [];
    const lift = (f) => (x, y, z) => f(x, y - 22, z), L1 = lift(limbs), S1 = lift(shirt), S2 = lift(shorts), bodyLow = (x, y, z) => Math.min(L1(x, y, z), S1(x, y, z), S2(x, y, z));
    this.f = new Shape((x, y, z) => Math.min(y > -110 ? head(x, y, z) : 999, y < -20 ? bodyLow(x, y, z) : 999, y + 426), [-60, -90, -66], [60, 96, 60]);
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); return m; }, solid = (f, lo, hi, h, pt, mat) => add(new Shape(f, lo, hi).mesh(h, pt), mat);
    const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.5, sheenColor: 0xffb890, emissive: 0x3a1408, emissiveIntensity: 0.55 });
    solid(head, [-56, -84, -68], [56, 92, 56], game.gfx.low ? 1.6 : 1.15, skinPaint, skin); // the arm on one side bends at the elbow, so it can wave
    const EL = [86, -174, 22], fore = (x, y, z) => (x > 40 && y < EL[1] ? L1(x, y, z) : 99), rest = (x, y, z) => (x > 40 && y < EL[1] + 4 ? Math.hypot(x - EL[0], y - EL[1], z - EL[2]) - 12 : L1(x, y, z)); solid(rest, [-106, -434, -26], [106, -74, 44], 4, (c) => c.copy(SKIN), skin); const fg = new Shape((x, y, z) => fore(x + EL[0], y + EL[1], z + EL[2]), [-24, -132, -48], [24, 3, 24]).mesh(2.6, (c) => c.copy(SKIN)); this.arm = add(fg, skin); this.arm.position.set(...EL); this.wave = game.entry === 'wave' ? 9 : 0;
    // the scrape on the knee
    { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), r = rng(12); for (let i = 0; i < 240; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 82; x.fillStyle = ['#b3221c', '#8c1614', '#d0483a', '#6e0f10', '#c8302a'][i % 5]; x.globalAlpha = 0.5; x.beginPath(); x.ellipse(128 + Math.cos(a) * q, 128 + Math.sin(a) * q * 0.9, 5 + r() * 13, 3 + r() * 6, r() * 3, 0, TAU); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const k = add(new THREE.CylinderGeometry(15.2, 14.6, 19, 24, 1, true, Math.PI - 0.62, 1.24), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -4 })); k.position.set(27, -333, 18); }
    const stripes = new THREE.MeshStandardMaterial({ roughness: 0.92 }); stripes.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = position.y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <color_fragment>', 'float sb = abs(fract(vY / 26.0) - 0.5) * 26.0, sw = fwidth(vY) + 0.2; diffuseColor.rgb = mix(vec3(0.93, 0.82, 0.62), vec3(0.03, 0.34, 0.30), smoothstep(4.5 - sw, 4.5 + sw, sb));'); };
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    solid(S1, [-106, -224, -26], [106, -40, 62], 3.2, null, stripes); solid(S2, [-62, -304, -22], [62, -178, 60], 4, (c) => c.set(0x34506e), cloth);
    for (const k of [-1, 1]) { const s = add(new THREE.SphereGeometry(1, 26, 18), new THREE.MeshStandardMaterial({ color: 0xe2543c, roughness: 0.6 })); s.scale.set(17, 13, 29); s.position.set(27 * k, -416, 8); const q = add(new THREE.SphereGeometry(1, 26, 14), new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.7 })); q.scale.set(18, 5, 31); q.position.set(27 * k, -423, 8); }
    this.eyes(); this.mouth(); this.hair(); this.garden();
    // ways in
    const T = { mouth: [[0, 14, -470, 60], [0, 8, -240, 40], [0, -2, -110, 20], [0, -3, -64, 9], [0, -3, -34, 8]], n1: [[4, -30, -200, 30], [4.6, -8, -92, 10], [4.7, 2, -62, 4], [4.6, 10, -54, 3.2], [3.9, 15.5, -50, 3]] }; T.ear1 = [[190, 30, -190, 30], [130, 33, -70, 16], [84, 32, -8, 7], [60, 31, 2, 3.4], [40, 31, 4.5, 3.2]]; T.eye1 = [[30, 40, -220, 24], [20, 37, -110, 10], [17.5, 36, -66, 5], [17.5, 36, -41, 3]]; T.knee = [[70, -110, -330, 40], [40, -280, -130, 22], [28, -330, -44, 8], [27, -333, 4, 4]]; for (const k of ['n', 'ear', 'eye']) T[k + '2'] = T[k + '1'].map(([x, y, z, r]) => [-x, y, z, r]); for (const k in T) this.f.tubes[k] = { fine: smooth(T[k], 3) };
    this.lanes = [['mouth', 'mouth', 7, 9], ['n1', 'nose', 2.6, 2.4], ['n2', 'nose2', 2.6, 2.4], ['ear1', 'ear1', 2.6, 8, 'ear', 'Next to an ear'], ['ear2', 'ear2', 2.6, 8, 'ear', 'Next to an ear'], ['eye1', 'eye1', 2.4, 3, 'eye', 'Next to an eye'], ['eye2', 'eye2', 2.4, 3, 'eye', 'Next to an eye'], ['knee', 'knee', 3.4, 4, 'skin', 'Next to a scraped knee']].map(([n, entry, r, off, to = 'mouth', name]) => { const L = new Lane(this.f, [n]); L.goal = z.goal; L.places = name ? [[0, 'Outside'], [0.8, name]] : [[0, 'Outside']]; const p = L.at(L.len - off); L.gate = { p, r, to, entry }; const s = spark(0x8ff0ff, r * 2.6, 0.3); s.position.copy(L.at(L.len - off - (entry === 'mouth' ? 14 : 9))); L.mark = s; g.add(s); this.gates.push(L.gate); return L; }); this.L = this.lanes[0];
    this.guide = spark(0x8ff0ff, 1.5, 0); g.add(this.guide); this.trail = []; for (let i = 0; i < 40; i++) { const s = spark(i % 3 ? 0x9ff4ff : 0xfff0b0, 1, 0); s.v = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); g.add(s); this.trail.push(s); }
    this.lastNear = this.near(V(...z.start));
  }
  eyes() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#fbf6ef'; x.fillRect(0, 0, 512, 256); const r = rng(5); // iris at the middle of the picture's top edge once turned: drawn as rows
    const ring = (a, b, f) => { x.fillStyle = f; x.fillRect(0, a * 256, 512, (b - a) * 256 + 1); }; ring(0, 0.092, '#0b0706'); ring(0.092, 0.195, '#7a4a20'); for (let i = 0; i < 420; i++) { x.strokeStyle = r() < 0.5 ? '#a8702f99' : '#4a280e99'; x.lineWidth = 1 + r() * 2; const u = r() * 512; x.beginPath(); x.moveTo(u, 0.092 * 256); x.lineTo(u + r() * 6 - 3, (0.14 + r() * 0.055) * 256); x.stroke(); } ring(0.188, 0.2, '#2c1608');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }), lidM = new THREE.MeshStandardMaterial({ color: 0xcf8f69, roughness: 0.5, side: THREE.DoubleSide }), lash = [];
    this.eye = [-1, 1].map((k) => { const e = new THREE.Mesh(new THREE.SphereGeometry(12.2, 48, 32).rotateX(-Math.PI / 2), m); e.position.set(EYE[0] * k, EYE[1], EYE[2]); const lid = new THREE.Mesh(new THREE.SphereGeometry(12.6, 32, 16, 0, TAU, 0, Math.PI * 0.5), lidM); lid.position.copy(e.position); this.g.add(e, lid); e.lid = lid;
      for (let i = 0; i < 15; i++) { const a = (i / 14 - 0.5) * 2, px = EYE[0] * k + a * 10.2, py = 36 + 9.2 * Math.sqrt(1 - a * a * 0.9), h = 13.3, dx = px - EYE[0] * k, dy = py - EYE[1]; lash.push({ p: V(px, py, EYE[2] - Math.sqrt(h * h - dx * dx - dy * dy)), n: V(a * 0.5, 0.75, -1).normalize() }); }
      const b = tube([...Array(9)].map((_, i) => { const u = i / 8; return [k * (6.5 + u * 20), 57.5 + Math.sin(u * 2.7 + 0.25) * 2.6 - u * 1.4, -41.6 + u * u * 9.8]; }), 1.15, 9, 0x4a2c19); const bm = new THREE.Mesh(b, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); this.g.add(bm); return e; });
    this.g.add(makeHairs(lash, 2.9, 0x24140c, { r: 0.2, glow: 0x000000, speed: 0.1, sway: 0 }));
  }
  mouth() {
    const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 0.7 }), g = this.g; for (const up of [1, -1]) for (let i = up > 0 ? -3 : -2; i <= (up > 0 ? 3 : 2); i++) { const t = new THREE.Mesh(makeTooth(1.75), m); t.position.set(i * 2.95 * (up > 0 ? 1.06 : 0.84), MOUTH[1] + (up > 0 ? 8.2 - i * i * 0.15 : -7.4 + i * i * 0.3), -38.5 + i * i * 0.62); t.rotation.set(up > 0 ? Math.PI : 0, -i * 0.14, 0); t.scale.set(up > 0 ? 1 : 0.8, up > 0 ? 1.35 : 0.85, 0.6); g.add(t); }
    const q = new THREE.Mesh(paint(new THREE.SphereGeometry(1, 36, 24), 0xffffff), flesh({ col: 0xe07a78, vein: 0xa03038, glow: 0x3a0c0e, bump: 0.5, scale: 0.12, veins: 0.2, rough: 0.3 })); q.scale.set(9.2, 4, 13); q.position.set(0, -10.2, -30); g.add(q); const d = this.dark = new THREE.Mesh(new THREE.CircleGeometry(11.5, 40).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0x2a0709, fog: false })); d.position.set(0, -3, -21); g.add(d);
  }
  hair() {
    const r = this.R, top = (x, y, z) => { const d = ell(x, y, z, 0, 47, 9, 46.5, 48, 48) + noise3(x * 0.09, y * 0.05, z * 0.09) * 3.4 + noise3(x * 0.3, y * 0.06, z * 0.3) * 0.9; return cut(cut(d, ell(x, y, z, 0, 20, -52, 41, 50 + noise3(x * 0.16, 3, 1) * 7, 50), 4), ell(Math.abs(x), y, z, 50, 28, 2, 15, 19, 15), 3); };
    const s = new Shape((x, y, z) => cut(top(x, y, z), y - 6 - noise3(x * 0.2, 1, z * 0.2) * 6, 4), [-52, 0, -48], [52, 102, 62]), A = col(0x3b2113), B = col(0x6b3f22); const m = new THREE.Mesh(s.mesh(1.9, (c, x, y, z) => c.copy(A).lerp(B, clamp(0.5 + noise3(x * 0.45, y * 0.07, z * 0.45) * 0.7))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })); m.frustumCulled = false; this.g.add(m);
    // loose strands, combed down and forward from the crown
    const l = []; for (let i = 0; i < (this.game.gfx.low ? 900 : 3200); i++) { const a = r() * TAU, h = r() * 1.35 - 0.35, q = Math.sqrt(1 - Math.min(1, h * h)), d = V(Math.cos(a) * q, h, Math.sin(a) * q), c = V(0, 45, 9); let t = 70; for (let k = 0; k < 40; k++) { const v = s.d(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t); if (v < 0.1) break; t -= Math.max(0.3, v * 0.7); } if (t < 34) continue; const p = c.clone().addScaledVector(d, t - 1), flow = V(p.x * 0.4, -30, -14).addScaledVector(d, -V(p.x * 0.4, -30, -14).dot(d)).normalize(); l.push({ p, n: flow.addScaledVector(d, 0.1 + r() * 0.12).normalize() }); }
    this.g.add(makeHairs(l, 10, 0x5a341c, { r: 0.5, glow: 0x000000, speed: 1.1, sway: 0.05 }));
  }
  garden() {
    const g = new THREE.Group(), r = this.R, low = this.game.gfx.low; g.position.y = 22; this.g.add(g); const sky = new THREE.Mesh(new THREE.SphereGeometry(3600, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: V(-0.45, 0.62, -0.64).normalize() } }, vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 d; uniform vec3 sun; void main() { vec3 n = normalize(d); float h = clamp(n.y, 0.0, 1.0); vec3 c = mix(vec3(0.62, 0.80, 0.90), vec3(0.16, 0.42, 0.78), pow(h, 0.62)); c += vec3(1.0, 0.8, 0.5) * (pow(max(dot(n, sun), 0.0), 220.0) * 1.6 + pow(max(dot(n, sun), 0.0), 9.0) * 0.16); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); sky.renderOrder = -5; g.add(sky);
    this.sun = new THREE.DirectionalLight(0xfff0d6, 2.5); this.sun.position.set(-450, 620, -640); this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x7c8a52, 1.35); g.add(this.sun, this.hemi);
    const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; }, G0 = col(0x4f8a34), G1 = col(0x86b248);
    const gr = new THREE.PlaneGeometry(7000, 7000, 130, 130).rotateX(-Math.PI / 2), a = gr.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), q = Math.hypot(x, z); a.setY(i, noise3(x * 0.0016, 2, z * 0.0016) * 160 * ss(700, 2200, q) + ss(1500, 3400, q) * 260); } gr.computeVertexNormals(); put(paint(gr, (x, y, z) => new THREE.Color().copy(G0).lerp(G1, clamp(0.5 + noise3(x * 0.006, 1, z * 0.006) * 0.6 + noise3(x * 0.03, 4, z * 0.03) * 0.25))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 0, -450, 0);
    const n = low ? 2500 : 11000, gm = new THREE.InstancedMesh(paint(new THREE.ConeGeometry(2.6, 34, 3, 1).translate(0, 15, 0), (x, y) => new THREE.Color(0x3f7a2a).lerp(new THREE.Color(0xa6cf5a), clamp(y / 32))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const q = 30 + Math.pow(r(), 0.7) * 1300, t = r() * TAU; o.position.set(Math.cos(t) * q, -450, Math.sin(t) * q); o.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7); o.scale.setScalar(0.6 + r() * 0.8); o.updateMatrix(); gm.setMatrixAt(i, o.matrix); } gm.frustumCulled = false; g.add(gm);
    const bark = new THREE.MeshStandardMaterial({ color: 0x6d4a30, roughness: 1 }), leaf = [0x3f7d35, 0x5d9a3c, 0x7fae45].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })), blob = new THREE.IcosahedronGeometry(1, 5), b = blob.attributes.position; for (let i = 0; i < b.count; i++) { const q = 1 + noise3(b.getX(i) * 2.4, b.getY(i) * 2.4, b.getZ(i) * 2.4) * 0.22 + noise3(b.getX(i) * 9, b.getY(i) * 9, b.getZ(i) * 9) * 0.05; b.setXYZ(i, b.getX(i) * q, b.getY(i) * q, b.getZ(i) * q); } { const nn = blob.attributes.normal, F = (d) => 1 + noise3(d.x * 2.4, d.y * 2.4, d.z * 2.4) * 0.22 + noise3(d.x * 9, d.y * 9, d.z * 9) * 0.05, a1 = V(), b1 = V(), c1 = V(), d1 = V(), e1 = V(); for (let i = 0; i < b.count; i++) { d1.fromBufferAttribute(b, i).normalize(); Math.abs(d1.y) < 0.9 ? a1.set(d1.z, 0, -d1.x).normalize() : a1.set(0, d1.z, -d1.y).normalize(); b1.crossVectors(d1, a1); const at = (o, u, v) => { o.copy(d1).addScaledVector(a1, u).addScaledVector(b1, v).normalize(); return o.multiplyScalar(F(o)); }; at(c1, 0.03, 0).sub(at(e1, -0.03, 0)); const f1 = at(V(), 0, 0.03).sub(at(V(), 0, -0.03)); c1.cross(f1).normalize(); if (c1.dot(d1) < 0) c1.negate(); nn.setXYZ(i, c1.x, c1.y, c1.z); } }
    for (const [x, z, s] of [[-900, 900, 1.2], [760, 1150, 1.5], [1500, 500, 1.1], [-1650, 300, 1.4], [250, 1900, 1.7], [-520, 2000, 1.3], [1300, -1500, 1.4], [-1200, -1300, 1.2], [200, -2100, 1.5]]) { put(new THREE.CylinderGeometry(34 * s, 52 * s, 520 * s, 12), bark, x, -450 + 250 * s, z); for (let i = 0; i < 7; i++) { const t = i * 2.4, m = put(blob, leaf[i % 3], x + Math.cos(t) * 170 * s * (i ? 1 : 0), -450 + (620 + (i % 3) * 110) * s, z + Math.sin(t) * 170 * s * (i ? 1 : 0)); m.scale.setScalar((190 - i * 8) * s); m.rotation.y = i; } }
    const pet = [0xffd84a, 0xf07aa8, 0xffffff, 0xb48af0], st = new THREE.MeshStandardMaterial({ color: 0x4c8a34, roughness: 1 }), pg = new THREE.SphereGeometry(1, 14, 10), cg = new THREE.CylinderGeometry(1.6, 2, 70, 6), core = new THREE.MeshStandardMaterial({ color: 0xc9861c, roughness: 0.8 }), pm = pet.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })); for (let i = 0; i < 26; i++) { const q = 130 + r() * 560, t = r() * TAU, x = Math.cos(t) * q, z = Math.sin(t) * q; put(cg, st, x, -416, z); put(pg, core, x, -378, z).scale.set(5, 4, 5); for (let k = 0; k < 6; k++) { const m = put(pg, pm[i % 4], x + Math.cos(k * TAU / 6) * 9, -379, z + Math.sin(k * TAU / 6) * 9); m.scale.set(7, 2, 4.4); m.rotation.y = -k * TAU / 6; } }
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x9fb4c8, emissiveIntensity: 0.35, fog: false }); this.cloud = []; for (const [x, y, z, s] of [[-1500, 1150, 2300, 1.3], [900, 1400, 2500, 1.6], [2300, 1000, 900, 1.2], [-2400, 1300, -600, 1.4], [600, 1300, -2600, 1.5]]) for (let i = 0; i < 6; i++) { const m = put(blob, cm, x + (i - 2.5) * 150 * s, y + (i % 2) * 45 * s, z + (i % 3) * 50); m.scale.set(170 * s, (78 + (i % 3) * 26) * s, 120 * s); }
  }
  clear(p) { return p; }
  near(p) { let b = null; for (const L of this.lanes) { const n = L.near(p); if (!b || n.d < b.d) b = { ...n, L }; } return b; }
  // the kid breathes in: a soft pull close to each way in
  flow(n) { const e = this.game.pl.size > 2 ? 0 : clamp(1 - n.d / 9) * ss(30, 8, n.L.len - n.s); return n.L.dir(n.s).clone().multiplyScalar(e * (2.2 + 1.6 * Math.sin(U.uT.value * 0.9))); }
  update(dt, pl) {
    const t = U.uT.value, p = pl.pos, small = pl.size < 2; this.lastNear = this.near(p);
    // the eyes follow the ship, and blink
    const look = this.lookAt || (this.lookAt = V(0, 30, -300)); T1.copy(p); if (Math.abs(T1.y) > 450) T1.set(40, 20, -300); if (T1.z > -48) T1.z = -48; look.lerp(T1, 1 - Math.exp(-dt * 6)); const w = t % 4.3, shut = Math.max(0, 1 - Math.abs(w - 0.12) / 0.12); this.eye.forEach((e, i) => { const k = i ? 1 : -1, d = T2.copy(look).sub(e.position), y = clamp(Math.atan2(-d.x, -d.z), -0.5, 0.5), q = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.4, 0.35); e.rotation.set(q, y, 0, 'YXZ'); e.lid.rotation.x = 0.2 - 1.35 * shut + (1 - shut) * 0.28 - q * 0.3 * (1 - shut); });
    for (const L of this.lanes) { L.mark.material.opacity = L.gate.to !== 'mouth' && !small ? 0.3 + 0.15 * Math.sin(t * 3) : small ? (0.18 + 0.1 * Math.sin(t * 3)) * ss(14, 34, L.mark.position.distanceTo(p)) : 0; }
    if (small) { const n = this.lastNear, s = Math.min(n.L.len - 1, n.s + 7 + n.d * 0.4); this.guide.material.opacity = 0.9; n.L.at(s, 0, 0, T1); this.guide.position.lerp(T1, 1 - Math.exp(-dt * 4)); this.guide.scale.setScalar(1.1 + 0.3 * Math.sin(t * 6) + this.guide.position.distanceTo(p) * 0.02); } else this.guide.material.opacity = 0;
    { const w = this.wave = Math.max(0, this.wave - dt), k = ss(0, 1.2, 9 - w) * ss(0, 1.2, w); this.arm.rotation.set(0, 0, k * (2.75 + Math.sin(t * 7) * 0.32)); }
    const m = this.game.morph; this.trail.forEach((s, i) => { if (!m) { s.material.opacity = 0; return; } const k = (m.t / m.T * 1.6 + i / 40) % 1; s.position.copy(p).addScaledVector(s.v, pl.size * (4.2 - 3.4 * k)); s.scale.setScalar(pl.size * (0.25 + 0.5 * k)); s.material.opacity = Math.sin(k * Math.PI) * 0.9; });
  }
  dispose() { this.g.traverse((o) => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); o.material?.dispose?.(); }); }
}
