// The countryside outside the Beltway: big squares of farmland between the country roads. Each one is
// split into fields (corn, wheat, plowed dirt, hay, pasture) with a farmstead (red barn, silo,
// farmhouse, hay bales, a tractor), a patch of forest or a pond. North of town on the main road there's
// a truck stop with semis and a heliport.
import * as THREE from 'three';
import { FIELDS } from './layout.js?v=20261226b';
import { addBox, addCircle } from './collide.js?v=20261226b';
import { buildSpeedway } from './speedway.js?v=20261226b';
import { buildArena } from './arena.js?v=20261226b';
import { buildAirport } from './airport.js?v=20261226b';
import { Geo, rowsTex, noiseTex, canvasTex, signMesh, helipad, props } from './kit.js?v=20261226b';

export function buildCountry(group, R, { low }) {
  const crops = [
    rowsTex('#6b4f2e', '#4f8a2e', { seed: 51 }),         // corn
    rowsTex('#d8b45a', '#c39a3e', { seed: 52, rowW: 0.6 }),   // wheat
    rowsTex('#6e5135', '#4e3826', { seed: 53, rowW: 0.3 }),   // plowed
    rowsTex('#cbb26a', '#a8a052', { seed: 54, rowW: 0.25 }),  // hay stubble
    noiseTex('#86b257', 0.3, 128, 55),                        // pasture
    rowsTex('#5d4a2e', '#7aa33a', { seed: 56, rowW: 0.55 }),  // young crops
  ];
  const cropGeo = crops.map(() => new Geo());
  const tracks = new Geo();
  const red = new Geo(), white = new Geo(), dark = new Geo(), wood = new Geo();
  const bales = [];
  const info = { farms: [], truckstop: null, heliport: null, speedway: null, arena: null };

  // the truck stop and heliport: north of town, beside the main road at x = 44
  const tsCell = FIELDS.find((f) => f.x0 > 40 && f.x0 < 60 && f.z1 < -570);

  // the Speedway: the square south-east of town (see track.js)
  const swCell = FIELDS.find((f) => f.x0 > 570 && f.z0 > 570);
  // the Monster Arena: the square south-west of town (see arenamap.js)
  const arCell = FIELDS.find((f) => f.x1 < -570 && f.z0 > 570);
  // the airport: the square north-west of town (airport.js)
  const apCell = FIELDS.find((f) => f.x1 < -570 && f.z1 < -570);
  // the army base: the square north-east of town (military.js, built by main.js)
  info.armyCell = FIELDS.find((f) => f.x0 > 570 && f.z1 < -570);
  // the junkyard: the strip of pasture south of town (main.js builds it, so it can talk to the game)
  info.junkCell = FIELDS.find((f) => f.x0 > -40 && f.x1 < 40 && f.z0 > 570);

  for (const f of FIELDS) {
    if (f === swCell) { info.speedway = buildSpeedway(group); continue; }
    if (f === arCell) { info.arena = buildArena(group, f); continue; }
    if (f === apCell) { info.airport = buildAirport(group, f); continue; }
    if (f === info.armyCell) continue;
    const w = f.x1 - f.x0, d = f.z1 - f.z0;
    const m = 8;
    if (f === info.junkCell) {
      // pasture, with the junkyard (main.js) on the first 180 m; trees down the middle after that
      cropGeo[4].flat(f.x0 + 4, f.z0 + 184, f.x1 - 4, f.z1 - 4, 0.02, 8);
      for (let s = 190; s < d - 10; s += 16) props.trees.push([(f.x0 + f.x1) / 2 + (R() - 0.5) * 8, f.z0 + s, 1 + R() * 0.5]);
      continue;
    }
    if (Math.min(w, d) < 100) {
      // narrow strip between the two main roads: pasture with a line of trees down the middle
      cropGeo[4].flat(f.x0 + 4, f.z0 + 4, f.x1 - 4, f.z1 - 4, 0.02, 8);
      const long = w > d;
      for (let s = 10; s < (long ? w : d) - 10; s += 16) props.trees.push(long ? [f.x0 + s, (f.z0 + f.z1) / 2 + (R() - 0.5) * 8, 1 + R() * 0.5] : [(f.x0 + f.x1) / 2 + (R() - 0.5) * 8, f.z0 + s, 1 + R() * 0.5]);
      continue;
    }
    // 3 × 3 fields with dirt tracks between them
    const n = 3, fw = (w - 2 * m) / n, fd = (d - 2 * m) / n;
    const farmAt = f === tsCell ? -1 : Math.floor(R() * 9);
    const forestAt = R() < 0.6 ? (farmAt + 1 + Math.floor(R() * 7)) % 9 : -1;
    const pondAt = R() < 0.35 ? (farmAt + 4) % 9 : -1;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const k = a * n + b;
      const x0 = f.x0 + m + a * fw + 3, x1 = f.x0 + m + (a + 1) * fw - 3, z0 = f.z0 + m + b * fd + 3, z1 = f.z0 + m + (b + 1) * fd - 3;
      if (f === tsCell && a === 0 && b === n - 1) { truckStop(group, x0, z0, x1, z1, info); continue; }
      if (f === tsCell && a === 1 && b === n - 1) { heliport(group, x0, z0, x1, z1, info); continue; }
      if (k === farmAt) {
        // pasture all round, the farmyard (70 × 80 m) in the middle of the field
        cropGeo[4].flat(x0, z0, x1, z1, 0.02, 8);
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        farmstead(group, R, cx - 35, cz - 40, cx + 35, cz + 40, red, white, dark, wood, bales, info);
        continue;
      }
      if (k === forestAt) {
        cropGeo[4].flat(x0, z0, x1, z1, 0.02, 8);
        for (let x = x0 + 6; x < x1 - 4; x += 9) for (let z = z0 + 6; z < z1 - 4; z += 9) if (R() < 0.75) props.trees.push([x + (R() - 0.5) * 5, z + (R() - 0.5) * 5, 1 + R() * 0.7, R() < 0.7]);
        continue;
      }
      if (k === pondAt) {
        cropGeo[4].flat(x0, z0, x1, z1, 0.02, 8);
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.min(x1 - x0, z1 - z0) * 0.3;
        const pond = new THREE.Mesh(new THREE.CircleGeometry(r, 72), Object.assign(new THREE.MeshStandardMaterial({ color: 0x3f86b8, roughness: 0.08 }), { userData: { surf: 'water' } }));
        pond.rotation.x = -Math.PI / 2; pond.position.set(cx, 0.04, cz); pond.receiveShadow = true; group.add(pond);
        for (let t = 0; t < 14; t++) { const ang = R() * Math.PI * 2, rr = r + 4 + R() * 10; props.trees.push([cx + Math.cos(ang) * rr, cz + Math.sin(ang) * rr, 0.9 + R() * 0.6]); }
        continue;
      }
      // a crop field; rows run across or along at random (a second geometry for the turned ones would
      // be needed to rotate UVs, so long fields just get their own crop)
      cropGeo[Math.floor(R() * 4) + (R() < 0.3 ? 2 : 0)].flat(x0, z0, x1, z1, 0.02, 8);
    }
    // dirt tracks between the fields
    for (let a = 1; a < n; a++) tracks.flat(f.x0 + m + a * fw - 3, f.z0 + m, f.x0 + m + a * fw + 3, f.z1 - m, 0.015, 6);
    for (let b = 1; b < n; b++) tracks.flat(f.x0 + m, f.z0 + m + b * fd - 3, f.x1 - m, f.z0 + m + b * fd + 3, 0.015, 6);
    // trees along the field edges by the roads
    for (let s = 12; s < w - 12; s += 22) if (R() < 0.5) props.trees.push([f.x0 + s, f.z0 + 4, 0.9 + R() * 0.5]);
  }

  crops.forEach((t, k) => { if (!cropGeo[k].empty) group.add(cropGeo[k].mesh(new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), { cast: false })); });
  group.add(tracks.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#9b7f5a', 0.3, 64, 57), roughness: 1 }), { cast: false }));
  group.add(red.mesh(as(new THREE.MeshStandardMaterial({ color: 0xa8322a, roughness: 0.85 }), 'boards')));
  group.add(white.mesh(as(new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.8 }), 'siding')));
  group.add(dark.mesh(new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.9 })));
  group.add(wood.mesh(new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.95 })));
  if (bales.length) {
    const bm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 14).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8bf6a, roughness: 1 }), bales.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    bales.forEach(([x, z, a], i) => { q.setFromAxisAngle(up, a); m4.compose(new THREE.Vector3(x, 0.75, z), q, one); bm.setMatrixAt(i, m4); addCircle(x, z, 0.8, 1.5); });
    bm.castShadow = bm.receiveShadow = true;
    group.add(bm);
  }
  return info;
}

/** A gable roof over (x0..x1, z0..z1) with the ridge along z. */
function gableZ(roof, ends, x0, z0, x1, z1, yE, rise, o = 0.6) {
  const xc = (x0 + x1) / 2, yR = yE + rise;
  roof.quad([x0 - o, yE, z0 - o], [x0 - o, yE, z1 + o], [xc, yR, z1 + o], [xc, yR, z0 - o], [-0.6, 0.8, 0], 1, 1);
  roof.quad([x1 + o, yE, z1 + o], [x1 + o, yE, z0 - o], [xc, yR, z0 - o], [xc, yR, z1 + o], [0.6, 0.8, 0], 1, 1);
  ends.tri([x1, yE, z0], [x0, yE, z0], [xc, yR, z0], [0, 0, -1]);
  ends.tri([x0, yE, z1], [x1, yE, z1], [xc, yR, z1], [0, 0, 1]);
}

const as = (m, surf) => { m.userData.surf = surf; return m; };
function farmstead(group, R, x0, z0, x1, z1, red, white, dark, wood, bales, info) {
  // gravel yard
  const yard = new Geo(); yard.flat(x0, z0, x1, z1, 0.03, 6);
  group.add(yard.mesh(as(new THREE.MeshStandardMaterial({ color: 0xa8926f, roughness: 1 }), 'dirt'), { cast: false }));
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // red barn with white trim and big doors
  const bx0 = cx - 8, bx1 = cx + 8, bz0 = z0 + 12, bz1 = z0 + 36;
  red.box(bx0, 0, bz0, bx1, 8, bz1, 4);
  gableZ(dark, red, bx0, bz0, bx1, bz1, 8, 5);
  white.box(bx0 - 0.05, 0, bz1, bx1 + 0.05, 0.4, bz1 + 0.06, 4);
  for (const [u0, u1] of [[cx - 4, cx - 0.1], [cx + 0.1, cx + 4]]) white.quad([u0, 0, bz1 + 0.08], [u1, 0, bz1 + 0.08], [u1, 5.5, bz1 + 0.08], [u0, 5.5, bz1 + 0.08], [0, 0, 1], 1, 1);
  red.quad([cx - 3.7, 0.3, bz1 + 0.1], [cx - 0.4, 0.3, bz1 + 0.1], [cx - 0.4, 5.2, bz1 + 0.1], [cx - 3.7, 5.2, bz1 + 0.1], [0, 0, 1], 1, 1);
  red.quad([cx + 0.4, 0.3, bz1 + 0.1], [cx + 3.7, 0.3, bz1 + 0.1], [cx + 3.7, 5.2, bz1 + 0.1], [cx + 0.4, 5.2, bz1 + 0.1], [0, 0, 1], 1, 1);
  addBox(bx0, bz0, bx1, bz1, 13, 'barn');
  // silo
  const sx = bx1 + 5, sz = bz0 + 6;
  const silo = new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 193 }, (_, i) => new THREE.Vector2(3 + (i % 24 < 2 ? 0.07 : 0.018 * Math.sin(i * Math.PI / 2)), -8 + i / 12)), 48), new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.5, metalness: 0.5 }));
  silo.position.set(sx, 8, sz); silo.castShadow = silo.receiveShadow = true; group.add(silo);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.4, metalness: 0.6 }));
  dome.position.set(sx, 16, sz); dome.castShadow = true; group.add(dome);
  addCircle(sx, sz, 3, 19);
  // white farmhouse
  const hx0 = x0 + 10, hx1 = x0 + 22, hz0 = z1 - 30, hz1 = z1 - 18;
  white.box(hx0, 0, hz0, hx1, 6, hz1, 4);
  gableZ(dark, white, hx0, hz0, hx1, hz1, 6, 3.5);
  addBox(hx0, hz0, hx1, hz1, 9.5, 'farmhouse');
  // trim, windows, a porch and a chimney (its own list: nothing here uses the map's random numbers)
  { const B = [], G = { p: [], n: [], u: [], i: [] }, bx = (x, y, z, w, h, d, c = 0xf4f2ec) => B.push([x, y, z, w, h, d, c]), hz = (hz0 + hz1) / 2, hx = (hx0 + hx1) / 2; let id = 0;
    const win = (x, y, z, nx, nz, w = 1.1, h = 1.5) => { const tx = nz, tz = -nx, k = G.p.length / 3; id++; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { G.p.push(x + tx * s * w / 2 + nx * 0.05, y + t * h / 2, z + tz * s * w / 2 + nz * 0.05); G.n.push(nx, 0, nz); G.u.push(id + (s > 0 ? 0.999 : 0), t > 0 ? 0.999 : 0); } G.i.push(k, k + 1, k + 2, k, k + 2, k + 3); const bar = (s, t, a, b, o = 0.07, d = 0.1) => bx(x + tx * s + nx * o, y + t, z + tz * s + nz * o, nz ? a : d, b, nz ? d : a); bar(0, h / 2 + 0.07, w + 0.3, 0.14); bar(0, -h / 2 - 0.06, w + 0.36, 0.1, 0.1, 0.18); for (const s of [1, -1]) bar(s * (w / 2 + 0.06), 0, 0.12, h); bar(0, 0, w, 0.05, 0.06, 0.04); bar(0, 0, 0.035, h, 0.06, 0.03); };
    for (const y of [1.65, 4.3]) { for (const s of [-3.7, 3.7]) { win(hx1, y, hz + s, 1, 0); win(hx0, y, hz + s, -1, 0); win(hx + s, y, hz1, 0, 1); win(hx + s, y, hz0, 0, -1); } } win(hx1, 4.3, hz, 1, 0); win(hx, 7.4, hz1, 0, 1, 0.9, 1.1); win(hx, 7.4, hz0, 0, -1, 0.9, 1.1);
    for (const x of [hx0, hx1]) for (const z of [hz0, hz1]) bx(x, 3, z, 0.24, 6, 0.24); bx(hx, 0.2, hz, 12.1, 0.4, 12.1, 0x77736b); for (const x of [hx0 - 0.55, hx1 + 0.55]) bx(x, 5.95, hz, 0.12, 0.2, 13.2);
    bx(hx1 + 0.05, 1.45, hz, 0.1, 2.1, 1.0, 0x2f4a3b); for (const s of [1, -1]) bx(hx1 + 0.08, 1.45, hz + s * 0.58, 0.14, 2.2, 0.14); bx(hx1 + 0.08, 2.6, hz, 0.14, 0.16, 1.4); bx(hx1 + 0.13, 1.4, hz + 0.38, 0.06, 0.06, 0.06, 0xc9a24a);
    bx(hx1 + 1.2, 0.3, hz, 2.4, 0.12, 10.6, 0x8d8478); for (let k = 0; k < 2; k++) bx(hx1 + 2.55 + k * 0.3, 0.2 - k * 0.12, hz, 0.34, 0.1, 1.8, 0x8d8478); for (const s of [-5, -1.7, 1.7, 5]) bx(hx1 + 2.2, 1.65, hz + s, 0.14, 2.6, 0.14); bx(hx1 + 1.25, 3.05, hz, 2.7, 0.14, 11, 0x4a4440); bx(hx1 + 2.2, 2.92, hz, 0.16, 0.2, 10.4); for (const s of [1, -1]) { bx(hx1 + 2.2, 1.2, hz + s * 3.35, 0.07, 0.07, 3.2); for (let k = 0; k < 14; k++) bx(hx1 + 2.2, 0.8, hz + s * (1.9 + k * 0.225), 0.035, 0.8, 0.035); } bx(hx - 3, 8.7, hz + 2.5, 1, 3, 1, 0x7a3b2e); bx(hx - 3, 10.25, hz + 2.5, 1.2, 0.15, 1.2, 0x8f8a82);
    for (const x of [bx0, bx1]) for (const z of [bz0, bz1]) bx(x, 4, z, 0.35, 8, 0.35); bx(cx, 9.6, bz1 + 0.1, 2.6, 2.8, 0.12); bx(cx, 9.6, bz1 + 0.14, 2.2, 2.4, 0.12, 0x8a261f); bx(cx, 9.6, bz1 + 0.21, 0.16, 2.4, 0.06); bx(cx, 11.9, bz1 + 0.9, 0.3, 0.3, 1.9, 0x5b4632); for (const s of [-2.05, 2.05]) bx(cx + s, 2.75, bz1 + 0.13, 3.3, 0.22, 0.08); bx(cx, 5.75, bz1 + 0.2, 9, 0.16, 0.16, 0x33302d);
    for (let k = 0; k < 4; k++) win(bx1, 4.2, bz0 + 4 + k * 5.3, 1, 0, 1.2, 1.2), win(bx0, 4.2, bz0 + 4 + k * 5.3, -1, 0, 1.2, 1.2);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.75 }), B.length + 4), m4 = new THREE.Matrix4(), c = new THREE.Color(); B.forEach(([x, y, z, w, h, d, k], i) => { m4.makeScale(w, h, d); m4.setPosition(x, y, z); im.setMatrixAt(i, m4); im.setColorAt(i, c.set(k)); });
    [-2.05, 2.05].forEach((s, a) => [1, -1].forEach((e, b) => { m4.makeRotationZ(e * 0.64).scale(new THREE.Vector3(0.2, 3.0, 0.07)); m4.setPosition(cx + s, 1.5, bz1 + 0.13); im.setMatrixAt(B.length + a * 2 + b, m4); im.setColorAt(B.length + a * 2 + b, c.set(0xf4f2ec)); })); im.castShadow = im.receiveShadow = true; group.add(im);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); g.setIndex(G.i); group.add(new THREE.Mesh(g, as(new THREE.MeshStandardMaterial({ color: 0x0c1012, roughness: 0.05 }), 'window'))); }
  // hay bales
  for (let k = 0; k < 8; k++) bales.push([x1 - 14 + (k % 4) * 1.7, z0 + 14 + Math.floor(k / 4) * 1.6, 0]);
  // a rail fence round the yard with a gap on the side facing the road
  const fence = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 3);
    for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; wood.box(x - 0.08, 0, z - 0.08, x + 0.08, 1.3, z + 0.08, 2); }
    for (const y of [0.55, 1.05]) wood.box(Math.min(ax, bx) - 0.05, y, Math.min(az, bz) - 0.05, Math.max(ax, bx) + 0.05, y + 0.12, Math.max(az, bz) + 0.05, 2);
    addBox(Math.min(ax, bx) - 0.15, Math.min(az, bz) - 0.15, Math.max(ax, bx) + 0.15, Math.max(az, bz) + 0.15, 1.3, 'fence');
  };
  fence(x0 + 2, z0 + 2, x1 - 2, z0 + 2); fence(x0 + 2, z0 + 2, x0 + 2, z1 - 2); fence(x1 - 2, z0 + 2, x1 - 2, z1 - 2);
  fence(x0 + 2, z1 - 2, cx - 8, z1 - 2); fence(cx + 8, z1 - 2, x1 - 2, z1 - 2);
  info.farms.push({ tractor: { x: cx + 14, z: bz1 + 8, facing: 0 }, pickup: { x: cx - 14, z: bz1 + 10, facing: 0 }, x: cx, z: cz });
}

function truckStop(group, x0, z0, x1, z1, info) {
  const lot = new Geo(); lot.flat(x0, z0, x1, z1, 0.02, 6);
  group.add(lot.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#4b4e53', 0.2, 128, 71), roughness: 0.9 }), { cast: false }));
  // fuel canopy with pumps
  const cx = (x0 + x1) / 2, cz = z0 + 40;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 16), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 }));
  canopy.position.set(cx, 7, cz); canopy.castShadow = true; group.add(canopy);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(36.1, 0.4, 16.1), new THREE.MeshStandardMaterial({ color: 0xe5383b, emissive: 0xe5383b, emissiveIntensity: 0.2 }));
  stripe.position.set(cx, 6.6, cz); group.add(stripe);
  const pumpMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.4 });
  for (const dx of [-12, 0, 12]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.4, 0.6), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.6, roughness: 0.3 })); col.position.set(cx + dx, 3.2, cz); group.add(col);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.9, 0.8), pumpMat); pump.position.set(cx + dx, 0.95, cz + 1.2); pump.castShadow = true; group.add(pump);
    addBox(cx + dx - 0.8, cz - 0.4, cx + dx + 0.8, cz + 1.7, 7.6, 'pump');
  }
  // diner
  const dx0 = x0 + 10, dx1 = x0 + 40, dz0 = z0 + 8, dz1 = z0 + 22;
  const g = new Geo(); g.box(dx0, 0, dz0, dx1, 5, dz1, 4);
  group.add(g.mesh(new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.7 })));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(26, 2), new THREE.MeshStandardMaterial({ color: 0x2c4a66, roughness: 0.1, metalness: 0.5 })); win.position.set((dx0 + dx1) / 2, 2.4, dz1 + 0.04); group.add(win);
  const sign = signMesh('TRUCK STOP · DINER', { w: 14, h: 1.8, bg: '#e5383b' }); sign.position.set((dx0 + dx1) / 2, 6, dz1 + 0.06); group.add(sign);
  addBox(dx0, dz0, dx1, dz1, 5, 'diner');
  // big parking spaces for the semis (facing the exit to the main road, east)
  info.truckstop = { pumps: [-12, 0, 12].map((dx) => ({ x: cx + dx, z: cz + 1.2 })), semis: [{ x: x0 + 30, z: z1 - 30, facing: Math.PI / 2 }, { x: x0 + 30, z: z1 - 14, facing: Math.PI / 2 }], x: cx, z: cz + 20 };
}

function heliport(group, x0, z0, x1, z1, info) {
  const pad = new Geo(); pad.flat(x0, z0, x1, z1, 0.02, 6);
  group.add(pad.mesh(new THREE.MeshStandardMaterial({ map: noiseTex('#7a7d80', 0.15, 64, 81), roughness: 0.9 }), { cast: false }));
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  helipad(group, cx, 0, cz + 20, 10);
  // hangar with a curved roof
  const hangar = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 24, 20, 1, false, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8c99a6, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }));
  hangar.rotation.x = Math.PI / 2; hangar.rotation.z = Math.PI / 2; hangar.position.set(cx, 0, z0 + 20); hangar.castShadow = true; group.add(hangar);
  addBox(cx - 10, z0 + 8, cx + 10, z0 + 32, 10, 'hangar');
  const sign = signMesh('HELIPORT · FLY OVER THE CITY', { w: 14, h: 1.6, bg: '#1d3557', fg: '#ffd23f' }); sign.position.set(cx, 3, cz + 36); group.add(sign);
  const post = new THREE.Mesh(new THREE.BoxGeometry(14.4, 1.8, 0.2), new THREE.MeshStandardMaterial({ color: 0x555a60 })); post.position.set(cx, 3, cz + 35.88); group.add(post);
  addBox(cx - 7.2, cz + 35.7, cx + 7.2, cz + 36.1, 4, 'sign');
  info.heliport = { pad: { x: cx, z: cz + 20, y: 0 } };
}
