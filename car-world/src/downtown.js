// The street level of downtown: shop fronts, awnings, signs, ledges and roof edges, things on the roofs,
// benches, bins and hydrants. And the mountains. (Its own random numbers, so the map stays the same.)
import * as THREE from 'three';
import { rng, canvasTex } from './kit.js?v=20261226b';
import { CURB } from './layout.js?v=20261226b';

const NAMES = [['CORNER BAKERY', '#7a2f2a', '#f7e9cf'], ['BLUE MOON DINER', '#1c3f66', '#ffffff'], ['TOY BOX', '#d8432e', '#ffe27a'], ['BOOK NOOK', '#2d4a35', '#efe6cf'], ['PIZZA PLACE', '#a11d1d', '#ffffff'], ['AUTO PARTS', '#20242a', '#ffb52e'], ['FLOWER SHOP', '#5b3a63', '#ffe3ef'], ['CITY BANK', '#e6e1d4', '#26384a'], ['BIKE WORKS', '#0f5a5e', '#ffffff'], ['ICE CREAM', '#f1b7c4', '#5a2434'], ['HARDWARE', '#7a4b1c', '#fff2d6'], ['PET STORE', '#2f6f9f', '#ffffff'], ['BURGERS', '#c9651b', '#fff6e0'], ['BARBER', '#f2efe8', '#a51f1f'], ['GAME WORLD', '#2b2350', '#8ff0ff'], ['COFFEE', '#38261b', '#f3dfc0']];
const AWN = [0x9c2b2b, 0x1f5a4a, 0x24466f, 0xc98a2b, 0x5a2f55, 0x33383d];

/** buildings: [{x0, z0, x1, z1, y1, sides: [which sides face a street], podium}] */
export function dress(group, buildings) {
  const R = rng(4242), boxes = [], glass = { p: [], n: [], u: [], i: [] }, signs = { p: [], n: [], u: [], i: [] }, awn = { p: [], n: [], c: [], i: [] }; let shop = 0;
  const box = (x, y, z, w, h, d, c) => boxes.push([x, y, z, w, h, d, c]);
  const quad = (o, a, b, c, d, n, uv, col) => { const k = o.p.length / 3; for (const q of [a, b, c, d]) o.p.push(...q); for (let j = 0; j < 4; j++) { o.n.push(...n); if (col) o.c.push(col.r, col.g, col.b); } if (uv) o.u.push(...uv); o.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const B of buildings) {
    const y0 = CURB, stone = [0x8d8a84, 0x6f6a63, 0xb9b1a2, 0x4a4d52][Math.floor(R() * 4)], frame = [0x23272b, 0x3a2a20, 0xd8d5cc][Math.floor(R() * 3)], H = 4.3;
    for (const [nx, nz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const len = nz ? B.x1 - B.x0 : B.z1 - B.z0, cx = nx ? (nx > 0 ? B.x1 : B.x0) : (B.x0 + B.x1) / 2, cz = nz ? (nz > 0 ? B.z1 : B.z0) : (B.z0 + B.z1) / 2;
      const tx = nz, tz = -nx;      // along the wall, to the right as you face it
      const at = (s, y, out) => [cx + tx * s + nx * out, y, cz + tz * s + nz * out], bar = (s, y, w, h, out, dep, c) => { const p = at(s, y, out); box(p[0], p[1], p[2], nz ? w : dep, h, nz ? dep : w, c); };
      // roof edge and the ledge over the shops
      bar(0, B.y1 - 0.25, len + 0.5, 0.45, 0.12, 0.5, stone); bar(0, B.y1 - 0.65, len + 0.25, 0.3, 0.05, 0.3, stone);
      if (!B.sides.some(([a, b]) => a === nx && b === nz)) continue;
      const n = Math.max(1, Math.round(len / 5.2)), bay = len / n; let left = 0, name = 0, col = AWN[0], has = false;
      bar(0, y0 + H + 0.12, len + 0.3, 0.24, 0.1, 0.42, stone); bar(0, y0 + 0.18, len + 0.1, 0.36, 0.08, 0.2, stone);
      for (let k = 0; k < n; k++) {
        const s = -len / 2 + (k + 0.5) * bay, w = bay - 0.5;
        bar(s - bay / 2 + (k ? 0 : 0.22), y0 + H / 2, 0.5, H, 0.1, 0.26, stone); if (k === n - 1) bar(s + bay / 2 - 0.22, y0 + H / 2, 0.5, H, 0.1, 0.26, stone);
        if (!left) { left = 1 + Math.floor(R() * 2); name = Math.floor(R() * NAMES.length); col = AWN[Math.floor(R() * AWN.length)]; has = R() < 0.5; shop++; if (left > n - k) left = n - k;
          const m = s + (left - 1) * bay / 2, sw = Math.min(left * bay - 1.2, 5.4), sh = sw / 8, u = (name % 2) / 2, v = 1 - (Math.floor(name / 2) + 1) / 8; bar(m, y0 + 3.72, left * bay - 0.1, 0.82, 0.15, 0.24, new THREE.Color(NAMES[name][1]).getHex()); quad(signs, at(m - sw / 2, y0 + 3.72 - sh / 2, 0.282), at(m + sw / 2, y0 + 3.72 - sh / 2, 0.282), at(m + sw / 2, y0 + 3.72 + sh / 2, 0.282), at(m - sw / 2, y0 + 3.72 + sh / 2, 0.282), [nx, 0, nz], [u, v, u + 0.5, v, u + 0.5, v + 0.125, u, v + 0.125]); }
        left--;
        const g0 = y0 + 0.36, g1 = y0 + 3.31, id = shop * 3 + k * 7 + 0.0; quad(glass, at(s - w / 2, g0, 0.045), at(s + w / 2, g0, 0.045), at(s + w / 2, g1, 0.045), at(s - w / 2, g1, 0.045), [nx, 0, nz], [id, shop, id + 0.999, shop, id + 0.999, shop + 0.999, id, shop + 0.999]);
        const door = left === 0; for (const f of door ? [-0.17, 0.17] : [0]) bar(s + f * w, (g0 + g1) / 2, 0.07, g1 - g0, 0.07, 0.09, frame); bar(s, g0 + 0.04, w, 0.09, 0.07, 0.09, frame); bar(s, g1 - 0.6, w, 0.07, 0.07, 0.09, frame);
        if (door) { bar(s, y0 + 0.2, w * 0.34, 0.42, 0.12, 0.2, frame); bar(s + w * 0.12, y0 + 1.25, 0.035, 0.7, 0.15, 0.05, 0xc9ccd0); }
        if (has) { const c = new THREE.Color(col), c2 = c.clone().lerp(new THREE.Color(0xf4f0e6), 0.85), S = 8, a0 = y0 + 3.3, a1 = y0 + 2.72, o = 1.15; for (let j = 0; j < S; j++) { const l = s - w / 2 + j * w / S, r = l + w / S, cc = j % 2 ? c2 : c, nn = [nx * 0.45, 0.89, nz * 0.45]; quad(awn, at(l, a1, o), at(r, a1, o), at(r, a0, 0.2), at(l, a0, 0.2), nn, null, cc); quad(awn, at(l, a1 - 0.2, o), at(r, a1 - 0.2, o), at(r, a1, o), at(l, a1, o), [nx, 0, nz], null, cc); } }
        else if (R() < 0.5) { bar(s - w * 0.32, y0 + 0.32, 0.9, 0.5, 0.62, 0.55, 0x59524a); for (let j = 0; j < 4; j++) bar(s - w * 0.32 + (R() - 0.5) * 0.7, y0 + 0.68, 0.24, 0.3 + R() * 0.2, 0.62 + (R() - 0.5) * 0.25, 0.24, [0x3f6b2c, 0x54803a, 0x2f5526][j % 3]); }
      }
    }
    // on the roof: air conditioners, pipes, a water tank or a mast
    const w = B.x1 - B.x0, d = B.z1 - B.z0, rx = () => B.x0 + 2 + R() * (w - 4), rz = () => B.z0 + 2 + R() * (d - 4);
    for (let k = 0; k < 3; k++) { const x = rx(), z = rz(); box(x, B.y1 + 0.75, z, 2.2, 1.3, 1.5, 0xa9adb0); box(x, B.y1 + 1.45, z, 1.1, 0.12, 1.1, 0x33373a); box(x + 1.6, B.y1 + 0.3, z, 1.4, 0.3, 0.3, 0x8e9296); }
    if (B.y1 > 60) { const x = (B.x0 + B.x1) / 2, z = (B.z0 + B.z1) / 2; box(x, B.y1 + 7, z, 0.3, 14, 0.3, 0xc9ccd0); box(x, B.y1 + 4, z, 1.6, 0.14, 0.14, 0xc9ccd0); box(x, B.y1 + 14.1, z, 0.3, 0.3, 0.3, 0xe02a1c); }
    // on the pavement: benches by the wall, bins and hydrants near the kerb
    for (const [nx, nz] of B.sides) { const len = nz ? w : d; for (let s = -len / 2 + 5; s < len / 2 - 4; s += 13 + R() * 6) { const cx = nx ? (nx > 0 ? B.x1 : B.x0) : (B.x0 + B.x1) / 2, cz = nz ? (nz > 0 ? B.z1 : B.z0) : (B.z0 + B.z1) / 2, q = (a, y, o, sx, sy, so, c) => { const x = cx + nz * (s + a) + nx * o, z = cz - nx * (s + a) + nz * o; box(x, y0 + y, z, nz ? sx : so, sy, nz ? so : sx, c); };
      if (R() < 0.6) { for (let j = 0; j < 4; j++) q(0, 0.45, 0.62 + j * 0.12, 1.7, 0.035, 0.1, 0x8a5a34); for (let j = 0; j < 3; j++) q(0, 0.62 + j * 0.13, 0.55, 1.7, 0.1, 0.035, 0x8a5a34); for (const a of [-0.7, 0.7]) { q(a, 0.22, 0.8, 0.05, 0.44, 0.42, 0x1f2326); q(a, 0.6, 0.52, 0.05, 0.75, 0.04, 0x1f2326); } }
      else { q(0, 0.45, 0.55, 0.5, 0.9, 0.5, 0x23442f); q(0, 0.93, 0.55, 0.56, 0.08, 0.56, 0x18301f); } } }
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), boxes.length), m4 = new THREE.Matrix4(), c = new THREE.Color();
  boxes.forEach(([x, y, z, w, h, d, k], i) => { m4.makeScale(w, h, d); m4.setPosition(x, y, z); im.setMatrixAt(i, m4); im.setColorAt(i, c.set(k)); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im);
  const mesh = (o, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); if (o.u && o.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); if (o.c) g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i); const q = new THREE.Mesh(g, m); q.receiveShadow = true; group.add(q); return q; };
  const gm = new THREE.MeshStandardMaterial({ color: 0x0c1012, roughness: 0.05, metalness: 0.25 }); gm.userData.surf = 'shop'; mesh(glass, gm);
  mesh(awn, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })).castShadow = true;
  const t = canvasTex(1024, 512, (g, W, H) => NAMES.forEach(([n, bg, fg], i) => { const x = (i % 2) * W / 2, y = Math.floor(i / 2) * H / 8; g.fillStyle = bg; g.fillRect(x, y, W / 2, H / 8); g.fillStyle = fg; g.font = `${i % 3 === 0 ? 'italic 700 44px Georgia, serif' : i % 3 === 1 ? '800 42px system-ui, sans-serif' : '700 40px Futura, Avenir Next, sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + W / 4, y + H / 16 + 2); }), { repeat: false });
  const sm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }); mesh(signs, sm); return sm;
}

/** Real mountains: one big ring of land with ridges and valleys, snow on the tops (surfaces.js colours it). */
export function mountains(group) {
  const A = 720, K = 64, r0 = 1750, r1 = 5200, P = [], I = [], h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
  const ridge = (x, y) => { let s = 0, a = 0.5, w = 1, f = 1; for (let o = 0; o < 7; o++) { let n = 1 - Math.abs(noise(x * f + o * 17.3, y * f - o * 9.1) * 2 - 1); n = n * n * w; s += n * a; w = Math.min(1, n * 1.7); a *= 0.5; f *= 2.07; } return s; };
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let k = 0; k <= K; k++) { const r = r0 + (r1 - r0) * (k / K) ** 1.15; for (let j = 0; j < A; j++) { const t = j / A * Math.PI * 2, x = Math.cos(t) * r, z = Math.sin(t) * r, big = 0.55 + 0.75 * noise(x / 1500 + 5, z / 1500 + 9); const h = 1050 * ridge(x / 1250 + 3.1, z / 1250 + 7.7) * big * ss(2050, 3700, r + 500 * (noise(x / 500, z / 500) - 0.5)) + 46 * noise(x / 260, z / 260) * ss(1800, 2300, r); const H = h > 330 ? 330 + 420 * (1 - Math.exp(-(h - 330) / 420)) : h; P.push(x, -8 + H, z); } }
  for (let k = 0; k < K; k++) for (let j = 0; j < A; j++) { const a = k * A + j, b = k * A + (j + 1) % A, c = a + A, d = b + A; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(A * 3) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }); m.userData.surf = 'mountain'; const o = new THREE.Mesh(g, m); o.userData.noMap = true; group.add(o);
}

/** Jets of water for the fountain. */
export function jets(group, x, y, z) {
  const m = new THREE.MeshStandardMaterial({ color: 0xe8f4fa, transparent: true, opacity: 0.42, roughness: 0.1, depthWrite: false }), arc = (r, h, a, y0, n) => { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, y0, 0), new THREE.Vector3(Math.cos(a) * r * 0.5, y0 + h * 2, Math.sin(a) * r * 0.5), new THREE.Vector3(Math.cos(a) * r, 0.8, Math.sin(a) * r)), t = new THREE.Mesh(new THREE.TubeGeometry(c, 14, n, 6), m); t.position.set(x, y, z); t.userData.noMap = true; group.add(t); };
  for (let k = 0; k < 14; k++) arc(4.1, 1.3, k / 14 * Math.PI * 2, 3.0, 0.045); for (let k = 0; k < 6; k++) arc(1.4, 1.5, k / 6 * Math.PI * 2 + 0.3, 3.0, 0.06);
}
