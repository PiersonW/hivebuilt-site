// The vehicle models, built in code from rounded boxes (no downloads). Each faces +z with its origin on
// the ground between the axles; `parts` gives main.js / vehicles.js what moves: wheels (spin, front ones
// steer), the body (leans), brake lights, the light bar, and extras (dump bed, ladder, stop arm, trailer).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Shell, Canopy, mirrors, wheelGeo, sheet, curve } from './carbody.js?v=569453b';
import * as machines from './machines.js?v=569453b';

// ---------- models
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...o });
const paintMat = (color) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }); m.userData.paint = true; return m; };
const GLASS = new THREE.MeshPhysicalMaterial({ color: 0x0b1015, roughness: 0.03, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.02, reflectivity: 0.9 });
const BLACK = mat(0x111214, { roughness: 0.6, metalness: 0.1 });
const SEAM = mat(0x08090a, { roughness: 0.9, metalness: 0 });
const UNDER = mat(0x0c0d0e, { roughness: 0.95, metalness: 0 });
const LENS = new THREE.MeshPhysicalMaterial({ color: 0x1a1d21, roughness: 0.08, metalness: 0.6, clearcoat: 1 });
const CHROME = mat(0xe4e7ea, { roughness: 0.09, metalness: 1 });
const TIRE = mat(0x141415, { roughness: 0.92, metalness: 0 });
const RIM = mat(0xb4b9bf, { roughness: 0.22, metalness: 0.95 });
const HUB = mat(0x24272b, { roughness: 0.45, metalness: 0.7 });

function rbox(w, h, d, r, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function bx(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function textPanel(text, w, h, fg, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = fg; g.font = `900 ${Math.round(c.height * 0.72)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4 }));
}
/** Put a text panel on both sides of a vehicle at (z, y). */
function sideText(group, text, halfW, y, z, w, h, fg, bg) {
  const l = textPanel(text, w, h, fg, bg); l.position.set(halfW + 0.01, y, z); l.rotation.y = Math.PI / 2; group.add(l);
  const r = textPanel(text, w, h, fg, bg); r.position.set(-halfW - 0.01, y, z); r.rotation.y = -Math.PI / 2; group.add(r);
}

const strip3 = (list) => mergeGeometries(list.map((g) => g.index ? g.toNonIndexed() : g));
function wheel(R, W, x, z, front, style = R > 0.8 && W > 0.8 ? 'off' : R >= 0.52 ? 'truck' : R >= 0.45 && W > 0.35 ? 'off' : 'alloy') {
  const pivot = new THREE.Group(); pivot.position.set(x, R, z);
  const spin = new THREE.Group(); pivot.add(spin);
  const G = wheelGeo(R, W, style, strip3);
  for (const [g, m] of [[G.tyre, TIRE], [G.rim, RIM], [G.dark, HUB]]) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; spin.add(o); }
  return { pivot, spin, R, front };
}

let lastHead = null;      // the headlights' material of the model being built (parts.head)
function lightsFront(group, halfW, y, z, size = 0.32) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.2 });
  lastHead = m;
  for (const s of [1, -1]) group.add(bx(size, size * 0.55, 0.08, m, s * (halfW - size * 0.9), y, z));
  return m;
}
function lightsRear(group, halfW, y, z, size = 0.36) {
  const m = new THREE.MeshStandardMaterial({ color: 0x7a0b0b, emissive: 0xff1a1a, emissiveIntensity: 0.35 });
  for (const s of [1, -1]) group.add(bx(size, size * 0.5, 0.08, m, s * (halfW - size * 0.8), y, z));
  return m;
}
const add = (g, list) => { for (const m of list) g.add(m); };
const headMat = () => (lastHead = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.2, roughness: 0.1 }));
const tailMat = () => new THREE.MeshStandardMaterial({ color: 0x7a0b0b, emissive: 0xff1a1a, emissiveIntensity: 0.35, roughness: 0.12 });
const KIT = { mat, headMat, tailMat, wheel, textPanel, BLACK, CHROME, GLASS, SEAM, RIM };      // for machines.js
const PLATE = mat(0xe9edf0, { roughness: 0.5, metalness: 0.2 });
/** Bars across a grille. */
function grille(body, sh, w, y0, y1, n, m = CHROME, back = SEAM, out = 0.01) { add(body, sh.front(back, w, y0, y1, out, { round: 0.05 })); for (let k = 0; k < n; k++) { const y = y0 + (y1 - y0) * (k + 0.5) / n; add(body, sh.front(m, w * 0.96, y - 0.009, y + 0.009, out + 0.012, { nv: 1 })); } }
/** A headlight: dark housing, two round lamps and a bright strip. u: how far round from the middle of the nose. */
function eyes(body, sh, u0, u1, y0, y1, r) { const H = headMat(); add(body, sh.patch(LENS, u0, u1, y0, y1, 0.012, { round: 0.05 })); add(body, sh.patch(H, u0 + 0.03, u1 - 0.03, y0 + 0.018, y0 + 0.034, 0.02, { nv: 1 })); const y = (y0 + y1) / 2 + 0.012; for (const k of [0.3, 0.66]) add(body, sh.lamp(H, u0 + (u1 - u0) * k, y, r, 0.014)); return H; }
function tails(body, sh, u0, u1, y0, y1, o = {}) { const T = tailMat(); add(body, sh.rear(LENS, u0 - 0.015, u1 + 0.015, y0 - 0.015, y1 + 0.015, 0.008, { round: 0.04 })); add(body, sh.rear(T, u0, u1, y0, y1, 0.016, { round: 0.03, ...o })); return T; }
function plate(body, y, z, s) { body.add(rbox(0.36, 0.17, 0.02, 0.008, PLATE, 0, y, z)); }
/** The cab of a big truck: a boxy shell with a windscreen, side windows, doors, a grille and mirrors. */
function truckCab(body, p, { w, l, z, y0, y1, wheels = [], glassY = y0 + (y1 - y0) * 0.5, topPaint = p, grilleH = 0.5, sideGlass = 0.62, n = 9, lights = true, mirror = 1.4, noGrille = false }) {
  const sh = new Shell({ L: l, W: w, n, top: [[-l / 2, y1], [l / 2 - 0.3, y1], [l / 2, y1 - 0.12]], bot: y0, z, wheels, tuck: 0.02, inset: 0.12, crown: 0.06, edge: 0.12, lift: 0 });
  add(body, sh.body(p, { dark: UNDER })); const f = z + l / 2, r = z - l / 2;
  add(body, sh.front(GLASS, w / 2 - 0.16, glassY, y1 - 0.2, 0.012, { round: 0.1, nv: 6 })); add(body, sh.side(GLASS, f - 0.32, f - 0.32 - l * sideGlass * 0.72, glassY, y1 - 0.22, 0.012, { round: 0.1 }));
  add(body, sh.front(SEAM, w / 2 - 0.12, glassY - 0.05, glassY, 0.014, { nv: 1 })); add(body, sh.door(SEAM, CHROME, f - 0.22, f - 0.32 - l * sideGlass * 0.72 - 0.08, y0 + 0.1, y1 - 0.16));
  for (const s of [1, -1]) { const m = rbox(0.12, 0.42, 0.2, 0.05, BLACK, s * (w / 2 + 0.24), glassY + 0.28, f - 0.18); body.add(m, bx(0.24, 0.03, 0.03, BLACK, s * (w / 2 + 0.1), glassY + 0.46, f - 0.2), bx(0.24, 0.03, 0.03, BLACK, s * (w / 2 + 0.1), glassY + 0.1, f - 0.2)); body.add(bx(0.12, 0.05, 0.5, CHROME, s * (w / 2 - 0.02), y0 - 0.02, f - 0.75)); const wp = bx(0.5, 0.02, 0.02, SEAM, s * 0.42 * w / 2, glassY + 0.1, f + 0.02); wp.rotation.z = s * 0.25; body.add(wp); }
  if (!noGrille) grille(body, sh, w * 0.3, glassY - 0.22 - grilleH, glassY - 0.2, 6);
  if (lights) { const H = headMat(), y = y0 + 0.28; add(body, sh.patch(LENS, w * 0.31, w * 0.31 + 0.42, y - 0.12, y + 0.12, 0.012, { round: 0.06 })); add(body, sh.lamp(H, w * 0.31 + 0.13, y, 0.085, 0.014)); add(body, sh.lamp(H, w * 0.31 + 0.3, y, 0.07, 0.014)); }
  const am = AMBER; for (let k = -2; k <= 2; k++) body.add(rbox(0.14, 0.05, 0.08, 0.02, am, k * w * 0.18, y1 + 0.02, f - 0.24));
  return sh;
}
const AMBER = new THREE.MeshStandardMaterial({ color: 0xffa000, emissive: 0xff8a00, emissiveIntensity: 0.7, roughness: 0.25 });

/** Red/blue light bar on a roof; returns the two light materials for flashing. */
function lightBar(group, w, y, z, colors = [0xff2020, 0x2050ff]) {
  group.add(bx(w, 0.1, 0.36, BLACK, 0, y, z));
  const a = new THREE.MeshStandardMaterial({ color: colors[0], emissive: colors[0], emissiveIntensity: 0.15, roughness: 0.2 });
  const b = new THREE.MeshStandardMaterial({ color: colors[1], emissive: colors[1], emissiveIntensity: 0.15, roughness: 0.2 });
  group.add(rbox(w / 2 - 0.05, 0.18, 0.3, 0.06, a, w / 4, y + 0.13, z));
  group.add(rbox(w / 2 - 0.05, 0.18, 0.3, 0.06, b, -w / 4, y + 0.13, z));
  return [a, b];
}

// Cars of one kind share their shapes: the first one is built, the rest are copies with their own paint, lamps and
// moving parts (a car gets its own shape when it's dented). Without this a town of cars takes over 100 MB, too much for an Xbox.
const MADE = new Map(), ANY = 0x123456;
export function buildModel(type, color, num) {
  if (type === 'derby' || (type === 'monster' && color != null)) return makeModel(type, color, num);        // (each has its own number or flames painted on)
  const key = type + (color == null ? '' : '*'); let T = MADE.get(key);
  if (!T) {
    MADE.set(key, T = makeModel(type, color == null ? undefined : ANY));
    for (const r of [T.root, T.trailer && T.trailer.group]) if (r) r.traverse((o) => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.geometry.userData.shared = true; } });
  }
  const objs = new Map(), mats = new Map(), own = new Set();
  const lamps = (v) => { if (!v) return; if (v.isMaterial) own.add(v); else if (Array.isArray(v)) v.forEach(lamps); };
  for (const k in T) lamps(T[k]); if (T.trailer) lamps(T.trailer.brake); for (const o of [T.load, T.bucketLoad]) if (o) own.add(o.material);
  const mine = (m) => {
    if (!mats.has(m)) { const any = color != null && m.color && m.color.getHex() === ANY; if (own.has(m) || m.userData.paint || any) { const c = m.clone(); if (any) c.color.set(color); mats.set(m, c); } else mats.set(m, m); }
    return mats.get(m);
  };
  const copy = (r) => { const c = r.clone(true), A = [], B = []; r.traverse((o) => A.push(o)); c.traverse((o) => B.push(o)); A.forEach((o, i) => { objs.set(o, B[i]); if (o.material) B[i].material = Array.isArray(o.material) ? o.material.map(mine) : mine(o.material); }); };
  copy(T.root); if (T.trailer) copy(T.trailer.group);
  const map = (v) => !v || typeof v !== 'object' ? v : v.isObject3D ? objs.get(v) || v : v.isMaterial ? mine(v) : Array.isArray(v) ? v.map(map) : typeof v.clone === 'function' ? v.clone() : Object.fromEntries(Object.entries(v).map(([k, q]) => [k, map(q)]));
  return map(T);
}
function makeModel(type, color, num) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const wheels = [];
  const parts = { root, body, wheels, bar: null, brake: null };
  lastHead = null;

  if (type === 'sports') {
    const p = paintMat(color ?? 0xffc300), A = [[1.38, 0.36], [-1.3, 0.36]];
    const sh = new Shell({ L: 4.4, W: 1.95, n: 4, top: [[-2.2, 0.86], [-1.7, 0.95], [-0.9, 0.93], [0.4, 0.86], [1.2, 0.79], [1.85, 0.66], [2.2, 0.52]], bot: 0.2, wheels: A, tuck: 0.09, inset: 0.13, edge: 0.34, crown: 0.06, dome: 0.03 });
    add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-1.75, 0.94], [-1.2, 1.09], [-0.6, 1.2], [-0.2, 1.215], [0.12, 1.17], [0.95, 0.8]], lean: 0.42, margin: 0.1, bow: 0.16, r: 0.12 });
    add(body, cn.build(GLASS, p, SEAM, { zf: 0.08, zr: -0.62, b: [-0.55], c: 0.1, solid: -0.95 }));
    add(body, sh.door(SEAM, SEAM, 0.72, -0.55)); add(body, sh.side(SEAM, -0.62, -0.98, 0.42, (k) => 0.74 - k * 0.12, 0.008, { round: 0.05 }));      // the air scoops behind the doors
    add(body, sh.side(BLACK, 0.95, -0.88, 0.19, 0.25, 0.03, {}));                                  // side skirts
    for (const k of [0, 1, 2, 3]) add(body, cn.strip(SEAM, -1.62 + k * 0.17, -1.55 + k * 0.17, -0.36, 0.36, 0.014, 1, 8, false));        // vents over the engine
    add(body, sh.front(SEAM, 0.5, 0.24, 0.4, 0.008, { round: 0.06 })); add(body, sh.patch(SEAM, 0.6, 0.98, 0.25, 0.42, 0.008, { round: 0.05 })); add(body, sh.front(BLACK, 1.05, 0.18, 0.205, 0.03, { nv: 1 }));
    eyes(body, sh, 0.62, 1.22, 0.47, 0.575, 0.035);
    parts.brake = tails(body, sh, 0.32, 1.1, 0.7, 0.755); add(body, sh.back(BLACK, 0.9, 0.24, 0.44, 0.01, { round: 0.04 })); add(body, sh.back(SEAM, 0.3, 0.52, 0.66, 0.008, { round: 0.03 })); plate(body, 0.59, -2.215);
    body.add(rbox(1.72, 0.035, 0.3, 0.015, p, 0, 1.13, -2.02)); for (const s of [0.68, -0.68]) body.add(bx(0.04, 0.2, 0.14, BLACK, s, 1.02, -1.98));
    for (const s of [0.42, -0.42, 0.55, -0.55]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 18, 1).rotateX(Math.PI / 2), CHROME); ex.position.set(s, 0.35, -2.2); body.add(ex); const e2 = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16).rotateY(Math.PI), SEAM); e2.position.set(s, 0.35, -2.283); body.add(e2); }
    add(body, mirrors(p, CHROME, 0.86, 0.97, 0.52, 0.85));
    for (const [x, z] of [[0.835, 1.38], [-0.835, 1.38], [0.835, -1.3], [-0.835, -1.3]]) wheels.push(wheel(0.36, 0.3, x, z, z > 0));
  } else if (type === 'pickup') {
    const p = paintMat(color ?? 0x2f6db5), A = [[1.85, 0.48], [-1.75, 0.48]];
    const sh = new Shell({ L: 5.7, W: 2.05, n: 7, top: [[-2.85, 1.3], [-0.5, 1.3], [1.3, 1.3], [1.6, 1.28], [2.6, 1.22], [2.85, 1.12]], bot: 0.52, wheels: A, tuck: 0.05, inset: 0.09, edge: 0.2, crown: 0.05, dome: 0.035 });
    add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-0.62, 1.29], [-0.56, 1.8], [-0.4, 1.98], [0.1, 2.02], [0.6, 1.99], [1.42, 1.29]], lean: 0.2, margin: 0.04, bow: 0.1, r: 0.12 });
    add(body, cn.build(GLASS, p, SEAM, { zf: 0.62, zr: -0.42, b: [0.18], c: 0.13 })); add(body, sh.door(SEAM, CHROME, 1.18, 0.2)); add(body, sh.door(SEAM, CHROME, 0.18, -0.52));
    for (const s of [1, -1]) { body.add(rbox(0.12, 0.34, 2.3, 0.04, p, s * 0.9, 1.44, -1.68)); body.add(rbox(0.14, 0.03, 2.32, 0.012, BLACK, s * 0.9, 1.62, -1.68)); body.add(bx(0.18, 0.05, 1.9, BLACK, s * 1.05, 0.46, 0.05)); }        // the bed's sides, and running boards
    body.add(rbox(1.72, 0.34, 0.09, 0.03, p, 0, 1.44, -2.76)); body.add(rbox(1.75, 0.34, 0.08, 0.03, p, 0, 1.44, -0.58)); body.add(bx(1.68, 0.03, 2.1, UNDER, 0, 1.365, -1.67)); for (let k = -4; k <= 4; k++) body.add(bx(0.05, 0.015, 2.1, BLACK, k * 0.18, 1.385, -1.67));
    grille(body, sh, 0.62, 0.78, 1.1, 4); eyes(body, sh, 0.68, 1.16, 0.84, 1.09, 0.07); body.add(rbox(2.06, 0.2, 0.2, 0.07, CHROME, 0, 0.62, 2.86), rbox(2.0, 0.18, 0.2, 0.06, CHROME, 0, 0.62, -2.88)); body.add(bx(0.9, 0.08, 0.03, SEAM, 0, 0.6, 2.965));
    parts.brake = tails(body, sh, 0.8, 1.06, 0.86, 1.2); add(body, sh.back(SEAM, 0.12, 1.08, 1.13, 0.012)); plate(body, 0.8, -2.86); add(body, mirrors(BLACK, CHROME, 0.98, 1.44, 1.06, 1.25));
    for (const [x, z] of [[0.85, 1.85], [-0.85, 1.85], [0.85, -1.75], [-0.85, -1.75]]) wheels.push(wheel(0.48, 0.38, x, z, z > 0));
  } else if (type === 'police') {
    const white = paintMat(0xf4f5f7), black = paintMat(0x0d0f12), A = [[1.5, 0.37], [-1.4, 0.37]];
    const sh = new Shell({ L: 4.95, W: 1.98, n: 5, top: [[-2.475, 0.98], [-1.9, 1.05], [-0.6, 1.02], [0.9, 1.0], [1.8, 0.92], [2.475, 0.76]], bot: 0.26, wheels: A, tuck: 0.07, inset: 0.11, edge: 0.28, crown: 0.055, dome: 0.025 });
    add(body, sh.body(black, { dark: UNDER })); add(body, sh.side(white, 0.92, -0.98, 0.3, (k) => 0.99, 0.004, { nu: 14, nv: 12 }));
    const cn = new Canopy(sh, { roof: [[-1.85, 1.04], [-1.05, 1.4], [-0.5, 1.485], [0, 1.48], [0.35, 1.4], [1.15, 0.98]], lean: 0.3, margin: 0.06, bow: 0.14, r: 0.12 });
    add(body, cn.build(GLASS, white, SEAM, { zf: 0.32, zr: -0.98, b: [-0.12], c: 0.1 })); add(body, sh.door(SEAM, BLACK, 0.92, -0.06)); add(body, sh.door(SEAM, BLACK, -0.08, -0.98));
    parts.bar = lightBar(body, 1.2, 1.54, -0.25);
    body.add(rbox(1.5, 0.08, 0.1, 0.03, BLACK, 0, 0.42, 2.6), rbox(1.5, 0.08, 0.1, 0.03, BLACK, 0, 0.7, 2.58)); for (const s of [0.45, -0.45]) body.add(rbox(0.09, 0.46, 0.14, 0.03, BLACK, s, 0.56, 2.56));
    sideText(body, 'POLICE', 1.0, 0.72, -0.05, 1.5, 0.3, '#14213d', null);
    grille(body, sh, 0.52, 0.5, 0.72, 4, BLACK); add(body, sh.front(SEAM, 0.7, 0.3, 0.43, 0.008, { round: 0.04 })); eyes(body, sh, 0.58, 1.14, 0.56, 0.71, 0.05);
    parts.brake = tails(body, sh, 0.5, 1.1, 0.72, 0.86); add(body, sh.back(SEAM, 0.85, 0.3, 0.38, 0.01)); plate(body, 0.62, -2.49); add(body, mirrors(black, CHROME, 0.88, 1.12, 0.74));
    body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.5, 6).translate(0.3, 1.5, -1.5), BLACK));
    for (const [x, z] of [[0.85, 1.5], [-0.85, 1.5], [0.85, -1.4], [-0.85, -1.4]]) wheels.push(wheel(0.37, 0.3, x, z, z > 0));
  } else if (type === 'fire') {
    const red = paintMat(0xc1121f), white = paintMat(0xf2f2f2);
    // cab
    const cs = truckCab(body, red, { w: 2.5, l: 2.7, z: 3.4, y0: 0.7, y1: 3.02, wheels: [[3.2, 0.56]], glassY: 1.95, grilleH: 0.6, n: 10 }); add(body, cs.side(white, 4.74, 2.06, 2.86, 3.0, 0.014)); add(body, cs.front(white, 1.1, 2.86, 3.0, 0.014));
    add(body, cs.side(GLASS, 2.62, 2.18, 1.95, 2.8, 0.012, { round: 0.08 }));
    body.add(rbox(2.56, 0.34, 0.42, 0.1, CHROME, 0, 0.62, 4.86));                       // bumper
    parts.bar = lightBar(body, 2.0, 3.16, 3.5);
    // body with equipment lockers
    add(body, new Shell({ L: 6.4, W: 2.5, n: 14, top: 2.86, bot: 0.78, z: -1.0, tuck: 0.01, inset: 0.05, crown: 0.02, edge: 0.06, lift: 0, wheels: [[-1.6, 0.56], [-2.75, 0.56]] }).body(red, { dark: UNDER }));
    for (const s of [1, -1]) {
      for (let k = 0; k < 4; k++) { body.add(rbox(0.05, 0.92, 1.36, 0.02, CHROME, s * 1.245, 2.02, 1.25 - k * 1.5)); for (let j = 0; j < 9; j++) body.add(bx(0.03, 0.012, 1.3, SEAM, s * 1.262, 1.62 + j * 0.1, 1.25 - k * 1.5)); body.add(bx(0.03, 0.03, 0.4, BLACK, s * 1.285, 1.6, 1.25 - k * 1.5)); }
      body.add(bx(0.03, 0.12, 6.1, white, s * 1.245, 1.44, -1.0), bx(0.03, 0.03, 6.1, AMBER, s * 1.25, 1.35, -1.0));          // white stripe
    }
    // ladder on top
    // the ladder raises from its back end (action button)
    const lp = new THREE.Group(); lp.position.set(0, 3.0, -4.3); body.add(lp); parts.ladder = lp;
    const ladder = new THREE.Group(); ladder.position.z = 3.3; lp.add(ladder);
    for (const s of [0.45, -0.45]) ladder.add(bx(0.08, 0.14, 7.2, CHROME, s, 0, 0.4));
    for (let k = 0; k < 17; k++) ladder.add(bx(0.9, 0.05, 0.06, CHROME, 0, 0, -3.0 + k * 0.42));
    ladder.add(bx(0.4, 0.4, 0.4, CHROME, 0, -0.1, -3.6));
    // hose reel at the back
    { const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 16).rotateZ(Math.PI / 2), mat(0xf1c40f)); reel.position.set(0, 2.2, -4.25); body.add(reel); }
    sideText(body, 'FIRE DEPT', 1.29, 2.62, -1.0, 2.4, 0.3, '#f1c40f', null);
    parts.brake = lightsRear(body, 1.15, 1.25, -4.21, 0.36);
    for (const [x, z] of [[1.0, 3.2], [-1.0, 3.2], [1.0, -1.6], [-1.0, -1.6], [1.0, -2.75], [-1.0, -2.75]]) wheels.push(wheel(0.56, 0.48, x, z, z > 0));
  } else if (type === 'ambulance') {
    const white = paintMat(0xf6f6f4), red = paintMat(0xd62828);
    const sh = new Shell({ L: 2.9, W: 2.06, n: 6, z: 1.9, top: [[-1.45, 1.38], [0.4, 1.36], [1.0, 1.28], [1.45, 1.08]], bot: 0.5, wheels: [[2.0, 0.45]], tuck: 0.05, inset: 0.09, edge: 0.2, crown: 0.05 }); add(body, sh.body(white, { dark: UNDER }));        // cab
    const cn = new Canopy(sh, { roof: [[0.7, 1.4], [0.75, 2.16], [1.2, 2.24], [1.65, 2.18], [2.45, 1.32]], lean: 0.16, margin: 0.03, bow: 0.1, r: 0.14 }); add(body, cn.build(GLASS, white, SEAM, { zf: 1.6, zr: 0.75, c: 0.1 })); add(body, sh.door(SEAM, BLACK, 2.2, 1.2)); grille(body, sh, 0.55, 0.78, 1.02, 4); add(body, mirrors(BLACK, CHROME, 1.0, 1.6, 1.95, 1.4)); eyes(body, sh, 0.62, 1.1, 0.82, 1.02, 0.065);
    add(body, new Shell({ L: 4.3, W: 2.35, n: 14, z: -0.95, top: 3.08, bot: 0.6, tuck: 0.01, inset: 0.06, edge: 0.05, crown: 0.02, lift: 0, wheels: [[-1.9, 0.45]] }).body(white, { dark: UNDER })); for (const s of [1, -1]) { body.add(rbox(0.03, 0.5, 0.8, 0.012, GLASS, s * 1.17, 2.62, 0.35)); body.add(rbox(0.6, 0.55, 0.03, 0.012, GLASS, s * 0.5, 2.68, -3.1)); } body.add(bx(0.014, 2.1, 0.02, SEAM, 0, 1.85, -3.105));               // patient box
    for (const s of [1, -1]) body.add(bx(0.02, 0.26, 4.2, red, s * 1.178, 1.38, -0.95), bx(0.02, 0.05, 4.2, AMBER, s * 1.178, 1.18, -0.95));
    sideText(body, 'AMBULANCE', 1.19, 2.15, -0.9, 2.6, 0.38, '#d62828', null);
    // a red cross on the back doors and the roof
    const crossMat = mat(0xd62828, { emissive: 0xd62828, emissiveIntensity: 0.2 });
    body.add(bx(0.9, 0.28, 0.04, crossMat, 0, 2.1, -3.12)); body.add(bx(0.28, 0.9, 0.04, crossMat, 0, 2.1, -3.12));
    parts.bar = lightBar(body, 1.4, 2.3, 1.2, [0xff2020, 0xffffff]);
    // corner flashers on the box
    const fl = [mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.15 }), mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.15 })];
    for (const s of [1, -1]) { body.add(bx(0.25, 0.2, 0.2, fl[0], s * 1.05, 3.05, 1.1)); body.add(bx(0.25, 0.2, 0.2, fl[1], s * 1.05, 3.05, -3.05)); }
    parts.bar.push(...fl);
    body.add(rbox(2.06, 0.22, 0.2, 0.07, CHROME, 0, 0.6, 3.36));
    parts.brake = lightsRear(body, 1.1, 1.0, -3.12, 0.3);
    for (const [x, z] of [[0.86, 2.0], [-0.86, 2.0], [0.98, -1.9], [-0.98, -1.9]]) wheels.push(wheel(0.45, 0.36, x, z, z > 0));
  } else if (type === 'semi') {
    const p = paintMat(color ?? 0x1d4e89);
    body.add(bx(1.2, 0.5, 6.6, BLACK, 0, 0.85, 0));                            // frame rails
    const hd = new Shell({ L: 2.7, W: 2.2, n: 5, z: 2.1, top: [[-1.35, 2.3], [0.6, 2.16], [1.35, 1.92]], bot: 0.82, wheels: [[2.3, 0.55]], tuck: 0.02, inset: 0.2, edge: 0.34, crown: 0.1, lift: 0 }); add(body, hd.body(p, { dark: UNDER }));       // long hood
    grille(body, hd, 0.62, 1.05, 1.86, 11); { const H = headMat(); add(body, hd.patch(LENS, 0.72, 1.12, 1.2, 1.42, 0.014, { round: 0.06 })); add(body, hd.lamp(H, 0.84, 1.31, 0.08, 0.016)); add(body, hd.lamp(H, 1.0, 1.31, 0.065, 0.016)); }
    body.add(rbox(2.4, 0.36, 0.3, 0.1, CHROME, 0, 0.72, 3.48));                       // bumper
    truckCab(body, p, { w: 2.46, l: 2.5, z: 0.05, y0: 0.95, y1: 3.72, glassY: 2.38, n: 8, lights: false, noGrille: true, sideGlass: 0.5 });       // cab + sleeper
    { const vz = bx(2.1, 0.03, 0.34, BLACK, 0, 3.46, 1.42); vz.rotation.x = 0.35; body.add(vz); for (const s of [1, -1]) add(body, [rbox(0.03, 0.45, 0.45, 0.012, GLASS, s * 1.225, 2.75, -0.65)]); }
    for (const s of [1, -1]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.4, 10), CHROME); stack.position.set(s * 1.1, 3.0, -1.35); stack.castShadow = true; body.add(stack);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.6, 14).rotateX(Math.PI / 2), CHROME); tank.position.set(s * 1.05, 0.85, 0.2); body.add(tank);
    }
    body.add(bx(1.4, 0.15, 1.4, BLACK, 0, 1.15, -2.0));                        // fifth wheel
    parts.brake = lightsRear(body, 0.6, 0.9, -3.3, 0.2);
    for (const [x, z] of [[0.92, 2.3], [-0.92, 2.3]]) wheels.push(wheel(0.55, 0.4, x, z, true));
    for (const [x, z] of [[0.98, -1.5], [-0.98, -1.5], [0.98, -2.75], [-0.98, -2.75]]) wheels.push(wheel(0.55, 0.62, x, z, false));
    // the trailer: its own group (vehicles.js moves it), origin between its back wheels
    const tr = new THREE.Group(); const tWheels = [];
    const box = new THREE.Mesh(new RoundedBoxGeometry(2.55, 2.9, 14.6, 2, 0.08), mat(0xf2f2f2, { roughness: 0.5 })); box.position.set(0, 2.75, 5.3); box.castShadow = box.receiveShadow = true; tr.add(box);
    tr.add(bx(2.4, 0.3, 14.4, BLACK, 0, 1.2, 5.3));
    sideText(tr, 'HIVEBUILT FREIGHT', 1.29, 2.9, 5.3, 9, 1.1, '#e5383b', null);
    tr.add(bx(0.1, 1.0, 0.1, BLACK, 0.9, 0.55, 9.5)); tr.add(bx(0.1, 1.0, 0.1, BLACK, -0.9, 0.55, 9.5));   // landing legs
    const tb = mat(0x7a0b0b, { emissive: 0xff1a1a, emissiveIntensity: 0.35 });
    for (const s of [1, -1]) tr.add(bx(0.3, 0.18, 0.06, tb, s * 1.0, 1.25, -2.02));
    for (const [x, z] of [[0.98, 0], [-0.98, 0], [0.98, -1.3], [-0.98, -1.3]]) { const w = wheel(0.55, 0.62, x, z, false); tWheels.push(w); tr.add(w.pivot); }
    tr.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    parts.trailer = { group: tr, wheels: tWheels, brake: tb, hitch: 10.95 };
  } else if (type === 'dump') {
    body.add(rbox(2.44, 0.3, 0.3, 0.08, BLACK, 0, 0.66, 3.78)); for (const x of [0.62, -0.62]) body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 20).rotateX(Math.PI / 2).translate(x * 1.45, 0.85, 1.0), CHROME));
    const p = paintMat(color ?? 0xf39c12);
    body.add(bx(1.2, 0.5, 7.4, BLACK, 0, 0.95, -0.3));
    truckCab(body, p, { w: 2.44, l: 2.1, z: 2.7, y0: 0.82, y1: 3.0, wheels: [[2.6, 0.58]], glassY: 1.98, grilleH: 0.5 });
    body.add(bx(2.6, 0.35, 0.4, BLACK, 0, 0.8, 3.85));
    // the bed tips up from its back edge (action button)
    const bed = new THREE.Group(); bed.position.set(0, 1.35, -4.0); body.add(bed); parts.bed = bed;
    const bm = mat(0x6f7378, { roughness: 0.6, metalness: 0.5 });
    bed.add(bx(2.5, 0.15, 5.6, bm, 0, 0, 2.8));
    for (const s of [1, -1]) bed.add(bx(0.12, 1.4, 5.6, p, s * 1.2, 0.7, 2.8));
    bed.add(bx(2.5, 1.7, 0.12, p, 0, 0.85, 5.6));
    bed.add(bx(2.5, 0.12, 1.0, p, 0, 1.7, 5.9));                               // cab shield
    bed.add(bx(2.4, 1.2, 0.1, bm, 0, 0.7, 0.05));                              // tailgate
    // a load of gravel
    // the load (empty to start: the excavator fills it; dig.js shows how much)
    const load = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 5.0).translate(0, 0.5, 0), mat(0x8d8f91, { roughness: 1, flatShading: true })); load.position.set(0, 0.08, 2.8); load.visible = false; bed.add(load); parts.load = load;
    parts.brake = lightsRear(body, 1.1, 0.95, -4.05, 0.25);
    for (const [x, z] of [[1.0, 2.6], [-1.0, 2.6]]) wheels.push(wheel(0.58, 0.42, x, z, true));
    for (const [x, z] of [[1.02, -1.7], [-1.02, -1.7], [1.02, -3.0], [-1.02, -3.0]]) wheels.push(wheel(0.58, 0.6, x, z, false));
  } else if (type === 'van') {
    const p = paintMat(color ?? 0xf4f5f7), A = [[1.8, 0.4], [-1.6, 0.4]];
    const sh = new Shell({ L: 5.3, W: 2.0, n: 7, top: [[-2.65, 1.16], [1.3, 1.16], [1.7, 1.14], [2.4, 1.0], [2.65, 0.84]], bot: 0.32, wheels: A, tuck: 0.04, inset: 0.07, edge: 0.18, z: 0.15, crown: 0.05 });
    add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-2.46, 1.15], [-2.42, 2.1], [-2.2, 2.34], [0, 2.42], [0.9, 2.34], [1.2, 2.18], [2.1, 1.12]], lean: 0.09, margin: 0.015, bow: 0.12, r: 0.2 });
    add(body, cn.build(GLASS, p, SEAM, { zf: 1.02, zr: -2.2, b: [0.35], c: 0, a: 0.05, solid: 0.33 })); add(body, cn.strip(p, -2.46, -2.18, -0.66, 0.66, 0.012, 8, 20, false));
    for (const s of [0.42, -0.42]) body.add(rbox(0.6, 0.5, 0.03, 0.02, GLASS, s, 1.78, -2.475)); body.add(bx(0.012, 1.7, 0.02, SEAM, 0, 1.4, -2.5));
    add(body, sh.door(SEAM, BLACK, 1.32, 0.36)); add(body, sh.side(SEAM, 0.3, -1.05, 1.02, 1.035, 0.012)); add(body, sh.side(BLACK, 1.3, -1.1, 0.5, 0.58, 0.012, { round: 0.03 }));
    if (color === undefined) sideText(body, 'DELIVERY', 1.0, 1.66, -1.0, 2.4, 0.46, '#2f6db5', null);
    grille(body, sh, 0.5, 0.62, 0.84, 3, BLACK); add(body, sh.front(BLACK, 1.02, 0.34, 0.54, 0.02, { round: 0.05 })); eyes(body, sh, 0.6, 1.1, 0.68, 0.86, 0.055);
    parts.brake = tails(body, sh, 0.86, 1.08, 0.7, 1.08); body.add(rbox(1.98, 0.16, 0.14, 0.05, BLACK, 0, 0.44, -2.5)); plate(body, 0.7, -2.515); add(body, mirrors(BLACK, CHROME, 0.95, 1.3, 1.45, 1.2));
    for (const [x, z] of [[0.86, 1.8], [-0.86, 1.8], [0.86, -1.6], [-0.86, -1.6]]) wheels.push(wheel(0.4, 0.3, x, z, z > 0));
  } else if (type === 'suv') {
    const p = paintMat(color ?? 0x2d6a4f), A = [[1.55, 0.45], [-1.45, 0.45]];
    const sh = new Shell({ L: 4.9, W: 2.0, n: 6, top: [[-2.45, 1.2], [-1.2, 1.2], [0.9, 1.18], [1.2, 1.16], [2.1, 1.08], [2.45, 0.96]], bot: 0.42, wheels: A, tuck: 0.05, inset: 0.09, edge: 0.22, crown: 0.055, dome: 0.03 });
    add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-2.3, 1.19], [-2.05, 1.72], [-1.8, 1.86], [-0.8, 1.92], [0, 1.91], [0.4, 1.83], [1.25, 1.17]], lean: 0.24, margin: 0.05, bow: 0.12, r: 0.13 });
    add(body, cn.build(GLASS, p, SEAM, { zf: 0.38, zr: -1.86, b: [-0.02, -0.98], c: 0.09 })); add(body, sh.door(SEAM, CHROME, 1.02, 0.0)); add(body, sh.door(SEAM, CHROME, -0.02, -0.94));
    for (const s of [0.66, -0.66]) { body.add(rbox(0.05, 0.045, 1.9, 0.02, CHROME, s, 1.98, -0.85)); for (const z of [0, -1.7]) body.add(bx(0.05, 0.08, 0.1, BLACK, s, 1.94, z)); }
    for (const [wz, R] of A) add(body, sh.side(BLACK, wz + R * 1.36, wz - R * 1.36, (k) => { const d = (k * 2 - 1) * R * 1.36, i = R * 1.18; return Math.abs(d) < i ? R + Math.sqrt(i * i - d * d) : 0.43; }, (k) => { const d = (k * 2 - 1) * R * 1.36; return Math.max(0.46, R + Math.sqrt(Math.max(0, (R * 1.36) ** 2 - d * d))); }, 0.018, { nu: 26, nv: 1 }));       // tough black arches
    add(body, sh.side(BLACK, 1.0, -0.86, 0.42, 0.55, 0.018)); grille(body, sh, 0.5, 0.74, 0.95, 4); add(body, sh.front(BLACK, 1.1, 0.44, 0.64, 0.02, { round: 0.05 })); body.add(rbox(0.8, 0.06, 0.05, 0.02, CHROME, 0, 0.47, 2.46)); eyes(body, sh, 0.58, 1.12, 0.78, 0.94, 0.055);
    parts.brake = tails(body, sh, 0.78, 1.1, 0.82, 1.1); add(body, sh.back(BLACK, 1.05, 0.44, 0.62, 0.02, { round: 0.05 })); add(body, mirrors(p, CHROME, 0.93, 1.3, 0.86, 1.1));
    { const sp = wheel(0.4, 0.24, 0, 0, false); sp.pivot.rotation.y = Math.PI / 2; sp.pivot.position.set(0, 1.12, -2.56); body.add(sp.pivot); }
    for (const [x, z] of [[0.87, 1.55], [-0.87, 1.55], [0.87, -1.45], [-0.87, -1.45]]) wheels.push(wheel(0.45, 0.32, x, z, z > 0));
  } else if (type === 'moto') {
    machines.moto(body, parts, wheels, paintMat(color ?? 0x1f1f1f), KIT);
  } else if (type === 'bus') {
    const yel = paintMat(0xf6b40e);
    const bs = new Shell({ L: 9.4, W: 2.46, n: 12, z: -0.8, top: 3.1, bot: 0.62, wheels: [[-2.6, 0.52]], tuck: 0.02, inset: 0.3, edge: 0.13, crown: 0.13, lift: 0 }); add(body, bs.body(yel, { dark: UNDER }));
    const hd = new Shell({ L: 2.2, W: 2.16, n: 5, z: 4.25, top: [[-1.1, 1.9], [0.3, 1.84], [1.1, 1.5]], bot: 0.66, wheels: [[3.8, 0.52]], tuck: 0.03, inset: 0.16, edge: 0.3, crown: 0.07, lift: 0 }); add(body, hd.body(yel, { dark: UNDER }));
    for (let k = 0; k < 8; k++) { const z = 2.75 - k * 0.98; add(body, bs.side(SEAM, z + 0.03, z - 0.87, 2.0, 2.76, 0.006, { round: 0.06 })); add(body, bs.side(GLASS, z, z - 0.84, 2.03, 2.73, 0.012, { round: 0.05 })); add(body, bs.side(BLACK, z, z - 0.84, 2.37, 2.4, 0.018, { nv: 1 })); }
    add(body, bs.front(GLASS, 1.02, 1.98, 2.84, 0.012, { round: 0.09 })); add(body, bs.front(BLACK, 0.02, 1.98, 2.84, 0.018)); add(body, bs.back(GLASS, 0.8, 2.0, 2.74, 0.012, { round: 0.06 })); body.add(bx(0.02, 2.1, 0.02, SEAM, 0.55, 1.8, -5.51), bx(0.02, 2.1, 0.02, SEAM, -0.55, 1.8, -5.51));
    add(body, bs.side(SEAM, 3.72, 2.88, 0.8, 2.8, 0.006, { round: 0.05, sides: [-1] })); add(body, bs.side(GLASS, 3.66, 3.32, 0.95, 2.72, 0.012, { round: 0.04, sides: [-1] })); add(body, bs.side(GLASS, 3.28, 2.94, 0.95, 2.72, 0.012, { round: 0.04, sides: [-1] })); add(body, bs.side(GLASS, 3.62, 2.9, 2.03, 2.73, 0.012, { round: 0.05, sides: [1] }));      // the folding door
    for (const y of [1.18, 1.52, 1.86]) add(body, bs.side(BLACK, 2.8, -5.4, y - 0.03, y + 0.03, 0.02, { nu: 20, nv: 1 }));   // black rub rails
    grille(body, hd, 0.6, 0.98, 1.42, 5, BLACK); { const H = headMat(); add(body, hd.lamp(H, 0.86, 1.2, 0.1, 0.014)); } for (const s of [1, -1]) { body.add(rbox(0.1, 0.36, 0.2, 0.04, BLACK, s * 1.35, 2.4, 4.25)); const a = bx(0.03, 0.03, 0.55, BLACK, s * 1.25, 2.55, 4.0); a.rotation.y = -s * 0.5; body.add(a); }
    body.add(rbox(2.3, 0.3, 0.2, 0.07, BLACK, 0, 0.66, 5.38)); body.add(rbox(2.5, 0.3, 0.2, 0.07, BLACK, 0, 0.66, -5.55));
    const sb = textPanel('SCHOOL BUS', 1.5, 0.24, '#111111', '#f6b40e'); sb.position.set(0, 2.98, 3.93); body.add(sb);
    const sb2 = textPanel('SCHOOL BUS', 1.5, 0.24, '#111111', '#f6b40e'); sb2.position.set(0, 2.94, -5.53); sb2.rotation.y = Math.PI; body.add(sb2);
    // red flashers (front and back) and the stop arm on the driver's side (action button)
    const fl = [mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.1 }), mat(0xff2020, { emissive: 0xff2020, emissiveIntensity: 0.1 })];
    for (const s of [1, -1]) { body.add(bx(0.26, 0.26, 0.08, fl[s > 0 ? 0 : 1], s * 0.9, 2.98, 3.94)); body.add(bx(0.26, 0.26, 0.08, fl[s > 0 ? 1 : 0], s * 0.9, 2.94, -5.54)); }
    parts.flashers = fl;
    const arm = new THREE.Group(); arm.position.set(1.28, 2.0, 2.4); body.add(arm); parts.stopArm = arm;
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 8).rotateZ(Math.PI / 2).rotateX(Math.PI / 8), mat(0xd62828, { emissive: 0xd62828, emissiveIntensity: 0.15 })); oct.position.set(0.05, 0, -0.45); arm.add(oct);
    const stop = textPanel('STOP', 0.6, 0.22, '#ffffff', null); stop.position.set(0.08, 0, -0.45); stop.rotation.y = Math.PI / 2; arm.add(stop);
    parts.brake = lightsRear(body, 1.05, 1.3, -5.52, 0.3);
    for (const [x, z] of [[0.93, 3.8], [-0.93, 3.8]]) wheels.push(wheel(0.52, 0.38, x, z, true));
    for (const [x, z] of [[0.92, -2.6], [-0.92, -2.6]]) wheels.push(wheel(0.52, 0.6, x, z, false));
  } else if (type === 'tractor') {
    machines.tractor(body, parts, wheels, paintMat(color ?? 0x2e7d32), KIT);
  } else if (type === 'monster') {
    // a pickup body way up high on a tube frame, four giant tires, big shocks, flames down the sides
    const p = paintMat(color ?? 0x1d4ed8), cage = mat(0x2b2d31, { metalness: 0.6, roughness: 0.4 });
    const flame = canvasFlames(color ?? 0x1d4ed8);
    body.add(bx(1.4, 0.35, 4.6, cage, 0, 1.25, 0));                          // frame rails
    body.add(bx(2.4, 0.25, 0.3, cage, 0, 1.3, 1.75)); body.add(bx(2.4, 0.25, 0.3, cage, 0, 1.3, -1.75));   // axle mounts
    const sh = new Shell({ L: 5.4, W: 2.5, n: 6, top: [[-2.7, 2.86], [-0.6, 2.84], [1.2, 2.82], [2.3, 2.7], [2.7, 2.5]], bot: 1.86, tuck: 0.12, inset: 0.12, edge: 0.3, crown: 0.06, dome: 0.06 });
    for (const [wz, R] of [[1.75, 0], [-1.75, 0]]) sh.wheels.push([wz, 1.0]); sh.wheels.length = 0; add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-1.0, 2.83], [-0.9, 3.4], [-0.7, 3.62], [0, 3.68], [0.4, 3.62], [1.35, 2.82]], lean: 0.24, margin: 0.06, bow: 0.12, r: 0.14 }); add(body, cn.build(GLASS, p, SEAM, { zf: 0.4, zr: -0.72, b: [], c: 0.16 })); add(body, sh.door(SEAM, CHROME, 1.0, -0.5, 1.95));
    for (const s of [1, -1]) body.add(rbox(0.14, 0.26, 1.7, 0.05, p, s * 1.12, 2.93, -1.75)); body.add(rbox(2.2, 0.26, 0.1, 0.04, p, 0, 2.93, -2.56));
    grille(body, sh, 0.7, 2.1, 2.42, 5); { const H = headMat(); add(body, sh.patch(LENS, 0.78, 1.25, 2.12, 2.4, 0.014, { round: 0.06 })); add(body, sh.lamp(H, 0.92, 2.27, 0.09, 0.016)); add(body, sh.lamp(H, 1.1, 2.27, 0.09, 0.016)); }
    for (const z of [1.75, -1.75]) { body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.4, 14).rotateZ(Math.PI / 2).translate(0, 0.98, z), cage), new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12).translate(0, 0.98, z), cage)); for (const s of [1, -1]) for (const e of [0.75, -0.75]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.25, 8), CHROME); t.position.set(s * 0.6, 1.2, z + e * 0.55); t.rotation.x = e * 0.95; body.add(t); } }        // axles and links
    body.add(rbox(1.7, 0.08, 0.2, 0.03, cage, 0, 3.8, 0.1));                         // light bar
    for (const s of [1, -1]) {
      body.add(bx(0.14, 1.1, 0.14, CHROME, s * 1.2, 1.9, 1.75)); body.add(bx(0.14, 1.1, 0.14, CHROME, s * 1.2, 1.9, -1.75));   // shocks
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.4, 10), CHROME); st.position.set(s * 0.75, 3.4, -1.4); body.add(st);   // exhaust stacks
      const side = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 0.6), new THREE.MeshStandardMaterial({ map: flame, transparent: true, roughness: 0.4 }));
      side.position.set(s * 1.262, 2.36, 0); side.rotation.y = s * Math.PI / 2; body.add(side);
    }
    body.add(bx(2.7, 0.3, 0.3, CHROME, 0, 2.0, 2.75)); body.add(bx(2.7, 0.3, 0.3, CHROME, 0, 2.0, -2.75));   // bumpers
    const amber = new THREE.MeshStandardMaterial({ color: 0xffb000, emissive: 0xffb000, emissiveIntensity: 1 });
    for (let k = -2; k <= 2; k++) body.add(rbox(0.22, 0.16, 0.1, 0.04, amber, k * 0.36, 3.86, 0.2));
    parts.brake = lightsRear(body, 1.25, 2.5, -2.71, 0.4);
    for (const [x, z] of [[1.35, 1.75], [-1.35, 1.75], [1.35, -1.75], [-1.35, -1.75]]) wheels.push(wheel(0.98, 0.95, x, z, z > 0));
  } else if (type === 'derby') {
    const c = color ?? 0x8d99ae, p = paintMat(c), A = [[1.5, 0.4], [-1.5, 0.4]]; p.roughness = 0.6; p.clearcoat = 0.25; p.metalness = 0.15;
    const sh = new Shell({ L: 5.0, W: 2.0, n: 7, top: [[-2.5, 1.0], [-1.2, 1.02], [0.9, 1.0], [1.9, 0.98], [2.5, 0.92]], bot: 0.3, wheels: A, tuck: 0.05, inset: 0.08, edge: 0.18, crown: 0.045 });
    add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-2.2, 1.01], [-1.95, 1.4], [-1.7, 1.52], [-0.6, 1.56], [0.1, 1.54], [0.4, 1.46], [1.0, 0.99]], lean: 0.24, margin: 0.06, bow: 0.1, r: 0.1 });
    add(body, cn.build(SEAM, p, BLACK, { zf: 0.3, zr: -1.75, b: [-0.2, -1.05], c: 0.07 }));
    for (const s of [1, -1]) for (const [a, b] of [[0.35, 0], [-0.4, -0.25], [-1.2, 0.2]]) body.add(rbox(0.05, 0.5, 0.05, 0.02, CHROME, s * 0.86, 1.24, a));       // the roll cage showing at the windows
    body.add(rbox(2.0, 0.2, 0.18, 0.05, BLACK, 0, 0.56, 2.52), rbox(2.0, 0.2, 0.18, 0.05, BLACK, 0, 0.56, -2.52), rbox(0.5, 0.03, 0.5, 0.01, BLACK, 0.45, 1.05, 1.6), rbox(0.34, 0.1, 0.44, 0.04, BLACK, -0.3, 1.06, 1.35));
    for (const s of [0.18, -0.18, 0.3, -0.3]) body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 10).translate(s, 1.2, 1.5), CHROME));      // pipes through the bonnet
    add(body, sh.side(mat(0x6e3f22, { roughness: 1, metalness: 0 }), 0.9, 0.35, 0.34, (k) => 0.5 + 0.1 * Math.sin(k * 9), 0.006)); add(body, sh.side(mat(0x6e3f22, { roughness: 1, metalness: 0 }), -0.6, -0.98, 0.34, (k) => 0.45 + 0.12 * Math.sin(k * 5), 0.006));      // rust
    const n = String(num ?? Math.floor(Math.random() * 90) + 10);
    sideText(body, n, 1.01, 0.72, 0.0, 1.0, 0.5, '#ffffff', '#111111');
    const roof = textPanel(n, 1.0, 0.75, '#111', '#fff'); roof.rotation.x = -Math.PI / 2; roof.position.set(0, 1.635, -0.75); body.add(roof);
    grille(body, sh, 0.6, 0.66, 0.84, 3); eyes(body, sh, 0.66, 1.08, 0.66, 0.84, 0.07); parts.brake = tails(body, sh, 0.55, 1.05, 0.68, 0.84);
    for (const [x, z] of [[0.86, 1.5], [-0.86, 1.5], [0.86, -1.5], [-0.86, -1.5]]) wheels.push(wheel(0.4, 0.3, x, z, z > 0));
  } else if (type === 'tank') {
    machines.tank(body, parts, wheels, mat(color ?? 0x4b5320, { roughness: 0.72, metalness: 0.2 }), KIT);
  } else if (type === 'jeep') {
    // army jeep: boxy, open top with a roll bar, spare tyre on the back, a star on the hood
    const ol = paintMat(color ?? 0x556b2f), dark = mat(0x2b2d31);
    const sh = new Shell({ L: 4.6, W: 2.0, n: 10, top: [[-2.3, 1.32], [0.4, 1.32], [0.62, 1.44], [2.3, 1.38]], bot: 0.58, wheels: [[1.5, 0.5], [-1.45, 0.5]], tuck: 0.02, inset: 0.06, edge: 0.1, crown: 0.03, lift: 0 }); add(body, sh.body(ol, { dark: UNDER }));
    body.add(rbox(1.7, 0.04, 2.0, 0.015, UNDER, 0, 1.36, -0.6)); grille(body, sh, 0.5, 0.86, 1.2, 0); for (let k = -3; k <= 3; k++) add(body, [rbox(0.05, 0.32, 0.04, 0.015, ol, k * 0.14, 1.03, 2.32)]); { const H = headMat(); add(body, sh.lamp(LENS, 0.74, 1.08, 0.15, 0.01)); add(body, sh.lamp(H, 0.74, 1.08, 0.11, 0.045)); }
    body.add(rbox(1.75, 0.62, 0.03, 0.012, GLASS, 0, 1.78, 0.5)); for (const s of [1, -1]) { body.add(bx(0.06, 0.7, 0.06, ol, s * 0.89, 1.76, 0.5)); body.add(rbox(0.3, 0.06, 1.5, 0.02, BLACK, s * 1.08, 1.16, 1.5), rbox(0.3, 0.06, 1.4, 0.02, BLACK, s * 1.08, 1.16, -1.45)); body.add(rbox(0.46, 0.55, 0.12, 0.05, dark, s * 0.45, 1.85, -0.85)); } body.add(bx(1.8, 0.06, 0.06, ol, 0, 2.1, 0.5));
    body.add(rbox(2.0, 0.16, 0.16, 0.04, dark, 0, 0.66, 2.36)); { const sw = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 20), BLACK); sw.position.set(0.45, 1.72, 0.2); sw.rotation.x = -0.4; body.add(sw); }
    for (const s of [1, -1]) body.add(bx(0.08, 1.0, 0.08, dark, s * 0.9, 2.0, -0.6));
    body.add(bx(1.9, 0.08, 0.08, dark, 0, 2.5, -0.6));                                               // roll bar
    for (const s of [1, -1]) body.add(rbox(0.5, 0.16, 0.6, 0.05, dark, s * 0.45, 1.48, -0.5));               // seats
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), TIRE); spare.rotation.x = Math.PI / 2; spare.position.set(0, 1.3, -2.45); body.add(spare);
    const star = textPanel('★', 0.7, 0.7, '#ffffff', null); star.rotation.x = -Math.PI / 2 + 0.03; star.position.set(0, 1.475, 1.4); body.add(star);
    parts.brake = lightsRear(body, 0.95, 1.15, -2.31, 0.24);
    for (const [x, z] of [[0.93, 1.5], [-0.93, 1.5], [0.93, -1.45], [-0.93, -1.45]]) wheels.push(wheel(0.5, 0.42, x, z, z > 0));
  } else if (type === 'armytruck') {
    body.add(rbox(2.44, 0.3, 0.3, 0.08, BLACK, 0, 0.66, 4.12)); for (const x of [0.62, -0.62]) body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 20).rotateX(Math.PI / 2).translate(x * 1.45, 0.85, 1.0), CHROME));
    // army truck: green cab, canvas-covered bed, six wheels
    const ol = paintMat(color ?? 0x4b5320), canvas = mat(0x6b6b47, { roughness: 1 }), dark = mat(0x2b2d31);
    body.add(rbox(1.2, 0.45, 8.4, 0.12, dark, 0, 1.05, 0));
    truckCab(body, ol, { w: 2.42, l: 2.15, z: 3.05, y0: 0.82, y1: 3.08, wheels: [[3.0, 0.58]], glassY: 2.05, grilleH: 0.55, n: 12 });
    body.add(bx(2.5, 0.8, 5.6, ol, 0, 1.75, -1.3));
    body.add(rbox(2.45, 2.1, 5.5, 0.6, canvas, 0, 3.05, -1.3));                                      // canvas cover
    const star = textPanel('★', 0.9, 0.9, '#ffffff', null); star.position.set(1.22, 2.2, 3.0); star.rotation.y = Math.PI / 2; body.add(star);
    parts.brake = lightsRear(body, 1.1, 1.3, -4.21, 0.3);
    for (const [x, z] of [[1.0, 3.0], [-1.0, 3.0], [1.05, -1.9], [-1.05, -1.9], [1.05, -3.2], [-1.05, -3.2]]) wheels.push(wheel(0.58, 0.48, x, z, z > 2));
  } else if (type === 'excavator') {
    machines.excavator(body, parts, wheels, paintMat(color ?? 0xf6b40e), KIT);
  } else if (type === 'forklift') {
    machines.forklift(body, parts, wheels, paintMat(color ?? 0xf6b40e), KIT);
  } else if (type === 'tow') {
    // a wrecker: cab up front, a flatbed with a boom and hook out the back, amber lights on the roof
    const p = paintMat(color ?? 0xf77f00), dark = mat(0x2b2d31, { metalness: 0.5, roughness: 0.4 });
    body.add(rbox(1.1, 0.5, 6.4, 0.1, dark, 0, 0.95, -0.1));                         // chassis
    const sh = new Shell({ L: 3.75, W: 2.1, n: 6, z: 1.5, top: [[-1.87, 1.5], [0.2, 1.5], [1.5, 1.44], [1.87, 1.3]], bot: 0.6, wheels: [[2.2, 0.5]], tuck: 0.04, inset: 0.1, edge: 0.2, crown: 0.05, dome: 0.04 }); add(body, sh.body(p, { dark: UNDER }));
    const cn = new Canopy(sh, { roof: [[-0.3, 1.49], [-0.24, 2.2], [0, 2.46], [0.6, 2.5], [1.0, 2.44], [1.7, 1.5]], lean: 0.16, margin: 0.04, bow: 0.1, r: 0.14 }); add(body, cn.build(GLASS, p, SEAM, { zf: 0.98, zr: -0.05, c: 0.14 })); add(body, sh.door(SEAM, CHROME, 1.35, 0.1)); grille(body, sh, 0.6, 0.86, 1.22, 5); eyes(body, sh, 0.68, 1.16, 0.96, 1.2, 0.07); add(body, mirrors(BLACK, CHROME, 1.0, 1.7, 1.3, 1.4)); body.add(rbox(2.12, 0.24, 0.22, 0.07, CHROME, 0, 0.68, 3.4));
    body.add(bx(2.2, 0.15, 3.0, dark, 0, 1.45, -1.8));                            // bed
    for (const s of [1, -1]) body.add(bx(0.12, 0.5, 3.0, p, s * 1.05, 1.75, -1.8));
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 3.2), p); boom.position.set(0, 2.6, -2.2); boom.rotation.x = -0.45; body.add(boom);
    body.add(bx(0.06, 1.3, 0.06, dark, 0, 2.6, -3.55));                           // chain
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12, Math.PI * 1.3), CHROME); hook.position.set(0, 1.85, -3.55); body.add(hook);
    parts.bar = lightBar(body, 1.4, 2.6, 0.45, [0xffa000, 0xffa000]);
    sideText(body, 'TOW', 1.06, 1.15, 0.6, 1.0, 0.45, '#111', null);
    parts.brake = lightsRear(body, 1.05, 1.2, -3.31, 0.34);
    for (const [x, z] of [[0.86, 2.2], [-0.86, 2.2], [1.0, -1.7], [-1.0, -1.7]]) wheels.push(wheel(0.5, 0.42, x, z, z > 0));
  } else if (type === 'garbage') {
    body.add(rbox(2.44, 0.3, 0.3, 0.08, BLACK, 0, 0.66, 4.2)); for (const x of [0.62, -0.62]) body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 20).rotateX(Math.PI / 2).translate(x * 1.45, 0.85, 1.0), CHROME));
    // a green garbage truck with a big box and a side arm that grabs the cans
    const p = paintMat(color ?? 0x2d6a4f), white = mat(0xeeeeee), dark = mat(0x2b2d31, { metalness: 0.5, roughness: 0.4 });
    body.add(rbox(1.2, 0.45, 8.6, 0.12, dark, 0, 1.0, 0));
    truckCab(body, white, { w: 2.45, l: 2.15, z: 3.12, y0: 0.8, y1: 3.12, wheels: [[3.0, 0.55]], glassY: 2.0, grilleH: 0.5 });
    body.add(rbox(2.5, 2.7, 5.6, 0.25, p, 0, 2.78, -1.25)); for (let k = 0; k < 7; k++) for (const s of [1, -1]) body.add(rbox(0.07, 2.4, 0.12, 0.03, p, s * 1.26, 2.75, 1.2 - k * 0.82));                         // the box
    body.add(rbox(2.4, 2.2, 1.0, 0.25, p, 0, 2.3, -4.3));                          // rear hopper
    sideText(body, '♻ CITY TRASH', 1.27, 3.0, -1.2, 3.6, 0.6, '#ffffff', null);
    const arm = new THREE.Group(); arm.position.set(-1.35, 1.4, 0.9); body.add(arm); parts.arm = arm;
    arm.add(bx(0.18, 0.18, 1.4, dark, -0.3, 0, 0)); arm.add(bx(0.5, 0.9, 0.12, dark, -0.6, 0.4, 0));
    parts.brake = lightsRear(body, 1.15, 1.4, -4.81, 0.3);
    for (const [x, z] of [[1.0, 3.0], [-1.0, 3.0], [1.05, -2.4], [-1.05, -2.4]]) wheels.push(wheel(0.55, 0.5, x, z, z > 0));
  } else if (type === 'mixer') {
    body.add(rbox(2.44, 0.3, 0.3, 0.08, BLACK, 0, 0.66, 4.16)); for (const x of [0.62, -0.62]) body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 20).rotateX(Math.PI / 2).translate(x * 1.45, 0.85, 1.0), CHROME));
    // cement mixer: a turning drum with stripes, a chute out the back
    const p = paintMat(color ?? 0xf1f1f1), dark = mat(0x2b2d31, { metalness: 0.5, roughness: 0.4 }), red = mat(0xd62828);
    body.add(rbox(1.2, 0.45, 8.4, 0.12, dark, 0, 1.0, 0));
    truckCab(body, red, { w: 2.42, l: 2.1, z: 3.1, y0: 0.8, y1: 3.05, wheels: [[3.0, 0.55]], glassY: 1.98, grilleH: 0.5 });
    const drum = new THREE.Group(); drum.position.set(0, 2.9, -1.2); drum.rotation.x = -0.25; body.add(drum); parts.drum = drum;
    const stripes = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#d62828' : '#f1f1f1'; g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + 16, 0); g.lineTo(k * 16 + 32, 32); g.lineTo(k * 16 + 16, 32); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; })();
    const dm = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.5, metalness: 0.2 });
    const d1 = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.6, 2.6, 18), dm); d1.rotation.x = Math.PI / 2; d1.position.z = -1.3; d1.castShadow = true; drum.add(d1);
    const d2 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.25, 1.8, 18), dm); d2.rotation.x = Math.PI / 2; d2.position.z = 0.9; d2.castShadow = true; drum.add(d2);
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 1.6), dark); chute.position.set(0, 1.9, -4.5); chute.rotation.x = 0.5; body.add(chute);
    parts.chute = { x: 0, y: 1.6, z: -5.2 };
    parts.brake = lightsRear(body, 1.1, 1.3, -4.21, 0.3);
    for (const [x, z] of [[1.0, 3.0], [-1.0, 3.0], [1.05, -2.2], [-1.05, -2.2], [1.05, -3.3], [-1.05, -3.3]]) wheels.push(wheel(0.55, 0.45, x, z, z > 2));
  } else if (type === 'race') {
    // an open-wheel race car: needle nose, wings front and back, the driver's helmet in the cockpit
    const p = paintMat(color ?? 0xe5383b), dark = mat(0x1b1d21, { roughness: 0.5 }), white = mat(0xf4f4f4);
    const hw = (z) => z > 0.2 ? 0.36 - 0.24 * ((z - 0.2) / 2.2) ** 0.8 : 0.36, tub = [], top = curve([[-2.1, 0.55], [-1.2, 0.86], [-0.62, 1.08], [-0.5, 0.86], [0.25, 0.7], [1.2, 0.56], [2.4, 0.36]]);
    for (let i = 0; i <= 40; i++) { const z = 2.4 - 4.5 * i / 40, w = hw(z), t = top(z), b = 0.13 + 0.09 * Math.max(0, z - 1) / 1.4; tub.push(Array.from({ length: 21 }, (_, j) => { const a = Math.PI * 2 * j / 20, e = 0.55; return [w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, (t + b) / 2 + (t - b) / 2 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e, z]; })); } body.add(sheet(tub, p, 0.5));        // nose and tub
    for (const s of [1, -1]) { const pod = []; for (let i = 0; i <= 20; i++) { const k = i / 20, z = 0.25 - 2.1 * k, w = 0.28 * Math.sin(Math.min(1, k * 3 + 0.55) * Math.PI / 2) * (1 - 0.6 * k ** 2.5), hh = 0.24 * (1 - 0.45 * k * k); pod.push(Array.from({ length: 17 }, (_, j) => { const a = Math.PI * 2 * j / 16; return [s * 0.42 + w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6, 0.4 + hh * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6, z]; })); } const m = sheet(pod, p, 0.4); body.add(m); m.material = p; body.add(rbox(0.36, 0.3, 0.02, 0.008, SEAM, s * 0.42, 0.41, 0.25)); for (const [z, y] of [[1.55, 0.36], [-1.35, 0.42]]) for (const [dz, dy] of [[0.22, 0], [-0.22, 0], [0.18, 0.12], [-0.18, 0.12]]) { const a = new THREE.Vector3(s * 0.2, y + dy, z + dz), b = new THREE.Vector3(s * 0.82, y + dy * 0.4, z), t = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, a.distanceTo(b), 6), dark); t.position.copy(a).lerp(b, 0.5); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); body.add(t); } }        // sidepods and suspension
    body.add(rbox(1.35, 0.03, 3.0, 0.01, dark, 0, 0.12, -0.7), rbox(0.42, 0.06, 0.6, 0.02, SEAM, 0, 0.8, -0.18)); { const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 10, 24, Math.PI), dark); halo.rotation.x = -Math.PI / 2; halo.position.set(0, 1.0, -0.3); body.add(halo, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.36, 8).rotateX(0.35).translate(0, 0.85, 0.06), dark)); }
    body.add(rbox(1.8, 0.02, 0.34, 0.008, p, 0, 0.2, 2.38));                             // front wing
                                 // rear wing
    for (const s of [1, -1]) { body.add(bx(0.06, 0.7, 0.55, dark, s * 0.72, 0.85, -2.2)); body.add(bx(0.06, 0.25, 0.5, dark, s * 0.94, 0.3, 2.3)); }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 18), white); helmet.position.set(0, 0.93, -0.3); body.add(helmet);
    body.add(rbox(0.26, 0.08, 0.1, 0.03, GLASS, 0, 0.95, -0.175)); for (const k of [0, 1]) body.add(rbox(1.75 - k * 0.1, 0.02, 0.2, 0.008, k ? p : dark, 0, 0.27 + k * 0.06, 2.2 - k * 0.12), rbox(1.36, 0.025, 0.24, 0.01, k ? p : dark, 0, 1.02 + k * 0.16, -2.12 - k * 0.14));
    sideText(body, '7', 0.71, 0.45, -0.75, 0.5, 0.4, '#fff', null);
    lightsFront(body, 0.2, 0.42, 2.31, 0.12);
    parts.brake = lightsRear(body, 0.2, 0.5, -1.95, 0.16);
    for (const [x, z, R, W] of [[0.92, 1.55, 0.34, 0.32], [-0.92, 1.55, 0.34, 0.32], [0.95, -1.35, 0.4, 0.45], [-0.95, -1.35, 0.4, 0.45]]) wheels.push(wheel(R, W, x, z, z > 0));
  } else if (type === 'icecream') {
    // ice cream truck: pastel box, a big cone on the roof, a serving window
    const p = paintMat(color ?? 0xffffff), pink = mat(0xff8fab), dark = mat(0x2b2d31);
    const sh = new Shell({ L: 6.2, W: 2.25, n: 8, top: [[-3.1, 3.36], [2.5, 3.36], [3.1, 3.2]], bot: 0.55, wheels: [[2.0, 0.46], [-1.9, 0.46]], tuck: 0.03, inset: 0.18, edge: 0.1, crown: 0.07, lift: 0 }); add(body, sh.body(p, { dark: UNDER }));
    for (const [a, b] of [[2.95, 2.62], [1.38, -1.28], [-2.52, -2.95]]) add(body, sh.side(pink, a, b, 0.62, 1.2, 0.006, { nu: 14 })); add(body, sh.front(pink, 1.05, 0.62, 1.2, 0.006)); add(body, sh.back(pink, 1.05, 0.62, 1.2, 0.006)); add(body, sh.side(pink, 2.95, -2.95, 1.26, 1.3, 0.008, { nu: 24, nv: 1 }));       // pink band
    add(body, sh.front(GLASS, 0.98, 1.95, 2.95, 0.012, { round: 0.12 })); add(body, sh.side(GLASS, 2.75, 1.75, 2.0, 2.9, 0.012, { round: 0.1 })); add(body, sh.door(SEAM, CHROME, 2.82, 1.66, 0.75, 3.0)); add(body, mirrors(pink, CHROME, 1.1, 2.1, 2.8, 1.5));
    grille(body, sh, 0.45, 0.85, 1.12, 3); { const H = headMat(); add(body, sh.lamp(CHROME, 0.75, 1.0, 0.16, 0.012)); add(body, sh.lamp(H, 0.75, 1.0, 0.125, 0.045)); } body.add(rbox(2.2, 0.2, 0.2, 0.07, CHROME, 0, 0.55, 3.12), rbox(2.2, 0.2, 0.2, 0.07, CHROME, 0, 0.55, -3.12));
    body.add(rbox(0.05, 0.95, 2.1, 0.02, GLASS, -1.125, 2.42, -0.6)); body.add(rbox(0.34, 0.05, 2.2, 0.02, CHROME, -1.25, 1.9, -0.6));                         // serving window
    for (let k = 0; k < 8; k++) { const a = rbox(0.62, 0.035, 0.3, 0.012, k % 2 ? pink : p, -1.38, 2.92, 0.45 - k * 0.3); a.rotation.z = 0.32; body.add(a); }                         // awning
    sideText(body, 'ICE CREAM', 1.13, 1.58, -0.6, 2.4, 0.42, '#ff5d8f', null);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 32), mat(0xd9a066)); cone.rotation.x = Math.PI; cone.position.set(0, 4.15, -0.4); body.add(cone);
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 18), mat(0xffb3c6)); scoop.position.set(0, 4.95, -0.4); body.add(scoop);
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0xd62828)); cherry.position.set(0, 5.5, -0.4); body.add(cherry);
    parts.brake = lightsRear(body, 1.0, 1.3, -3.11, 0.3);
    for (const [x, z] of [[0.95, 2.0], [-0.95, 2.0], [0.95, -1.9], [-0.95, -1.9]]) wheels.push(wheel(0.46, 0.36, x, z, z > 0));
  }
  for (const w of wheels) root.add(w.pivot);
  parts.head = lastHead;
  mergeStatic(body);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  addSignals(parts);
  return parts;
}

const SIGNAL = new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff5000, emissiveIntensity: 2.6, roughness: 0.3 });
/**
 * Turn signals: amber lamps at the outer ends of the headlights and tail lights, one mesh for each side
 * (parts.sig = [left, right]). They're only there while they're lit, so they cost nothing the rest of the time.
 */
export function addSignals(parts) {
  const { body } = parts, v = new THREE.Vector3(), all = new THREE.Box3(), ends = { front: [], rear: [] };
  body.updateMatrixWorld(true); const inv = body.matrixWorld.clone().invert(), M = new THREE.Matrix4();
  body.traverse((o) => {
    if (!o.isMesh) return; M.multiplyMatrices(inv, o.matrixWorld); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); all.union(o.geometry.boundingBox.clone().applyMatrix4(M));
    const to = o.material === parts.head ? ends.front : o.material === parts.brake ? ends.rear : null; if (!to) return;
    const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) to.push(v.fromBufferAttribute(P, i).applyMatrix4(M).toArray());
  });
  const lamp = (pts, s, f) => {
    let y = 0, x = 0, z = 0, w = 0.2;
    const side = pts.filter((p) => p[0] * s > 0.15);
    if (side.length) { x = Math.max(...side.map((p) => p[0] * s)); const edge = side.filter((p) => p[0] * s > x - 0.1); y = (Math.min(...edge.map((p) => p[1])) + Math.max(...edge.map((p) => p[1]))) / 2; z = f * Math.max(...edge.map((p) => p[2] * f)); }
    else if (pts.length) { x = 0.26; w = 0.1; y = pts.reduce((a, p) => a + p[1], 0) / pts.length; z = f * Math.max(...pts.map((p) => p[2] * f)) - f * 0.05; }       // (a motorcycle: one lamp in the middle)
    else { x = Math.min(all.max.x, -all.min.x) - 0.15; y = 1.1; z = (f > 0 ? all.max.z : all.min.z); }
    return new RoundedBoxGeometry(w, 0.13, 0.12, 2, 0.04).translate(s * (x - 0.02), y, z);
  };
  if (parts.sig) for (const m of parts.sig) m.removeFromParent();
  parts.sig = [1, -1].map((s) => { const m = new THREE.Mesh(mergeGeometries([lamp(ends.front, s, 1), lamp(ends.rear, s, -1)]), SIGNAL); m.visible = false; body.add(m); return m; });
  // a semi's trailer has its own at the back
  const T = parts.trailer; if (T && !T.sig) {
    const pts = []; T.group.updateMatrixWorld(true); const ti = T.group.matrixWorld.clone().invert();
    T.group.traverse((o) => { if (!o.isMesh || o.material !== T.brake) return; M.multiplyMatrices(ti, o.matrixWorld); const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(M).toArray()); });
    T.sig = [1, -1].map((s) => { const m = new THREE.Mesh(lamp(pts, s, -1), SIGNAL); m.visible = false; T.group.add(m); return m; });
  }
}

/** Flames for the monster truck's sides (on clear, so the paint shows through). */
function canvasFlames(color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 80;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 512, 0); grad.addColorStop(0, '#ffe14d'); grad.addColorStop(0.5, '#ff7b00'); grad.addColorStop(1, '#d00000');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(0, 10); g.lineTo(0, 70);
  for (let k = 0; k < 7; k++) { const x = 70 + k * 62; g.quadraticCurveTo(x - 20, 74, x + 26, 46 + (k % 2) * 14); g.quadraticCurveTo(x - 6, 40, x + 30, 10 + (k % 3) * 8); g.quadraticCurveTo(x - 10, 20, x - 30, 10); }
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Fewer draw calls: merge the body's fixed pieces (direct children only) that share a material. */
function mergeStatic(group) {
  const byMat = new Map();
  for (const o of [...group.children]) {
    if (!o.isMesh || o.isLineSegments) continue;
    const g = o.geometry;
    if (!g.index || !g.attributes.uv || !g.attributes.normal) continue;
    o.updateMatrix();
    const geo = g.clone().applyMatrix4(o.matrix);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    geo.morphAttributes = {};
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push({ o, geo });
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map((l) => l.geo), false);
    if (!merged) continue;
    for (const l of list) group.remove(l.o);
    const m = new THREE.Mesh(merged, mat); m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
}

