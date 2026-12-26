// The motorcycle and the working machines (tractor, tank, excavator, forklift): shaped bodies, tubes, tracks
// with real pads and road wheels, hydraulic rams. models.js calls these with its own materials (M).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (a) => new THREE.Vector3(...a);
export const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const clean = (g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; };
/** Several shapes as one mesh (quick to draw). */
export const join = (list, m) => mesh(mergeGeometries(list.map(clean)), m);
export const rb = (w, h, d, r, x, y, z) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.004, h / 2 - 0.004, d / 2 - 0.004)).translate(x, y, z);
export const bar = (a, b, r, r2 = r, n = 14) => { const A = V(a), B = V(b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
const pipe = (pts, r, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), n, r, 10);
export const disc = (R, w, x, y, z, n = 24) => new THREE.CylinderGeometry(R, R, w, n).rotateZ(Math.PI / 2).translate(x, y, z);
/** A smooth body through rounded sections: [z, middle y, half width, half height, squareness (2 round .. 6 boxy)]. */
export function loft(S, n = 28, fine = 5) {
  const P = [], ix = [], rows = [], at = (k, t) => { const c = (i) => S[Math.max(0, Math.min(S.length - 1, i))]; const a = c(k - 1), b = c(k), d = c(k + 1), e = c(k + 2); return b.map((_, j) => { const q = (b[j] ?? 2.6), w = d[j] ?? 2.6, m0 = (w - (a[j] ?? 2.6)) / 2, m1 = ((e[j] ?? 2.6) - q) / 2, u = t * t, v = u * t; return (2 * v - 3 * u + 1) * q + (v - 2 * u + t) * m0 + (3 * u - 2 * v) * w + (v - u) * m1; }); };
  for (let k = 0; k < S.length - 1; k++) for (let i = 0; i < fine; i++) rows.push(at(k, i / fine)); rows.push(S[S.length - 1]);
  for (const [z, y, w, h, e = 2.6] of rows) for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(Math.max(0.001, w) * Math.sign(c) * Math.abs(c) ** (2 / e), y + Math.max(0.001, h) * Math.sign(s) * Math.abs(s) ** (2 / e), z); }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; if (S[0][0] < S[S.length - 1][0]) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); }
  const up = S[0][0] < S[S.length - 1][0]; for (const [r, f] of [[0, up], [rows.length - 1, !up]]) { const k = P.length / 3; for (let j = 0; j < n; j++) P.push(P[(r * n + j) * 3], P[(r * n + j) * 3 + 1], P[(r * n + j) * 3 + 2]); P.push(0, rows[r][1], rows[r][0]); for (let j = 0; j < n; j++) { const a = k + j, b = k + (j + 1) % n; if (f) ix.push(k + n, b, a); else ix.push(k + n, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** A flat shape cut from thick plate, seen from the side: points [z, y]. */
export function plate(pts, w, x = 0, bevel = 0.02) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -w / 2 + bevel).rotateY(-Math.PI / 2).translate(x, 0, 0);
}
/** A crawler track: pads all the way round, road wheels, a toothed sprocket. */
function track(x, W, L, H, y, dark, steel, wheels = 6) {
  const r = H / 2, st = L - H, per = st * 2 + Math.PI * H, n = Math.round(per / 0.19), pads = [], whe = [];
  for (let i = 0; i < n; i++) { let s = i / n * per, z, yy, a; if (s < st) { z = -st / 2 + s; yy = r; a = 0; } else if (s < st + Math.PI * r) { const t = (s - st) / r; z = st / 2 + Math.sin(t) * r; yy = Math.cos(t) * r; a = t; } else if (s < st * 2 + Math.PI * r) { z = st / 2 - (s - st - Math.PI * r); yy = -r; a = Math.PI; } else { const t = (s - st * 2 - Math.PI * r) / r + Math.PI; z = -st / 2 + Math.sin(t) * r; yy = Math.cos(t) * r; a = t; }
    pads.push(new THREE.BoxGeometry(W, 0.05, 0.165).rotateX(a).translate(x, y + yy, z), new THREE.BoxGeometry(W * 0.96, 0.05, 0.035).translate(0, 0.04, 0).rotateX(a).translate(x, y + yy, z)); }
  pads.push(new THREE.BoxGeometry(W * 0.5, H * 0.5, st).translate(x, y, 0));
  for (const s of [1, -1]) for (let k = 0; k < wheels; k++) { const z = -st / 2 + st * k / (wheels - 1), R = k === 0 || k === wheels - 1 ? r * 0.86 : r * 0.62, yy = k === 0 || k === wheels - 1 ? y : y - r * 0.3; whe.push(disc(R, 0.08, x + s * W * 0.33, yy, z, 26), disc(R * 0.62, 0.05, x + s * (W * 0.33 + 0.05), yy, z, 22), disc(R * 0.26, 0.09, x + s * (W * 0.33 + 0.07), yy, z, 14)); }
  return [join(pads, dark), join(whe, steel)];
}
const ram = (a, b, M) => { const A = V(a), B = V(b), m = A.clone().lerp(B, 0.56).toArray(); return [join([bar(a, m, 0.075)], M.BLACK), join([bar(m, b, 0.042)], M.CHROME)]; };
const lamp = (r, x, y, z) => new THREE.CylinderGeometry(r, r, 0.05, 18).rotateX(Math.PI / 2).translate(x, y, z);
const put = (g, ...l) => { for (const m of l.flat()) g.add(m); };

export function moto(body, parts, wheels, p, M) {
  const alu = M.mat(0x8d939a, { metalness: 0.9, roughness: 0.32 }), eng = M.mat(0x2c3035, { metalness: 0.75, roughness: 0.42 }), H = M.headMat(), T = M.tailMat();
  put(body,
    mesh(loft([[-0.2, 0.93, 0.09, 0.05], [-0.08, 0.95, 0.15, 0.11], [0.14, 0.99, 0.205, 0.155], [0.34, 0.98, 0.19, 0.15], [0.5, 0.95, 0.1, 0.09]]), p),                                        // tank
    mesh(loft([[-0.98, 1.06, 0.035, 0.03], [-0.86, 1.045, 0.09, 0.055], [-0.6, 0.98, 0.135, 0.075], [-0.3, 0.9, 0.13, 0.07], [-0.12, 0.86, 0.09, 0.05]]), p),                                  // tail
    mesh(loft([[0.36, 0.99, 0.17, 0.17], [0.55, 1.0, 0.215, 0.18], [0.76, 0.97, 0.18, 0.15], [0.93, 0.92, 0.085, 0.07], [0.97, 0.91, 0.03, 0.03]]), p),                                         // nose
    mesh(loft([[-0.22, 0.36, 0.11, 0.05], [0.0, 0.36, 0.16, 0.1], [0.3, 0.4, 0.165, 0.13], [0.44, 0.48, 0.1, 0.1]]), p),                                                                      // belly
    mesh(loft([[-0.72, 1.05, 0.09, 0.035], [-0.5, 1.0, 0.13, 0.045], [-0.3, 0.955, 0.135, 0.045], [-0.12, 0.965, 0.09, 0.04]]), M.BLACK));                                                     // seat
  for (const s of [1, -1]) body.add(mesh(plate([[0.46, 1.02], [0.72, 0.95], [0.6, 0.72], [0.42, 0.42], [0.2, 0.36], [0.24, 0.62], [0.34, 0.84]], 0.03, s * 0.185, 0.012), p));             // side panels
  const fins = []; for (let k = 0; k < 7; k++) fins.push(rb(0.27, 0.014, 0.25, 0.006, 0, 0.6 + k * 0.034, 0.16)); body.add(join([rb(0.3, 0.26, 0.42, 0.06, 0, 0.5, 0.02), rb(0.2, 0.3, 0.2, 0.04, 0, 0.68, 0.15), disc(0.1, 0.36, 0, 0.5, -0.06), disc(0.075, 0.37, 0, 0.5, 0.14), ...fins], eng));
  body.add(join([...[1, -1].flatMap((s) => [bar([s * 0.1, 0.98, 0.44], [s * 0.13, 0.55, -0.24], 0.03, 0.035), bar([s * 0.085, 0.5, -0.2], [s * 0.1, 0.33, -0.72], 0.035, 0.026), bar([s * 0.12, 0.72, -0.18], [s * 0.1, 0.93, -0.6], 0.016)])], alu));
  body.add(join([1, -1].flatMap((s) => [bar([s * 0.105, 0.33, 0.75], [s * 0.105, 0.62, 0.665], 0.032), rb(0.05, 0.09, 0.09, 0.02, s * 0.105, 0.33, 0.75), bar([s * 0.105, 1.08, 0.5], [s * 0.27, 1.07, 0.42], 0.013)]), M.BLACK));
  body.add(join([1, -1].map((s) => bar([s * 0.105, 0.6, 0.67], [s * 0.105, 1.08, 0.53], 0.022)), M.CHROME));
  body.add(join([1, -1].flatMap((s) => [bar([s * 0.25, 1.072, 0.427], [s * 0.36, 1.06, 0.37], 0.02), bar([s * 0.24, 1.09, 0.47], [s * 0.35, 1.075, 0.42], 0.007), bar([s * 0.17, 1.12, 0.6], [s * 0.27, 1.24, 0.56], 0.008), rb(0.12, 0.06, 0.03, 0.014, s * 0.31, 1.26, 0.56), bar([s * 0.12, 0.42, -0.2], [s * 0.24, 0.42, -0.2], 0.014)]), M.BLACK));
  body.add(join([pipe([[0.1, 0.62, 0.3], [0.13, 0.42, 0.42], [0.15, 0.29, 0.22], [0.15, 0.3, -0.2], [0.17, 0.36, -0.36]], 0.028)], M.CHROME), join([bar([0.17, 0.35, -0.34], [0.2, 0.52, -0.9], 0.05, 0.062, 18)], alu), join([bar([0.2, 0.518, -0.89], [0.2, 0.524, -0.91], 0.046, 0.046)], M.BLACK));
  body.add(mesh(loft([[0.42, 1.2, 0.02, 0.02], [0.52, 1.2, 0.12, 0.1], [0.7, 1.09, 0.14, 0.07], [0.8, 1.02, 0.1, 0.03]]), M.GLASS));
  const arc = []; for (let k = 0; k <= 10; k++) { const a = -0.5 + k * 0.16; arc.push([Math.sin(a) * 0.375 + 0.75, Math.cos(a) * 0.375 + 0.33]); } for (let k = 10; k >= 0; k--) { const a = -0.5 + k * 0.16; arc.push([Math.sin(a) * 0.35 + 0.75, Math.cos(a) * 0.35 + 0.33]); } body.add(mesh(plate(arc, 0.15, 0, 0.006), p));
  body.add(join([1, -1].map((s) => rb(0.075, 0.035, 0.05, 0.015, s * 0.075, 0.955, 0.875)), H), join([rb(0.13, 0.035, 0.03, 0.012, 0, 1.055, -0.965)], T), join([rb(0.15, 0.1, 0.012, 0.005, 0, 0.86, -0.9), bar([0, 0.98, -0.8], [0, 0.86, -0.9], 0.012)], M.BLACK));
  parts.brake = T; for (const [z, w] of [[0.75, 0.13], [-0.72, 0.19]]) wheels.push(M.wheel(0.33, w, 0, z, z > 0, 'moto'));
  parts.seat = { x: 0, y: 0.16, z: -0.45, pose: 'moto' };
}

export function tractor(body, parts, wheels, p, M) {
  const yel = M.mat(0xf1c40f, { roughness: 0.4 }), iron = M.mat(0x2a2d30, { roughness: 0.6, metalness: 0.5 }), H = M.headMat(), T = M.tailMat();
  body.add(mesh(loft([[-0.15, 1.5, 0.46, 0.42, 5], [0.5, 1.5, 0.46, 0.43, 5], [1.4, 1.47, 0.43, 0.42, 4.5], [1.95, 1.43, 0.4, 0.4, 4], [2.12, 1.4, 0.34, 0.35, 3.6]], 36), p));          // bonnet
  body.add(join([rb(0.5, 0.42, 2.7, 0.08, 0, 0.92, 0.55), rb(0.74, 0.56, 0.95, 0.12, 0, 0.92, -0.75), rb(0.52, 0.5, 0.5, 0.06, 0, 0.98, 0.6), disc(0.2, 1.7, 0, 0.85, -0.9), rb(1.36, 0.14, 0.16, 0.05, 0, 0.52, 1.45), rb(0.3, 0.42, 0.3, 0.05, 0, 0.72, 1.45), rb(0.62, 0.2, 0.3, 0.05, 0, 0.85, 2.05), bar([0, 0.6, -1.2], [0, 0.6, -1.6], 0.05)], iron));
  body.add(join([rb(0.58, 0.52, 0.03, 0.012, 0, 1.4, 2.115)], M.SEAM)); { const b = []; for (let k = 0; k < 7; k++) b.push(rb(0.56, 0.016, 0.03, 0.006, 0, 1.19 + k * 0.07, 2.13)); for (const s of [1, -1]) for (let k = 0; k < 6; k++) b.push(rb(0.012, 0.03, 0.62, 0.005, s * 0.448, 1.3 + k * 0.06, 1.15)); body.add(join(b, iron)); }
  body.add(join([1, -1].flatMap((s) => [rb(0.012, 0.09, 1.7, 0.005, s * 0.462, 1.68, 0.85)]), yel));
  for (const s of [1, -1]) { const a = [], b = []; for (let k = 0; k <= 14; k++) { const t = -1.15 + k * 0.15, q = [Math.sin(t) * 0.98 - 0.9, Math.cos(t) * 0.98 + 0.85]; a.push(q); b.unshift([Math.sin(t) * 0.94 - 0.9, Math.cos(t) * 0.94 + 0.85]); } body.add(mesh(plate([...a, ...b], 0.56, s * 0.98, 0.014), p)); body.add(mesh(plate([...a, [0.0, 1.0], [-1.6, 1.0]], 0.04, s * 0.7, 0.01), p)); }
  body.add(join([rb(1.3, 0.06, 0.95, 0.02, 0, 1.18, -0.22), rb(0.42, 0.42, 0.18, 0.05, 0, 1.6, -0.2), rb(0.3, 0.06, 0.3, 0.02, 0.72, 0.8, 0.05)], M.BLACK));
  body.add(mesh(new THREE.SphereGeometry(0.31, 24, 12, 0, 6.3, 1.7, 1.45).scale(1, 0.45, 0.95).translate(0, 1.67, -0.78), M.BLACK), join([rb(0.54, 0.09, 0.48, 0.04, 0, 1.59, -0.76), rb(0.54, 0.44, 0.1, 0.045, 0, 1.84, -1.03), bar([0, 1.2, -0.8], [0, 1.6, -0.8], 0.06), bar([0, 1.72, -0.18], [0, 1.94, -0.33], 0.02)], M.BLACK));
  { const g = new THREE.TorusGeometry(0.2, 0.018, 10, 30).rotateX(-0.95).translate(0, 1.96, -0.34); body.add(join([g, bar([-0.19, 1.96, -0.34], [0.19, 1.96, -0.34], 0.012)], M.BLACK)); }
  body.add(join([bar([0.3, 1.85, 1.35], [0.3, 2.35, 1.35], 0.06, 0.06, 18), pipe([[0.3, 2.3, 1.35], [0.3, 2.72, 1.35], [0.3, 2.84, 1.27]], 0.036)], M.CHROME), join([bar([-0.28, 1.85, 1.3], [-0.28, 2.05, 1.3], 0.05), bar([-0.28, 2.05, 1.3], [-0.28, 2.17, 1.3], 0.09)], M.BLACK));
  body.add(join([1, -1].flatMap((s) => [bar([s * 0.66, 1.9, -1.35], [s * 0.66, 2.75, -1.32], 0.035)]).concat([bar([-0.66, 2.75, -1.32], [0.66, 2.75, -1.32], 0.035)]), iron));      // roll bar
  body.add(join([1, -1].map((s) => rb(0.17, 0.1, 0.03, 0.02, s * 0.2, 1.69, 2.1)), H), join([1, -1].map((s) => rb(0.16, 0.08, 0.04, 0.02, s * 1.0, 1.55, -1.72)), T)); parts.brake = T;
  const w = (R, W, x, z, f) => { const q = M.wheel(R, W, x, z, f, 'tractor'); q.spin.children.forEach((c) => { if (c.material === M.RIM) c.material = yel; }); wheels.push(q); };
  w(0.85, 0.5, 0.98, -0.9, false); w(0.85, 0.5, -0.98, -0.9, false); w(0.45, 0.3, 0.78, 1.45, true); w(0.45, 0.3, -0.78, 1.45, true);
  parts.seat = { x: 0, y: 0.78, z: -0.75, pose: 'sit' };
}

export function tank(body, parts, wheels, ol, M) {
  const dark = M.mat(0x1f2119, { roughness: 0.85, metalness: 0.3 }), H = M.headMat(), T = M.tailMat();
  for (const s of [1, -1]) { put(body, track(s * 1.35, 0.72, 7.1, 0.92, 0.52, dark, ol, 8)); body.add(join([plate([[-3.45, 1.12], [3.3, 1.12], [3.6, 0.92], [3.62, 0.96], [3.32, 1.17], [-3.45, 1.17]], 0.82, s * 1.36, 0.008), ...[-2.6, -1.4, -0.2, 1.0, 2.2].map((z) => rb(0.035, 0.42, 1.14, 0.015, s * 1.78, 0.93, z)), rb(0.42, 0.24, 0.95, 0.04, s * 1.42, 1.29, -1.2), rb(0.42, 0.2, 0.7, 0.04, s * 1.42, 1.27, 0.55)], ol)); }
  body.add(mesh(plate([[-3.4, 0.62], [-3.5, 1.1], [-3.25, 1.62], [1.7, 1.66], [3.42, 1.06], [3.05, 0.45], [-2.9, 0.42]], 2.0, 0, 0.05), ol));
  { const l = []; for (let k = 0; k < 7; k++) l.push(rb(1.5, 0.04, 0.09, 0.015, 0, 1.68, -3.0 + k * 0.17)); body.add(join([...l, bar([0.5, 0.75, 3.2], [0.5, 0.75, 3.45], 0.07), bar([-0.5, 0.75, 3.2], [-0.5, 0.75, 3.45], 0.07), rb(0.7, 0.07, 0.5, 0.03, 0.4, 1.6, 1.95), bar([0.6, 1.0, -3.45], [0.6, 1.0, -3.7], 0.1)], dark)); }
  const turret = new THREE.Group(); turret.position.set(0, 1.8, -0.3); body.add(turret); parts.turret = turret;
  const t = loft([[-1.65, 0.36, 0.85, 0.28, 4], [-1.3, 0.38, 1.1, 0.34, 4], [0.1, 0.4, 1.16, 0.4, 3.6], [0.95, 0.4, 0.95, 0.36, 3.2], [1.5, 0.42, 0.5, 0.24, 3]], 36); turret.add(mesh(t, ol), join([new THREE.CylinderGeometry(1.0, 1.05, 0.14, 40).translate(0, -0.06, 0), new THREE.CylinderGeometry(0.36, 0.4, 0.16, 26).translate(0.4, 0.84, -0.4), new THREE.CylinderGeometry(0.31, 0.31, 0.05, 26).translate(0.4, 0.94, -0.4)], ol));
  turret.add(join([...[0, 1, 2, 3, 4, 5].map((k) => rb(0.13, 0.08, 0.06, 0.02, 0.4 + Math.sin(k * 1.05) * 0.37, 0.87, -0.4 + Math.cos(k * 1.05) * 0.37)), bar([-0.75, 0.6, -1.2], [-0.78, 2.6, -1.35], 0.012, 0.005), bar([0.4, 1.12, -0.2], [0.4, 1.14, 0.85], 0.03), rb(0.09, 0.12, 0.45, 0.02, 0.4, 1.1, -0.15), bar([0.4, 0.92, -0.05], [0.4, 1.1, -0.05], 0.025), ...[0, 1, 2].map((k) => bar([-0.95 + 0.06 * k, 0.55, 0.75 + k * 0.14], [-1.12 + 0.06 * k, 0.68, 0.95 + k * 0.14], 0.045))], dark), join([rb(1.7, 0.03, 0.03, 0.01, 0, 0.28, -2.0), rb(1.7, 0.03, 0.03, 0.01, 0, 0.62, -2.0), ...[-0.84, -0.42, 0, 0.42, 0.84].map((x) => rb(0.03, 0.36, 0.03, 0.01, x, 0.45, -2.0)), ...[-0.84, 0.84].map((x) => rb(0.03, 0.03, 0.45, 0.01, x, 0.28, -1.8))], dark));
  const barrel = new THREE.Group(); barrel.position.set(0, 0.45, 1.4); turret.add(barrel); parts.barrel = barrel;
  barrel.add(join([rb(0.62, 0.46, 0.4, 0.12, 0, 0, 0.08), bar([0, 0, 0.1], [0, 0, 0.7], 0.2, 0.17, 24), bar([0, 0, 0.6], [0, 0, 4.2], 0.125, 0.095, 24), bar([0, 0, 2.1], [0, 0, 2.65], 0.165, 0.16, 24)], ol), join([bar([0, 0, 4.15], [0, 0, 4.55], 0.15, 0.15, 20), bar([0, 0, 4.53], [0, 0, 4.57], 0.09, 0.09, 16)], dark));
  for (const s of [1, -1]) { const a = M.textPanel('★', 0.55, 0.55, '#ffffff', null); a.position.set(s * 1.175, 0.4, -0.1); a.rotation.y = s * Math.PI / 2; turret.add(a); }
  body.add(join([1, -1].map((s) => lamp(0.09, s * 1.3, 1.24, 3.2)), H), join([1, -1].map((s) => rb(0.2, 0.09, 0.05, 0.02, s * 1.3, 1.05, -3.5)), T)); parts.brake = T;
}

export function excavator(body, parts, wheels, y, M) {
  const dark = M.mat(0x26282b, { roughness: 0.7, metalness: 0.35 }), steel = M.mat(0x5b6066, { roughness: 0.45, metalness: 0.8 });
  for (const s of [1, -1]) put(body, track(s * 1.25, 0.66, 4.5, 0.86, 0.47, dark, y, 6)); body.add(join([rb(1.9, 0.36, 2.0, 0.1, 0, 0.72, 0), new THREE.CylinderGeometry(0.85, 0.95, 0.3, 36).translate(0, 1.02, 0)], dark));
  const cab = new THREE.Group(); cab.position.set(0, 1.15, 0); body.add(cab); parts.cab = cab;
  cab.add(join([rb(2.6, 0.14, 3.0, 0.04, 0, 0.08, -0.25), rb(1.35, 0.85, 1.9, 0.12, -0.6, 0.55, -0.9), rb(1.15, 0.85, 1.3, 0.12, 0.7, 0.55, -1.15), rb(0.62, 0.55, 1.1, 0.08, -0.98, 0.42, 0.6)], y));
  cab.add(mesh(loft([[-2.15, 0.58, 1.05, 0.38, 3.4], [-1.95, 0.6, 1.24, 0.46, 4], [-1.55, 0.6, 1.3, 0.47, 5]], 36), dark));                                                      // counterweight
  { const l = []; for (const s of [1, -1]) for (let k = 0; k < 8; k++) l.push(rb(0.012, 0.035, 0.75, 0.005, s * 1.285, 0.35 + k * 0.065, -1.15)); cab.add(join([...l, bar([-0.75, 0.95, -1.1], [-0.75, 1.5, -1.1], 0.06), bar([-0.75, 1.5, -1.1], [-0.75, 1.62, -1.22], 0.055), bar([-1.2, 0.95, -0.2], [-1.2, 1.4, -0.2], 0.018), bar([-1.2, 1.4, -0.2], [-1.2, 1.4, -1.6], 0.018), bar([-1.2, 0.95, -1.6], [-1.2, 1.4, -1.6], 0.018)], dark)); }
  // the operator's cab: corner posts, glass all round, a seat and levers inside
  const P = [[-0.12, 1.15], [1.05, 1.15]], B = [[-0.1, -0.35], [1.1, -0.35]], prof = [[1.15, 0.15], [1.12, 0.75], [0.85, 2.0], [0.7, 2.1], [-0.35, 2.1], [-0.42, 2.0], [-0.42, 0.15]];
  cab.add(join([rb(1.18, 0.1, 1.2, 0.05, 0.66, 2.1, 0.17), rb(1.18, 0.62, 0.08, 0.03, 0.66, 0.45, 1.1), rb(1.18, 0.7, 1.5, 0.05, 0.66, 0.4, 0.36), ...[0.1, 1.22].flatMap((x) => [bar([x, 0.7, 1.12], [x, 2.08, 0.75], 0.04), bar([x, 0.7, -0.38], [x, 2.08, -0.38], 0.045), bar([x, 0.7, 0.3], [x, 2.08, 0.3], 0.03)])], y));
  cab.add(mesh(plate(prof.map(([z, q]) => [z * 0.985, Math.max(0.72, q)]), 1.13, 0.66, 0.01), M.GLASS), join([1, -1].map((s) => lamp(0.06, 0.66 + s * 0.4, 2.2, 0.62)), M.headMat()));
  const boom = new THREE.Group(); boom.position.set(-0.35, 1.1, 0.9); cab.add(boom); parts.boom = boom;
  boom.add(join([plate([[-0.18, -0.2], [0.5, -0.12], [1.75, 0.34], [2.4, 0.33], [4.08, -0.17], [4.2, 0], [4.05, 0.17], [2.5, 0.78], [1.7, 0.8], [0.5, 0.38], [-0.12, 0.22]], 0.4, 0, 0.03)], y), join([disc(0.13, 0.52, 0, 0, 0), disc(0.12, 0.5, 0, 0, 4.0), disc(0.09, 0.5, 0, 0.52, 2.05)], steel)); for (const s of [1, -1]) put(boom, ram([s * 0.3, -0.55, 0.15], [s * 0.3, 0.46, 2.0], M)); put(boom, ram([0, 0.88, 1.9], [0, 0.42, 3.7], M)); boom.add(join([pipe([[0.12, 0.45, 0.4], [0.12, 0.88, 1.7], [0.12, 0.84, 2.5], [0.12, 0.25, 3.95]], 0.022), pipe([[0.05, 0.45, 0.4], [0.05, 0.88, 1.7], [0.05, 0.84, 2.5], [0.05, 0.25, 3.95]], 0.022)], M.BLACK));
  const stick = new THREE.Group(); stick.position.set(0, 0, 4.0); boom.add(stick); parts.stick = stick;
  stick.add(join([plate([[-0.62, 0.3], [-0.2, -0.22], [0.3, -0.24], [2.72, -0.12], [2.8, 0], [2.72, 0.12], [0.5, 0.3], [-0.45, 0.48]], 0.3, 0, 0.025)], y), join([disc(0.1, 0.44, 0, 0, 2.7)], steel)); put(stick, ram([0, 0.4, 0.2], [0, 0.32, 2.1], M)); stick.add(join([bar([0.19, 0.32, 2.1], [0.19, 0.02, 2.35], 0.035), bar([-0.19, 0.32, 2.1], [-0.19, 0.02, 2.35], 0.035), bar([0, 0.32, 2.1], [0, 0.3, 2.75], 0.04)], steel));
  const bucket = new THREE.Group(); bucket.position.set(0, 0, 2.7); stick.add(bucket); parts.bucket = bucket;
  const side = [[-0.3, 0.12], [0.5, 0.25], [0.56, -0.2], [0.42, -0.5], [0.1, -0.56], [-0.32, -0.46]], rim = [[0.5, 0.25], [0.56, -0.2], [0.42, -0.5], [0.1, -0.56], [-0.32, -0.46], [-0.32, -0.41], [0.08, -0.5], [0.37, -0.45], [0.5, -0.18], [0.45, 0.25]];
  bucket.add(join([plate(side, 0.05, 0.53, 0.01), plate(side, 0.05, -0.53, 0.01), plate(rim, 1.06, 0, 0.008), rb(0.12, 0.3, 0.4, 0.03, 0.2, 0.1, 0.3), rb(0.12, 0.3, 0.4, 0.03, -0.2, 0.1, 0.3)], dark), join([-0.46, -0.23, 0, 0.23, 0.46].map((x) => plate([[-0.3, -0.48], [-0.3, -0.39], [-0.55, -0.42]], 0.1, x, 0.008)), steel));
  const load = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 3), M.mat(0x6d4c31, { roughness: 1, metalness: 0 })); { const a = load.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), q = a.getY(i), z = a.getZ(i), k = 1 + 0.1 * Math.sin(x * 11 + z * 7) * Math.cos(q * 9 + z * 5); a.setXYZ(i, x * k, q * k, z * k); } load.geometry.computeVertexNormals(); } load.scale.set(0.98, 0.6, 0.85); load.position.set(0, -0.15, 0.08); load.visible = false; bucket.add(load); parts.bucketLoad = load;
  parts.seat = null;
}

export function forklift(body, parts, wheels, y, M) {
  const dark = M.mat(0x25282b, { roughness: 0.6, metalness: 0.4 }), steel = M.mat(0x83888e, { metalness: 0.9, roughness: 0.3 }), H = M.headMat(), T = M.tailMat();
  body.add(mesh(loft([[-1.42, 0.86, 0.5, 0.34, 3.4], [-1.28, 0.84, 0.62, 0.42, 4], [-0.9, 0.82, 0.66, 0.44, 5], [-0.5, 0.8, 0.65, 0.42, 5]], 36), y), join([rb(1.28, 0.36, 1.35, 0.08, 0, 0.42, 0.1), rb(1.2, 0.5, 0.2, 0.07, 0, 0.78, 0.68)], y));
  body.add(join([rb(1.14, 0.05, 1.0, 0.02, 0, 0.61, 0.15), rb(0.95, 0.12, 0.05, 0.02, 0, 0.78, -1.41), rb(0.54, 0.12, 0.5, 0.05, 0, 1.24, -0.45), rb(0.52, 0.5, 0.11, 0.05, 0, 1.52, -0.72), bar([0, 0.9, 0.62], [0, 1.38, 0.28], 0.03), new THREE.TorusGeometry(0.17, 0.018, 10, 28).rotateX(-0.9).translate(0, 1.4, 0.26), ...[0.22, 0.3, 0.38].map((x) => bar([x, 1.0, 0.55], [x, 1.22, 0.5], 0.012))], M.BLACK));
  body.add(join([1, -1].flatMap((s) => [bar([s * 0.58, 0.9, 0.7], [s * 0.54, 2.35, 0.35], 0.035), bar([s * 0.58, 1.05, -1.0], [s * 0.54, 2.35, -0.8], 0.035)]).concat([-0.75, -0.5, -0.25, 0, 0.25].map((z) => rb(1.08, 0.035, 0.05, 0.012, 0, 2.37, z)), [1, -1].map((s) => rb(0.06, 0.05, 1.25, 0.02, s * 0.53, 2.37, -0.22))), dark));
  body.add(join([1, -1].flatMap((s) => [rb(0.08, 2.6, 0.13, 0.02, s * 0.45, 1.4, 0.95), rb(0.05, 2.5, 0.09, 0.015, s * 0.36, 1.38, 0.98)]).concat([rb(0.94, 0.1, 0.09, 0.02, 0, 2.66, 0.93), rb(0.94, 0.1, 0.09, 0.02, 0, 0.3, 0.9)]), dark), join([1, -1].map((s) => bar([s * 0.24, 0.3, 0.9], [s * 0.24, 1.6, 0.9], 0.045)), M.BLACK), join([1, -1].map((s) => bar([s * 0.24, 1.6, 0.9], [s * 0.24, 2.6, 0.9], 0.026)), M.CHROME));
  const forks = new THREE.Group(); forks.position.set(0, 0.12, 1.05); body.add(forks); parts.forks = forks;
  forks.add(join([rb(1.0, 0.07, 0.06, 0.02, 0, 0.12, 0), rb(1.0, 0.07, 0.06, 0.02, 0, 0.46, 0), ...[-0.46, -0.23, 0, 0.23, 0.46].map((x) => rb(0.035, 1.0, 0.04, 0.012, x, 0.6, 0)), rb(1.0, 0.05, 0.04, 0.012, 0, 1.09, 0)], dark), join([1, -1].map((s) => plate([[0.03, 0], [1.15, 0.005], [1.15, 0.025], [0.1, 0.06], [0.08, 0.55], [0.03, 0.55]], 0.13, s * 0.3, 0.006)), steel));
  const am = M.mat(0xff9d1c, { emissive: 0xff7a00, emissiveIntensity: 0.5 }); body.add(join([new THREE.CylinderGeometry(0.06, 0.07, 0.12, 16).translate(0.3, 2.45, -0.65)], am), join([1, -1].map((s) => lamp(0.065, s * 0.5, 2.24, 0.42)), H), join([1, -1].map((s) => rb(0.15, 0.08, 0.04, 0.02, s * 0.42, 1.05, -1.4)), T)); parts.brake = T;
  for (const [x, z, R] of [[0.6, 0.55, 0.3], [-0.6, 0.55, 0.3], [0.58, -0.85, 0.25], [-0.58, -0.85, 0.25]]) wheels.push(M.wheel(R, 0.25, x, z, z < 0, 'truck'));
  parts.seat = { x: 0, y: 0.75, z: -0.45, pose: 'sit' };
}
