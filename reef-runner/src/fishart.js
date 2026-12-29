// How sea animals are built: a body skinned round a side profile, painted skin with a pattern for each
// kind, fins with rays, glassy eyes, and a swimming motion worked out on the graphics card.
import * as THREE from 'three';
import { rng, TAU, clamp, lerp, ss, curve, loft, merge, paint, at, C, noise } from './util.js?v=8a46a8f';
import { patch } from './ocean.js?v=8a46a8f';

const WANT = ['position', 'normal', 'uv', 'color'];
// a flat fin given as rows of [x, y, z] from root (row 0) to tip; double sided; v runs through the fin strip of the skin
export function fin(rows, sheet = 0) {
  const n = rows[0].length, pos = [], uv = [], idx = []; rows.forEach((r, j) => r.forEach((p, i) => { pos.push(...p); uv.push((sheet + 0.04 + 0.92 * i / (n - 1)) / 4, 0.76 + 0.225 * j / (rows.length - 1)); }));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// fish body: length 1, nose at z = +0.5, tail at -0.5. top/bot/wid are [t, size] lists (t 0 = nose, 1 = tail root)
export function fishGeo(o) {
  const top = curve(o.top), bot = curve(o.bot), wid = curve(o.wid), rings = [], S = o.seg || 13, n = o.n || 10, L = o.body || 0.84;
  for (let i = 0; i <= S; i++) { const t = (i / S) ** 1.12; rings.push({ c: [0, (top(t) - bot(t)) / 2 * 0, 0.5 - t * L], r: [1, 0, 0], y: [0, 1, 0], w: Math.max(0.002, wid(t)), u: Math.max(0.002, top(t)), d: Math.max(0.002, bot(t)), t }); }
  const body = loft(rings.reverse(), n, { pow: 0.9 }); { const uv = body.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 0.74); }
  const parts = [body], z = (t) => 0.5 - t * L, tw = [];
  for (const [t0, t1, h, sweep = 0.05, side = 1, sheet = 0] of o.fins || []) { const m = 9, a = [], b = [], c = []; for (let i = 0; i <= m; i++) { const u = i / m, t = lerp(t0, t1, u), y = (side > 0 ? top(t) : bot(t)) * side * 0.94, k = typeof h === 'function' ? h(u) : h * Math.sin(Math.min(1, u * 1.6 + 0.15) * 1.57) * (1 - 0.55 * u * u); a.push([0, y, z(t)]); b.push([0, y + side * k * 0.55, z(t) - sweep * 0.5]); c.push([0, y + side * k, z(t) - sweep]); } parts.push(fin([a, b, c], sheet)); }
  { // tail
    const T = o.tail || {}, h = T.h || 0.2, l = T.l || 0.18, f = T.fork ?? 0.5, r0 = Math.max(top(1), bot(1)) * 0.95, a = [], b = [], c = [], m = 10; for (let i = 0; i <= m; i++) { const u = i / m * 2 - 1, e = Math.abs(u); const y1 = u * h, end = l * (T.round ? Math.sqrt(1 - u * u * 0.7) : 1 - f + f * e ** 1.3); a.push([0, u * r0, z(1) + 0.01]); b.push([0, lerp(u * r0, y1, 0.62), z(1) - end * 0.5]); c.push([0, y1, z(1) - end]); } parts.push(fin([a, b, c], 1)); }
  { const P = o.pec || [0.30, 0.16, 0.10], [t, l, w] = P; for (const s of [1, -1]) { const x = wid(t) * 0.93, y = -bot(t) * 0.25, a = [], b = [], c = []; for (let i = 0; i <= 5; i++) { const u = i / 5; a.push([s * x, y + (0.5 - u) * w * 0.35, z(t) - u * 0.01]); b.push([s * (x + l * 0.35), y + (0.5 - u) * w * 0.9 - l * 0.12, z(t) - l * 0.45 - u * 0.02]); c.push([s * (x + l * 0.55), y + (0.5 - u) * w - l * 0.3, z(t) - l * (0.95 - Math.abs(u - 0.4) * 0.35)]); } parts.push(fin([a, b, c], 2)); }
    if (o.pelv !== 0) for (const s of [1, -1]) { const t2 = o.pelvT || 0.38, y = -bot(t2) * 0.9; parts.push(fin([[[s * 0.012, y, z(t2)], [s * 0.012, y, z(t2 + 0.06)]], [[s * 0.05, y - (o.pelv || 0.09), z(t2 + 0.1)], [s * 0.03, y - (o.pelv || 0.09) * 0.6, z(t2 + 0.14)]]], 2)); } }
  for (const g of parts) paint(g, 0xffffff);
  { const [t, y, r] = o.eye || [0.13, 0.25, 0.022], x = wid(t) * 0.86; for (const s of [1, -1]) { const e = new THREE.SphereGeometry(r, 8, 6); { const p = e.attributes.position, a = new Float32Array(p.count * 3), ic = C(o.iris || 0xd8c060); for (let i = 0; i < p.count; i++) { const k = p.getX(i) * s / r; const c = k > 0.72 ? C(0x050505) : k > 0.25 ? ic : C(0x202020); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } e.setAttribute('color', new THREE.BufferAttribute(a, 3)); const uv = e.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.995, 0.995); } parts.push(at(e, s * x, y * (y > 0 ? top(t) : bot(t)), z(t), 0, 0, 0, [0.55, 1, 1])); } }
  for (const g of o.extra || []) parts.push(g);
  return merge(parts, WANT);
}
// the skin: 512 x 256. Top three quarters is the side of the body (nose left, back at the top); the strip
// below holds the fins: back fin, tail, side fins, spare. The very last corner is white (for eyes).
export function skin(o, W = 512) {
  const c = document.createElement('canvas'); c.width = W; c.height = W / 2; const x = c.getContext('2d'), r = rng(o.seed || 3), H = W / 2, B = H * 0.75, q = (t) => t * W, hex = (k) => '#' + C(k).getHexString();
  const g = x.createLinearGradient(0, 0, 0, B); for (const [p, k] of o.base) g.addColorStop(p, hex(k)); x.fillStyle = g; x.fillRect(0, 0, W, B);
  if (o.draw) o.draw(x, W, B, r, hex);
  if (o.scales !== 0) { const s = W / (o.scaleN || 46); for (let j = 0; j < B / s * 1.6; j++) for (let i = 9; i < W / s; i++) { const X = i * s + (j & 1 ? s / 2 : 0), Y = j * s * 0.62; x.strokeStyle = 'rgba(0,0,0,.17)'; x.lineWidth = W / 512; x.beginPath(); x.arc(X, Y, s * 0.55, -1.2, 1.2); x.stroke(); x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.arc(X - s * 0.1, Y, s * 0.3, 0, 7); x.fill(); } }
  for (let i = 0; i < 1500; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; x.fillRect(r() * W, r() * B, 3, 2); }
  if (o.gill !== 0) { x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = W / 170; x.beginPath(); x.ellipse(q(0.15), B * 0.5, q(0.085), B * 0.3, 0, -1.25, 1.25); x.stroke(); }
  if (o.mouth !== 0) { x.strokeStyle = 'rgba(20,0,0,.6)'; x.lineWidth = W / 150; x.beginPath(); x.moveTo(0, B * (o.mouthY || 0.58)); x.quadraticCurveTo(q(0.03), B * 0.6, q(o.mouthL || 0.05), B * (o.mouthY || 0.58) + B * 0.06); x.stroke(); }
  (o.fins || [o.base[0][1], o.base[0][1], o.base[0][1], 0xffffff]).forEach((k, i) => { const X = i * W / 4, w = W / 4, gg = x.createLinearGradient(0, B, 0, H), a = Array.isArray(k) ? k : [k, C(k).clone().lerp(C(0xffffff), 0.18)]; a.forEach((e, j) => gg.addColorStop(j / (a.length - 1), hex(e))); x.fillStyle = gg; x.fillRect(X, B, w, H - B); for (let j = 0; j < 22; j++) { x.strokeStyle = j & 1 ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.16)'; x.lineWidth = W / 400; x.beginPath(); x.moveTo(X + w * (j + 0.5) / 22, B); x.lineTo(X + w * (j + 0.5) / 22, H); x.stroke(); } });
  if (o.after) o.after(x, W, B, H, hex); x.fillStyle = '#fff'; x.fillRect(W * 0.985, H * 0.985, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}

// ---------- the swimming motion ----------
// side: wriggles left-right (fish, sharks). vert: up-down (dolphins, whales). flap: wings (rays), and turtles' flippers.
const MOTION = {
  side: 'float k = clamp(0.5 - q.z / uLen, 0.0, 1.0); float w = sin(ph - k * uWave) * uAmp * (0.10 + 0.90 * k * k) * act * uLen; float dw = cos(ph - k * uWave) * uAmp * (0.10 + 0.90 * k * k) * act * uWave; q.x += w + bend * k * k * uLen; NN.z += NN.x * dw * 0.8;',
  vert: 'float k = clamp(0.5 - q.z / uLen, 0.0, 1.0); q.y += (sin(ph - k * uWave) * uAmp * (0.06 + 0.94 * k * k) * act + 0.0) * uLen; q.x += bend * k * k * uLen;',
  flap: 'float s = abs(q.x) / uLen; float f = sin(ph - s * uWave - (0.5 - q.z / uLen) * 0.9) * act + 0.18; float body = smoothstep(uBody, uBody * 2.2, s); q.y += f * uAmp * s * s * uLen * 2.2 * body; q.x *= 1.0 - abs(f) * 0.12 * s; float tl = smoothstep(-0.35, -1.1, q.z / uLen); q.x += sin(ph * 0.5 + q.z / uLen * 3.0) * 0.10 * tl * uLen;',
};
// inst: one of many (each with its own phase), otherwise a single animal with uniforms you can drive
export function swimMat(map, kind, { len = 1, amp = 0.1, wave = 4, body = 0.12, inst = false, rough = 0.42, metal = 0.0, emissive = 0, two = true, glow = null, silver = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: rough, metalness: metal, side: two ? THREE.DoubleSide : THREE.FrontSide });
  const u = { uLen: { value: len }, uAmp: { value: amp }, uWave: { value: wave }, uBody: { value: body }, uPh: { value: 0 }, uAct: { value: 1 }, uBend: { value: 0 }, uSilver: { value: silver }, uGlow: { value: C(glow || 0x000000) }, uFlash: { value: 0 } };
  patch(m, `swim-${kind}-${inst ? 1 : 0}`, { u, v: [['#include <common>', `#include <common>\nuniform float uLen, uAmp, uWave, uBody, uPh, uAct, uBend; ${inst ? 'attribute vec2 aPh;' : ''}\nvec3 swimP(vec3 q, inout vec3 NN) { ${inst ? 'float ph = aPh.x, act = aPh.y, bend = 0.0;' : 'float ph = uPh, act = uAct, bend = uBend;'} ${MOTION[kind]} return q; }`], ['#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 sP = swimP(position, objectNormal);'], ['#include <begin_vertex>', 'vec3 transformed = sP;']],
    f: [['#include <common>', '#include <common>\nuniform float uSilver, uFlash; uniform vec3 uGlow;'], ['#include <lights_fragment_end>', '#include <lights_fragment_end>\n { float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0); reflectedLight.indirectSpecular += uSilver * diffuseColor.rgb * skyThrough(vWPos) * uSunCol * (0.10 + 0.5 * pow(abs(normal.y), 6.0)); totalEmissiveRadiance += uGlow * diffuseColor.rgb + uFlash * vec3(0.8, 0.25, 0.2) + fr * 0.0; }']] });
  m.u = u; return m;
}

// ---------- big animals: skinned rings, coloured point by point ----------
// prof: [t, up, down, half width, y offset]; f(t, v) gives the colour (v 0 back .. 1 belly)
export function bigBody(o) {
  const g = (i) => curve(o.prof.map((p) => [p[0], p[i]])), U = g(1), D = g(2), Wd = g(3), Y = o.prof[0].length > 4 ? g(4) : () => 0, rings = [], S = o.seg || 34, n = o.n || 22, L = o.len;
  for (let i = 0; i <= S; i++) { const t = i / S; rings.push({ c: [0, Y(t) * L, (0.5 - t) * L], r: [1, 0, 0], y: [0, 1, 0], w: Math.max(0.001, Wd(t)) * L, u: Math.max(0.001, U(t)) * L, d: Math.max(0.001, D(t)) * L, t }); }
  const b = loft(rings.reverse(), n, { pow: o.pow || 0.92 }); if (o.warp) { const p = b.attributes.position; for (let i = 0; i < p.count; i++) { const q = o.warp(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, ...q); } b.computeVertexNormals(); }
  const uv = b.attributes.uv, a = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) { const c = C(o.f(uv.getX(i), uv.getY(i), i)); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } b.setAttribute('color', new THREE.BufferAttribute(a, 3)); return b;
}
// a solid fin with an aerofoil section: root line (front, back), tip line, thickness; curved edges
export function wingFin({ root: [rf, rb], tip: [tf, tb], th = 0.02, col = 0x556070, col2 = null, n = 7, curveF = 0.12, curveB = -0.1, tipCol = null }) {
  const F = new THREE.Vector3(...rf), B = new THREE.Vector3(...rb), f = new THREE.Vector3(...tf), b = new THREE.Vector3(...tb), ch = B.clone().sub(F), sp = f.clone().add(b).sub(F).sub(B).multiplyScalar(0.5), nn = new THREE.Vector3().crossVectors(ch, sp).normalize(), pos = [], cols = [], idx = [], m = 8; const chd = ch.clone().normalize();
  for (let j = 0; j <= n; j++) { const v = j / n, A = F.clone().lerp(f, v).addScaledVector(chd, -Math.sin(v * Math.PI) * curveF * ch.length()), E = B.clone().lerp(b, v).addScaledVector(chd, Math.sin(v * Math.PI) * curveB * ch.length()), T = th * (1 - v * 0.85); for (let i = 0; i <= m * 2; i++) { const k = i <= m ? i / m : 2 - i / m, s = i <= m ? 1 : -1, t = k ** 1.3, y = 2.6 * Math.sqrt(t) * (1 - t) * T * s; const p = A.clone().lerp(E, t).addScaledVector(nn, y); pos.push(p.x, p.y, p.z); const c = C(col2 && s < 0 ? col2 : col).clone(); if (tipCol) c.lerp(C(tipCol), ss(0.62, 0.78, v)); c.multiplyScalar(0.88 + 0.12 * Math.sin(t * 40)); cols.push(c.r, c.g, c.b); } }
  const w = m * 2 + 1; for (let j = 0; j < n; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, c = a + w; idx.push(a, a + 1, c, c, a + 1, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const eye = (x, y, z, r, iris = 0x181818) => { const out = []; for (const s of [1, -1]) { const e = new THREE.SphereGeometry(r, 12, 8), p = e.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = p.getX(i) * s / r, c = C(k > 0.78 ? 0x000000 : k > 0.3 ? iris : 0x101010); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } e.setAttribute('color', new THREE.BufferAttribute(a, 3)); out.push(at(e, s * x, y, z)); } return merge(out, WANT); };
export const join = (l) => merge(l, WANT);
