// The map: downtown (tall glass towers, the town square, police and fire stations, the hospital and
// the car lot where you start), the suburbs around it (suburbs.js) and the countryside (rural.js).
// Roads come from layout.js; what you bump into goes into collide.js.
import { PLAZA_ON } from './avatarworld.js?v=830becd';
import * as THREE from 'three';
import { BLOCKS, ROADS, CITY, DT, EDGE, CURB, blockAt, groundHeight } from './layout.js?v=830becd';
import { addBox, addCircle } from './collide.js?v=830becd';
import { Geo, rng, facade, noiseTex, canvasTex, signMesh, helipad, props, addTrees, addLamps, blockLamps } from './kit.js?v=830becd';
import { buildSuburbs } from './suburbs.js?v=830becd';
import { buildCountry } from './rural.js?v=830becd';
import { buildCarCare } from './carcare.js?v=830becd';
import { bunkerClear } from './bunkers.js?v=830becd';

export { groundHeight, CURB };
const WALK = 4.5;                 // downtown sidewalk width

// special downtown blocks (block i = column west→east, j = row north→south, in layout.js BLOCKS)
export const SPECIAL = {
  park: [6, 6],
  police: [5, 6],
  fire: [7, 6],
  lot: [6, 7],
  hospital: [5, 5],
};
const specialAt = (i, j) => Object.entries(SPECIAL).find(([, [a, b]]) => a === i && b === j)?.[0];

export function buildCity(scene, { low = false } = {}) {
  const R = rng(20261201);
  const group = new THREE.Group();
  scene.add(group);
  const info = {};

  // ----- ground: grass everywhere, asphalt under the whole city, strips for the country roads
  const grassTex = noiseTex('#6e9a4b', 0.25, 128, 11); grassTex.repeat.set(500, 500);
  // (pushed back in the depth test, so the fields, roads and lots drawn just above it never flicker
  // through it when you look from far away, e.g. from the helicopter)
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: 8, polygonOffsetUnits: 8 }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; group.add(grass);
  const asphaltTex = noiseTex('#45484d', 0.22, 256, 12);
  const asphaltMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92 });
  // the streets lie under everything else, so they're pushed back in the depth test (no far-off flicker)
  const streetMat = asphaltMat.clone(); Object.assign(streetMat, { polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
  const asphalt = new Geo();
  asphalt.flat(-CITY, -CITY, CITY, CITY, 0.01, 6);
  for (const r of ROADS) {
    if (r.from >= -CITY && r.to <= CITY) continue;
    const a = r.from, b = r.to, h = r.w / 2;
    if (r.axis === 'x') asphalt.flat(a, r.c - h, b, r.c + h, 0.012, 6); else asphalt.flat(r.c - h, a, r.c + h, b, 0.012, 6);
  }
  group.add(asphalt.mesh(streetMat, { cast: false }));
  info.roadMats = [streetMat, asphaltMat];      // (they go shiny in the rain: weather.js)

  addPaint(group);

  // ----- city blocks: a sidewalk slab on every block
  const walkTex = noiseTex('#b9b6ae', 0.12, 128, 13);
  const walkGeo = new Geo();
  for (const b of BLOCKS) walkGeo.box(b.x0, 0, b.z0, b.x1, CURB, b.z1, 6);
  group.add(walkGeo.mesh(new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.9 }), { cast: false }));

  // ----- downtown towers
  const styles = [
    new THREE.MeshStandardMaterial({ map: facade({ wall: '#7f8c99', glass: '#5d86b5', frame: '#cfd6de', winW: 0.92, winH: 0.84, seed: 3 }), metalness: 0.55, roughness: 0.18 }),
    new THREE.MeshStandardMaterial({ map: facade({ wall: '#2c3e50', glass: '#4f9aa8', winW: 0.94, winH: 0.8, mullion: true, frame: '#20303d', seed: 4 }), metalness: 0.6, roughness: 0.15 }),
    new THREE.MeshStandardMaterial({ map: facade({ wall: '#d9d2c3', glass: '#3c5a78', frame: '#b8ae9a', winW: 0.5, winH: 0.6, seed: 5 }), metalness: 0.1, roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ map: facade({ wall: '#9b4a35', glass: '#2e3e52', frame: '#e8e0d0', winW: 0.42, winH: 0.58, seed: 6 }), roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ map: facade({ wall: '#c9b48a', glass: '#33475e', frame: '#8c7a5a', winW: 0.46, winH: 0.55, seed: 8 }), roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ map: facade({ wall: '#b6bcc4', glass: '#2d4a66', frame: '#ffffff', winW: 0.7, winH: 0.5, seed: 9 }), roughness: 0.6, metalness: 0.15 }),
  ];
  const geos = styles.map(() => new Geo());
  const roofGeo = new Geo();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.95 });
  const parkGeo = new Geo(), lotGeo = new Geo();

  for (const b of BLOCKS) {
    if (!b.downtown) continue;
    blockLamps(b);
    const { x0, z0, x1, z1 } = b, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // a row of street trees on the north and south sidewalks
    for (const zz of [z0 + 2.2, z1 - 2.2]) for (let t = 0.17; t < 0.9; t += 0.33) if (R() < 0.7) props.trees.push([x0 + 2.2 + (x1 - x0 - 4.4) * t, zz, 0.7 + R() * 0.3]);
    if (specialAt(b.i, b.j)) continue;
    const d = Math.hypot(cx, cz) / DT;
    const tall = d < 0.75;
    const nx = 1 + Math.floor(R() * (tall ? 2 : 3)), nz = 1 + Math.floor(R() * 2);
    const ix0 = x0 + WALK, iz0 = z0 + WALK, iw = (x1 - x0 - 2 * WALK) / nx, id = (z1 - z0 - 2 * WALK) / nz;
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
      const gap = 1.5;
      const bx0 = ix0 + a * iw + (a ? gap / 2 : 0), bx1 = ix0 + (a + 1) * iw - (a < nx - 1 ? gap / 2 : 0);
      const bz0 = iz0 + c * id + (c ? gap / 2 : 0), bz1 = iz0 + (c + 1) * id - (c < nz - 1 ? gap / 2 : 0);
      let h = tall ? (150 - 140 * d) * (0.55 + R() * 0.6) : 10 + R() * 22;
      h = Math.max(10, Math.round(h / 3.5) * 3.5);
      const g = geos[tall && h > 30 ? Math.floor(R() * 3) : 3 + Math.floor(R() * 3)];
      const y0 = CURB;
      if (tall && h > 60 && R() < 0.6) {
        const ph = 14, inset = Math.min(bx1 - bx0, bz1 - bz0) * 0.18;
        g.box(bx0, y0, bz0, bx1, y0 + ph, bz1, 14, { top: false });
        roofGeo.box(bx0, y0 + ph, bz0, bx1, y0 + ph + 0.01, bz1, 14, { sides: false });
        g.box(bx0 + inset, y0 + ph, bz0 + inset, bx1 - inset, y0 + h, bz1 - inset, 14, { top: false });
        roofGeo.box(bx0 + inset, y0 + h, bz0 + inset, bx1 - inset, y0 + h + 0.01, bz1 - inset, 14, { sides: false });
        roofBits(roofGeo, bx0 + inset, bz0 + inset, bx1 - inset, bz1 - inset, y0 + h, R);
        addBox(bx0, bz0, bx1, bz1, y0 + ph, 'building');
        addBox(bx0 + inset, bz0 + inset, bx1 - inset, bz1 - inset, y0 + h, 'building');
      } else {
        g.box(bx0, y0, bz0, bx1, y0 + h, bz1, 14, { top: false });
        roofGeo.box(bx0, y0 + h - 0.6, bz0, bx1, y0 + h + 0.6, bz1, 14);
        roofBits(roofGeo, bx0, bz0, bx1, bz1, y0 + h + 0.6, R);
        addBox(bx0, bz0, bx1, bz1, y0 + h + 0.6, 'building');
      }
    }
  }

  // ----- town square park
  {
    const b = blockAt(...SPECIAL.park);
    const x0 = b.x0 + WALK, z0 = b.z0 + WALK, x1 = b.x1 - WALK, z1 = b.z1 - WALK, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    parkGeo.flat(x0, z0, x1, z1, CURB + 0.02, 6);
    for (let t = 0; t < 26; t++) { const a = R() * Math.PI * 2, r = 12 + R() * 16; props.trees.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, 0.9 + R() * 0.6]); }
    const stone = new THREE.MeshStandardMaterial({ color: 0xc8c2b4, roughness: 0.8 });
    const water = new THREE.MeshStandardMaterial({ color: 0x4f9bd0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 });
    const parts = [[new THREE.CylinderGeometry(6, 6.3, 0.8, 32), stone, 0.4], [new THREE.CylinderGeometry(5.5, 5.5, 0.1, 32), water, 0.72], [new THREE.CylinderGeometry(0.6, 0.9, 2.4, 16), stone, 1.6], [new THREE.CylinderGeometry(2, 1.2, 0.4, 24), stone, 2.8]];
    for (const [geo, m, y] of parts) { const mesh = new THREE.Mesh(geo, m); mesh.position.set(cx, CURB + y, cz); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
    addCircle(cx, cz, 6.3, CURB + 0.8);
    const s = signMesh('TOWN SQUARE', { w: 7, h: 1.2, bg: '#2d6a4f' }); s.position.set(cx, CURB + 1.2, z1 - 0.3); group.add(s);
    const post = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.4, 0.2), stone); post.position.set(cx, CURB + 1.2, z1 - 0.42); group.add(post);
    addBox(cx - 3.6, z1 - 0.6, cx + 3.6, z1 - 0.2, CURB + 1.9, 'sign');
  }

  // ----- police station, fire station, hospital: a building across the north half, an apron in front
  for (const kind of ['police', 'fire', 'hospital']) {
    const b = blockAt(...SPECIAL[kind]);
    const x0 = b.x0 + WALK, z0 = b.z0 + WALK, x1 = b.x1 - WALK, z1 = b.z1 - WALK, cx = (x0 + x1) / 2;
    const bz1 = z0 + (kind === 'hospital' ? 26 : 30), H = kind === 'hospital' ? 31.5 : 12;
    const mat = kind === 'police'
      ? new THREE.MeshStandardMaterial({ map: facade({ wall: '#cfd6de', glass: '#29496b', frame: '#1d3557', winW: 0.55, winH: 0.5, seed: 21 }), roughness: 0.6 })
      : kind === 'fire'
        ? new THREE.MeshStandardMaterial({ map: facade({ wall: '#a63a2b', glass: '#2b3440', frame: '#efe6d6', winW: 0.45, winH: 0.55, seed: 22 }), roughness: 0.85 })
        : new THREE.MeshStandardMaterial({ map: facade({ wall: '#eef1f4', glass: '#3e6f93', frame: '#c9d3dc', winW: 0.8, winH: 0.45, seed: 23 }), roughness: 0.5 });
    const g = new Geo();
    roofGeo.box(x0, CURB + H - 0.6, z0, x1, CURB + H + 0.6, bz1, 14);
    if (kind === 'fire') {
      // two real garage bays (13 m deep) you can drive into, behind roll-up doors (main.js opens them)
      const BW = 3.6, BD = 13, BH = 6, bays = [cx - 8, cx + 8];
      const chunk = (ax0, az0, ax1, az1, y0 = CURB, y1 = CURB + H, top = CURB + H + 0.6) => { g.box(ax0, y0, az0, ax1, y1, az1, 14, { top: false }); addBox(ax0, az0, ax1, az1, top, kind); };
      chunk(x0, z0, bays[0] - BW, bz1); chunk(bays[0] + BW, z0, bays[1] - BW, bz1); chunk(bays[1] + BW, z0, x1, bz1);
      chunk(bays[0] - BW, z0, bays[1] + BW, bz1 - BD);
      g.box(bays[0] - BW, CURB + BH, bz1 - BD, bays[1] + BW, CURB + H, bz1, 14, { top: false });       // over the doors
      const inside = new Geo();
      for (const bx of bays) { inside.flat(bx - BW, bz1 - BD, bx + BW, bz1, CURB + 0.03, 4); inside.quad([bx - BW, CURB + BH, bz1], [bx + BW, CURB + BH, bz1], [bx + BW, CURB + BH, bz1 - BD], [bx - BW, CURB + BH, bz1 - BD], [0, -1, 0], 2, 3); }
      group.add(inside.mesh(new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.8, side: THREE.DoubleSide }), { cast: false }));
      info.fireBays = bays.map((bx) => ({ x: bx, z: bz1 - BD / 2, door: { x: bx, z: bz1 }, w: BW * 2 - 0.4, h: BH }));
    } else {
      g.box(x0, CURB, z0, x1, CURB + H, bz1, 14, { top: false });
      addBox(x0, z0, x1, bz1, CURB + H + 0.6, kind);
    }
    group.add(g.mesh(mat));
    lotGeo.flat(x0, bz1, x1, z1, CURB + 0.02, 6);
    const label = { police: ['POLICE', '#1d3557'], fire: ['FIRE STATION 1', '#7a1d14'], hospital: ['HOSPITAL', '#c1121f'] }[kind];
    const sign = signMesh(label[0], { w: 14, h: 2.2, bg: label[1] });
    sign.position.set(cx, CURB + (kind === 'hospital' ? 24 : 9.6), bz1 + 0.06); group.add(sign);
    if (kind === 'fire') {
      const doorMat = new THREE.MeshStandardMaterial({ map: canvasTex(64, 128, (gg, W, Hh) => { gg.fillStyle = '#d8d8d8'; gg.fillRect(0, 0, W, Hh); gg.fillStyle = '#9aa0a6'; for (let y = 0; y < Hh; y += 10) gg.fillRect(0, y, W, 2); gg.fillStyle = '#5e7a96'; gg.fillRect(6, 30, W - 12, 18); }, { repeat: false }), roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
      for (const bay of info.fireBays) {
        const door = new THREE.Mesh(new THREE.PlaneGeometry(bay.w, bay.h), doorMat);
        door.position.set(bay.x, CURB + bay.h / 2, bz1 + 0.05); group.add(door);
        bay.mesh = door; bay.open = 0; bay.y0 = CURB;
        bay.box = addBox(bay.x - bay.w / 2, bz1 - 0.2, bay.x + bay.w / 2, bz1 + 0.2, CURB + bay.h, 'firedoor');
      }
    } else {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), new THREE.MeshStandardMaterial({ color: 0x24384f, roughness: 0.2, metalness: 0.5 }));
      door.position.set(cx, CURB + 1.6, bz1 + 0.05); group.add(door);
    }
    if (kind === 'hospital') {
      // a red cross up high, and the helipad on the apron
      const cross = new THREE.Group();
      const red = new THREE.MeshStandardMaterial({ color: 0xd62828, emissive: 0xd62828, emissiveIntensity: 0.3 });
      cross.add(new THREE.Mesh(new THREE.BoxGeometry(4, 1.3, 0.3), red), new THREE.Mesh(new THREE.BoxGeometry(1.3, 4, 0.3), red));
      cross.position.set(cx, CURB + 18, bz1 + 0.2); group.add(cross);
      helipad(group, cx + 14, CURB, bz1 + 20, 9);
      info.hospital = { x: cx - 12, z: bz1 + 12, pad: { x: cx + 14, z: bz1 + 20, y: CURB } };
    } else info[kind] = { x: cx, z: bz1 + 9 };
  }

  // ----- car lot: two rows of spaces facing an aisle where you start
  {
    const b = blockAt(...SPECIAL.lot);
    const x0 = b.x0 + WALK, z0 = b.z0 + WALK, x1 = b.x1 - WALK, z1 = b.z1 - WALK, cx = (x0 + x1) / 2;
    lotGeo.flat(x0, z0, x1, z1, CURB + 0.02, 6);
    const rows = [], lines = [];
    for (const [rz, facing] of [[z0 + 13, 0], [z0 + 52, Math.PI]]) {
      const row = [];
      for (let s = 0; s < 6; s++) { const x = x0 + 6 + s * 9.5; lines.push([x - 4.75, rz, 0.15, 11]); row.push({ x, z: rz, facing }); }
      lines.push([x0 + 6 + 5.5 * 9.5, rz, 0.15, 11]);
      rows.push(row);
    }
    const pGeo = new THREE.PlaneGeometry(1, 1); pGeo.rotateX(-Math.PI / 2);
    const lm = new THREE.InstancedMesh(pGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), lines.length);
    const m4 = new THREE.Matrix4();
    lines.forEach(([x, z, w, d], k) => { m4.makeScale(w, 1, d); m4.setPosition(x, CURB + 0.04, z); lm.setMatrixAt(k, m4); });
    group.add(lm);
    const sign = signMesh('CAR LOT · PICK A RIDE', { w: 12, h: 1.8, bg: '#e5383b' });
    sign.position.set(cx, CURB + 4.2, z0 - 0.4); group.add(sign);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.6, metalness: 0.4 });
    for (const dx of [-5.5, 5.5]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.3, 8), legMat); leg.position.set(cx + dx, CURB + 1.65, z0 - 0.5); group.add(leg); addCircle(cx + dx, z0 - 0.5, 0.3, 5); }
    info.lot = { spaces: rows.flat(), start: { x: cx, z: z0 + 33, facing: Math.PI } };
    // the Plaza door: a little purple building at the end of the aisle; walk through its glowing door
    // and you're back in the family plaza (main.js does the going). Only built while the plaza link is on.
    if (PLAZA_ON) {
      const bx0 = x1 - 4.5, bx1 = x1, bz0 = z0 + 26, bz1 = z0 + 40, H = 5, dz = (bz0 + bz1) / 2, y0 = CURB;
      const g = new Geo(); g.box(bx0, y0, bz0, bx1, y0 + H, bz1, 4);
      group.add(g.mesh(new THREE.MeshStandardMaterial({ color: 0x6d4bd8, roughness: 0.55 })));
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.5, 14.8), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.5 }));
      roof.position.set((bx0 + bx1) / 2, y0 + H + 0.25, dz); group.add(roof);
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x9b7bff, emissive: 0xb59cff, emissiveIntensity: 1.4, roughness: 0.3 });
      const door = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), doorMat);
      door.position.set(bx0 - 0.03, y0 + 1.6, dz); door.rotation.y = -Math.PI / 2; group.add(door);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 3.0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
      frame.position.set(bx0 - 0.02, y0 + 1.8, dz); group.add(frame); door.position.x = bx0 - 0.15;
      const sign = signMesh('🏠 BACK TO THE PLAZA', { w: 9, h: 1.3, bg: '#6d4bd8', fg: '#fff' });
      sign.position.set(bx0 - 0.05, y0 + 4.2, dz); sign.rotation.y = -Math.PI / 2; group.add(sign);
      addBox(bx0, bz0, bx1, bz1, y0 + H, 'plaza-door');
      info.plazaDoor = { x: bx0 - 0.6, z: dz, mat: doorMat };
    }
  }

  // ----- the suburbs and the countryside
  Object.assign(info, buildSuburbs(group, R, { low, lotGeo }));
  info.carcare = buildCarCare(group);
  Object.assign(info, buildCountry(group, R, { low }));

  // merge
  geos.forEach((g, k) => { if (!g.empty) group.add(g.mesh(styles[k])); });
  group.add(roofGeo.mesh(roofMat));
  group.add(parkGeo.mesh(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }), { cast: false }));
  group.add(lotGeo.mesh(asphaltMat, { cast: false }));

  addHedgeAndHills(group, R);
  addLamps(group);
  // (no trees where the tornado bunkers go)
  const clear = bunkerClear();
  props.trees = props.trees.filter(([x, z]) => !clear.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1));
  addTrees(group, R, low);
  return info;
}

/** Lane paint on every road: double yellow + white lane dashes on the big roads, a dashed yellow line on
 *  the small ones, and crosswalks downtown. Stops short of every crossing road. */
function addPaint(group) {
  const paint = [];   // [x, z, w, d, colour]
  const Y = 0xf2c230, W = 0xffffff;
  for (const r of ROADS) {
    const cross = ROADS.filter((o) => o.axis !== r.axis && r.c >= o.from && r.c <= o.to && o.c > r.from && o.c < r.to).map((o) => [o.c, o.w]);
    cross.push([r.from, 0], [r.to, 0]);
    cross.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < cross.length - 1; k++) {
      const a = cross[k][0] + cross[k][1] / 2 + 3, b = cross[k + 1][0] - cross[k + 1][1] / 2 - 3;
      if (b - a < 4) continue;
      const seg = (off, s0, s1, col) => { const m = (s0 + s1) / 2, len = s1 - s0; paint.push(r.axis === 'x' ? [m, r.c + off, len, 0.14, col] : [r.c + off, m, 0.14, len, col]); };
      if (r.w >= 16) {
        seg(-0.18, a, b, Y); seg(0.18, a, b, Y);
        for (let s = a + 2; s < b - 3; s += 9) for (const lane of [-r.w / 4, r.w / 4]) seg(lane, s, s + 3, W);
      } else for (let s = a + 1; s < b - 3; s += 8) seg(0, s, s + 3.5, Y);
      // downtown crosswalks at both ends of the stretch
      if (Math.abs(r.c) < DT && Math.abs(a) < DT + 10 && Math.abs(b) < DT + 10) {
        for (const at of [a - 1.4, b + 1.4]) for (let s = -r.w / 2 + 1.2; s < r.w / 2 - 0.5; s += 1.5)
          paint.push(r.axis === 'x' ? [at, r.c + s, 2.6, 0.75, W] : [r.c + s, at, 0.75, 2.6, W]);
      }
    }
  }
  const pGeo = new THREE.PlaneGeometry(1, 1); pGeo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(pGeo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), paint.length);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  paint.forEach(([x, z, w, d, c], i) => { m4.makeScale(w, 1, d); m4.setPosition(x, 0.025, z); mesh.setMatrixAt(i, m4); mesh.setColorAt(i, col.set(c)); });
  mesh.receiveShadow = true;
  group.add(mesh);
}

function roofBits(g, x0, z0, x1, z1, y, R) {
  const w = x1 - x0, d = z1 - z0;
  for (let k = 0, n = 1 + Math.floor(R() * 3); k < n; k++) {
    const bw = 2 + R() * 3, bd = 2 + R() * 3, bh = 1.2 + R() * 2.5;
    const bx = x0 + 1.5 + R() * Math.max(0.1, w - bw - 3), bz = z0 + 1.5 + R() * Math.max(0.1, d - bd - 3);
    g.box(bx, y, bz, bx + bw, y + bh, bz + bd, 6);
  }
}

function addHedgeAndHills(group, R) {
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3f6b32, roughness: 1 });
  const E = EDGE;
  for (const [x, z, w, d] of [[0, -E, 2 * E + 3, 3], [0, E, 2 * E + 3, 3], [-E, 0, 3, 2 * E + 3], [E, 0, 3, 2 * E + 3]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), hedgeMat); m.position.set(x, 1.2, z); m.castShadow = m.receiveShadow = true; group.add(m);
    addBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 2.4, 'hedge');
  }
  // a ring of trees just inside the hedge
  for (let s = -E + 10; s < E - 10; s += 14) for (const [x, z] of [[s, -E + 8], [s, E - 8], [-E + 8, s], [E - 8, s]]) if (R() < 0.8) props.trees.push([x + (R() - 0.5) * 6, z + (R() - 0.5) * 6, 1 + R() * 0.7, R() < 0.5]);
  // mountains all round in the distance (it's Utah)
  const mtnMat = new THREE.MeshStandardMaterial({ color: 0x7d8a96, roughness: 1, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.9, flatShading: true });
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2 + R() * 0.1, r = 3300 + R() * 600, h = 220 + R() * 380, w = 550 + R() * 450;
    const seg = 5 + Math.floor(R() * 3);
    const g = new THREE.ConeGeometry(w, h, seg, 1); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mtnMat); m.position.set(Math.cos(a) * r, -10, Math.sin(a) * r); m.rotation.y = R() * 6; group.add(m);
    if (h > 470) { const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.3, h * 0.3, seg, 1), snowMat); cap.position.set(m.position.x, -10 + h * 0.85 + 0.5, m.position.z); cap.rotation.y = m.rotation.y; group.add(cap); }
  }
}
