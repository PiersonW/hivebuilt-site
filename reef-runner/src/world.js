// The map: Turtle Island (seen from above it's a sea turtle: shell, head, flippers, tail) and the sea floor
// round it. Heights are worked out once at the start and kept in a grid. x = east, z = south, y = up, sea level = 0.
import * as THREE from 'three';
import { clamp, lerp, ss, noise, fbm } from './util.js?v=20b07e5';

export const HALF = 900, CELL = 1.5, N = 1200;           // the map is 1800 m across
export const H = new Float32Array((N + 1) * (N + 1)), REEF = new Uint8Array((N + 1) * (N + 1));

export const PLACES = [
  { id: 'lagoon', name: 'Turtle Lagoon', x: 250, z: 85, r: 95 },
  { id: 'gardens', name: 'Coral Gardens', x: 450, z: 60, r: 110 },
  { id: 'canyon', name: 'Coral Canyon', x: 335, z: -340, r: 150 },
  { id: 'hole', name: 'The Great Blue Hole', x: 570, z: -170, r: 62 },
  { id: 'city', name: 'The Sunken City', x: 10, z: -560, r: 100 },
  { id: 'galleon', name: 'Wreck of the Golden Turtle', x: 440, z: 350, r: 80 },
  { id: 'plane', name: 'The Lost Seaplane', x: 205, z: 470, r: 55 },
  { id: 'kelp', name: 'Kelp Forest', x: -70, z: 480, r: 105 },
  { id: 'freighter', name: 'The Rusty Freighter', x: -400, z: 380, r: 80 },
  { id: 'surf', name: 'Thunder Bay', x: -285, z: 90, r: 95 },
  { id: 'abyss', name: 'The Abyss', x: -560, z: -330, r: 170 },
  { id: 'jelly', name: 'Jellyfish Drift', x: 690, z: 170, r: 95 },
];
export const MERMAID = { x: -130, z: -690, r: 70, y: -38 };          // not on the map: you have to find it
export const place = (id) => PLACES.find((p) => p.id === id);

// ---- the race channels ----
const closed = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
export const CANYON = closed([[235, -10, -300], [262, -11, -375], [225, -12, -430], [285, -13, -470], [345, -11, -425], [372, -12, -468], [430, -13, -440], [418, -11, -370], [468, -12, -325], [425, -11, -262], [362, -10, -290], [340, -12, -345], [300, -11, -290], [268, -10, -245]]);
const canyonPts = CANYON.getSpacedPoints(520);

// how far from an ellipse (roughly; negative inside)
function ell(x, z, cx, cz, rx, rz, rot = 0) {
  x -= cx; z -= cz; if (rot) { const c = Math.cos(rot), s = Math.sin(rot); const t = x * c + z * s; z = -x * s + z * c; x = t; }
  const a = Math.hypot(x / rx, z / rz), b = Math.hypot(x / (rx * rx), z / (rz * rz)); return b < 1e-6 ? -Math.min(rx, rz) : a * (a - 1) / b;
}
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
export function shore(x, z) {          // distance to the coast: negative on land
  const wx = x + noise(x * 0.016, z * 0.016) * 15 + noise(x * 0.06, z * 0.06) * 3, wz = z + noise(x * 0.016 + 40, z * 0.016) * 15 + noise(x * 0.06 + 9, z * 0.06) * 3;
  let d = ell(wx, wz, 0, 0, 172, 222); const ax = Math.abs(wx);
  d = smin(d, ell(wx, wz, 0, -292, 56, 76), 34);                    // head
  d = smin(d, ell(ax, wz, 258, -98, 146, 40, 0.5), 30);             // front flippers
  d = smin(d, ell(ax, wz, 172, 226, 78, 34, 0.72), 26);             // back flippers
  d = smin(d, ell(wx, wz, 0, 262, 20, 52), 20);                     // tail
  return d;
}
const PROFILE = [[0, 0], [12, -1.5], [45, -4.6], [110, -9], [165, -14], [225, -31], [300, -46], [500, -57], [900, -66]];
function off(d) { for (let i = 1; i < PROFILE.length; i++) if (d < PROFILE[i][0]) { const [a, p] = PROFILE[i - 1], [b, q] = PROFILE[i]; return lerp(p, q, (d - a) / (b - a)); } return -66; }
const near = (x, z, p, r0, r1) => 1 - ss(r0, r1, Math.hypot(x - p.x, z - p.z));

const bay = place('surf'), hole = place('hole'), abyss = place('abyss');
function make(x, z) {
  const d = shore(x, z); let h, reef = 0;
  if (d < 0) {
    const t = -d; h = t < 24 ? t * 0.105 : 2.52 + ss(24, 80, t) * 4 + (t - 24) * 0.012;
    const k = Math.hypot(x / 172, z / 222), dome = Math.max(0, 1 - k * k);
    if (dome > 0) {   // the shell: a steep green mountain with the plates of a turtle's shell
      const gx = x / 62, gz = z / 62, q = gx * 1.1547, a = Math.round(q), b = Math.round(gz - q * 0.5); let m1 = 9, m2 = 9;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const cx = (a + i) / 1.1547, cz = b + j + (a + i) * 0.5, e = Math.hypot(gx - cx, gz - cz); if (e < m1) { m2 = m1; m1 = e; } else if (e < m2) m2 = e; }
      const plate = ss(0, 0.32, m2 - m1);
      h += 74 * dome ** 1.35 * (0.74 + 0.26 * plate) + fbm(x * 0.02, z * 0.02, 4) * 14 * ss(0, 0.5, dome);
    }
    h += fbm(x * 0.045, z * 0.045, 3) * 2.2 * ss(18, 60, t);
    // Turtle Beach: a wide flat cove for the dock and the dive shop
    { const m = near(x, z, { x: 152, z: 78 }, 34, 66); if (m > 0) h = lerp(h, Math.min(h, Math.min(t * 0.095, 1.75 + (t - 18) * 0.02) + noise(x * 0.12, z * 0.12) * 0.12 * ss(4, 14, t)), m); }
  } else {
    const ds = d + fbm(x * 0.009, z * 0.009, 3) * 70 * ss(20, 90, d);
    h = off(Math.max(0, ds)); const deep = ss(-14, -34, h);
    reef = ss(28, 55, d) * (1 - deep * 0.72) * ss(-0.28, 0.12, fbm(x * 0.022 + 5, z * 0.022, 3));
    h += fbm(x * 0.03, z * 0.03, 4) * 3.4 * ss(15, 70, d) + reef * (Math.abs(noise(x * 0.09, z * 0.09)) * 1.8 + noise(x * 0.23, z * 0.23) * 0.55) * (1 - deep);
    h += noise(x * 0.012 + 80, z * 0.012) * 5 * deep;
    h = Math.min(h, -Math.min(d * 0.1, 1.2));

    // Thunder Bay: a long even slope the swell can break on
    let m = ss(78, 60, Math.abs(z - bay.z)) * ss(-560, -430, x) * ss(-100, -180, x);
    if (m > 0) { const D = Math.max(0, -158 - x); h = lerp(h, Math.max(-14, -D * 0.05 - 0.12) + noise(x * 0.05, z * 0.05) * 0.25, m); reef *= 1 - m * 0.97; }
    // the lagoon: calm, sandy, with coral heads
    m = near(x, z, place('lagoon'), 45, 105); if (m > 0) { h = lerp(h, Math.max(h, -6.5) + fbm(x * 0.05, z * 0.05, 3), m * 0.9); reef = Math.max(reef, m * ss(0.12, 0.3, fbm(x * 0.045, z * 0.045, 3)) * 0.95) * (0.35 + 0.65 * ss(0.05, 0.22, fbm(x * 0.045, z * 0.045, 3))); }
    // Coral Gardens: a thick reef with sandy lanes
    m = near(x, z, place('gardens'), 70, 135); if (m > 0) { const lane = ss(0.03, 0.12, Math.abs(noise(x * 0.024 + 3, z * 0.024))); h = lerp(h, -13.5 + lane * 4.5 + noise(x * 0.11, z * 0.11) * 1.3 + fbm(x * 0.03, z * 0.03, 2) * 3, m); reef = lerp(reef, lane, m); }
    // Coral Canyon: a high reef with a winding channel cut through it
    const c = place('canyon'); m = near(x, z, c, 135, 185);
    if (m > 0) {
      let best = 1e9, bi = 0; for (let i = 0; i < canyonPts.length; i += 6) { const p = canyonPts[i], e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < best) { best = e; bi = i; } }
      for (let i = bi - 6; i <= bi + 6; i++) { const p = canyonPts[(i + 520) % 520], e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < best) best = e; }
      const dd = Math.sqrt(best) + noise(x * 0.12, z * 0.12) * 1.6, wall = ss(5.2, 9.6, dd), top = -4.6 + fbm(x * 0.04, z * 0.04, 3) * 3.4 + noise(x * 0.19, z * 0.19) * 0.7;
      h = lerp(h, lerp(-15.5 + noise(x * 0.07, z * 0.07) * 0.7, top, wall), m); reef = lerp(reef, ss(4.5, 7, dd), m);
    }
    // the Great Blue Hole: a shallow ring reef round a shaft straight down
    { const r = Math.hypot(x - hole.x, z - hole.z) + noise(x * 0.06, z * 0.06) * 4; m = 1 - ss(78, 125, r); if (m > 0) { h = lerp(h, -4.6 + noise(x * 0.09, z * 0.09) * 1.1, m); reef = lerp(reef, ss(36, 42, r) * 0.95, m); } const s = 1 - ss(30, 41, r); if (s > 0) h = lerp(h, -64 + r * 0.12, s); }
    // flat beds for the wrecks, the city and the kelp
    for (const [id, y, a, b, k] of [['galleon', -25, 40, 95, 0.12], ['city', -24, 70, 125, 0.18], ['plane', -17, 26, 70, 0.3], ['kelp', -18.5, 85, 140, 0.1], ['freighter', -29, 48, 105, 0.1]]) { m = near(x, z, place(id), a, b); if (m > 0) { h = lerp(h, y + fbm(x * 0.04, z * 0.04, 3) * 1.6, m); reef *= lerp(1, k, m); } }
    m = near(x, z, MERMAID, 58, 112); if (m > 0) { h = lerp(h, MERMAID.y + fbm(x * 0.05, z * 0.05, 3) * 1.4, m); reef = lerp(reef, 0.45 * ss(26, 44, Math.hypot(x - MERMAID.x, z - MERMAID.z)), m); }
    // the Abyss
    { const r = Math.hypot((x - abyss.x) * 0.8, (z - abyss.z) * 1.15) + fbm(x * 0.02, z * 0.02, 3) * 34; const s = 1 - ss(60, 150, r); if (s > 0) { h = lerp(h, -104 + noise(x * 0.05, z * 0.05) * 4, s); reef *= 1 - s; } }
    // never let the floor come out of the water away from the beach
    h = Math.min(h, d > 40 ? -2 : h);
  }
  return [h, clamp(reef)];
}
export async function buildWorld(tick) {
  for (let j = 0; j <= N; j++) { const z = j * CELL - HALF;
    for (let i = 0; i <= N; i++) { const r = make(i * CELL - HALF, z), k = j * (N + 1) + i; H[k] = r[0]; REEF[k] = r[1] * 255; }
    if (j % 60 === 0) await tick(j / N); }
}
export function hAt(x, z) {
  const u = clamp((x + HALF) / CELL, 0, N - 0.001), v = clamp((z + HALF) / CELL, 0, N - 0.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (N + 1) + i;
  const p = H[k], q = H[k + 1], r = H[k + N + 1], s = H[k + N + 2]; return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}
export function reefAt(x, z) { const i = clamp((x + HALF) / CELL | 0, 0, N), j = clamp((z + HALF) / CELL | 0, 0, N); return REEF[j * (N + 1) + i] / 255; }
export function nAt(x, z, out, e = 1.2) { return out.set(hAt(x - e, z) - hAt(x + e, z), 2 * e, hAt(x, z - e) - hAt(x, z + e)).normalize(); }
// the grid as a picture for the shaders: red = height, green = how much reef
export function heightTexture() {
  const n = N / 2, a = new Uint16Array(n * n * 2), f = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * 2 + 1) * (N + 1) + i * 2 + 1; a[(j * n + i) * 2] = f(H[k]); a[(j * n + i) * 2 + 1] = f(REEF[k] / 255); }
  const t = new THREE.DataTexture(a, n, n, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---- solid things (wrecks, big rocks, posts): balls and turned boxes ----
const grid = new Map(), key = (x, z) => (Math.floor(x / 12) + 500) * 2000 + Math.floor(z / 12) + 500;
function add(o, r) { for (let x = Math.floor((o.x - r) / 12); x <= Math.floor((o.x + r) / 12); x++) for (let z = Math.floor((o.z - r) / 12); z <= Math.floor((o.z + r) / 12); z++) { const k = (x + 500) * 2000 + z + 500; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); } return o; }
export const solidBall = (x, y, z, r) => add({ x, y, z, r }, r);
// centre, half sizes and a rotation (Matrix4 with no scale)
export function solidBox(m, hx, hy, hz) { const inv = m.clone().invert(), e = m.elements; return add({ box: true, m: m.clone(), inv, hx, hy, hz, x: e[12], y: e[13], z: e[14] }, Math.hypot(hx, hy, hz)); }
const L = new THREE.Vector3(), Q = new THREE.Vector3();
// push a ball (p, r) out of anything solid; returns how hard it was pushed; `n` receives the direction
export function pushOut(p, r, n) {
  let hit = 0; const l = grid.get(key(p.x, p.z));
  if (l) for (const o of l) {
    if (!o.box) { const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz), q = o.r + r; if (d < q && d > 1e-4) { const k = (q - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; hit = Math.max(hit, q - d); if (n) n.set(dx / d, dy / d, dz / d); } continue; }
    L.copy(p).applyMatrix4(o.inv); if (Math.abs(L.x) > o.hx + r || Math.abs(L.y) > o.hy + r || Math.abs(L.z) > o.hz + r) continue;
    Q.set(clamp(L.x, -o.hx, o.hx), clamp(L.y, -o.hy, o.hy), clamp(L.z, -o.hz, o.hz)); let d = Q.distanceTo(L);
    if (d > 1e-4) { if (d >= r) continue; const k = (r - d) / d; hit = Math.max(hit, r - d); L.x += (L.x - Q.x) * k; L.y += (L.y - Q.y) * k; L.z += (L.z - Q.z) * k; }
    else { const a = o.hx - Math.abs(L.x), b = o.hy - Math.abs(L.y), c = o.hz - Math.abs(L.z); hit = 1; if (a < b && a < c) L.x = Math.sign(L.x || 1) * (o.hx + r); else if (b < c) L.y = Math.sign(L.y || 1) * (o.hy + r); else L.z = Math.sign(L.z || 1) * (o.hz + r); }
    Q.copy(L).applyMatrix4(o.m); if (n) n.copy(Q).sub(p).normalize(); p.copy(Q);
  }
  return hit;
}
export function floorTop(x, z, y) {   // the highest thing you can stand on under height y (dock, sand)
  let h = hAt(x, z); const l = grid.get(key(x, z));
  if (l) for (const o of l) if (o.box && o.floor) { L.set(x, o.y, z).applyMatrix4(o.inv); if (Math.abs(L.x) < o.hx && Math.abs(L.z) < o.hz && o.y + o.hy < y + 0.6) h = Math.max(h, o.y + o.hy); }
  return h;
}
